import type { Booking, Payment, UserRole } from '../../types/aja';
import type {
  CommissionCalculation,
  CommissionLedgerEntry,
  FinancialPayoutRecord,
  FinancialWalletTxn,
  PaiseAmount,
  ReconciliationDiscrepancy,
  ReconciliationRecord,
  SettlementRecord,
  TaxDeductionRecord,
  WalletAccountDerived,
} from '../../types/finance';
import { rupeesToPaise } from './moneyMath';

/**
 * Chapter 8.8 — Financial Reconciliation and Audit Controls Service
 *
 * Deterministically cross-checks all financial sub-ledgers in exact integer paise:
 *   1. Calculation Conservation: sum(cumulative allocations) + companyRetainedTotal === cumulativeEligiblePool
 *   2. Chairman Club (CC) Zero-Commission Invariant: zero non-zero CC entries in ledger or payouts
 *   3. Ledger vs Derived Wallets: sum(active non-reversed ledger + authorized wallet adjustments)
 *      === sum(wallet pending + available + reserved + paid)
 *   4. Tax Net-Payable Arithmetic: gross - tds + gst === netPayable for every TaxDeductionRecord
 *   5. Settlement vs Confirmed Payouts: confirmed PAID payouts referencing a settlement match its netPayablePaise
 */

export interface RunReconciliationInput {
  workspaceId: string;
  bookings: Booking[];
  payments: Payment[];
  calculations: CommissionCalculation[];
  ledgerEntries: CommissionLedgerEntry[];
  walletAccounts: WalletAccountDerived[];
  walletTransactions: FinancialWalletTxn[];
  settlements: SettlementRecord[];
  taxDeductions: TaxDeductionRecord[];
  payouts: FinancialPayoutRecord[];
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  existingReconciliationCount: number;
  notes?: string;
}

