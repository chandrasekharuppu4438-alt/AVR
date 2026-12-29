import type { Member, UserRole } from '../../types/aja';
import type {
  CommissionLedgerEntry,
  CommissionLedgerStatus,
  FinanceActionResult,
  FinancialApprovalRecord,
  SettlementBatch,
  SettlementRecord,
  TaxDeductionRecord,
  TaxRuleConfig,
} from '../../types/finance';
import { checkFinanceApprovalAuth, getFinanceCapabilities } from './financePermissions';
import { createTaxDeductionRecord } from './taxManagementService';

/**
 * Chapter 8.5 — Commission Approval and Settlement Workflow Service
 *
 * State Machine:
 *   PENDING -> MANAGER_REVIEWED | APPROVED | RETURNED_FOR_CORRECTION | REJECTED
 *   RETURNED_FOR_CORRECTION -> PENDING | MANAGER_REVIEWED
 *   MANAGER_REVIEWED -> APPROVED | RETURNED_FOR_CORRECTION | REJECTED
 *   APPROVED -> SETTLEMENT_ELIGIBLE | REVERSED
 *   SETTLEMENT_ELIGIBLE -> SETTLED | REVERSED
 *   SETTLED -> REVERSED (only via explicit reversal entry)
 *
 * Governance Controls:
 * - Strict anti-self-approval (`actorId !== entry.recipientMemberId`)
 * - Manager review restricted to downline team members
 * - Final approval & settlement creation restricted to SENIOR_MANAGEMENT / CHAIRMAN
 * - Settlement creation NEVER marks bank disbursement as completed (`CONFIRMED_PAID`
 *   only transitions after real UTR bank payout confirmation in Chapter 8.7)
 */

const ALLOWED_LEDGER_TRANSITIONS: Record<CommissionLedgerStatus, CommissionLedgerStatus[]> = {
  PENDING: ['MANAGER_REVIEWED', 'APPROVED', 'RETURNED_FOR_CORRECTION', 'REJECTED'],
  RETURNED_FOR_CORRECTION: ['PENDING', 'MANAGER_REVIEWED', 'APPROVED', 'REJECTED'],
  MANAGER_REVIEWED: ['APPROVED', 'RETURNED_FOR_CORRECTION', 'REJECTED'],
  APPROVED: ['SETTLEMENT_ELIGIBLE', 'REVERSED'],
  SETTLEMENT_ELIGIBLE: ['SETTLED', 'REVERSED'],
  SETTLED: ['REVERSED'],
  REJECTED: [],
  REVERSED: [],
};

export function reviewOrTransitionCommissionLedgerEntry(input: {
  workspaceId: string;
  entry: CommissionLedgerEntry;
  targetStatus: Exclude<CommissionLedgerStatus, 'PENDING' | 'SETTLED'>;
  notes: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  members: Member[];
  existingApprovalCount: number;
}): FinanceActionResult<{
  updatedEntry: CommissionLedgerEntry;
  approvalRecord: FinancialApprovalRecord;
}> {
  const { entry, targetStatus } = input;

  if (!ALLOWED_LEDGER_TRANSITIONS[entry.status].includes(targetStatus)) {
    return {
      ok: false,
      error: `Invalid commission ledger transition: '${entry.status}' -> '${targetStatus}'.`,
    };
  }

  if (
    (targetStatus === 'REJECTED' || targetStatus === 'RETURNED_FOR_CORRECTION' || targetStatus === 'REVERSED') &&
    !input.notes.trim()
  ) {
    return { ok: false, error: `A reason/note is required when marking a commission as ${targetStatus}.` };
  }

  const requiredAction =
    targetStatus === 'MANAGER_REVIEWED' || targetStatus === 'RETURNED_FOR_CORRECTION'
      ? 'MANAGER_REVIEW'
      : 'FINAL_APPROVE';

  const auth = checkFinanceApprovalAuth({
    actorId: input.actorId,
    actorRole: input.actorRole,
    targetMemberId: entry.recipientMemberId,
    action: requiredAction,
    members: input.members,
  });

  if (!auth.allowed) {
    return { ok: false, error: auth.reason };
  }

  const now = new Date().toISOString();
  const updatedEntry: CommissionLedgerEntry = {
    ...entry,
    status: targetStatus,
    statusHistory: [
      ...entry.statusHistory,
      {
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        fromStatus: entry.status,
        toStatus: targetStatus,
        actorId: input.actorId,
        actorName: input.actorName,
        actorRole: input.actorRole,
        timestamp: now,
        reason: input.notes.trim() || `Transitioned to ${targetStatus}`,
      },
    ],
    updatedAt: now,
  };

  const seq = input.existingApprovalCount + 1;
  const approvalRecord: FinancialApprovalRecord = {
    id: `fapr_${Date.now()}_${seq}`,
    approvalRef: `FAPR-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`,
    workspaceId: input.workspaceId,
    entityType: 'COMMISSION_LEDGER',
    entityId: entry.id,
    decision: targetStatus,
    previousStatus: entry.status,
    nextStatus: targetStatus,
    actorId: input.actorId,
    actorName: input.actorName,
    actorRole: input.actorRole,
    notes: input.notes.trim() || `Commission ${entry.ledgerRef} marked ${targetStatus}`,
    timestamp: now,
  };

  return { ok: true, data: { updatedEntry, approvalRecord } };
}

