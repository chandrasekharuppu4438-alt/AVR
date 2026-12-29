import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import type { Booking, Member, Payment } from '../src/types/aja';
import {
  allocatePoolInPaise,
  computeCollectionRatioBps,
  escapeFinanceCsvCell,
  formatPaiseINR,
  rupeesToPaise,
} from '../src/lib/finance/moneyMath';
import {
  CHAPTER_8_SUBMODULES,
  FINANCIAL_GOVERNANCE_INVARIANTS,
  FIRESTORE_FINANCE_COLLECTIONS,
  FIRESTORE_FINANCE_INDEX_PLAN,
  isFirestoreCommissionRankAllowed,
  mapLedgerStatusToLegacyCommissionStatus,
} from '../src/lib/finance/financeFirestoreConfig';
import {
  checkFinanceApprovalAuth,
  filterLedgerForRole,
  getFinanceCapabilities,
} from '../src/lib/finance/financePermissions';
import {
  calculateVerifiedBookingCommission,
  validateCommissionTriggerContext,
} from '../src/lib/finance/commissionCalculationService';
import {
  buildCommissionLedgerCsv,
  createLedgerEntriesFromCalculation,
  createReversalLedgerEntry,
} from '../src/lib/finance/commissionLedgerService';
import {
  buildWalletStatement,
  createAuthorizedWalletAdjustment,
  createWalletTransactionEntry,
  deriveAllWalletAccounts,
  deriveWalletAccount,
} from '../src/lib/finance/walletService';
import {
  createMemberSettlement,
  createSettlementBatch,
  reviewOrTransitionCommissionLedgerEntry,
} from '../src/lib/finance/settlementService';
import {
  calculateTaxBreakdownPaise,
  createDefaultTaxRuleConfig,
  createVersionedTaxRuleConfig,
} from '../src/lib/finance/taxManagementService';
import {
  createAgentPayoutRequest,
  getBankDisbursementAdapterStatus,
  transitionPayoutStatus,
} from '../src/lib/finance/payoutService';
import { runFinancialReconciliation } from '../src/lib/finance/reconciliationService';
import {
  buildFinancialAnalyticsSnapshot,
  buildFinancialSummaryCsv,
} from '../src/lib/finance/financialAnalyticsService';

