import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { UserRole } from '../types/aja';
import { auth } from '../lib/firebase';
import {
  OrgActorContext,
  queryOrgCollection,
  resolveAuthorizedOrgWorkspace,
} from '../lib/orgFirestoreSync';
import { fetchTrustedUserRole } from '../lib/roleAuthorization';
import { getRuntimeFirebaseConfig } from '../lib/firebaseConfig';
import {
  AiAdvisoryCapabilitySpec,
  AiGatewayAdapterStatus,
  FirestoreQuotaAudit,
  GoLiveReadinessReport,
  MaintenanceRunbookItem,
  QaRegressionReport,
  ReadinessCapabilities,
  SecurityVerificationReport,
  WorkspaceBackupPayload,
} from '../types/readiness';
import { ConfigValidationReport, FirebaseConfigValidationResult, getSafeClientConfigReport } from '../lib/configValidation';
import { useAjaStore } from './AjaStoreContext';
import { useGovernanceStore } from './GovernanceContext';
import {
  getAiGatewayAdapterStatus,
  getReadinessCapabilities,
  ISOLATED_AI_ADVISORY_ROADMAP,
  runSecurityVerificationSuite,
} from '../lib/readiness/securityVerificationService';
import {
  analyzeFirestoreQuotaEfficiency,
  buildWorkspaceBackupPayload,
  evaluateGoLiveReadiness,
  POST_LAUNCH_MAINTENANCE_RUNBOOK,
  runFiveColumnQaProof,
} from '../lib/readiness/qaDeploymentService';

const STORAGE_KEY = 'aja_readiness_v1';

export const READINESS_BLOCKED_SUBCOLLECTIONS = [
  'securityAuditRuns',
  'qaRegressionRuns',
  'aiGuardrailPolicies',
  'backupManifests',
  'releaseChecklists',
  'maintenanceLogs',
] as const;

export type ReadinessOrgSyncMode =
  | 'LOCAL_DEMO'
  | 'ORG_FIRESTORE'
  | 'ORG_OFFLINE_FALLBACK'
  | 'RESTRICTED';

export interface ReadinessOrgSyncState {
  mode: ReadinessOrgSyncMode;
  workspaceId: string | null;
  actorUid: string | null;
  role: UserRole | null;
  syncing: boolean;
  offline: boolean;
  lastSyncedAt: string | null;
  error: string | null;
  securityAuditLogCount: number;
  blockedSubcollections: readonly string[];
}

export const INITIAL_READINESS_ORG_SYNC_STATE: ReadinessOrgSyncState = {
  mode: 'LOCAL_DEMO',
  workspaceId: null,
  actorUid: null,
  role: null,
  syncing: false,
  offline: false,
  lastSyncedAt: null,
  error: null,
  securityAuditLogCount: 0,
  blockedSubcollections: READINESS_BLOCKED_SUBCOLLECTIONS,
};

export function canApproveReadinessProductionGate(role: UserRole): boolean {
  return role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT';
}

interface PersistedReadinessState {
  lastBackupAt: string | null;
  lastBackupChecksum: string | null;
  signOffNotes: { id: string; author: string; timestamp: string; note: string }[];
}

interface ReadinessContextValue {
  capabilities: ReadinessCapabilities;
  securityReport: SecurityVerificationReport;
  qaReport: QaRegressionReport;
  aiRoadmap: AiAdvisoryCapabilitySpec[];
  aiGatewayStatus: AiGatewayAdapterStatus;
  envReport: ConfigValidationReport;
  firebaseStatus: FirebaseConfigValidationResult;
  quotaAudit: FirestoreQuotaAudit;
  goLiveReport: GoLiveReadinessReport;
  maintenanceRunbook: MaintenanceRunbookItem[];
  lastBackupAt: string | null;
  lastBackupChecksum: string | null;
  signOffNotes: { id: string; author: string; timestamp: string; note: string }[];
  readinessOrgSyncState: ReadinessOrgSyncState;
  refreshReadinessOrgWorkspace: () => Promise<void>;
  rerunSecurityAndQaAudit: () => void;
  generateChecksummedBackup: () => WorkspaceBackupPayload | null;
  addSignOffNote: (note: string) => { ok: boolean; error?: string };
}

const ReadinessContext = createContext<ReadinessContextValue | null>(null);

function loadPersistedReadiness(): PersistedReadinessState {
  if (typeof window === 'undefined') {
    return { lastBackupAt: null, lastBackupChecksum: null, signOffNotes: [] };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { lastBackupAt: null, lastBackupChecksum: null, signOffNotes: [] };
    const parsed = JSON.parse(raw) as Partial<PersistedReadinessState>;
    return {
      lastBackupAt: typeof parsed.lastBackupAt === 'string' ? parsed.lastBackupAt : null,
      lastBackupChecksum:
        typeof parsed.lastBackupChecksum === 'string' ? parsed.lastBackupChecksum : null,
      signOffNotes: Array.isArray(parsed.signOffNotes) ? parsed.signOffNotes : [],
    };
  } catch {
    return { lastBackupAt: null, lastBackupChecksum: null, signOffNotes: [] };
  }
}