/**
 * Creates a governed SettlementRecord (and linked TaxDeductionRecord) for a single member's
 * APPROVED / SETTLEMENT_ELIGIBLE ledger entries.
 * Never marks bank payout as completed.
 */
export function createMemberSettlement(input: {
  workspaceId: string;
  member: Member;
  ledgerEntries: CommissionLedgerEntry[];
  taxConfig: TaxRuleConfig;
  priorFyGrossPaidPaise?: number;
  existingSettlementCount: number;
  existingTaxRecordCount: number;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  members: Member[];
  batchId?: string;
  notes?: string;
}): FinanceActionResult<{
  settlement: SettlementRecord;
  taxDeduction: TaxDeductionRecord;
  updatedLedgerEntryIds: string[];
}> {
  const caps = getFinanceCapabilities(input.actorRole);
  if (!caps.canCreateSettlement) {
    return { ok: false, error: `Role ${input.actorRole} cannot create commission settlements.` };
  }

  if (input.member.rank === 'CC') {
    return { ok: false, error: 'Chairman Club (CC) has 0% commission entitlement and cannot be settled.' };
  }

  const auth = checkFinanceApprovalAuth({
    actorId: input.actorId,
    actorRole: input.actorRole,
    targetMemberId: input.member.id,
    action: 'SETTLEMENT_APPROVE',
    members: input.members,
  });
  if (!auth.allowed) {
    return { ok: false, error: auth.reason };
  }

  const eligibleEntries = input.ledgerEntries.filter(
    (e) =>
      e.recipientMemberId === input.member.id &&
      (e.status === 'APPROVED' || e.status === 'SETTLEMENT_ELIGIBLE') &&
      !e.settlementId &&
      e.amountPaise > 0
  );

  if (eligibleEntries.length === 0) {
    return {
      ok: false,
      error: `No approved, unsettled commission ledger entries found for ${input.member.name}.`,
    };
  }

  const grossAmountPaise = eligibleEntries.reduce((sum, e) => sum + e.amountPaise, 0);
  if (grossAmountPaise <= 0) {
    return { ok: false, error: 'Settlement gross amount must be strictly positive.' };
  }

  const now = new Date().toISOString();
  const seq = input.existingSettlementCount + 1;
  const settlementId = `stl_${Date.now()}_${seq}`;

  const taxDeduction = createTaxDeductionRecord({
    workspaceId: input.workspaceId,
    settlementId,
    memberId: input.member.id,
    memberName: input.member.name,
    grossCommissionPaise: grossAmountPaise,
    taxConfig: input.taxConfig,
    priorFyGrossPaidPaise: input.priorFyGrossPaidPaise,
    existingRecordCount: input.existingTaxRecordCount,
    panProvidedStatus: input.member.kycStatus === 'VERIFIED' ? 'MASKED_VERIFIED' : 'NOT_PROVIDED',
  });

  const settlement: SettlementRecord = {
    id: settlementId,
    settlementRef: `STL-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`,
    workspaceId: input.workspaceId,
    batchId: input.batchId,
    memberId: input.member.id,
    memberName: input.member.name,
    rank: input.member.rank,
    ledgerEntryIds: eligibleEntries.map((e) => e.id),
    grossAmountPaise,
    tdsAmountPaise: taxDeduction.tdsAmountPaise,
    gstAmountPaise: taxDeduction.totalGstPaise,
    netPayablePaise: taxDeduction.netPayablePaise,
    taxRuleVersion: taxDeduction.taxRuleVersion,
    taxIsEstimate: taxDeduction.isEstimate,
    status: 'APPROVED_FOR_PAYOUT', // Never CONFIRMED_PAID until real UTR bank confirmation
    createdByActorId: input.actorId,
    createdByActorName: input.actorName,
    createdByRole: input.actorRole,
    approvedByActorId: input.actorId,
    approvedByActorName: input.actorName,
    approvedAt: now,
    notes: input.notes?.trim() || `Settlement batching ${eligibleEntries.length} approved ledger entries.`,
    createdAt: now,
    updatedAt: now,
  };

  return {
    ok: true,
    data: {
      settlement,
      taxDeduction,
      updatedLedgerEntryIds: eligibleEntries.map((e) => e.id),
    },
  };
}

