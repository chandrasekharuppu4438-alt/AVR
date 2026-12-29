import type { Member, UserRole } from '../../types/aja';
import type {
  CommissionLedgerEntry,
  FinanceActionResult,
  FinancialPayoutRecord,
  FinancialWalletTxn,
  PaiseAmount,
  WalletAccountDerived,
  WalletStatementSummary,
} from '../../types/finance';
import { checkFinanceApprovalAuth } from './financePermissions';
import { assertSafeIntegerPaise } from './moneyMath';

/**
 * Chapter 8.4 — Wallet and Balance Management Service
 *
 * CRITICAL ARCHITECTURAL RULE:
 * Wallet balances are NEVER trusted from mutable client balance fields (`member.walletAvailable`).
 * Every balance category is deterministically DERIVED from immutable source records:
 *   1. `CommissionLedgerEntry` (pending, approved, settlement-eligible, settled, reversed, adjusted)
 *   2. `FinancialWalletTxn` (authorized adjustments, reserve debits, payout debits, restores)
 *   3. `FinancialPayoutRecord` (active reserved payouts vs confirmed PAID payouts)
 *
 * Safeguards enforced:
 * - No self-crediting (actorId !== targetMemberId)
 * - No Chairman Club (CC) wallet commission credits
 * - No negative available balance unless explicitly authorized adjustment
 * - Duplicate transaction idempotency guard
 * - Mandatory source reference ID on every wallet transaction
 */

export function deriveWalletAccount(input: {
  member: Member;
  ledgerEntries: CommissionLedgerEntry[];
  walletTransactions: FinancialWalletTxn[];
  payouts: FinancialPayoutRecord[];
}): WalletAccountDerived {
  const { member } = input;
  const memberEntries = input.ledgerEntries.filter((e) => e.recipientMemberId === member.id);
  const memberTxns = input.walletTransactions.filter((t) => t.memberId === member.id);
  const memberPayouts = input.payouts.filter((p) => p.memberId === member.id);

  let pendingPaise: PaiseAmount = 0;
  let approvedPaise: PaiseAmount = 0;
  let settlementEligibleLedgerPaise: PaiseAmount = 0;
  let settledLedgerPaise: PaiseAmount = 0;
  let reversedPaise: PaiseAmount = 0;
  let ledgerAdjustedNetPaise: PaiseAmount = 0;

  for (const e of memberEntries) {
    if (e.entryType === 'REVERSAL' || e.status === 'REVERSED') {
      reversedPaise += Math.abs(e.amountPaise);
      continue;
    }
    if (e.status === 'REJECTED') {
      continue;
    }
    if (e.entryType === 'RECALCULATION_ADJUSTMENT') {
      ledgerAdjustedNetPaise += e.amountPaise;
    }
    switch (e.status) {
      case 'PENDING':
      case 'MANAGER_REVIEWED':
      case 'RETURNED_FOR_CORRECTION':
        pendingPaise += e.amountPaise;
        break;
      case 'APPROVED':
        approvedPaise += e.amountPaise;
        break;
      case 'SETTLEMENT_ELIGIBLE':
        settlementEligibleLedgerPaise += e.amountPaise;
        break;
      case 'SETTLED':
        settledLedgerPaise += e.amountPaise;
        break;
    }
  }

  // Authorized wallet adjustments (explicitly governed credit/debit entries)
  let walletAdjustmentNetPaise: PaiseAmount = 0;
  for (const t of memberTxns) {
    if (t.type === 'AUTHORIZED_ADJUSTMENT_CREDIT') {
      walletAdjustmentNetPaise += Math.abs(t.amountPaise);
    } else if (t.type === 'AUTHORIZED_ADJUSTMENT_DEBIT') {
      walletAdjustmentNetPaise -= Math.abs(t.amountPaise);
    }
  }

  // Payout reservations and confirmed bank disbursements
  let reservedForPayoutPaise: PaiseAmount = 0;
  let paidPayoutGrossPaise: PaiseAmount = 0;
  for (const p of memberPayouts) {
    if (p.status === 'REQUESTED' || p.status === 'APPROVED' || p.status === 'DISBURSEMENT_PENDING') {
      reservedForPayoutPaise += p.grossAmountPaise;
    } else if (p.status === 'PAID') {
      paidPayoutGrossPaise += p.grossAmountPaise;
    }
  }

  // Available for settlement / payout = approved + settlement-eligible + net wallet adjustments - reserved - paid
  const rawAvailable =
    approvedPaise +
    settlementEligibleLedgerPaise +
    walletAdjustmentNetPaise -
    reservedForPayoutPaise -
    Math.max(0, paidPayoutGrossPaise - settledLedgerPaise);

  const availableForSettlementPaise = Math.max(0, rawAvailable);
  const paidSettledPaise = Math.max(settledLedgerPaise, paidPayoutGrossPaise);
  const adjustedNetPaise = ledgerAdjustedNetPaise + walletAdjustmentNetPaise;
  const totalLifetimeNetPaise =
    pendingPaise + availableForSettlementPaise + reservedForPayoutPaise + paidSettledPaise;

  const timestamps: string[] = [
    ...memberEntries.map((e) => e.updatedAt),
    ...memberTxns.map((t) => t.createdAt),
    ...memberPayouts.map((p) => p.updatedAt),
  ].filter(Boolean);
  timestamps.sort();

  return {
    memberId: member.id,
    memberName: member.name,
    rank: member.rank,
    bankMasked: member.bankMasked,
    kycStatus: member.kycStatus,
    pendingPaise,
    approvedPaise,
    availableForSettlementPaise,
    reservedForPayoutPaise,
    paidSettledPaise,
    reversedPaise,
    adjustedNetPaise,
    totalLifetimeNetPaise,
    isCommissionEligible: member.rank !== 'CC',
    reconciledAgainstLedger: rawAvailable >= 0,
    lastActivityAt: timestamps.length > 0 ? timestamps[timestamps.length - 1] : null,
  };
}