const FIXTURE_MEMBERS: Member[] = [
  {
    id: 'm_cc',
    memberId: 'AJA-CC-001',
    name: 'Chairman Club Director',
    email: 'cc@aja.test',
    mobile: '9000000001',
    role: 'CHAIRMAN',
    rank: 'CC',
    parentMemberId: null,
    sponsorId: null,
    kycStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
    joiningDate: '2024-01-01',
    city: 'Vijayawada',
    directPlotsSold: 0,
    teamSalesValue: 0,
    personalSalesValue: 0,
    bankMasked: 'HDFC ****0001',
    walletAvailable: 0,
    walletPending: 0,
    walletReserved: 0,
  },
  {
    id: 'm_sred',
    memberId: 'AJA-SRED-001',
    name: 'Senior ED Alpha',
    email: 'sred@aja.test',
    mobile: '9000000002',
    role: 'SENIOR_MANAGEMENT',
    rank: 'SRED',
    parentMemberId: 'm_cc',
    sponsorId: 'm_cc',
    kycStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
    joiningDate: '2024-02-01',
    city: 'Vijayawada',
    directPlotsSold: 4,
    teamSalesValue: 0,
    personalSalesValue: 0,
    bankMasked: 'SBI ****0002',
    walletAvailable: 0,
    walletPending: 0,
    walletReserved: 0,
  },
  {
    id: 'm_gm',
    memberId: 'AJA-GM-001',
    name: 'General Manager Beta',
    email: 'gm@aja.test',
    mobile: '9000000003',
    role: 'MANAGER',
    rank: 'GM',
    parentMemberId: 'm_sred',
    sponsorId: 'm_sred',
    kycStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
    joiningDate: '2024-03-01',
    city: 'Guntur',
    directPlotsSold: 6,
    teamSalesValue: 0,
    personalSalesValue: 0,
    bankMasked: 'ICICI ****0003',
    walletAvailable: 0,
    walletPending: 0,
    walletReserved: 0,
  },
  {
    id: 'm_mm_upline',
    memberId: 'AJA-MM-002',
    name: 'Same Rank MM Upline',
    email: 'mm2@aja.test',
    mobile: '9000000004',
    role: 'AGENT',
    rank: 'MM',
    parentMemberId: 'm_gm',
    sponsorId: 'm_gm',
    kycStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
    joiningDate: '2024-04-01',
    city: 'Guntur',
    directPlotsSold: 2,
    teamSalesValue: 0,
    personalSalesValue: 0,
    bankMasked: 'AXIS ****0004',
    walletAvailable: 0,
    walletPending: 0,
    walletReserved: 0,
  },
  {
    id: 'm_mm_seller',
    memberId: 'AJA-MM-001',
    name: 'Selling Agent Gamma',
    email: 'mm1@aja.test',
    mobile: '9000000005',
    role: 'AGENT',
    rank: 'MM',
    parentMemberId: 'm_mm_upline',
    sponsorId: 'm_mm_upline',
    kycStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
    joiningDate: '2024-05-01',
    city: 'Tenali',
    directPlotsSold: 3,
    teamSalesValue: 0,
    personalSalesValue: 0,
    bankMasked: 'HDFC ****0005',
    walletAvailable: 0,
    walletPending: 0,
    walletReserved: 0,
  },
  {
    id: 'm_other_agent',
    memberId: 'AJA-MM-009',
    name: 'Other Team Agent',
    email: 'other@aja.test',
    mobile: '9000000009',
    role: 'AGENT',
    rank: 'MM',
    parentMemberId: 'm_sred',
    sponsorId: 'm_sred',
    kycStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
    joiningDate: '2024-06-01',
    city: 'Eluru',
    directPlotsSold: 1,
    teamSalesValue: 0,
    personalSalesValue: 0,
    bankMasked: 'KOTAK ****0009',
    walletAvailable: 0,
    walletPending: 0,
    walletReserved: 0,
  },
];

const FIXTURE_BOOKING: Booking = {
  id: 'bk_801',
  bookingId: 'AJA-BK-801',
  ventureId: 'v_1',
  plotId: 'p_101',
  plotNumber: 'A-101',
  customerName: 'Srinivas Rao',
  customerMobile: '9848011223',
  agentMemberId: 'm_mm_seller',
  sponsorChainIds: ['m_mm_seller', 'm_mm_upline', 'm_gm', 'm_sred', 'm_cc'],
  areaSqYd: 200,
  rateColumn: 2000, // Gross pool = 200 * 2000 = ₹4,00,000 = 40,000,000 paise
  agreementAmount: 3000000, // ₹30,00,000
  advanceAmount: 1200000,
  collectedAmount: 1200000,
  status: 'CONFIRMED',
  bookedAt: '2026-06-01T10:00:00.000Z',
};

test('8.1: integer paise math, deterministic rounding remainder to company, and Firestore config', () => {
  assert.equal(CHAPTER_8_SUBMODULES.length, 9);
  assert.equal(FINANCIAL_GOVERNANCE_INVARIANTS.moneyUnit, 'INTEGER_PAISE');
  assert.equal(FINANCIAL_GOVERNANCE_INVARIANTS.aiFinancialAuthorityAllowed, false);
  assert.equal(FINANCIAL_GOVERNANCE_INVARIANTS.ccCommissionPercent, 0);
  assert.equal(FIRESTORE_FINANCE_INDEX_PLAN.length >= 8, true);
  assert.equal(FIRESTORE_FINANCE_COLLECTIONS.commissionLedger('ws_1'), 'workspaces/ws_1/commissionLedger');

  // Legacy firestore.rules compatibility: CC strictly excluded
  assert.equal(isFirestoreCommissionRankAllowed('CC'), false);
  assert.equal(isFirestoreCommissionRankAllowed('MM'), true);
  assert.equal(isFirestoreCommissionRankAllowed('SRED'), true);
  assert.equal(mapLedgerStatusToLegacyCommissionStatus('SETTLEMENT_ELIGIBLE'), 'APPROVED');
  assert.equal(mapLedgerStatusToLegacyCommissionStatus('REJECTED'), 'REVERSED');

  // Exact paise rounding conservation on indivisible prime pool (333 paise across 33%, 33%)
  const alloc = allocatePoolInPaise(333, [
    { differentialPercent: 33 },
    { differentialPercent: 33 },
  ]);
  assert.equal(alloc.reconciled, true);
  assert.equal(alloc.allocationsPaise[0], 109); // floor(333 * 33 / 100) = 109
  assert.equal(alloc.allocationsPaise[1], 109);
  assert.equal(alloc.companyRetainedPercent, 34);
  assert.equal(alloc.companyRetainedBasePaise, 113); // floor(333 * 34 / 100) = 113
  assert.equal(alloc.roundingRemainderPaise, 2); // 333 - 218 - 113 = 2 paise remainder -> company
  assert.equal(alloc.totalAllocatedPaise + alloc.companyRetainedTotalPaise, 333);

  assert.equal(rupeesToPaise(1234.56), 123456);
  assert.equal(computeCollectionRatioBps(120000000, 300000000), 4000); // 40.00%
  assert.match(formatPaiseINR(123456, true), /1,234\.56/);
  assert.equal(escapeFinanceCsvCell('=SUM(A1:A2)'), '"\'=SUM(A1:A2)"');
});

