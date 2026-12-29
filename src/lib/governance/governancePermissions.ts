import { UserRole } from '../../types/aja';

export interface GovernanceRoleCapability {
  canViewGovernanceHub: boolean;
  canManageLegalRegister: boolean;
  canSignOffLegalCompliance: boolean;
  canProcessPrivacyRequests: boolean;
  canViewExecutiveBi: boolean;
  canInspectEnterpriseAudit: boolean;
  canExportGovernanceCsv: boolean;
  canEditChannelPreferences: boolean;
}

export const GOVERNANCE_ROLE_MATRIX: Record<UserRole, GovernanceRoleCapability> = {
  CHAIRMAN: {
    canViewGovernanceHub: true,
    canManageLegalRegister: true,
    canSignOffLegalCompliance: true,
    canProcessPrivacyRequests: true,
    canViewExecutiveBi: true,
    canInspectEnterpriseAudit: true,
    canExportGovernanceCsv: true,
    canEditChannelPreferences: true,
  },
  SENIOR_MANAGEMENT: {
    canViewGovernanceHub: true,
    canManageLegalRegister: true,
    canSignOffLegalCompliance: true,
    canProcessPrivacyRequests: true,
    canViewExecutiveBi: true,
    canInspectEnterpriseAudit: true,
    canExportGovernanceCsv: true,
    canEditChannelPreferences: true,
  },
  MANAGER: {
    canViewGovernanceHub: true,
    canManageLegalRegister: false,
    canSignOffLegalCompliance: false,
    canProcessPrivacyRequests: false,
    canViewExecutiveBi: true,
    canInspectEnterpriseAudit: false,
    canExportGovernanceCsv: true,
    canEditChannelPreferences: false,
  },
  AGENT: {
    canViewGovernanceHub: false,
    canManageLegalRegister: false,
    canSignOffLegalCompliance: false,
    canProcessPrivacyRequests: false,
    canViewExecutiveBi: false,
    canInspectEnterpriseAudit: false,
    canExportGovernanceCsv: false,
    canEditChannelPreferences: false,
  },
  CUSTOMER: {
    canViewGovernanceHub: false,
    canManageLegalRegister: false,
    canSignOffLegalCompliance: false,
    canProcessPrivacyRequests: false,
    canViewExecutiveBi: false,
    canInspectEnterpriseAudit: false,
    canExportGovernanceCsv: false,
    canEditChannelPreferences: false,
  },
};

export function getGovernanceCapabilities(role: UserRole): GovernanceRoleCapability {
  return GOVERNANCE_ROLE_MATRIX[role];
}

export function canActorResolvePrivacyRequest(
  role: UserRole,
  actorName: string,
  subjectName: string
): { allowed: boolean; reason?: string } {
  if (!GOVERNANCE_ROLE_MATRIX[role].canProcessPrivacyRequests) {
    return {
      allowed: false,
      reason: 'Only Chairman and Senior Management may process DPDP data-subject requests.',
    };
  }
  if (actorName.trim().toLowerCase() === subjectName.trim().toLowerCase()) {
    return {
      allowed: false,
      reason: 'Anti-self-approval safeguard: actor cannot resolve their own privacy request.',
    };
  }
  return { allowed: true };
}