export function deriveAllWalletAccounts(input: {
  members: Member[];
  ledgerEntries: CommissionLedgerEntry[];
  walletTransactions: FinancialWalletTxn[];
  payouts: FinancialPayoutRecord[];
}): WalletAccountDerived[] {
  return input.members.map((member) =>
    deriveWalletAccount({
      member,
      ledgerEntries: input.ledgerEntries,
      walletTransactions: input.walletTransactions,
      payouts: input.payouts,
    })
  );
}

/**
 * Records an immutable, idempotent wallet transaction entry with strict source reference check.
 */
export function createWalletTransactionEntry(input: {
  workspaceId: string;
  memberId: string;
  memberName: string;
  type: FinancialWalletTxn['type'];
  amountPaise: PaiseAmount;
  sourceType: FinancialWalletTxn['sourceType'];
  sourceRefId: string;
  idempotencyKey: string;
  description: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  existingTransactions: FinancialWalletTxn[];
}): FinanceActionResult<FinancialWalletTxn> {
  assertSafeIntegerPaise(input.amountPaise, 'walletTransaction.amountPaise');

  if (!input.sourceRefId.trim()) {
    return { ok: false, error: 'Every wallet transaction requires a mandatory source reference ID.' };
  }
  if (!input.idempotencyKey.trim()) {
    return { ok: false, error: 'Idempotency key is mandatory for wallet transactions.' };
  }
  if (input.existingTransactions.some((t) => t.idempotencyKey === input.idempotencyKey)) {
    return {
      ok: false,
      error: `Duplicate wallet transaction blocked (idempotencyKey=${input.idempotencyKey}).`,
    };
  }

  const now = new Date().toISOString();
  const seq = input.existingTransactions.length + 1;
  const txn: FinancialWalletTxn = {
    id: `wtxn_${Date.now()}_${seq}_${Math.random().toString(36).slice(2, 5)}`,
    txnRef: `WTX-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`,
    idempotencyKey: input.idempotencyKey,
    workspaceId: input.workspaceId,
    memberId: input.memberId,
    memberName: input.memberName,
    type: input.type,
    amountPaise: input.amountPaise,
    sourceType: input.sourceType,
    sourceRefId: input.sourceRefId,
    description: input.description,
    actorId: input.actorId,
    actorName: input.actorName,
    actorRole: input.actorRole,
    createdAt: now,
  };

  return { ok: true, data: txn };
}

/**
 * Governed authorized wallet adjustment (blocks self-crediting, CC credit, and negative overdraft unless allowed).
 */