export const ReadinessProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeRole,
    activeMemberId,
    ventures,
    plots,
    members,
    leads,
    bookings,
    payments,
    commissions,
    auditLogs,
    appendExternalAuditLog,
  } = useAjaStore();
  const { legalRecords } = useGovernanceStore();

  const [persisted, setPersisted] = useState<PersistedReadinessState>(() => loadPersistedReadiness());
  const [auditTick, setAuditTick] = useState(0);
  const [readinessOrgSyncState, setReadinessOrgSyncState] = useState<ReadinessOrgSyncState>(
    INITIAL_READINESS_ORG_SYNC_STATE
  );
  const readinessActorRef = useRef<OrgActorContext | null>(null);

  const loadReadinessOrgWorkspace = useCallback(async (actor: OrgActorContext) => {
    const wsRes = resolveAuthorizedOrgWorkspace(actor);
    if (!wsRes.ok || !wsRes.data) {
      setReadinessOrgSyncState({
        ...INITIAL_READINESS_ORG_SYNC_STATE,
        mode: 'RESTRICTED',
        actorUid: actor.uid,
        role: actor.resolvedRole.role,
        error: wsRes.message ?? 'Organization readiness access restricted.',
      });
      setPersisted({ lastBackupAt: null, lastBackupChecksum: null, signOffNotes: [] });
      return;
    }

    const role = actor.resolvedRole.role;
    const orgWsId = wsRes.data;

    if (role === 'CUSTOMER' || role === 'AGENT') {
      setReadinessOrgSyncState({
        ...INITIAL_READINESS_ORG_SYNC_STATE,
        mode: 'ORG_FIRESTORE',
        workspaceId: orgWsId,
        actorUid: actor.uid,
        role,
        lastSyncedAt: new Date().toLocaleTimeString(),
      });
      setPersisted({ lastBackupAt: null, lastBackupChecksum: null, signOffNotes: [] });
      return;
    }

    setReadinessOrgSyncState((prev) => ({
      ...prev,
      mode: 'ORG_FIRESTORE',
      workspaceId: orgWsId,
      actorUid: actor.uid,
      role,
      syncing: true,
      offline: false,
      error: null,
    }));

    if (role === 'CHAIRMAN') {
      const secRes = await queryOrgCollection<Record<string, unknown>>(actor, 'securityAuditLogs');
      if (!secRes.ok) {
        const isOffline = secRes.code === 'OFFLINE_UNAVAILABLE';
        setReadinessOrgSyncState((prev) => ({
          ...prev,
          mode: isOffline ? 'ORG_OFFLINE_FALLBACK' : 'RESTRICTED',
          syncing: false,
          offline: isOffline,
          error: secRes.message ?? 'Unable to load security audit logs.',
        }));
        return;
      }
      setReadinessOrgSyncState((prev) => ({
        ...prev,
        mode: 'ORG_FIRESTORE',
        syncing: false,
        offline: false,
        lastSyncedAt: new Date().toLocaleTimeString(),
        securityAuditLogCount: secRes.data?.length ?? 0,
      }));
      return;
    }

    setReadinessOrgSyncState((prev) => ({
      ...prev,
      mode: 'ORG_FIRESTORE',
      syncing: false,
      offline: false,
      lastSyncedAt: new Date().toLocaleTimeString(),
    }));
  }, []);

  const refreshReadinessOrgWorkspace = useCallback(async () => {
    if (!readinessActorRef.current) return;
    await loadReadinessOrgWorkspace(readinessActorRef.current);
  }, [loadReadinessOrgWorkspace]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        readinessActorRef.current = null;
        setReadinessOrgSyncState(INITIAL_READINESS_ORG_SYNC_STATE);
        setPersisted(loadPersistedReadiness());
        return;
      }
      try {
        const resolvedRole = await fetchTrustedUserRole(nextUser);
        const actor: OrgActorContext = {
          uid: nextUser.uid,
          emailVerified: nextUser.emailVerified,
          resolvedRole,
        };
        readinessActorRef.current = actor;
        await loadReadinessOrgWorkspace(actor);
      } catch (err) {
        readinessActorRef.current = null;
        setReadinessOrgSyncState({
          ...INITIAL_READINESS_ORG_SYNC_STATE,
          mode: 'RESTRICTED',
          actorUid: nextUser.uid,
          error: err instanceof Error ? err.message : 'Unable to resolve readiness role.',
        });
      }
    });
    return unsub;
  }, [loadReadinessOrgWorkspace]);

  useEffect(() => {
    if (typeof window === 'undefined' || readinessOrgSyncState.mode !== 'LOCAL_DEMO') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      // Ignore storage quota exceptions
    }
  }, [persisted, readinessOrgSyncState.mode]);

  const activeActorName = useMemo(() => {
    const m = members.find((mem) => mem.memberId === activeMemberId);
    return m ? m.name : activeRole;
  }, [members, activeMemberId, activeRole]);

  const capabilities = useMemo(() => getReadinessCapabilities(activeRole), [activeRole]);

  const securityReport = useMemo(
    () =>
      runSecurityVerificationSuite({
        members,
        commissions,
        executedBy: `${activeActorName} (${activeRole})`,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [members, commissions, activeActorName, activeRole, auditTick]
  );

  const qaReport = useMemo(
    () => runFiveColumnQaProof(200),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [auditTick]
  );

  const { envReport, firebaseStatus } = useMemo(
    () => getSafeClientConfigReport(getRuntimeFirebaseConfig()),
    []
  );

  const quotaAudit = useMemo(
    () =>
      analyzeFirestoreQuotaEfficiency({
        venturesCount: ventures.length,
        plotsCount: plots.length,
        membersCount: members.length,
        leadsCount: leads.length,
        bookingsCount: bookings.length,
        paymentsCount: payments.length,
        commissionsCount: commissions.length,
        auditLogsCount: auditLogs.length,
      }),
    [
      ventures.length,
      plots.length,
      members.length,
      leads.length,
      bookings.length,
      payments.length,
      commissions.length,
      auditLogs.length,
    ]
  );

  const goLiveReport = useMemo(
    () =>
      evaluateGoLiveReadiness({
        securityReport,
        qaReport,
        firebaseStatus,
        envReport,
        legalRecords,
      }),
    [securityReport, qaReport, firebaseStatus, envReport, legalRecords]
  );

  const aiGatewayStatus = useMemo(() => getAiGatewayAdapterStatus(), []);

  const rerunSecurityAndQaAudit = () => {
    if (!capabilities.canRunSecurityAudit) return;
    setAuditTick((t) => t + 1);
    appendExternalAuditLog({
      action: 'SECURITY_QA_AUDIT_EXECUTED',
      entityRef: 'CH12-SECURITY-QA',
      details: `Security controls ${securityReport.passedCount}/${securityReport.checks.length} PASS; 5-column QA reconciled=${String(qaReport.allColumnsReconciled)}`,
      actorName: activeActorName,
    });
  };

  const generateChecksummedBackup = (): WorkspaceBackupPayload | null => {
    if (!capabilities.canExportBackup) return null;
    const payload = buildWorkspaceBackupPayload({
      exportedBy: activeActorName,
      exportedRole: activeRole,
      ventures,
      plots,
      members,
      leads,
      bookings,
      payments,
      commissions,
      auditLogs,
    });
    setPersisted((prev) => ({
      ...prev,
      lastBackupAt: payload.exportedAt,
      lastBackupChecksum: payload.checksum,
    }));
    appendExternalAuditLog({
      action: 'WORKSPACE_BACKUP_EXPORTED',
      entityRef: payload.checksum,
      details: `Exported ${payload.schemaVersion} (${payload.recordCounts.bookings} bookings, ${payload.recordCounts.auditLogs} audit rows)`,
      actorName: activeActorName,
    });
    return payload;
  };

  const addSignOffNote = (note: string): { ok: boolean; error?: string } => {
    if (!capabilities.canRecordSignOffNote) {
      return { ok: false, error: 'Only Chairman or Senior Management may record launch notes.' };
    }
    const clean = note.trim();
    if (clean.length < 8) {
      return { ok: false, error: 'Enter at least 8 characters for the release sign-off note.' };
    }
    const entry = {
      id: `signoff-${Date.now()}`,
      author: `${activeActorName} (${activeRole})`,
      timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
      note: clean,
    };
    setPersisted((prev) => ({
      ...prev,
      signOffNotes: [entry, ...prev.signOffNotes],
    }));
    appendExternalAuditLog({
      action: 'RELEASE_SIGNOFF_NOTE_ADDED',
      entityRef: 'CH12-GOLIVE',
      details: clean,
      actorName: activeActorName,
    });
    return { ok: true };
  };

  return (
    <ReadinessContext.Provider
      value={{
        capabilities,
        securityReport,
        qaReport,
        aiRoadmap: ISOLATED_AI_ADVISORY_ROADMAP,
        aiGatewayStatus,
        envReport,
        firebaseStatus,
        quotaAudit,
        goLiveReport,
        maintenanceRunbook: POST_LAUNCH_MAINTENANCE_RUNBOOK,
        lastBackupAt: persisted.lastBackupAt,
        lastBackupChecksum: persisted.lastBackupChecksum,
        signOffNotes: persisted.signOffNotes,
        readinessOrgSyncState,
        refreshReadinessOrgWorkspace,
        rerunSecurityAndQaAudit,
        generateChecksummedBackup,
        addSignOffNote,
      }}
    >
      {children}
    </ReadinessContext.Provider>
  );
};

export function useReadinessStore(): ReadinessContextValue {
  const ctx = useContext(ReadinessContext);
  if (!ctx) {
    throw new Error('useReadinessStore must be used inside ReadinessProvider');
  }
  return ctx;
}
