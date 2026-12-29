import { Member, UserRole } from '../../types/aja';
import {
  CrmAuditRecord,
  Customer,
  CustomerInteractionRecord,
  EnrichedCrmLead,
  FollowUpRecord,
  SiteVisitRecord,
} from '../../types/crm';

export interface CrmRoleCapabilities {
  globalCrmOverview: boolean;
  teamCrmScope: 'ALL' | 'CONFIGURED_GLOBAL' | 'AUTHORIZED_TEAM' | 'NONE';
  ownAssignedLeads: boolean;
  canAssignLeads: boolean;
  canImportExportCsv: boolean;
  canConfigureSla: boolean;
  followUpScope: 'ALL' | 'TEAM' | 'OWN' | 'NONE';
  siteVisitScope: 'ALL' | 'TEAM' | 'OWN' | 'REQUEST_ONLY';
  analyticsScope: 'GLOBAL' | 'TEAM' | 'OWN_METRICS' | 'NONE';
  customerProfileScope: 'AUTHORIZED_ALL' | 'TEAM' | 'ASSIGNED' | 'OWN_PORTAL_ONLY';
  auditHistoryScope: 'READ_ONLY_ALL' | 'SCOPED_READ_ONLY' | 'NONE';
  canViewInternalNotes: boolean;
}

/**
 * Exact Role-Based CRM Access Matrix aligned with Chapter 1 organizational hierarchy
 * (Chairman -> Senior Management -> Managers -> Agents, plus Customer self-portal).
 */
export const CRM_ROLE_ACCESS_MATRIX: Record<UserRole, CrmRoleCapabilities> = {
  CHAIRMAN: {
    globalCrmOverview: true,
    teamCrmScope: 'ALL',
    ownAssignedLeads: true,
    canAssignLeads: true,
    canImportExportCsv: true,
    canConfigureSla: true,
    followUpScope: 'ALL',
    siteVisitScope: 'ALL',
    analyticsScope: 'GLOBAL',
    customerProfileScope: 'AUTHORIZED_ALL',
    auditHistoryScope: 'READ_ONLY_ALL',
    canViewInternalNotes: true,
  },
  SENIOR_MANAGEMENT: {
    globalCrmOverview: true,
    teamCrmScope: 'CONFIGURED_GLOBAL',
    ownAssignedLeads: true,
    canAssignLeads: true,
    canImportExportCsv: true,
    canConfigureSla: true,
    followUpScope: 'ALL',
    siteVisitScope: 'ALL',
    analyticsScope: 'GLOBAL',
    customerProfileScope: 'AUTHORIZED_ALL',
    auditHistoryScope: 'READ_ONLY_ALL',
    canViewInternalNotes: true,
  },
  MANAGER: {
    globalCrmOverview: false,
    teamCrmScope: 'AUTHORIZED_TEAM',
    ownAssignedLeads: true,
    canAssignLeads: true,
    canImportExportCsv: true,
    canConfigureSla: false,
    followUpScope: 'TEAM',
    siteVisitScope: 'TEAM',
    analyticsScope: 'TEAM',
    customerProfileScope: 'TEAM',
    auditHistoryScope: 'SCOPED_READ_ONLY',
    canViewInternalNotes: true,
  },
  AGENT: {
    globalCrmOverview: false,
    teamCrmScope: 'NONE',
    ownAssignedLeads: true,
    canAssignLeads: false,
    canImportExportCsv: false,
    canConfigureSla: false,
    followUpScope: 'OWN',
    siteVisitScope: 'OWN',
    analyticsScope: 'OWN_METRICS',
    customerProfileScope: 'ASSIGNED',
    auditHistoryScope: 'SCOPED_READ_ONLY',
    canViewInternalNotes: true,
  },
  CUSTOMER: {
    globalCrmOverview: false,
    teamCrmScope: 'NONE',
    ownAssignedLeads: false,
    canAssignLeads: false,
    canImportExportCsv: false,
    canConfigureSla: false,
    followUpScope: 'NONE',
    siteVisitScope: 'REQUEST_ONLY',
    analyticsScope: 'NONE',
    customerProfileScope: 'OWN_PORTAL_ONLY',
    auditHistoryScope: 'NONE',
    canViewInternalNotes: false,
  },
};

export function getCrmCapabilities(role: UserRole): CrmRoleCapabilities {
  return CRM_ROLE_ACCESS_MATRIX[role];
}

/**
 * Returns the memberId itself plus all direct and indirect downline memberIds
 * in the AJA sponsor/reporting hierarchy.
 */
export function getAuthorizedTeamMemberIds(
  actorMemberId: string,
  role: UserRole,
  members: Member[]
): Set<string> {
  if (role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT') {
    return new Set(members.map((m) => m.memberId));
  }
  if (role === 'CUSTOMER') {
    return new Set<string>();
  }
  if (role === 'AGENT') {
    return new Set([actorMemberId]);
  }

  // MANAGER: BFS traversal over parentMemberId / sponsorId tree
  const team = new Set<string>([actorMemberId]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const member of members) {
      if (
        !team.has(member.memberId) &&
        ((member.parentMemberId && team.has(member.parentMemberId)) ||
          (member.sponsorId && team.has(member.sponsorId)))
      ) {
        team.add(member.memberId);
        expanded = true;
      }
    }
  }
  return team;
}