export function createAuthorizedWalletAdjustment(input: {
  workspaceId: string;
  targetMember: Member;
  direction: 'CREDIT' | 'DEBIT';
  amountPaise: PaiseAmount;
  reason: string;
  currentDerivedWallet: WalletAccountDerived;
  allowNegativeBalance?: boolean;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  members: Member[];
  existingTransactions: FinancialWalletTxn[];
}): FinanceActionResult<FinancialWalletTxn> {
  if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise <= 0) {
    return { ok: false, error: 'Adjustment amount must be a positive integer paise value.' };
  }
  if (!input.reason.trim()) {
    return { ok: false, error: 'An explicit audit reason is required for wallet adjustments.' };
  }
  if (input.targetMember.rank === 'CC' && input.direction === 'CREDIT') {
    return { ok: false, error: 'Chairman Club (CC) accounts cannot receive commission wallet credits.' };
  }

  const auth = checkFinanceApprovalAuth({
    actorId: input.actorId,
    actorRole: input.actorRole,
    targetMemberId: input.targetMember.id,
    action: 'WALLET_ADJUST',
    members: input.members,
  });
  if (!auth.allowed) {
    return { ok: false, error: auth.reason };
  }

  if (
    input.direction === 'DEBIT' &&
    !input.allowNegativeBalance &&
    input.amountPaise > input.currentDerivedWallet.availableForSettlementPaise
  ) {
    return {
      ok: false,
      error: 'Debit exceeds available ledger-derived wallet balance; negative balance blocked.',
    };
  }

  const signedPaise = input.direction === 'CREDIT' ? input.amountPaise : -input.amountPaise;
  const type =
    input.direction === 'CREDIT'
      ? 'AUTHORIZED_ADJUSTMENT_CREDIT'
      : 'AUTHORIZED_ADJUSTMENT_DEBIT';

  return createWalletTransactionEntry({
    workspaceId: input.workspaceId,
    memberId: input.targetMember.id,
    memberName: input.targetMember.name,
    type,
    amountPaise: signedPaise,
    sourceType: 'AUTHORIZED_ADJUSTMENT',
    sourceRefId: `ADJ-${Date.now()}`,
    idempotencyKey: `ADJ::${input.targetMember.id}::${Date.now()}::${signedPaise}`,
    description: `Authorized ${input.direction.toLowerCase()} adjustment: ${input.reason.trim()}`,
    actorId: input.actorId,
    actorName: input.actorName,
    actorRole: input.actorRole,
    existingTransactions: input.existingTransactions,
  });
}

/**
 * Generates an opening/closing wallet balance statement for a given date range.
 */
export function buildWalletStatement(input: {
  member: Member;
  walletTransactions: FinancialWalletTxn[];
  fromDate: string;
  toDate: string;
}): WalletStatementSummary {
  const sorted = input.walletTransactions
    .filter((t) => t.memberId === input.member.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  let openingAvailablePaise: PaiseAmount = 0;
  let periodCreditsPaise: PaiseAmount = 0;
  let periodDebitsPaise: PaiseAmount = 0;
  let periodReversalsPaise: PaiseAmount = 0;
  const periodTransactions: FinancialWalletTxn[] = [];

  for (const txn of sorted) {
    const datePart = txn.createdAt.slice(0, 10);
    if (datePart < input.fromDate) {
      openingAvailablePaise += txn.amountPaise;
    } else if (datePart <= input.toDate) {
      periodTransactions.push(txn);
      if (txn.type === 'COMMISSION_REVERSAL_DEBIT') {
        periodReversalsPaise += Math.abs(txn.amountPaise);
      } else if (txn.amountPaise >= 0) {
        periodCreditsPaise += txn.amountPaise;
      } else {
        periodDebitsPaise += Math.abs(txn.amountPaise);
      }
    }
  }

  const closingAvailablePaise =
    openingAvailablePaise + periodCreditsPaise - periodDebitsPaise - periodReversalsPaise;

  return {
    memberId: input.member.id,
    memberName: input.member.name,
    fromDate: input.fromDate,
    toDate: input.toDate,
    openingAvailablePaise,
    periodCreditsPaise,
    periodDebitsPaise,
    periodReversalsPaise,
    closingAvailablePaise,
    transactions: periodTransactions,
  };
}
