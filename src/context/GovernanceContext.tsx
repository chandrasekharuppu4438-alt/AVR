import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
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

  // Sync any newly added ventures into legal compliance register without duplicating existing IDs
  useEffect(() => {
    setState((prev) => {
      const existingIds = new Set(prev.legalRecords.map((r) => r.id));
      const missing = initialLegal.filter((r) => !existingIds.has(r.id));
      if (missing.length === 0) return prev;
      return { ...prev, legalRecords: [...prev.legalRecords, ...missing] };
    });
  }, [initialLegal]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota exceptions
    }
  }, [state]);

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

  const auditSummary = useMemo(() => summarizeAuditTrail(auditLogs), [auditLogs]);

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
