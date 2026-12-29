import { Member, UserRole } from '../../types/aja';
import { getAllDescendants } from './hierarchyGraphService';

export interface HierarchyRoleCapability {
  canViewAgentNetwork: boolean;
  scope: 'ALL' | 'TEAM' | 'SELF' | 'NONE';
  canOnboardMember: boolean;
  canReviewKyc: boolean;
  canToggleAccountStatus: boolean;
  canRequestSponsorTransfer: boolean;
  canApproveSponsorTransfer: boolean;
  canRequestPromotion: boolean;
  canApprovePromotion: boolean;
  canManageTargets: boolean;
  canApproveRewards: boolean;
  canRunComplianceAudit: boolean;
  canExportDirectoryCsv: boolean;
}

export const HIERARCHY_ROLE_MATRIX: Record<UserRole, HierarchyRoleCapability> = {
  CHAIRMAN: {
    canViewAgentNetwork: true,
    scope: 'ALL',
    canOnboardMember: true,
    canReviewKyc: true,
    canToggleAccountStatus: true,
    canRequestSponsorTransfer: true,
    canApproveSponsorTransfer: true,
    canRequestPromotion: true,
    canApprovePromotion: true,
    canManageTargets: true,
    canApproveRewards: true,
    canRunComplianceAudit: true,
    canExportDirectoryCsv: true,
  },
  SENIOR_MANAGEMENT: {
    canViewAgentNetwork: true,
    scope: 'ALL',
    canOnboardMember: true,
    canReviewKyc: true,
    canToggleAccountStatus: true,
    canRequestSponsorTransfer: true,
    canApproveSponsorTransfer: true,
    canRequestPromotion: true,
    canApprovePromotion: true,
    canManageTargets: true,
    canApproveRewards: true,
    canRunComplianceAudit: true,
    canExportDirectoryCsv: true,
  },
  MANAGER: {
    canViewAgentNetwork: true,
    scope: 'TEAM',
    canOnboardMember: true,
    canReviewKyc: false,
    canToggleAccountStatus: false,
    canRequestSponsorTransfer: true,
    canApproveSponsorTransfer: false,
    canRequestPromotion: true,
    canApprovePromotion: false,
    canManageTargets: true,
    canApproveRewards: false,
    canRunComplianceAudit: false,
    canExportDirectoryCsv: true,
  },
  AGENT: {
    canViewAgentNetwork: true,
    scope: 'SELF',
    canOnboardMember: false,
    canReviewKyc: false,
    canToggleAccountStatus: false,
    canRequestSponsorTransfer: false,
    canApproveSponsorTransfer: false,
    canRequestPromotion: true,
    canApprovePromotion: false,
    canManageTargets: false,
    canApproveRewards: false,
    canRunComplianceAudit: false,
    canExportDirectoryCsv: false,
  },
  CUSTOMER: {
    canViewAgentNetwork: false,
    scope: 'NONE',
    canOnboardMember: false,
    canReviewKyc: false,
    canToggleAccountStatus: false,
    canRequestSponsorTransfer: false,
    canApproveSponsorTransfer: false,
    canRequestPromotion: false,
    canApprovePromotion: false,
    canManageTargets: false,
    canApproveRewards: false,
    canRunComplianceAudit: false,
    canExportDirectoryCsv: false,
  },
};

export function getHierarchyCapabilities(role: UserRole): HierarchyRoleCapability {
  return HIERARCHY_ROLE_MATRIX[role];
}

/**
 * Returns the set of memberIds visible to the active role.
 * - CHAIRMAN / SENIOR_MANAGEMENT: all members
 * - MANAGER: self + all direct/indirect descendants (BFS)
 * - AGENT: self + direct downlines only (read-only personal & direct team view)
 * - CUSTOMER: empty set (strict zero-access isolation)
 */
export function getVisibleMemberIdsForRole(
  role: UserRole,
  activeMemberId: string,
  members: Member[]
): Set<string> {
  const cap = HIERARCHY_ROLE_MATRIX[role];
  if (!cap.canViewAgentNetwork || cap.scope === 'NONE') {
    return new Set<string>();
  }
  if (cap.scope === 'ALL') {
    return new Set(members.map((m) => m.memberId));
  }
  if (cap.scope === 'TEAM') {
    const visible = new Set<string>([activeMemberId]);
    const descendants = getAllDescendants(members, activeMemberId);
    descendants.forEach((d) => visible.add(d.memberId));
    return visible;
  }
  // AGENT: own profile + direct downline members
  const visible = new Set<string>([activeMemberId]);
  members.forEach((m) => {
    if (m.parentMemberId === activeMemberId) {
      visible.add(m.memberId);
    }
  });
  return visible;
}

export function filterMembersForRole(
  role: UserRole,
  activeMemberId: string,
  members: Member[]
): Member[] {
  const ids = getVisibleMemberIdsForRole(role, activeMemberId, members);
  return members.filter((m) => ids.has(m.memberId));
}

export function canActorReviewKyc(
  role: UserRole,
  actorMemberId: string,
  targetMemberId: string
): { allowed: boolean; reason?: string } {
  if (!HIERARCHY_ROLE_MATRIX[role].canReviewKyc) {
    return {
      allowed: false,
      reason: 'Only Chairman and Senior Management may approve or reject member KYC.',
    };
  }
  if (actorMemberId === targetMemberId) {
    return {
      allowed: false,
      reason: 'Anti-self-approval rule: a member cannot verify or reject their own KYC.',
    };
  }
  return { allowed: true };
}

export function canActorApprovePromotion(
  role: UserRole,
  actorMemberId: string,
  targetMemberId: string
): { allowed: boolean; reason?: string } {
  if (!HIERARCHY_ROLE_MATRIX[role].canApprovePromotion) {
    return {
      allowed: false,
      reason: 'Only Chairman and Senior Management may approve cadre promotions.',
    };
  }
  if (actorMemberId === targetMemberId) {
    return {
      allowed: false,
      reason: 'Anti-self-approval rule: a member cannot approve their own promotion.',
    };
  }
  return { allowed: true };
}

export function canActorApproveSponsorTransfer(
  role: UserRole,
  actorMemberId: string,
  targetMemberId: string,
  requestedByMemberId?: string
): { allowed: boolean; reason?: string } {
  if (!HIERARCHY_ROLE_MATRIX[role].canApproveSponsorTransfer) {
    return {
      allowed: false,
      reason: 'Only Chairman and Senior Management may approve sponsor transfers.',
    };
  }
  if (actorMemberId === targetMemberId) {
    return {
      allowed: false,
      reason: 'Anti-self-approval rule: a member cannot approve a sponsor transfer for themselves.',
    };
  }
  if (requestedByMemberId && requestedByMemberId === actorMemberId && role !== 'CHAIRMAN') {
    return {
      allowed: false,
      reason: 'Maker-checker safeguard: transfer requester cannot self-approve unless escalated to Chairman.',
    };
  }
  return { allowed: true };
}

export function canActorApproveReward(
  role: UserRole,
  actorMemberId: string,
  recipientMemberId: string
): { allowed: boolean; reason?: string } {
  if (!HIERARCHY_ROLE_MATRIX[role].canApproveRewards) {
    return {
      allowed: false,
      reason: 'Only Chairman and Senior Management may approve or award incentives.',
    };
  }
  if (actorMemberId === recipientMemberId) {
    return {
      allowed: false,
      reason: 'Anti-self-approval rule: a member cannot approve or award their own incentive.',
    };
  }
  return { allowed: true };
}
