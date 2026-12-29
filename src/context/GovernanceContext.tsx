import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AuditLog, UserRole } from '../types/aja';
import { auth } from '../lib/firebase';
import {
  OrgActorContext,
  mergeCloudAndLocalRecords,
  queryOrgCollection,
  resolveAuthorizedOrgWorkspace,
} from '../lib/orgFirestoreSync';
import { fetchTrustedUserRole } from '../lib/roleAuthorization';
import {
  ExecutiveBiSnapshot,
  GovernanceActionResult,
  GovernanceAuditSummary,
  LegalComplianceRecord,
  NotificationTemplateSpec,
  OmnichannelProviderStatus,
  PrivacyDataRequest,
  PrivacyRequestType,
  StatutoryFilingStatus,
} from '../types/governance';
import { useAjaStore } from './AjaStoreContext';
import {
  APPROVED_NOTIFICATION_TEMPLATES,
  buildInitialLegalComplianceRecords,
  createPrivacyDataRequest,
  getOmnichannelProviderStatuses,
  resolvePrivacyDataRequest,
  updateLegalComplianceStatus,
} from '../lib/governance/legalComplianceService';
import {
  buildExecutiveBiSnapshot,
  summarizeAuditTrail,
} from '../lib/governance/executiveBiService';
import {
  getGovernanceCapabilities,
  GovernanceRoleCapability,
} from '../lib/governance/governancePermissions';

const STORAGE_KEY = 'aja_governance_bi_v1';

export const GOVERNANCE_BLOCKED_SUBCOLLECTIONS = [
  'legalComplianceRecords',
  'privacyDataRequests',
  'consentRecords',
  'notificationTemplates',
  'notificationDeliveries',
  'policyDecisionSnapshots',
  'executiveBiSnapshots',
  'governanceAuditLogs',
] as const;

export type GovernanceOrgSyncMode =
  | 'LOCAL_DEMO'
  | 'ORG_FIRESTORE'
  | 'ORG_OFFLINE_FALLBACK'
  | 'RESTRICTED';

export interface GovernanceOrgSyncState {
  mode: GovernanceOrgSyncMode;
  workspaceId: string | null;
  actorUid: string | null;
  role: UserRole | null;
  syncing: boolean;
  offline: boolean;
  lastSyncedAt: string | null;
  error: string | null;
  conflictIds: string[];
  blockedSubcollections: readonly string[];
}

export const INITIAL_GOVERNANCE_ORG_SYNC_STATE: GovernanceOrgSyncState = {
  mode: 'LOCAL_DEMO',
  workspaceId: null,
  actorUid: null,
  role: null,
  syncing: false,
  offline: false,
  lastSyncedAt: null,
  error: null,
  conflictIds: [],
  blockedSubcollections: GOVERNANCE_BLOCKED_SUBCOLLECTIONS,
};

export function canAccessGovernancePortal(role: UserRole): boolean {
  return role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT' || role === 'MANAGER';
}

export function applyOrgAuditLogsToGovernance(
  localLogs: AuditLog[],
  cloudLogs: AuditLog[]
): {
  merged: AuditLog[];
  conflictIds: string[];
} {
  const res = mergeCloudAndLocalRecords(cloudLogs, localLogs, (a) => a.id);
  return { merged: res.merged, conflictIds: res.conflictIds };
}

interface PersistedGovernanceState {
  legalRecords: LegalComplianceRecord[];
  privacyRequests: PrivacyDataRequest[];
}

interface GovernanceContextValue {
  capabilities: GovernanceRoleCapability;
  legalRecords: LegalComplianceRecord[];
  privacyRequests: PrivacyDataRequest[];
  approvedTemplates: NotificationTemplateSpec[];
  omnichannelStatuses: OmnichannelProviderStatus[];
  executiveBiSnapshot: ExecutiveBiSnapshot;
  auditSummary: GovernanceAuditSummary;
  governanceOrgSyncState: GovernanceOrgSyncState;
  refreshGovernanceOrgWorkspace: () => Promise<void>;
  updateComplianceFiling: (params: {
    recordId: string;
    newStatus: StatutoryFilingStatus;
    notes: string;
  }) => GovernanceActionResult<LegalComplianceRecord>;
  submitPrivacyRequest: (params: {
    subjectName: string;
    subjectContact: string;
    requestType: PrivacyRequestType;
    reason: string;
  }) => GovernanceActionResult<PrivacyDataRequest>;
  resolvePrivacyRequestAction: (params: {
    requestId: string;
    outcome: 'COMPLETED' | 'RETAINED_BY_LAW';
    resolutionNote: string;
  }) => GovernanceActionResult<PrivacyDataRequest>;
  resetGovernanceWorkspace: () => void;
}