export function runFinancialReconciliation(input: RunReconciliationInput): ReconciliationRecord {
  const discrepancies: ReconciliationDiscrepancy[] = [];
  let discSeq = 0;

  // 1. Verified customer collections (in exact integer paise)
  const verifiedCollectionsPaise: PaiseAmount = input.payments
    .filter((p) => p.status === 'VERIFIED')
    .reduce((sum, p) => sum + rupeesToPaise(p.amount), 0);

  // 2. Verify every CommissionCalculation obeys exact paise conservation & CC=0%
  let totalEligibleCommissionPoolPaise: PaiseAmount = 0;
  let totalAllocatedCommissionPaise: PaiseAmount = 0;
  let totalCompanyRetainedPaise: PaiseAmount = 0;
  let totalRoundingRemainderPaise: PaiseAmount = 0;

  // Use latest calculation per booking for cumulative pool summary
  const latestCalcByBooking = new Map<string, CommissionCalculation>();
  for (const calc of input.calculations) {
    const existing = latestCalcByBooking.get(calc.bookingId);
    if (!existing || calc.createdAt >= existing.createdAt) {
      latestCalcByBooking.set(calc.bookingId, calc);
    }

    const sumCumulativeAlloc = calc.allocations.reduce(
      (s, a) => s + a.cumulativeEligiblePaise,
      0
    );
    const expectedPool = calc.cumulativeEligiblePoolPaise;
    const actualSum = sumCumulativeAlloc + calc.companyRetainedTotalPaise;
    if (!calc.reconciled || actualSum !== expectedPool) {
      discSeq += 1;
      discrepancies.push({
        id: `disc_${discSeq}`,
        code: 'POOL_VS_ALLOCATION_MISMATCH',
        severity: 'CRITICAL',
        entityRef: calc.calculationRef,
        expectedPaise: expectedPool,
        actualPaise: actualSum,
        variancePaise: actualSum - expectedPool,
        description: `Calculation ${calc.calculationRef} cumulative allocation + company retained differs from eligible pool.`,
      });
    }

    for (const alloc of calc.allocations) {
      if (alloc.rank === 'CC' && (alloc.deltaAllocatedPaise !== 0 || alloc.cumulativeEligiblePaise !== 0)) {
        discSeq += 1;
        discrepancies.push({
          id: `disc_${discSeq}`,
          code: 'CC_NONZERO_VIOLATION',
          severity: 'CRITICAL',
          entityRef: `${calc.calculationRef}:${alloc.recipientMemberId}`,
          expectedPaise: 0,
          actualPaise: alloc.cumulativeEligiblePaise,
          variancePaise: alloc.cumulativeEligiblePaise,
          description: `Chairman Club (CC) member ${alloc.recipientName} received non-zero allocation.`,
        });
      }
    }
  }

  for (const calc of latestCalcByBooking.values()) {
    totalEligibleCommissionPoolPaise += calc.cumulativeEligiblePoolPaise;
    totalAllocatedCommissionPaise += calc.allocations.reduce(
      (s, a) => s + a.cumulativeEligiblePaise,
      0
    );
    totalCompanyRetainedPaise += calc.companyRetainedTotalPaise;
    totalRoundingRemainderPaise += calc.roundingRemainderPaise;
  }

  // 3. Ledger net total vs Derived Wallet aggregate total + CC=0% guard
  let totalLedgerNetPaise: PaiseAmount = 0;
  for (const entry of input.ledgerEntries) {
    if (entry.rank === 'CC' && entry.amountPaise !== 0) {
      discSeq += 1;
      discrepancies.push({
        id: `disc_${discSeq}`,
        code: 'CC_NONZERO_VIOLATION',
        severity: 'CRITICAL',
        entityRef: entry.ledgerRef,
        expectedPaise: 0,
        actualPaise: entry.amountPaise,
        variancePaise: entry.amountPaise,
        description: `Chairman Club (CC) entry detected in commission ledger (${entry.ledgerRef}).`,
      });
    }
    if (entry.entryType === 'REVERSAL' || entry.status === 'REVERSED' || entry.status === 'REJECTED') {
      continue;
    }
    totalLedgerNetPaise += entry.amountPaise;
  }

  // Include authorized wallet adjustments in expected wallet sum
  const authorizedAdjNetPaise = input.walletTransactions.reduce((sum, t) => {
    if (t.type === 'AUTHORIZED_ADJUSTMENT_CREDIT') return sum + Math.abs(t.amountPaise);
    if (t.type === 'AUTHORIZED_ADJUSTMENT_DEBIT') return sum - Math.abs(t.amountPaise);
    return sum;
  }, 0);

  const expectedWalletTotalPaise = totalLedgerNetPaise + authorizedAdjNetPaise;
  const totalWalletDerivedSumPaise = input.walletAccounts.reduce(
    (sum, w) =>
      sum +
      w.pendingPaise +
      w.availableForSettlementPaise +
      w.reservedForPayoutPaise +
      w.paidSettledPaise,
    0
  );

  // Account for any standalone PAID payouts that exceeded SETTLED ledger entries only if imbalanced
  if (totalWalletDerivedSumPaise !== expectedWalletTotalPaise) {
    discSeq += 1;
    discrepancies.push({
      id: `disc_${discSeq}`,
      code: 'LEDGER_VS_WALLET_MISMATCH',
      severity: 'CRITICAL',
      entityRef: 'GLOBAL_WALLET_LEDGER',
      expectedPaise: expectedWalletTotalPaise,
      actualPaise: totalWalletDerivedSumPaise,
      variancePaise: totalWalletDerivedSumPaise - expectedWalletTotalPaise,
      description:
        'Sum of derived wallet balances (pending + available + reserved + paid) differs from active ledger + authorized adjustments.',
    });
  }

  // 4. Tax deduction arithmetic check
  let totalTaxWithheldPaise: PaiseAmount = 0;
  for (const tax of input.taxDeductions) {
    totalTaxWithheldPaise += tax.tdsAmountPaise;
    const expectedNet = tax.grossCommissionPaise - tax.tdsAmountPaise + tax.totalGstPaise;
    if (tax.netPayablePaise !== expectedNet) {
      discSeq += 1;
      discrepancies.push({
        id: `disc_${discSeq}`,
        code: 'TAX_NET_PAYABLE_MISMATCH',
        severity: 'CRITICAL',
        entityRef: tax.taxRecordRef,
        expectedPaise: expectedNet,
        actualPaise: tax.netPayablePaise,
        variancePaise: tax.netPayablePaise - expectedNet,
        description: `Tax record ${tax.taxRecordRef} net payable does not equal gross - TDS + GST.`,
      });
    }
  }

  // 5. Settlement vs Confirmed Payouts & CC payout guard
  const settlementById = new Map(input.settlements.map((s) => [s.id, s]));
  let totalConfirmedPayoutsNetPaise: PaiseAmount = 0;
  let totalPendingPayoutsNetPaise: PaiseAmount = 0;

  for (const payout of input.payouts) {
    if (payout.rank === 'CC' && payout.grossAmountPaise !== 0) {
      discSeq += 1;
      discrepancies.push({
        id: `disc_${discSeq}`,
        code: 'CC_NONZERO_VIOLATION',
        severity: 'CRITICAL',
        entityRef: payout.payoutRef,
        expectedPaise: 0,
        actualPaise: payout.grossAmountPaise,
        variancePaise: payout.grossAmountPaise,
        description: `Chairman Club (CC) payout ${payout.payoutRef} detected.`,
      });
    }

    if (payout.status === 'PAID') {
      totalConfirmedPayoutsNetPaise += payout.netPayablePaise;
    } else if (
      payout.status === 'REQUESTED' ||
      payout.status === 'APPROVED' ||
      payout.status === 'DISBURSEMENT_PENDING'
    ) {
      totalPendingPayoutsNetPaise += payout.netPayablePaise;
    }

    if (payout.settlementId) {
      const stl = settlementById.get(payout.settlementId);
      if (stl && payout.status === 'PAID' && payout.netPayablePaise !== stl.netPayablePaise) {
        discSeq += 1;
        discrepancies.push({
          id: `disc_${discSeq}`,
          code: 'SETTLEMENT_VS_PAYOUT_MISMATCH',
          severity: 'CRITICAL',
          entityRef: `${stl.settlementRef}/${payout.payoutRef}`,
          expectedPaise: stl.netPayablePaise,
          actualPaise: payout.netPayablePaise,
          variancePaise: payout.netPayablePaise - stl.netPayablePaise,
          description: `Confirmed payout ${payout.payoutRef} net amount differs from linked settlement ${stl.settlementRef}.`,
        });
      }
    }
  }

  const now = new Date().toISOString();
  const seq = input.existingReconciliationCount + 1;

  return {
    id: `recon_${Date.now()}_${seq}`,
    reconciliationRef: `RECON-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`,
    workspaceId: input.workspaceId,
    runAt: now,
    runByActorId: input.actorId,
    runByActorName: input.actorName,
    runByRole: input.actorRole,
    verifiedCollectionsPaise,
    totalEligibleCommissionPoolPaise,
    totalAllocatedCommissionPaise,
    totalCompanyRetainedPaise,
    totalRoundingRemainderPaise,
    totalLedgerNetPaise,
    totalWalletDerivedSumPaise,
    totalTaxWithheldPaise,
    totalConfirmedPayoutsNetPaise,
    totalPendingPayoutsNetPaise,
    discrepancyCount: discrepancies.length,
    discrepancies,
    status: discrepancies.length === 0 ? 'BALANCED' : 'DISCREPANCY_DETECTED',
    notes:
      input.notes?.trim() ||
      (discrepancies.length === 0
        ? 'All financial ledgers, calculations, derived wallets, tax deductions, and payouts balanced to exact integer paise.'
        : `${discrepancies.length} discrepancy item(s) flagged for treasury review.`),
  };
}