export function canAssignToAgent(
  actorRole: UserRole,
  actorMemberId: string,
  targetAgentId: string,
  members: Member[]
): { allowed: boolean; reason?: string } {
  const caps = getCrmCapabilities(actorRole);
  if (!caps.canAssignLeads) {
    return {
      allowed: false,
      reason: `${actorRole} role is not authorized to assign or reassign leads.`,
    };
  }

  const target = members.find((m) => m.memberId === targetAgentId);
  if (!target) {
    return { allowed: false, reason: `Agent ${targetAgentId} was not found in the directory.` };
  }
  if (target.accountStatus !== 'ACTIVE') {
    return {
      allowed: false,
      reason: `Cannot assign leads to ${target.name} (${target.accountStatus} account).`,
    };
  }
  if (target.role === 'CUSTOMER') {
    return { allowed: false, reason: 'Customers cannot be assigned CRM leads.' };
  }
  if (target.rank === 'CC') {
    return {
      allowed: false,
      reason: 'Chairman Club (CC) governance accounts are excluded from operational lead assignment.',
    };
  }

  if (actorRole === 'MANAGER') {
    const teamIds = getAuthorizedTeamMemberIds(actorMemberId, actorRole, members);
    if (!teamIds.has(targetAgentId)) {
      return {
        allowed: false,
        reason: `Cross-team assignment blocked: ${target.name} is outside your authorized reporting team.`,
      };
    }
  }

  return { allowed: true };
}

export function filterLeadsForRole(
  leads: EnrichedCrmLead[],
  role: UserRole,
  actorMemberId: string,
  members: Member[]
): EnrichedCrmLead[] {
  if (role === 'CUSTOMER') return [];
  if (role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT') return leads;
  const allowedAgents = getAuthorizedTeamMemberIds(actorMemberId, role, members);
  return leads.filter((lead) => {
    if (!lead.assignedAgentId) {
      return role === 'MANAGER';
    }
    return allowedAgents.has(lead.assignedAgentId);
  });
}

export function filterCustomersForRole(
  customers: Customer[],
  role: UserRole,
  actorMemberId: string,
  members: Member[],
  customerSelfId?: string
): Customer[] {
  if (role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT') return customers;
  if (role === 'CUSTOMER') {
    if (!customerSelfId) return [];
    return customers.filter((c) => c.customerId === customerSelfId);
  }
  const allowedAgents = getAuthorizedTeamMemberIds(actorMemberId, role, members);
  return customers.filter((c) => {
    if (!c.assignedAgentId) return role === 'MANAGER';
    return allowedAgents.has(c.assignedAgentId);
  });
}

export function filterFollowUpsForRole(
  followUps: FollowUpRecord[],
  role: UserRole,
  actorMemberId: string,
  members: Member[]
): FollowUpRecord[] {
  if (role === 'CUSTOMER') return [];
  if (role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT') return followUps;
  const allowedAgents = getAuthorizedTeamMemberIds(actorMemberId, role, members);
  return followUps.filter((f) => allowedAgents.has(f.ownerAgentId));
}

export function filterSiteVisitsForRole(
  visits: SiteVisitRecord[],
  role: UserRole,
  actorMemberId: string,
  members: Member[],
  customerSelfId?: string
): SiteVisitRecord[] {
  if (role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT') return visits;
  if (role === 'CUSTOMER') {
    if (!customerSelfId) return [];
    return visits.filter((v) => v.customerId === customerSelfId);
  }
  const allowedAgents = getAuthorizedTeamMemberIds(actorMemberId, role, members);
  return visits.filter((v) => allowedAgents.has(v.assignedAgentId));
}

export function filterInteractionsForRole(
  interactions: CustomerInteractionRecord[],
  role: UserRole,
  visibleCustomerIds: Set<string>
): CustomerInteractionRecord[] {
  if (role === 'CUSTOMER') {
    // Customers see ONLY explicitly customer-visible notes on their own record; internal notes are stripped
    return interactions
      .filter((i) => visibleCustomerIds.has(i.customerId) && i.customerVisibleAuthorized && i.customerVisibleNote)
      .map((i) => ({
        ...i,
        internalNotes: undefined,
      }));
  }
  if (role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT') return interactions;
  return interactions.filter((i) => visibleCustomerIds.has(i.customerId));
}

export function filterAuditLogsForRole(
  audits: CrmAuditRecord[],
  role: UserRole,
  actorMemberId: string,
  members: Member[]
): CrmAuditRecord[] {
  if (role === 'CUSTOMER') return [];
  if (role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT') return audits;
  const teamIds = getAuthorizedTeamMemberIds(actorMemberId, role, members);
  return audits.filter((a) => teamIds.has(a.actorMemberId));
}
