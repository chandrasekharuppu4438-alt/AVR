import type { Booking, CommissionRateColumn, Member, Payment, UserRole } from '../../types/aja';
import type {
  CommissionCalculation,
  CommissionLedgerEntry,
  FinancialPayoutRecord,
  PaiseAmount,
  SettlementRecord,
  TaxDeductionRecord,
} from '../../types/finance';
import { COMMISSION_RATE_COLUMNS } from '../commissionEngine';
import {
  buildCadreEarningSummary,
  buildMonthlyEarningSummary,
  type CadreEarningBucket,
  type MonthlyEarningBucket,
} from './commissionLedgerService';
import {
  filterCalculationsForRole,
  filterLedgerForRole,
  filterPayoutsForRole,
  filterSettlementsForRole,
  filterTaxDeductionsForRole,
  getFinanceCapabilities,
} from './financePermissions';
import { escapeFinanceCsvCell, formatPaiseINR, rupeesToPaise } from './moneyMath';

/**
 * Chapter 8.9 — Financial Analytics and Executive Statements Service
 *
 * Strictly computes every KPI, rate-column breakdown, company-retained margin,
 * cadre breakdown, and monthly trend from actual stored records (zero fabricated figures).
 */

export interface RateColumnFinancialExposure {
  rateColumnInr: CommissionRateColumn;
  bookingCount: number;
  totalSqYd: number;
  grossPoolPaise: PaiseAmount;
  allocatedCommissionPaise: PaiseAmount;
  companyRetainedPaise: PaiseAmount;
}

export interface FinancialAnalyticsSnapshot {
  scopeRole: UserRole;
  isExecutiveScope: boolean;
  isEmpty: boolean;
  verifiedCollectionsPaise: PaiseAmount;
  grossAgreementValuePaise: PaiseAmount;
  totalCommissionEarnedPaise: PaiseAmount;
  pendingCommissionPaise: PaiseAmount;
  approvedUnsettledCommissionPaise: PaiseAmount;
  settledCommissionPaise: PaiseAmount;
  reversedCommissionPaise: PaiseAmount;
  companyRetainedMarginPaise: PaiseAmount;
  roundingRemainderPaise: PaiseAmount;
  totalTdsWithheldPaise: PaiseAmount;
  tdsEstimatedPaise: PaiseAmount;
  tdsCaApprovedPaise: PaiseAmount;
  totalGstTrackedPaise: PaiseAmount;
  confirmedPayoutsNetPaise: PaiseAmount;
  pendingPayoutsNetPaise: PaiseAmount;
  payoutCompletionRatePercent: number;
  rateColumnExposure: RateColumnFinancialExposure[];
  monthlyTrends: MonthlyEarningBucket[];
  cadreBreakdown: CadreEarningBucket[];
}