const GovernanceContext = createContext<GovernanceContextValue | null>(null);

function loadPersistedGovernance(fallbackLegal: LegalComplianceRecord[]): PersistedGovernanceState {
  if (typeof window === 'undefined') {
    return { legalRecords: fallbackLegal, privacyRequests: [] };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { legalRecords: fallbackLegal, privacyRequests: [] };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedGovernanceState>;
    return {
      legalRecords:
        Array.isArray(parsed.legalRecords) && parsed.legalRecords.length > 0
          ? parsed.legalRecords
          : fallbackLegal,
      privacyRequests: Array.isArray(parsed.privacyRequests) ? parsed.privacyRequests : [],
    };
  } catch {
    return { legalRecords: fallbackLegal, privacyRequests: [] };
  }
}

export const GovernanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeRole,
    activeMemberId,
    ventures,
    plots,
    leads,
    bookings,
    payments,
    commissions,
    members,
    auditLogs,
    appendExternalAuditLog,
  } = useAjaStore();

  const initialLegal = useMemo(() => buildInitialLegalComplianceRecords(ventures), [ventures]);
  const [state, setState] = useState<PersistedGovernanceState>(() =>
    loadPersistedGovernance(initialLegal)
  );
  const [governanceOrgSyncState, setGovernanceOrgSyncState] = useState<GovernanceOrgSyncState>(
    INITIAL_GOVERNANCE_ORG_SYNC_STATE
  );
  const [orgAuditLogs, setOrgAuditLogs] = useState<AuditLog[] | null>(null);
  const govActorRef = useRef<OrgActorContext | null>(null);

  const loadGovernanceOrgWorkspace = useCallback(async (actor: OrgActorContext) => {
    const wsRes = resolveAuthorizedOrgWorkspace(actor);
    if (!wsRes.ok || !wsRes.data) {
      setGovernanceOrgSyncState({
        ...INITIAL_GOVERNANCE_ORG_SYNC_STATE,
        mode: 'RESTRICTED',
        actorUid: actor.uid,
        role: actor.resolvedRole.role,
        error: wsRes.message ?? 'Organization governance access restricted.',
      });
      setOrgAuditLogs([]);
      setState({ legalRecords: [], privacyRequests: [] });
      return;
    }

    const role = actor.resolvedRole.role;
    const orgWsId = wsRes.data;

    if (!canAccessGovernancePortal(role)) {
      setGovernanceOrgSyncState({
        ...INITIAL_GOVERNANCE_ORG_SYNC_STATE,
        mode: 'ORG_FIRESTORE',
        workspaceId: orgWsId,
        actorUid: actor.uid,
        role,
        lastSyncedAt: new Date().toLocaleTimeString(),
      });
      setOrgAuditLogs([]);
      setState({ legalRecords: [], privacyRequests: [] });
      return;
    }

    setGovernanceOrgSyncState((prev) => ({
      ...prev,
      mode: 'ORG_FIRESTORE',
      workspaceId: orgWsId,
      actorUid: actor.uid,
      role,
      syncing: true,
      offline: false,
      error: null,
    }));

    const auditRes = await queryOrgCollection<Record<string, unknown>>(actor, 'auditLogs');
    if (!auditRes.ok) {
      const isOffline = auditRes.code === 'OFFLINE_UNAVAILABLE';
      setGovernanceOrgSyncState((prev) => ({
        ...prev,
        mode: isOffline ? 'ORG_OFFLINE_FALLBACK' : 'RESTRICTED',
        syncing: false,
        offline: isOffline,
        error: auditRes.message ?? 'Unable to load organization audit logs.',
      }));
      return;
    }

    const cloudAudits: AuditLog[] = (auditRes.data ?? []).map(({ id, data }) => ({
      id,
      timestamp: String(data.timestamp ?? ''),
      actorName: String(data.actorName ?? 'User'),
      actorRole: String(data.actorRole ?? 'ORG_MEMBER'),
      action: String(data.action ?? 'EVENT'),
      entityRef: String(data.entityRef ?? ''),
      details: String(data.details ?? ''),
    }));
    setOrgAuditLogs(cloudAudits);
    setGovernanceOrgSyncState((prev) => ({
      ...prev,
      mode: 'ORG_FIRESTORE',
      syncing: false,
      offline: false,
      lastSyncedAt: new Date().toLocaleTimeString(),
      error: null,
    }));
  }, []);

  const refreshGovernanceOrgWorkspace = useCallback(async () => {
    if (!govActorRef.current) return;
    await loadGovernanceOrgWorkspace(govActorRef.current);
  }, [loadGovernanceOrgWorkspace]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        govActorRef.current = null;
        setGovernanceOrgSyncState(INITIAL_GOVERNANCE_ORG_SYNC_STATE);
        setOrgAuditLogs(null);
        setState(loadPersistedGovernance(initialLegal));
        return;
      }
      try {
        const resolvedRole = await fetchTrustedUserRole(nextUser);
        const actor: OrgActorContext = {
          uid: nextUser.uid,
          emailVerified: nextUser.emailVerified,
          resolvedRole,
        };
        govActorRef.current = actor;
        await loadGovernanceOrgWorkspace(actor);
      } catch (err) {
        govActorRef.current = null;
        setGovernanceOrgSyncState({
          ...INITIAL_GOVERNANCE_ORG_SYNC_STATE,
          mode: 'RESTRICTED',
          actorUid: nextUser.uid,
          error: err instanceof Error ? err.message : 'Unable to resolve governance role.',
        });
      }
    });
    return unsub;
  }, [loadGovernanceOrgWorkspace, initialLegal]);

  // Sync any newly added ventures into legal compliance register without duplicating existing IDs
  useEffect(() => {
    if (governanceOrgSyncState.mode === 'RESTRICTED' || (governanceOrgSyncState.mode === 'ORG_FIRESTORE' && !canAccessGovernancePortal(activeRole))) {
      return;
    }
    setState((prev) => {
      const existingIds = new Set(prev.legalRecords.map((r) => r.id));
      const missing = initialLegal.filter((r) => !existingIds.has(r.id));
      if (missing.length === 0) return prev;
      return { ...prev, legalRecords: [...prev.legalRecords, ...missing] };
    });
  }, [initialLegal, governanceOrgSyncState.mode, activeRole]);

  useEffect(() => {
    if (typeof window === 'undefined' || governanceOrgSyncState.mode !== 'LOCAL_DEMO') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota exceptions
    }
  }, [state, governanceOrgSyncState.mode]);

  const activeActorName = useMemo(() => {
    const m = members.find((mem) => mem.memberId === activeMemberId);
    return m ? m.name : activeRole;
  }, [members, activeMemberId, activeRole]);

  const capabilities = useMemo(() => getGovernanceCapabilities(activeRole), [activeRole]);

  const omnichannelStatuses = useMemo(() => getOmnichannelProviderStatuses(), []);

  const executiveBiSnapshot = useMemo(
    () =>
      buildExecutiveBiSnapshot({
        role: activeRole,
        ventures,
        plots,
        leads,
        bookings,
        payments,
        commissions,
        members,
        legalRecords: state.legalRecords,
      }),
    [
      activeRole,
      ventures,
      plots,
      leads,
      bookings,
      payments,
      commissions,
      members,
      state.legalRecords,
    ]
  );

  const auditSummary = useMemo(
    () => summarizeAuditTrail(orgAuditLogs ?? auditLogs),
    [orgAuditLogs, auditLogs]
  );

  const updateComplianceFiling = (params: {
    recordId: string;
    newStatus: StatutoryFilingStatus;
    notes: string;
  }): GovernanceActionResult<LegalComplianceRecord> => {
    const target = state.legalRecords.find((r) => r.id === params.recordId);
    if (!target) {
      return { ok: false, error: 'Compliance record not found.' };
    }
    const result = updateLegalComplianceStatus({
      record: target,
      newStatus: params.newStatus,
      notes: params.notes,
      actorName: activeActorName,
      actorRole: activeRole,
    });
    if (!result.ok || !result.data) return result;

    const updated = result.data;
    setState((prev) => ({
      ...prev,
      legalRecords: prev.legalRecords.map((r) => (r.id === updated.id ? updated : r)),
    }));
    appendExternalAuditLog({
      action: 'LEGAL_COMPLIANCE_UPDATED',
      entityRef: updated.recordCode,
      details: `${updated.referenceNumber} status set to ${updated.status} — ${updated.notes}`,
      actorName: activeActorName,
    });
    return result;
  };

  const submitPrivacyRequest = (params: {
    subjectName: string;
    subjectContact: string;
    requestType: PrivacyRequestType;
    reason: string;
  }): GovernanceActionResult<PrivacyDataRequest> => {
    const result = createPrivacyDataRequest({
      subjectName: params.subjectName,
      subjectContact: params.subjectContact,
      subjectRole: activeRole,
      requestType: params.requestType,
      reason: params.reason,
      existingCount: state.privacyRequests.length,
    });
    if (!result.ok || !result.data) return result;

    const created = result.data;
    setState((prev) => ({
      ...prev,
      privacyRequests: [created, ...prev.privacyRequests],
    }));
    appendExternalAuditLog({
      action: 'DPDP_PRIVACY_REQUEST_LOGGED',
      entityRef: created.requestId,
      details: `${created.requestType} request logged for ${created.subjectName}`,
      actorName: activeActorName,
    });
    return result;
  };

  const resolvePrivacyRequestAction = (params: {
    requestId: string;
    outcome: 'COMPLETED' | 'RETAINED_BY_LAW';
    resolutionNote: string;
  }): GovernanceActionResult<PrivacyDataRequest> => {
    const target = state.privacyRequests.find((r) => r.requestId === params.requestId);
    if (!target) {
      return { ok: false, error: 'Privacy request not found.' };
    }
    const result = resolvePrivacyDataRequest({
      request: target,
      outcome: params.outcome,
      resolutionNote: params.resolutionNote,
      actorName: activeActorName,
      actorRole: activeRole,
    });
    if (!result.ok || !result.data) return result;

    const resolved = result.data;
    setState((prev) => ({
      ...prev,
      privacyRequests: prev.privacyRequests.map((r) =>
        r.requestId === resolved.requestId ? resolved : r
      ),
    }));
    appendExternalAuditLog({
      action: 'DPDP_PRIVACY_REQUEST_RESOLVED',
      entityRef: resolved.requestId,
      details: `Resolved as ${resolved.status} — ${resolved.resolutionNote ?? ''}`,
      actorName: activeActorName,
    });
    return result;
  };

  const resetGovernanceWorkspace = () => {
    const fresh = { legalRecords: initialLegal, privacyRequests: [] };
    setState(fresh);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  };

  return (
    <GovernanceContext.Provider
      value={{
        capabilities,
        legalRecords: state.legalRecords,
        privacyRequests: state.privacyRequests,
        approvedTemplates: APPROVED_NOTIFICATION_TEMPLATES,
        omnichannelStatuses,
        executiveBiSnapshot,
        auditSummary,
        governanceOrgSyncState,
        refreshGovernanceOrgWorkspace,
        updateComplianceFiling,
        submitPrivacyRequest,
        resolvePrivacyRequestAction,
        resetGovernanceWorkspace,
      }}
    >
      {children}
    </GovernanceContext.Provider>
  );
};

export function useGovernanceStore(): GovernanceContextValue {
  const ctx = useContext(GovernanceContext);
  if (!ctx) {
    throw new Error('useGovernanceStore must be used inside GovernanceProvider');
  }
  return ctx;
}
