import { Member, UserRole } from '../../types/aja';
import {
  AgentAvailabilityConfig,
  AllocationMode,
  EnrichedCrmLead,
  LeadAssignmentRecord,
} from '../../types/crm';
import { canAssignToAgent, getAuthorizedTeamMemberIds } from './crmPermissions';

export interface AgentWorkloadSummary {
  memberId: string;
  name: string;
  rank: Member['rank'];
  role: UserRole;
  accountStatus: Member['accountStatus'];
  availableForLeads: boolean;
  maxActiveLeads: number;
  activeLeadCount: number;
  convertedLeadCount: number;
  utilizationPercent: number;
  eligibleForNewAssignment: boolean;
  ineligibilityReason?: string;
}

export function computeTeamWorkloads(
  members: Member[],
  leads: EnrichedCrmLead[],
  availabilityMap: Record<string, AgentAvailabilityConfig>,
  actorRole: UserRole,
  actorMemberId: string
): AgentWorkloadSummary[] {
  const allowedIds = getAuthorizedTeamMemberIds(actorMemberId, actorRole, members);

  return members
    .filter((m) => m.role !== 'CUSTOMER' && m.rank !== 'CC' && allowedIds.has(m.memberId))
    .map((m) => {
      const cfg = availabilityMap[m.memberId] ?? {
        memberId: m.memberId,
        availableForLeads: m.accountStatus === 'ACTIVE',
        maxActiveLeads: 15,
      };
      const agentLeads = leads.filter((l) => l.assignedAgentId === m.memberId);
      const activeLeadCount = agentLeads.filter(
        (l) => l.meta.crmStage !== 'CONVERTED' && l.meta.crmStage !== 'LOST'
      ).length;
      const convertedLeadCount = agentLeads.filter((l) => l.meta.crmStage === 'CONVERTED').length;

      let eligible = true;
      let reason: string | undefined;
      if (m.accountStatus !== 'ACTIVE') {
        eligible = false;
        reason = `Account is ${m.accountStatus}`;
      } else if (!cfg.availableForLeads) {
        eligible = false;
        reason = 'Marked unavailable for new leads';
      } else if (activeLeadCount >= cfg.maxActiveLeads) {
        eligible = false;
        reason = `Reached max capacity (${cfg.maxActiveLeads} active leads)`;
      }

      return {
        memberId: m.memberId,
        name: m.name,
        rank: m.rank,
        role: m.role,
        accountStatus: m.accountStatus,
        availableForLeads: cfg.availableForLeads,
        maxActiveLeads: cfg.maxActiveLeads,
        activeLeadCount,
        convertedLeadCount,
        utilizationPercent: cfg.maxActiveLeads > 0 ? Math.min(100, Math.round((activeLeadCount / cfg.maxActiveLeads) * 100)) : 0,
        eligibleForNewAssignment: eligible,
        ineligibilityReason: reason,
      };
    });
}

export function selectWorkloadBalancedAgent(
  workloads: AgentWorkloadSummary[]
): AgentWorkloadSummary | null {
  const eligible = workloads.filter((w) => w.eligibleForNewAssignment);
  if (eligible.length === 0) return null;
  return [...eligible].sort((a, b) => {
    if (a.activeLeadCount !== b.activeLeadCount) return a.activeLeadCount - b.activeLeadCount;
    return a.memberId.localeCompare(b.memberId);
  })[0];
}

export function selectRoundRobinAgent(
  workloads: AgentWorkloadSummary[],
  availabilityMap: Record<string, AgentAvailabilityConfig>
): AgentWorkloadSummary | null {
  const eligible = workloads.filter((w) => w.eligibleForNewAssignment);
  if (eligible.length === 0) return null;
  return [...eligible].sort((a, b) => {
    const aTime = availabilityMap[a.memberId]?.lastAssignedAt ?? '';
    const bTime = availabilityMap[b.memberId]?.lastAssignedAt ?? '';
    if (aTime !== bTime) return aTime.localeCompare(bTime);
    return a.memberId.localeCompare(b.memberId);
  })[0];
}

export interface LeadAssignmentExecutionResult {
  ok: boolean;
  error?: string;
  record?: LeadAssignmentRecord;
}

export function executeLeadAssignment(params: {
  lead: EnrichedCrmLead;
  targetAgentId: string;
  actorRole: UserRole;
  actorMemberId: string;
  actorName: string;
  members: Member[];
  availabilityMap: Record<string, AgentAvailabilityConfig>;
  leads: EnrichedCrmLead[];
  mode: AllocationMode;
  reason: string;
  notes?: string;
  existingHistoryCount: number;
}): LeadAssignmentExecutionResult {
  const {
    lead,
    targetAgentId,
    actorRole,
    actorMemberId,
    actorName,
    members,
    availabilityMap,
    leads,
    mode,
    reason,
    notes,
    existingHistoryCount,
  } = params;

  const perm = canAssignToAgent(actorRole, actorMemberId, targetAgentId, members);
  if (!perm.allowed) {
    return { ok: false, error: perm.reason };
  }

  const previousAgentId = lead.assignedAgentId || null;
  if (previousAgentId && previousAgentId === targetAgentId) {
    return { ok: false, error: 'Lead is already exclusively owned by this agent.' };
  }

  // Reassignment requires explicit reason
  if (previousAgentId && (!reason || reason.trim().length < 4)) {
    return {
      ok: false,
      error: 'Reassigning an active lead requires a documented reassignment reason (at least 4 characters).',
    };
  }

  const cfg = availabilityMap[targetAgentId];
  if (cfg && !cfg.availableForLeads) {
    return { ok: false, error: 'Target agent is currently marked unavailable for new lead assignments.' };
  }

  const activeCount = leads.filter(
    (l) => l.assignedAgentId === targetAgentId && l.meta.crmStage !== 'CONVERTED' && l.meta.crmStage !== 'LOST'
  ).length;
  if (cfg && activeCount >= cfg.maxActiveLeads) {
    return {
      ok: false,
      error: `Target agent has reached their configured active lead cap (${cfg.maxActiveLeads}).`,
    };
  }

  // Cross-stage late pipeline reassignment by non-Chairman requires approval flag
  const isLateStage = ['NEGOTIATION', 'BOOKING_IN_PROGRESS'].includes(lead.meta.crmStage);
  const requiresApproval = Boolean(previousAgentId && isLateStage && actorRole === 'MANAGER');

  const timestamp = new Date().toISOString();
  const record: LeadAssignmentRecord = {
    id: `asgn-${Date.now()}-${existingHistoryCount + 1}`,
    assignmentId: `ASGN-${String(1001 + existingHistoryCount).padStart(4, '0')}`,
    leadId: lead.leadId,
    customerId: lead.meta.customerId,
    previousAgentId,
    newAgentId: targetAgentId,
    assignedByMemberId: actorMemberId,
    assignedByName: actorName,
    assignedByRole: actorRole,
    allocationMode: mode,
    reason: reason.trim() || (previousAgentId ? 'Workload rebalance' : 'Initial assignment'),
    notes: (notes ?? '').trim().slice(0, 300),
    requiresApproval,
    approvalStatus: requiresApproval ? 'PENDING_APPROVAL' : 'AUTO_APPROVED',
    timestamp,
    commissionAwarded: false,
  };

  return { ok: true, record };
}