/**
 * Creates a governed SettlementBatch grouping all eligible members (excluding actor's own earnings).
 */
export function createSettlementBatch(input: {
  workspaceId: string;
  title: string;
  periodLabel: string;
  members: Member[];
  ledgerEntries: CommissionLedgerEntry[];
  taxConfig: TaxRuleConfig;
  existingSettlementCount: number;
  existingBatchCount: number;
  existingTaxRecordCount: number;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  notes?: string;
}): FinanceActionResult<{
  batch: SettlementBatch;
  settlements: SettlementRecord[];
  taxDeductions: TaxDeductionRecord[];
  settledLedgerEntryIds: string[];
  skippedSelfCount: number;
}> {
  const caps = getFinanceCapabilities(input.actorRole);
  if (!caps.canApproveSettlementBatch) {
    return { ok: false, error: `Role ${input.actorRole} cannot create settlement batches.` };
  }

  const batchSeq = input.existingBatchCount + 1;
  const batchId = `sbat_${Date.now()}_${batchSeq}`;
  const settlements: SettlementRecord[] = [];
  const taxDeductions: TaxDeductionRecord[] = [];
  const settledLedgerEntryIds: string[] = [];
  let skippedSelfCount = 0;

  let stlCounter = input.existingSettlementCount;
  let taxCounter = input.existingTaxRecordCount;

  for (const member of input.members) {
    if (member.rank === 'CC') continue;
    const hasEligible = input.ledgerEntries.some(
      (e) =>
        e.recipientMemberId === member.id &&
        (e.status === 'APPROVED' || e.status === 'SETTLEMENT_ELIGIBLE') &&
        !e.settlementId &&
        e.amountPaise > 0
    );
    if (!hasEligible) continue;

    if (member.id === input.actorId) {
      skippedSelfCount += 1;
      continue; // Anti-self-approval: exclude actor's own entries from self-created batch
    }

    const res = createMemberSettlement({
      workspaceId: input.workspaceId,
      member,
      ledgerEntries: input.ledgerEntries,
      taxConfig: input.taxConfig,
      existingSettlementCount: stlCounter,
      existingTaxRecordCount: taxCounter,
      actorId: input.actorId,
      actorName: input.actorName,
      actorRole: input.actorRole,
      members: input.members,
      batchId,
      notes: input.notes,
    });

    if (res.ok && res.data) {
      stlCounter += 1;
      taxCounter += 1;
      settlements.push(res.data.settlement);
      taxDeductions.push(res.data.taxDeduction);
      settledLedgerEntryIds.push(...res.data.updatedLedgerEntryIds);
    }
  }

  if (settlements.length === 0) {
    return {
      ok: false,
      error:
        skippedSelfCount > 0
          ? 'No eligible third-party member settlements found (your own commissions were excluded by anti-self-approval controls).'
          : 'No approved, unsettled commission entries available to batch.',
    };
  }

  const now = new Date().toISOString();
  const batch: SettlementBatch = {
    id: batchId,
    batchRef: `BATCH-${new Date().getFullYear()}-${String(batchSeq).padStart(3, '0')}`,
    workspaceId: input.workspaceId,
    title: input.title.trim() || `Commission Settlement Batch ${batchSeq}`,
    periodLabel: input.periodLabel.trim() || now.slice(0, 7),
    settlementIds: settlements.map((s) => s.id),
    memberCount: settlements.length,
    totalGrossPaise: settlements.reduce((sum, s) => sum + s.grossAmountPaise, 0),
    totalTdsPaise: settlements.reduce((sum, s) => sum + s.tdsAmountPaise, 0),
    totalGstPaise: settlements.reduce((sum, s) => sum + s.gstAmountPaise, 0),
    totalNetPayablePaise: settlements.reduce((sum, s) => sum + s.netPayablePaise, 0),
    status: 'APPROVED_FOR_PAYOUT',
    createdByActorId: input.actorId,
    createdByActorName: input.actorName,
    createdByRole: input.actorRole,
    approvedByActorId: input.actorId,
    approvedByActorName: input.actorName,
    approvedAt: now,
    notes: input.notes?.trim(),
    createdAt: now,
    updatedAt: now,
  };

  return {
    ok: true,
    data: {
      batch,
      settlements,
      taxDeductions,
      settledLedgerEntryIds,
      skippedSelfCount,
    },
  };
}
