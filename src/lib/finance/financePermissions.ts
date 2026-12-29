import type { Member, UserRole } from '../../types/aja';
import type {
  CommissionCalculation,
  CommissionLedgerEntry,
  FinancialAuditRecord,
  FinancialPayoutRecord,
  ReconciliationRecord,
  SettlementBatch,
  SettlementRecord,
  TaxDeductionRecord,
  WalletAccountDerived,
} from '../../types/finance';

/**
 * Chapter 8.1 / 8.3 / 8.4 / 8.5 / 8.7 — Role-Based Financial Access Control
 *
 * Security Invariants:
 * - CUSTOMER has ZERO access to internal commission calculations, agent ledgers,
 *   agent wallets, settlements, tax deductions, or payout queues.
 * - AGENT can view ONLY their own ledger, derived wallet, settlements, tax deductions,
 *   and payout requests — never other agents' earnings.
 * - MANAGER can view and review ONLY their downline team's commission ledger entries
 *   and wallets (BFS traversal of `parentMemberId`), and can NEVER approve their own commissions.
 * - SENIOR_MANAGEMENT & CHAIRMAN have executive approval, settlement, tax configuration,
 *   payout confirmation, and reconciliation authority — with strict anti-self-approval.
 */

export interface FinanceCapabilities {
  canAccessFinanceHub: boolean;
  canRunCommissionCalculation: boolean;
  canRecalculateOrAdjust: boolean;
  canViewAllAgentLedgers: boolean;
  canViewTeamLedgers: boolean;
  canViewOwnLedgerOnly: boolean;
  canManagerReviewCommission: boolean;
  canFinalApproveCommission: boolean;
  canCreateSettlement: boolean;
  canApproveSettlementBatch: boolean;
  canManageTaxConfig: boolean;
  canRequestOwnPayout: boolean;
  canApproveOrConfirmPayout: boolean;
  canRecordWalletAdjustment: boolean;
  canRunReconciliation: boolean;
  canViewExecutiveAnalytics: boolean;
  canExportFinancialCsv: boolean;
}

export const FINANCE_ROLE_MATRIX: Record<UserRole, FinanceCapabilities> = {
  CHAIRMAN: {
    canAccessFinanceHub: true,
    canRunCommissionCalculation: true,
    canRecalculateOrAdjust: true,
    canViewAllAgentLedgers: true,
    canViewTeamLedgers: true,
    canViewOwnLedgerOnly: false,
    canManagerReviewCommission: true,
    canFinalApproveCommission: true,
    canCreateSettlement: true,
    canApproveSettlementBatch: true,
    canManageTaxConfig: true,
    canRequestOwnPayout: false, // CC has 0% commission entitlement
    canApproveOrConfirmPayout: true,
    canRecordWalletAdjustment: true,
    canRunReconciliation: true,
    canViewExecutiveAnalytics: true,
    canExportFinancialCsv: true,
  },
  SENIOR_MANAGEMENT: {
    canAccessFinanceHub: true,
    canRunCommissionCalculation: true,
    canRecalculateOrAdjust: true,
    canViewAllAgentLedgers: true,
    canViewTeamLedgers: true,
    canViewOwnLedgerOnly: false,
    canManagerReviewCommission: true,
    canFinalApproveCommission: true,
    canCreateSettlement: true,
    canApproveSettlementBatch: true,
    canManageTaxConfig: true,
    canRequestOwnPayout: true,
    canApproveOrConfirmPayout: true,
    canRecordWalletAdjustment: true,
    canRunReconciliation: true,
    canViewExecutiveAnalytics: true,
    canExportFinancialCsv: true,
  },
  MANAGER: {
    canAccessFinanceHub: true,
    canRunCommissionCalculation: false,
    canRecalculateOrAdjust: false,
    canViewAllAgentLedgers: false,
    canViewTeamLedgers: true,
    canViewOwnLedgerOnly: false,
    canManagerReviewCommission: true,
    canFinalApproveCommission: false,
    canCreateSettlement: false,
    canApproveSettlementBatch: false,
    canManageTaxConfig: false,
    canRequestOwnPayout: true,
    canApproveOrConfirmPayout: false,
    canRecordWalletAdjustment: false,
    canRunReconciliation: false,
    canViewExecutiveAnalytics: false,
    canExportFinancialCsv: true,
  },
  AGENT: {
    canAccessFinanceHub: true,
    canRunCommissionCalculation: false,
    canRecalculateOrAdjust: false,
    canViewAllAgentLedgers: false,
    canViewTeamLedgers: false,
    canViewOwnLedgerOnly: true,
    canManagerReviewCommission: false,
    canFinalApproveCommission: false,
    canCreateSettlement: false,
    canApproveSettlementBatch: false,
    canManageTaxConfig: false,
    canRequestOwnPayout: true,
    canApproveOrConfirmPayout: false,
    canRecordWalletAdjustment: false,
    canRunReconciliation: false,
    canViewExecutiveAnalytics: false,
    canExportFinancialCsv: true,
  },
  CUSTOMER: {
    canAccessFinanceHub: false,
    canRunCommissionCalculation: false,
    canRecalculateOrAdjust: false,
    canViewAllAgentLedgers: false,
    canViewTeamLedgers: false,
    canViewOwnLedgerOnly: false,
    canManagerReviewCommission: false,
    canFinalApproveCommission: false,
    canCreateSettlement: false,
    canApproveSettlementBatch: false,
    canManageTaxConfig: false,
    canRequestOwnPayout: false,
    canApproveOrConfirmPayout: false,
    canRecordWalletAdjustment: false,
    canRunReconciliation: false,
    canViewExecutiveAnalytics: false,
    canExportFinancialCsv: false,
  },
};

