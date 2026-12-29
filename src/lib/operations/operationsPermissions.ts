import { UserRole } from '../../types/aja';

export interface OperationsRoleCapability {
  canAccessOperationsHub: boolean;
  canCreateProject: boolean;
  canTransitionProjectStage: boolean;
  canApproveProjectStage: boolean;
  canManageLandSite: boolean;
  canViewRestrictedOwnershipDocs: boolean;
  canApproveDueDiligence: boolean;
  canManageLayoutsAndPlots: boolean;
  canApproveLayouts: boolean;
  canManageMilestones: boolean;
  canVerifyMilestoneCompletion: boolean;
  canRegisterVendor: boolean;
  canApproveVendor: boolean;
  canSubmitProcurement: boolean;
  canApproveProcurement: boolean;
  canManageQualityInspections: boolean;
  canSignOffQualityAndHandover: boolean;
  canLogMaintenance: boolean;
  canExportOperationsCsv: boolean;
}

export const OPERATIONS_ROLE_MATRIX: Record<UserRole, OperationsRoleCapability> = {
  CHAIRMAN: {
    canAccessOperationsHub: true,
    canCreateProject: true,
    canTransitionProjectStage: true,
    canApproveProjectStage: true,
    canManageLandSite: true,
    canViewRestrictedOwnershipDocs: true,
    canApproveDueDiligence: true,
    canManageLayoutsAndPlots: true,
    canApproveLayouts: true,
    canManageMilestones: true,
    canVerifyMilestoneCompletion: true,
    canRegisterVendor: true,
    canApproveVendor: true,
    canSubmitProcurement: true,
    canApproveProcurement: true,
    canManageQualityInspections: true,
    canSignOffQualityAndHandover: true,
    canLogMaintenance: true,
    canExportOperationsCsv: true,
  },
  SENIOR_MANAGEMENT: {
    canAccessOperationsHub: true,
    canCreateProject: true,
    canTransitionProjectStage: true,
    canApproveProjectStage: true,
    canManageLandSite: true,
    canViewRestrictedOwnershipDocs: true,
    canApproveDueDiligence: true,
    canManageLayoutsAndPlots: true,
    canApproveLayouts: true,
    canManageMilestones: true,
    canVerifyMilestoneCompletion: true,
    canRegisterVendor: true,
    canApproveVendor: true,
    canSubmitProcurement: true,
    canApproveProcurement: true,
    canManageQualityInspections: true,
    canSignOffQualityAndHandover: true,
    canLogMaintenance: true,
    canExportOperationsCsv: true,
  },
  MANAGER: {
    canAccessOperationsHub: true,
    canCreateProject: true,
    canTransitionProjectStage: true,
    canApproveProjectStage: false,
    canManageLandSite: true,
    canViewRestrictedOwnershipDocs: false,
    canApproveDueDiligence: false,
    canManageLayoutsAndPlots: true,
    canApproveLayouts: false,
    canManageMilestones: true,
    canVerifyMilestoneCompletion: false,
    canRegisterVendor: true,
    canApproveVendor: false,
    canSubmitProcurement: true,
    canApproveProcurement: false,
    canManageQualityInspections: true,
    canSignOffQualityAndHandover: false,
    canLogMaintenance: true,
    canExportOperationsCsv: true,
  },
  AGENT: {
    canAccessOperationsHub: true,
    canCreateProject: false,
    canTransitionProjectStage: false,
    canApproveProjectStage: false,
    canManageLandSite: false,
    canViewRestrictedOwnershipDocs: false,
    canApproveDueDiligence: false,
    canManageLayoutsAndPlots: false,
    canApproveLayouts: false,
    canManageMilestones: false,
    canVerifyMilestoneCompletion: false,
    canRegisterVendor: false,
    canApproveVendor: false,
    canSubmitProcurement: false,
    canApproveProcurement: false,
    canManageQualityInspections: false,
    canSignOffQualityAndHandover: false,
    canLogMaintenance: true,
    canExportOperationsCsv: false,
  },
  CUSTOMER: {
    canAccessOperationsHub: false,
    canCreateProject: false,
    canTransitionProjectStage: false,
    canApproveProjectStage: false,
    canManageLandSite: false,
    canViewRestrictedOwnershipDocs: false,
    canApproveDueDiligence: false,
    canManageLayoutsAndPlots: false,
    canApproveLayouts: false,
    canManageMilestones: false,
    canVerifyMilestoneCompletion: false,
    canRegisterVendor: false,
    canApproveVendor: false,
    canSubmitProcurement: false,
    canApproveProcurement: false,
    canManageQualityInspections: false,
    canSignOffQualityAndHandover: false,
    canLogMaintenance: false,
    canExportOperationsCsv: false,
  },
};

export function getOperationsCapabilities(role: UserRole): OperationsRoleCapability {
  return OPERATIONS_ROLE_MATRIX[role];
}

export function checkExecutiveApprovalGuard(params: {
  role: UserRole;
  actorMemberId: string;
  submitterMemberId?: string;
  actionLabel: string;
  allowedFlag: boolean;
}): { allowed: boolean; reason?: string } {
  if (!params.allowedFlag) {
    return {
      allowed: false,
      reason: `Only Chairman and Senior Management are authorized to ${params.actionLabel}.`,
    };
  }
  if (
    params.submitterMemberId &&
    params.submitterMemberId === params.actorMemberId &&
    params.role !== 'CHAIRMAN'
  ) {
    return {
      allowed: false,
      reason: `Anti-self-approval safeguard: cannot self-approve ${params.actionLabel}; escalate to Chairman or another executive.`,
    };
  }
  return { allowed: true };
}