test('8.2: differential commission engine — CC=0%, same-rank disabled, missing cadre roll-up, incremental partial collection delta', () => {
  // Block non-sale triggers
  assert.equal(validateCommissionTriggerContext('RECRUITMENT').allowed, false);
  assert.equal(validateCommissionTriggerContext('LEAD_ASSIGNMENT').allowed, false);
  assert.equal(validateCommissionTriggerContext('AI_SUGGESTION').allowed, false);

  // Block unverified payment & cancelled booking
  const pendingPayment: Payment = {
    id: 'pay_pending',
    paymentId: 'PAY-P1',
    bookingId: FIXTURE_BOOKING.id,
    customerName: FIXTURE_BOOKING.customerName,
    amount: 1200000,
    method: 'UPI',
    reference: 'UPI-1',
    status: 'PENDING',
    paidAt: '2026-06-02T10:00:00.000Z',
  };
  const blockedPending = calculateVerifiedBookingCommission({
    workspaceId: 'ws_test',
    booking: FIXTURE_BOOKING,
    triggerPayment: pendingPayment,
    allBookingPayments: [pendingPayment],
    existingLedgerEntries: [],
    members: FIXTURE_MEMBERS,
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(blockedPending.ok, false);

  const cancelledBooking: Booking = { ...FIXTURE_BOOKING, status: 'CANCELLED' };
  const verifiedPay1: Payment = { ...pendingPayment, id: 'pay_1', paymentId: 'PAY-1', status: 'VERIFIED' };
  const blockedCancelled = calculateVerifiedBookingCommission({
    workspaceId: 'ws_test',
    booking: cancelledBooking,
    triggerPayment: verifiedPay1,
    allBookingPayments: [verifiedPay1],
    existingLedgerEntries: [],
    members: FIXTURE_MEMBERS,
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(blockedCancelled.ok, false);

  // Payment 1: 40% verified collection (₹12,00,000 / ₹30,00,000)
  // Gross pool = ₹4,00,000 (40,000,000p); 40% eligible pool = ₹1,60,000 (16,000,000p)
  // Chain: MM(50%) -> same-rank MM(0%) -> GM(80%, diff 30% rolling up SMM+DGM) -> SRED(100%, diff 20% rolling up CGM+DED+ED) -> CC(0%)
  const calc1Res = calculateVerifiedBookingCommission({
    workspaceId: 'ws_test',
    booking: FIXTURE_BOOKING,
    triggerPayment: verifiedPay1,
    allBookingPayments: [verifiedPay1],
    existingLedgerEntries: [],
    members: FIXTURE_MEMBERS,
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(calc1Res.ok, true);
  const calc1 = calc1Res.data!;
  assert.equal(calc1.aiInvolved, false);
  assert.equal(calc1.reconciled, true);
  assert.equal(calc1.cumulativeEligiblePoolPaise, 16000000);
  assert.equal(calc1.totalAllocatedPercent, 100);

  const sellerAlloc = calc1.allocations.find((a) => a.recipientMemberId === 'm_mm_seller')!;
  const sameRankAlloc = calc1.allocations.find((a) => a.recipientMemberId === 'm_mm_upline')!;
  const gmAlloc = calc1.allocations.find((a) => a.recipientMemberId === 'm_gm')!;
  const sredAlloc = calc1.allocations.find((a) => a.recipientMemberId === 'm_sred')!;
  const ccAlloc = calc1.allocations.find((a) => a.recipientMemberId === 'm_cc')!;

  assert.equal(sellerAlloc.differentialPercent, 50);
  assert.equal(sellerAlloc.deltaAllocatedPaise, 8000000); // ₹80,000
  assert.equal(sameRankAlloc.differentialPercent, 0);
  assert.equal(sameRankAlloc.status, 'SKIPPED_SAME_OR_LOWER');
  assert.equal(gmAlloc.differentialPercent, 30); // rolled up SMM+DGM
  assert.equal(gmAlloc.deltaAllocatedPaise, 4800000); // ₹48,000
  assert.equal(sredAlloc.differentialPercent, 20); // rolled up CGM+DED+ED
  assert.equal(sredAlloc.deltaAllocatedPaise, 3200000); // ₹32,000
  assert.equal(ccAlloc.deltaAllocatedPaise, 0);
  assert.equal(ccAlloc.status, 'SKIPPED_CC');

  // Create ledger entries from Payment 1
  const ledger1Res = createLedgerEntriesFromCalculation({
    calculation: calc1,
    existingEntries: [],
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(ledger1Res.ok, true);
  const ledger1 = ledger1Res.data!;
  assert.equal(ledger1.length, 3); // MM seller, GM, SRED (no CC, no same-rank MM)

  // Duplicate idempotency check: re-running same calculation yields zero duplicates
  const dupRes = createLedgerEntriesFromCalculation({
    calculation: calc1,
    existingEntries: ledger1,
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(dupRes.ok, false);

  // Payment 2: incremental +30% verified collection (₹9,00,000 -> cumulative 70% = ₹21,00,000)
  // Cumulative eligible pool = 70% of ₹4,00,000 = ₹2,80,000 (28,000,000p)
  // Incremental delta = ₹1,20,000 (12,000,000p) -> MM ₹60k, GM ₹36k, SRED ₹24k (ZERO duplication!)
  const verifiedPay2: Payment = {
    id: 'pay_2',
    paymentId: 'PAY-2',
    bookingId: FIXTURE_BOOKING.id,
    customerName: FIXTURE_BOOKING.customerName,
    amount: 900000,
    method: 'BANK_TRANSFER',
    reference: 'NEFT-2',
    status: 'VERIFIED',
    paidAt: '2026-06-15T10:00:00.000Z',
  };
  const calc2Res = calculateVerifiedBookingCommission({
    workspaceId: 'ws_test',
    booking: FIXTURE_BOOKING,
    triggerPayment: verifiedPay2,
    allBookingPayments: [verifiedPay1, verifiedPay2],
    existingLedgerEntries: ledger1,
    members: FIXTURE_MEMBERS,
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(calc2Res.ok, true);
  const calc2 = calc2Res.data!;
  assert.equal(calc2.trigger, 'INCREMENTAL_COLLECTION');
  assert.equal(calc2.collectionRatioBps, 7000);
  assert.equal(calc2.totalAllocatedPaise, 12000000); // Exact 30% incremental delta!
  assert.equal(
    calc2.allocations.find((a) => a.recipientMemberId === 'm_mm_seller')!.deltaAllocatedPaise,
    6000000
  );
  assert.equal(
    calc2.allocations.find((a) => a.recipientMemberId === 'm_gm')!.deltaAllocatedPaise,
    3600000
  );
  assert.equal(
    calc2.allocations.find((a) => a.recipientMemberId === 'm_sred')!.deltaAllocatedPaise,
    2400000
  );
});

test('8.3–8.9: end-to-end ledger RBAC, derived wallets, anti-self-approval, configurable tax, UTR payout, reconciliation, and analytics', () => {
  const verifiedPay: Payment = {
    id: 'pay_e2e',
    paymentId: 'PAY-E2E',
    bookingId: FIXTURE_BOOKING.id,
    customerName: FIXTURE_BOOKING.customerName,
    amount: 1500000, // 50% collection -> ₹2,00,000 eligible pool
    method: 'BANK_TRANSFER',
    reference: 'NEFT-E2E',
    status: 'VERIFIED',
    paidAt: '2026-07-01T10:00:00.000Z',
  };

  const calc = calculateVerifiedBookingCommission({
    workspaceId: 'ws_e2e',
    booking: FIXTURE_BOOKING,
    triggerPayment: verifiedPay,
    allBookingPayments: [verifiedPay],
    existingLedgerEntries: [],
    members: FIXTURE_MEMBERS,
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  }).data!;

  let ledger = createLedgerEntriesFromCalculation({
    calculation: calc,
    existingEntries: [],
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  }).data!;

  // 8.3 RBAC isolation: Customer sees 0, Agent sees only own, Manager sees downline team
  assert.equal(getFinanceCapabilities('CUSTOMER').canAccessFinanceHub, false);
  assert.equal(filterLedgerForRole(ledger, 'CUSTOMER', 'cust_1', FIXTURE_MEMBERS).length, 0);
  assert.equal(filterLedgerForRole(ledger, 'AGENT', 'm_mm_seller', FIXTURE_MEMBERS).length, 1);
  assert.equal(filterLedgerForRole(ledger, 'AGENT', 'm_other_agent', FIXTURE_MEMBERS).length, 0);
  // Manager m_gm sees own + m_mm_seller (2 entries), not m_sred
  assert.equal(filterLedgerForRole(ledger, 'MANAGER', 'm_gm', FIXTURE_MEMBERS).length, 2);

  // Formula-safe CSV export check
  const csv = buildCommissionLedgerCsv(ledger);
  assert.match(csv, /Ledger Ref/);
  assert.match(csv, /Selling Agent Gamma/);

  // 8.5 Anti-self-approval & manager team scope
  const sellerEntry = ledger.find((e) => e.recipientMemberId === 'm_mm_seller')!;
  const gmEntry = ledger.find((e) => e.recipientMemberId === 'm_gm')!;

  // Manager cannot approve their own commission
  const selfReview = reviewOrTransitionCommissionLedgerEntry({
    workspaceId: 'ws_e2e',
    entry: gmEntry,
    targetStatus: 'MANAGER_REVIEWED',
    notes: 'Self attempt',
    actorId: 'm_gm',
    actorName: 'GM',
    actorRole: 'MANAGER',
    members: FIXTURE_MEMBERS,
    existingApprovalCount: 0,
  });
  assert.equal(selfReview.ok, false);

  // Manager CAN review downline seller's entry
  const mgrReview = reviewOrTransitionCommissionLedgerEntry({
    workspaceId: 'ws_e2e',
    entry: sellerEntry,
    targetStatus: 'MANAGER_REVIEWED',
    notes: 'Verified booking and receipt',
    actorId: 'm_gm',
    actorName: 'GM',
    actorRole: 'MANAGER',
    members: FIXTURE_MEMBERS,
    existingApprovalCount: 0,
  });
  assert.equal(mgrReview.ok, true);

  // Chairman grants final approval on sellerEntry
  const finalApprove = reviewOrTransitionCommissionLedgerEntry({
    workspaceId: 'ws_e2e',
    entry: mgrReview.data!.updatedEntry,
    targetStatus: 'APPROVED',
    notes: 'Approved for settlement',
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    members: FIXTURE_MEMBERS,
    existingApprovalCount: 1,
  });
  assert.equal(finalApprove.ok, true);
  ledger = ledger.map((e) => (e.id === sellerEntry.id ? finalApprove.data!.updatedEntry : e));

  // 8.4 Derived wallet balances (never reads mutable client member.walletAvailable=0)
  const sellerMember = FIXTURE_MEMBERS.find((m) => m.id === 'm_mm_seller')!;
  const sellerWalletBefore = deriveWalletAccount({
    member: sellerMember,
    ledgerEntries: ledger,
    walletTransactions: [],
    payouts: [],
  });
  assert.equal(sellerWalletBefore.availableForSettlementPaise, 10000000); // ₹1,00,000 exact!
  assert.equal(sellerWalletBefore.pendingPaise, 0);

  // Anti-self-crediting & negative balance protection
  const selfCredit = createAuthorizedWalletAdjustment({
    workspaceId: 'ws_e2e',
    targetMember: sellerMember,
    direction: 'CREDIT',
    amountPaise: 50000,
    reason: 'Self credit attempt',
    currentDerivedWallet: sellerWalletBefore,
    actorId: 'm_mm_seller',
    actorName: 'Seller',
    actorRole: 'AGENT',
    members: FIXTURE_MEMBERS,
    existingTransactions: [],
  });
  assert.equal(selfCredit.ok, false);

  const overdraftDebit = createAuthorizedWalletAdjustment({
    workspaceId: 'ws_e2e',
    targetMember: sellerMember,
    direction: 'DEBIT',
    amountPaise: 99999999,
    reason: 'Overdraft test',
    currentDerivedWallet: sellerWalletBefore,
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    members: FIXTURE_MEMBERS,
    existingTransactions: [],
  });
  assert.equal(overdraftDebit.ok, false);

  // Opening/closing statement check
  const sampleTxn = createWalletTransactionEntry({
    workspaceId: 'ws_e2e',
    memberId: sellerMember.id,
    memberName: sellerMember.name,
    type: 'COMMISSION_PENDING_CREDIT',
    amountPaise: 10000000,
    sourceType: 'COMMISSION_LEDGER',
    sourceRefId: sellerEntry.ledgerRef,
    idempotencyKey: 'STMT_TEST_1',
    description: 'Commission credit',
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    existingTransactions: [],
  }).data!;
  const stmt = buildWalletStatement({
    member: sellerMember,
    walletTransactions: [sampleTxn],
    fromDate: '2026-01-01',
    toDate: '2026-12-31',
  });
  assert.equal(stmt.closingAvailablePaise, 10000000);

  // 8.6 Configurable Tax Rule (default estimate, no GST, zero fabricated GSTIN/PAN)
  const defaultTax = createDefaultTaxRuleConfig('ws_e2e');
  assert.equal(defaultTax.isOfficialCaApproved, false);
  assert.equal(defaultTax.gstRegistered, false);
  assert.equal(defaultTax.companyGstinConfigured, null);

  const taxEst = calculateTaxBreakdownPaise({
    grossCommissionPaise: 10000000,
    taxConfig: defaultTax,
  });
  assert.equal(taxEst.isEstimate, true);
  assert.equal(taxEst.tdsAmountPaise, 500000); // 5% configurable provisional
  assert.equal(taxEst.totalGstPaise, 0);
  assert.equal(taxEst.netPayablePaise, 9500000);

  // Versioned CA-approved config with GST intra-state CGST+SGST
  const caCfgRes = createVersionedTaxRuleConfig({
    workspaceId: 'ws_e2e',
    previousConfig: defaultTax,
    tdsApplicable: true,
    tdsSectionRef: 'Sec 194H',
    tdsRateBps: 500,
    tdsThresholdAnnualPaise: 1500000,
    gstRegistered: true,
    gstSupplyType: 'INTRA_STATE_CGST_SGST',
    gstTotalRateBps: 1800,
    isOfficialCaApproved: true,
    caConfirmationNote: 'CA Approved memo #2026-07',
    companyGstinConfigured: null, // Do not fabricate GSTIN
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    existingConfigCount: 1,
  });
  assert.equal(caCfgRes.ok, true);
  assert.equal(caCfgRes.data!.cgstRateBps, 900);
  assert.equal(caCfgRes.data!.sgstRateBps, 900);

  // 8.5 Settlement & Batch Settlement (never marks completed without UTR payout)
  const stlRes = createMemberSettlement({
    workspaceId: 'ws_e2e',
    member: sellerMember,
    ledgerEntries: ledger,
    taxConfig: defaultTax,
    existingSettlementCount: 0,
    existingTaxRecordCount: 0,
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    members: FIXTURE_MEMBERS,
  });
  assert.equal(stlRes.ok, true);
  const { settlement, taxDeduction } = stlRes.data!;
  assert.equal(settlement.status, 'APPROVED_FOR_PAYOUT');
  assert.equal(settlement.netPayablePaise, 9500000);
  assert.equal(taxDeduction.statutoryInvoiceIssued, false);

  // Mark ledger entry as SETTLEMENT_ELIGIBLE linked to settlement
  ledger = ledger.map((e) =>
    e.id === sellerEntry.id ? { ...e, status: 'SETTLEMENT_ELIGIBLE', settlementId: settlement.id } : e
  );

  // Also test batch creation with zero remaining eligible returns error cleanly
  const emptyBatchRes = createSettlementBatch({
    workspaceId: 'ws_e2e',
    title: 'Empty Batch',
    periodLabel: '2026-07',
    members: FIXTURE_MEMBERS,
    ledgerEntries: ledger,
    taxConfig: defaultTax,
    existingSettlementCount: 1,
    existingBatchCount: 0,
    existingTaxRecordCount: 1,
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(emptyBatchRes.ok, false);

  // 8.7 Payouts & honest PROVIDER_NOT_CONFIGURED bank adapter
  const bankAdapter = getBankDisbursementAdapterStatus();
  assert.equal(bankAdapter.status, 'PROVIDER_NOT_CONFIGURED');
  assert.equal(bankAdapter.configured, false);

  // CC member blocked from payouts
  const ccMember = FIXTURE_MEMBERS.find((m) => m.id === 'm_cc')!;
  const ccWallet = deriveWalletAccount({
    member: ccMember,
    ledgerEntries: ledger,
    walletTransactions: [],
    payouts: [],
  });
  const ccPayoutAttempt = createAgentPayoutRequest({
    workspaceId: 'ws_e2e',
    member: ccMember,
    derivedWallet: ccWallet,
    amountPaise: 10000,
    taxConfig: defaultTax,
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    existingPayoutCount: 0,
  });
  assert.equal(ccPayoutAttempt.ok, false);

  // Create payout linked to settlement
  const payoutRes = createAgentPayoutRequest({
    workspaceId: 'ws_e2e',
    member: sellerMember,
    derivedWallet: sellerWalletBefore,
    amountPaise: settlement.grossAmountPaise,
    taxConfig: defaultTax,
    settlement,
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    existingPayoutCount: 0,
  });
  assert.equal(payoutRes.ok, true);
  const payout = payoutRes.data!;

  // Marking PAID without real UTR is strictly blocked
  const noUtr = transitionPayoutStatus({
    payout,
    action: 'CONFIRM_PAID',
    utrReference: '123',
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    members: FIXTURE_MEMBERS,
  });
  assert.equal(noUtr.ok, false);

  // Confirm PAID with valid UTR
  const paidRes = transitionPayoutStatus({
    payout,
    action: 'CONFIRM_PAID',
    utrReference: 'HDFCR520260701998877',
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    members: FIXTURE_MEMBERS,
  });
  assert.equal(paidRes.ok, true);
  const paidPayout = paidRes.data!;
  assert.equal(paidPayout.status, 'PAID');

  // Update ledger entry to SETTLED after confirmed bank payout
  ledger = ledger.map((e) => (e.id === sellerEntry.id ? { ...e, status: 'SETTLED' } : e));

  // 8.8 Cross-ledger reconciliation MUST balance with 0 discrepancies
  const allWallets = deriveAllWalletAccounts({
    members: FIXTURE_MEMBERS,
    ledgerEntries: ledger,
    walletTransactions: [],
    payouts: [paidPayout],
  });

  const recon = runFinancialReconciliation({
    workspaceId: 'ws_e2e',
    bookings: [FIXTURE_BOOKING],
    payments: [verifiedPay],
    calculations: [calc],
    ledgerEntries: ledger,
    walletAccounts: allWallets,
    walletTransactions: [],
    settlements: [{ ...settlement, status: 'CONFIRMED_PAID', payoutId: paidPayout.id }],
    taxDeductions: [taxDeduction],
    payouts: [paidPayout],
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    existingReconciliationCount: 0,
  });
  assert.equal(recon.status, 'BALANCED');
  assert.equal(recon.discrepancyCount, 0);

  // Reconciliation MUST detect tampered tax net payable variance
  const tamperedRecon = runFinancialReconciliation({
    workspaceId: 'ws_e2e',
    bookings: [FIXTURE_BOOKING],
    payments: [verifiedPay],
    calculations: [calc],
    ledgerEntries: ledger,
    walletAccounts: allWallets,
    walletTransactions: [],
    settlements: [{ ...settlement, status: 'CONFIRMED_PAID', payoutId: paidPayout.id }],
    taxDeductions: [{ ...taxDeduction, netPayablePaise: taxDeduction.netPayablePaise + 100 }],
    payouts: [paidPayout],
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    existingReconciliationCount: 1,
  });
  assert.equal(tamperedRecon.status, 'DISCREPANCY_DETECTED');
  assert.equal(tamperedRecon.discrepancies.some((d) => d.code === 'TAX_NET_PAYABLE_MISMATCH'), true);

  // 8.3 Immutable reversal check
  const revRes = createReversalLedgerEntry({
    sourceEntry: gmEntry,
    existingEntries: ledger,
    reason: 'Audit reversal test',
    actorId: 'm_cc',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(revRes.ok, true);
  assert.equal(revRes.data!.amountPaise, -gmEntry.amountPaise);

  // 8.9 Role-scoped financial analytics & honest empty state
  const execAnalytics = buildFinancialAnalyticsSnapshot({
    role: 'CHAIRMAN',
    activeMemberId: 'm_cc',
    members: FIXTURE_MEMBERS,
    bookings: [FIXTURE_BOOKING],
    payments: [verifiedPay],
    calculations: [calc],
    ledgerEntries: ledger,
    settlements: [settlement],
    taxDeductions: [taxDeduction],
    payouts: [paidPayout],
  });
  assert.equal(execAnalytics.isEmpty, false);
  assert.equal(execAnalytics.verifiedCollectionsPaise, 150000000);
  assert.equal(execAnalytics.confirmedPayoutsNetPaise, 9500000);
  assert.equal(execAnalytics.rateColumnExposure.length, 5);
  assert.match(buildFinancialSummaryCsv(execAnalytics), /Verified Customer Collections/);

  const emptyCustomerAnalytics = buildFinancialAnalyticsSnapshot({
    role: 'CUSTOMER',
    activeMemberId: 'cust_1',
    members: FIXTURE_MEMBERS,
    bookings: [FIXTURE_BOOKING],
    payments: [verifiedPay],
    calculations: [calc],
    ledgerEntries: ledger,
    settlements: [settlement],
    taxDeductions: [taxDeduction],
    payouts: [paidPayout],
  });
  assert.equal(emptyCustomerAnalytics.isEmpty, true);
  assert.equal(emptyCustomerAnalytics.totalCommissionEarnedPaise, 0);

  // Anti-self-approval auth direct check
  assert.equal(
    checkFinanceApprovalAuth({
      actorId: 'm_sred',
      actorRole: 'SENIOR_MANAGEMENT',
      targetMemberId: 'm_sred',
      action: 'FINAL_APPROVE',
      members: FIXTURE_MEMBERS,
    }).allowed,
    false
  );
});

test('Chapter 8 documentation suite (9 docs) exists and is non-empty', () => {
  const requiredDocs = [
    'docs/FINANCIAL_MANAGEMENT_ARCHITECTURE.md',
    'docs/DIFFERENTIAL_COMMISSION_ENGINE.md',
    'docs/AGENT_COMMISSION_LEDGER.md',
    'docs/WALLET_AND_BALANCE_MANAGEMENT.md',
    'docs/COMMISSION_APPROVAL_AND_SETTLEMENT.md',
    'docs/TAX_TDS_GST_MANAGEMENT.md',
    'docs/AGENT_PAYOUT_MANAGEMENT.md',
    'docs/FINANCIAL_RECONCILIATION_AND_AUDIT.md',
    'docs/FINANCIAL_ANALYTICS_AND_STATEMENTS.md',
  ];

  for (const rel of requiredDocs) {
    const abs = path.resolve(process.cwd(), rel);
    assert.equal(fs.existsSync(abs), true, `Missing Chapter 8 doc: ${rel}`);
    const content = fs.readFileSync(abs, 'utf8');
    assert.ok(content.trim().length > 200, `Chapter 8 doc is unexpectedly short: ${rel}`);
  }
});