export function getFinanceCapabilities(role: UserRole): FinanceCapabilities {
  return FINANCE_ROLE_MATRIX[role];
}

/**
 * BFS downline member ID traversal (matches existing hierarchy / booking / CRM permissions).
 * Includes the manager's own memberId when `includeSelf` is true.
 */
export function getFinanceDownlineMemberIds(
  rootMemberId: string,
  members: Member[],
  includeSelf = true
): Set<string> {
  const result = new Set<string>();
  if (includeSelf && rootMemberId) {
    result.add(rootMemberId);
  }
  const queue: string[] = [rootMemberId];
  const visited = new Set<string>([rootMemberId]);

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const member of members) {
      if (member.parentMemberId === current && !visited.has(member.id)) {
        visited.add(member.id);
        result.add(member.id);
        queue.push(member.id);
      }
    }
  }
  return result;
}

/**
 * Strict anti-self-approval and role-scope authorization for financial actions.
 */
export function checkFinanceApprovalAuth(input: {
  actorId: string;
  actorRole: UserRole;
  targetMemberId: string;
  createdByActorId?: string;
  action: 'MANAGER_REVIEW' | 'FINAL_APPROVE' | 'SETTLEMENT_APPROVE' | 'PAYOUT_APPROVE' | 'WALLET_ADJUST';
  members: Member[];
}): { allowed: boolean; reason?: string } {
  const caps = getFinanceCapabilities(input.actorRole);

  if (!caps.canAccessFinanceHub) {
    return { allowed: false, reason: 'Customers do not have access to internal financial operations.' };
  }

  // Strict anti-self-approval on beneficiary or creator
  if (input.actorId === input.targetMemberId) {
    return {
      allowed: false,
      reason: 'Anti-self-approval control: an actor cannot approve, settle, or adjust their own financial earnings.',
    };
  }

  if (
    input.createdByActorId &&
    input.createdByActorId === input.actorId &&
    input.action !== 'MANAGER_REVIEW' &&
    input.actorRole !== 'CHAIRMAN'
  ) {
    return {
      allowed: false,
      reason: 'Maker-checker control: creator cannot self-approve this financial record.',
    };
  }

  if (input.action === 'MANAGER_REVIEW') {
    if (!caps.canManagerReviewCommission) {
      return { allowed: false, reason: `Role ${input.actorRole} cannot perform manager review.` };
    }
    if (input.actorRole === 'MANAGER') {
      const team = getFinanceDownlineMemberIds(input.actorId, input.members, false);
      if (!team.has(input.targetMemberId)) {
        return {
          allowed: false,
          reason: 'Team-scope control: Manager may only review downline team members.',
        };
      }
    }
    return { allowed: true };
  }

  if (input.action === 'FINAL_APPROVE') {
    return caps.canFinalApproveCommission
      ? { allowed: true }
      : { allowed: false, reason: `Role ${input.actorRole} cannot grant final commission approval.` };
  }

  if (input.action === 'SETTLEMENT_APPROVE') {
    return caps.canApproveSettlementBatch
      ? { allowed: true }
      : { allowed: false, reason: `Role ${input.actorRole} cannot approve settlement batches.` };
  }

  if (input.action === 'PAYOUT_APPROVE') {
    return caps.canApproveOrConfirmPayout
      ? { allowed: true }
      : { allowed: false, reason: `Role ${input.actorRole} cannot approve or confirm payouts.` };
  }

  if (input.action === 'WALLET_ADJUST') {
    return caps.canRecordWalletAdjustment
      ? { allowed: true }
      : { allowed: false, reason: `Role ${input.actorRole} cannot record authorized wallet adjustments.` };
  }

  return { allowed: false, reason: 'Unauthorized financial action.' };
}

