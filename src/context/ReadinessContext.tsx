import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      // Ignore storage quota exceptions
    }
  }, [persisted]);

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