export function buildFinancialAnalyticsSnapshot(input: {
  role: UserRole;
  activeMemberId: string;
  members: Member[];
  bookings: Booking[];
  payments: Payment[];
  calculations: CommissionCalculation[];
  ledgerEntries: CommissionLedgerEntry[];
  settlements: SettlementRecord[];
  taxDeductions: TaxDeductionRecord[];
  payouts: FinancialPayoutRecord[];
}): FinancialAnalyticsSnapshot {
  const caps = getFinanceCapabilities(input.role);
  const scopedLedger = filterLedgerForRole(
    input.ledgerEntries,
    input.role,
    input.activeMemberId,
    input.members
  );
  const scopedCalculations = filterCalculationsForRole(
    input.calculations,
    input.role,
    input.activeMemberId,
    input.members
  );
  const scopedSettlements = filterSettlementsForRole(
    input.settlements,
    input.role,
    input.activeMemberId,
    input.members
  );
  const scopedTax = filterTaxDeductionsForRole(
    input.taxDeductions,
    input.role,
    input.activeMemberId,
    input.members
  );
  const scopedPayouts = filterPayoutsForRole(
    input.payouts,
    input.role,
    input.activeMemberId,
    input.members
  );

  // Scope bookings & payments for non-executive roles
  const relevantBookingIds = new Set(scopedLedger.map((e) => e.bookingId));
  const scopedBookings = caps.canViewAllAgentLedgers
    ? input.bookings.filter((b) => b.status !== 'CANCELLED')
    : input.bookings.filter((b) => relevantBookingIds.has(b.id) || b.agentMemberId === input.activeMemberId);

  const scopedBookingIdSet = new Set(scopedBookings.map((b) => b.id));
  const scopedPayments = caps.canViewAllAgentLedgers
    ? input.payments
    : input.payments.filter((p) => scopedBookingIdSet.has(p.bookingId));

  const verifiedCollectionsPaise = scopedPayments
    .filter((p) => p.status === 'VERIFIED')
    .reduce((sum, p) => sum + rupeesToPaise(p.amount), 0);

  const grossAgreementValuePaise = scopedBookings.reduce(
    (sum, b) => sum + rupeesToPaise(b.agreementAmount),
    0
  );

  let totalCommissionEarnedPaise = 0;
  let pendingCommissionPaise = 0;
  let approvedUnsettledCommissionPaise = 0;
  let settledCommissionPaise = 0;
  let reversedCommissionPaise = 0;

  for (const e of scopedLedger) {
    if (e.entryType === 'REVERSAL' || e.status === 'REVERSED') {
      reversedCommissionPaise += Math.abs(e.amountPaise);
      continue;
    }
    if (e.status === 'REJECTED') continue;
    totalCommissionEarnedPaise += e.amountPaise;

    if (e.status === 'PENDING' || e.status === 'MANAGER_REVIEWED' || e.status === 'RETURNED_FOR_CORRECTION') {
      pendingCommissionPaise += e.amountPaise;
    } else if (e.status === 'APPROVED' || e.status === 'SETTLEMENT_ELIGIBLE') {
      approvedUnsettledCommissionPaise += e.amountPaise;
    } else if (e.status === 'SETTLED') {
      settledCommissionPaise += e.amountPaise;
    }
  }

  // Latest calculation per booking for company-retained margin
  const latestCalcByBooking = new Map<string, CommissionCalculation>();
  for (const c of scopedCalculations) {
    const prev = latestCalcByBooking.get(c.bookingId);
    if (!prev || c.createdAt >= prev.createdAt) {
      latestCalcByBooking.set(c.bookingId, c);
    }
  }

  let companyRetainedMarginPaise = 0;
  let roundingRemainderPaise = 0;
  for (const c of latestCalcByBooking.values()) {
    companyRetainedMarginPaise += c.companyRetainedTotalPaise;
    roundingRemainderPaise += c.roundingRemainderPaise;
  }

  let totalTdsWithheldPaise = 0;
  let tdsEstimatedPaise = 0;
  let tdsCaApprovedPaise = 0;
  let totalGstTrackedPaise = 0;
  for (const t of scopedTax) {
    totalTdsWithheldPaise += t.tdsAmountPaise;
    if (t.isEstimate) {
      tdsEstimatedPaise += t.tdsAmountPaise;
    } else {
      tdsCaApprovedPaise += t.tdsAmountPaise;
    }
    totalGstTrackedPaise += t.totalGstPaise;
  }

  let confirmedPayoutsNetPaise = 0;
  let pendingPayoutsNetPaise = 0;
  for (const p of scopedPayouts) {
    if (p.status === 'PAID') {
      confirmedPayoutsNetPaise += p.netPayablePaise;
    } else if (p.status === 'REQUESTED' || p.status === 'APPROVED' || p.status === 'DISBURSEMENT_PENDING') {
      pendingPayoutsNetPaise += p.netPayablePaise;
    }
  }

  const payoutDenominator = confirmedPayoutsNetPaise + pendingPayoutsNetPaise;
  const payoutCompletionRatePercent =
    payoutDenominator > 0 ? Math.round((confirmedPayoutsNetPaise / payoutDenominator) * 100) : 0;

  // Five-column rate pool exposure
  const rateColumnExposure: RateColumnFinancialExposure[] = COMMISSION_RATE_COLUMNS.map((col) => {
    const colBookings = scopedBookings.filter((b) => b.rateColumn === col);
    const totalSqYd = colBookings.reduce((sum, b) => sum + b.areaSqYd, 0);
    const grossPoolPaise = colBookings.reduce(
      (sum, b) => sum + Math.round(b.areaSqYd * rupeesToPaise(col)),
      0
    );
    const colBookingIds = new Set(colBookings.map((b) => b.id));
    const allocatedCommissionPaise = scopedLedger
      .filter(
        (e) =>
          colBookingIds.has(e.bookingId) &&
          e.status !== 'REVERSED' &&
          e.status !== 'REJECTED' &&
          e.entryType !== 'REVERSAL'
      )
      .reduce((sum, e) => sum + e.amountPaise, 0);

    const companyRetainedPaise = Array.from(latestCalcByBooking.values())
      .filter((c) => c.rateColumnInr === col)
      .reduce((sum, c) => sum + c.companyRetainedTotalPaise, 0);

    return {
      rateColumnInr: col,
      bookingCount: colBookings.length,
      totalSqYd,
      grossPoolPaise,
      allocatedCommissionPaise,
      companyRetainedPaise,
    };
  });

  const isEmpty =
    scopedLedger.length === 0 &&
    scopedSettlements.length === 0 &&
    scopedPayouts.length === 0 &&
    verifiedCollectionsPaise === 0;

  return {
    scopeRole: input.role,
    isExecutiveScope: caps.canViewExecutiveAnalytics,
    isEmpty,
    verifiedCollectionsPaise,
    grossAgreementValuePaise,
    totalCommissionEarnedPaise,
    pendingCommissionPaise,
    approvedUnsettledCommissionPaise,
    settledCommissionPaise,
    reversedCommissionPaise,
    companyRetainedMarginPaise,
    roundingRemainderPaise,
    totalTdsWithheldPaise,
    tdsEstimatedPaise,
    tdsCaApprovedPaise,
    totalGstTrackedPaise,
    confirmedPayoutsNetPaise,
    pendingPayoutsNetPaise,
    payoutCompletionRatePercent,
    rateColumnExposure,
    monthlyTrends: buildMonthlyEarningSummary(scopedLedger),
    cadreBreakdown: buildCadreEarningSummary(scopedLedger),
  };
}