export function filterCalculationsForRole(
  calculations: CommissionCalculation[],
  role: UserRole,
  activeMemberId: string,
  members: Member[]
): CommissionCalculation[] {
  const caps = getFinanceCapabilities(role);
  if (!caps.canAccessFinanceHub) return [];
  if (caps.canViewAllAgentLedgers) return calculations;
  if (caps.canViewTeamLedgers) {
    const team = getFinanceDownlineMemberIds(activeMemberId, members, true);
    return calculations.filter((calc) =>
      calc.allocations.some((a) => team.has(a.recipientMemberId))
    );
  }
  return calculations.filter((calc) =>
    calc.allocations.some((a) => a.recipientMemberId === activeMemberId)
  );
}

export function filterLedgerForRole(
  entries: CommissionLedgerEntry[],
  role: UserRole,
  activeMemberId: string,
  members: Member[]
): CommissionLedgerEntry[] {
  const caps = getFinanceCapabilities(role);
  if (!caps.canAccessFinanceHub) return [];
  if (caps.canViewAllAgentLedgers) return entries;
  if (caps.canViewTeamLedgers) {
    const team = getFinanceDownlineMemberIds(activeMemberId, members, true);
    return entries.filter((e) => team.has(e.recipientMemberId));
  }
  return entries.filter((e) => e.recipientMemberId === activeMemberId);
}

export function filterWalletsForRole(
  wallets: WalletAccountDerived[],
  role: UserRole,
  activeMemberId: string,
  members: Member[]
): WalletAccountDerived[] {
  const caps = getFinanceCapabilities(role);
  if (!caps.canAccessFinanceHub) return [];
  if (caps.canViewAllAgentLedgers) return wallets;
  if (caps.canViewTeamLedgers) {
    const team = getFinanceDownlineMemberIds(activeMemberId, members, true);
    return wallets.filter((w) => team.has(w.memberId));
  }
  return wallets.filter((w) => w.memberId === activeMemberId);
}

export function filterSettlementsForRole(
  settlements: SettlementRecord[],
  role: UserRole,
  activeMemberId: string,
  members: Member[]
): SettlementRecord[] {
  const caps = getFinanceCapabilities(role);
  if (!caps.canAccessFinanceHub) return [];
  if (caps.canViewAllAgentLedgers) return settlements;
  if (caps.canViewTeamLedgers) {
    const team = getFinanceDownlineMemberIds(activeMemberId, members, true);
    return settlements.filter((s) => team.has(s.memberId));
  }
  return settlements.filter((s) => s.memberId === activeMemberId);
}

export function filterBatchesForRole(
  batches: SettlementBatch[],
  role: UserRole
): SettlementBatch[] {
  const caps = getFinanceCapabilities(role);
  if (!caps.canViewAllAgentLedgers) return [];
  return batches;
}

export function filterTaxDeductionsForRole(
  records: TaxDeductionRecord[],
  role: UserRole,
  activeMemberId: string,
  members: Member[]
): TaxDeductionRecord[] {
  const caps = getFinanceCapabilities(role);
  if (!caps.canAccessFinanceHub) return [];
  if (caps.canViewAllAgentLedgers) return records;
  if (caps.canViewTeamLedgers) {
    const team = getFinanceDownlineMemberIds(activeMemberId, members, true);
    return records.filter((r) => team.has(r.memberId));
  }
  return records.filter((r) => r.memberId === activeMemberId);
}

export function filterPayoutsForRole(
  payouts: FinancialPayoutRecord[],
  role: UserRole,
  activeMemberId: string,
  members: Member[]
): FinancialPayoutRecord[] {
  const caps = getFinanceCapabilities(role);
  if (!caps.canAccessFinanceHub) return [];
  if (caps.canViewAllAgentLedgers) return payouts;
  if (caps.canViewTeamLedgers) {
    const team = getFinanceDownlineMemberIds(activeMemberId, members, true);
    return payouts.filter((p) => team.has(p.memberId));
  }
  return payouts.filter((p) => p.memberId === activeMemberId);
}

export function filterReconciliationsForRole(
  records: ReconciliationRecord[],
  role: UserRole
): ReconciliationRecord[] {
  const caps = getFinanceCapabilities(role);
  return caps.canRunReconciliation ? records : [];
}

export function filterFinancialAuditsForRole(
  audits: FinancialAuditRecord[],
  role: UserRole,
  activeMemberId: string
): FinancialAuditRecord[] {
  const caps = getFinanceCapabilities(role);
  if (!caps.canAccessFinanceHub) return [];
  if (caps.canViewAllAgentLedgers) return audits;
  return audits.filter((a) => a.actorId === activeMemberId);
}