export function buildFinancialSummaryCsv(snapshot: FinancialAnalyticsSnapshot): string {
  const rows: Array<[string, string, number]> = [
    ['Verified Customer Collections', formatPaiseINR(snapshot.verifiedCollectionsPaise, true), snapshot.verifiedCollectionsPaise],
    ['Total Commission Earned (Net)', formatPaiseINR(snapshot.totalCommissionEarnedPaise, true), snapshot.totalCommissionEarnedPaise],
    ['Pending Commission Review', formatPaiseINR(snapshot.pendingCommissionPaise, true), snapshot.pendingCommissionPaise],
    ['Approved / Unsettled Commission', formatPaiseINR(snapshot.approvedUnsettledCommissionPaise, true), snapshot.approvedUnsettledCommissionPaise],
    ['Settled Commission', formatPaiseINR(snapshot.settledCommissionPaise, true), snapshot.settledCommissionPaise],
    ['Reversed Commission', formatPaiseINR(snapshot.reversedCommissionPaise, true), snapshot.reversedCommissionPaise],
    ['Company Retained Pool Margin', formatPaiseINR(snapshot.companyRetainedMarginPaise, true), snapshot.companyRetainedMarginPaise],
    ['Sub-Paise Rounding Remainder (Company)', formatPaiseINR(snapshot.roundingRemainderPaise, true), snapshot.roundingRemainderPaise],
    ['TDS Withheld (Total)', formatPaiseINR(snapshot.totalTdsWithheldPaise, true), snapshot.totalTdsWithheldPaise],
    ['TDS Withheld (Provisional Estimate)', formatPaiseINR(snapshot.tdsEstimatedPaise, true), snapshot.tdsEstimatedPaise],
    ['TDS Withheld (CA-Approved)', formatPaiseINR(snapshot.tdsCaApprovedPaise, true), snapshot.tdsCaApprovedPaise],
    ['GST Metadata Tracked', formatPaiseINR(snapshot.totalGstTrackedPaise, true), snapshot.totalGstTrackedPaise],
    ['Confirmed Bank Payouts (Net)', formatPaiseINR(snapshot.confirmedPayoutsNetPaise, true), snapshot.confirmedPayoutsNetPaise],
    ['Pending / Queued Payouts (Net)', formatPaiseINR(snapshot.pendingPayoutsNetPaise, true), snapshot.pendingPayoutsNetPaise],
  ];

  const header = ['Metric', 'Amount (INR)', 'Amount (Paise)'].map(escapeFinanceCsvCell).join(',');
  const lines = rows.map(([label, inr, paise]) =>
    [label, inr, paise].map(escapeFinanceCsvCell).join(',')
  );
  return [header, ...lines].join('\n');
}
