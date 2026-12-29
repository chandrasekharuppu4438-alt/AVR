import type { CadreRank, CommissionRateColumn, UserRole } from './aja';

/**
 * Chapter 8 — Financial Management, Commission Calculation and Agent Earnings
 * Authoritative monetary amounts are stored as exact integer paise (1 INR = 100 paise)
 * to eliminate IEEE-754 floating-point drift across calculations, ledgers, wallets,
 * tax deductions, settlements, payouts, and reconciliations.
 */

export type PaiseAmount = number;

export type FinanceWorkspaceScope = string;

export type CommissionCalculationTrigger =
  | 'VERIFIED_PAYMENT'
  | 'INCREMENTAL_COLLECTION'
  | 'RECALCULATION_ADJUSTMENT';

export type CommissionLedgerStatus =
  | 'PENDING'
  | 'MANAGER_REVIEWED'
  | 'APPROVED'
  | 'SETTLEMENT_ELIGIBLE'
  | 'SETTLED'
  | 'REJECTED'
  | 'RETURNED_FOR_CORRECTION'
  | 'REVERSED';

export type LegacyFirestoreCommissionStatus = 'PENDING' | 'APPROVED' | 'REVERSED';

export type CommissionLedgerEntryType =
  | 'COMMISSION_ALLOCATION'
  | 'RECALCULATION_ADJUSTMENT'
  | 'REVERSAL';

export type WalletLedgerTxnType =
  | 'COMMISSION_PENDING_CREDIT'
  | 'COMMISSION_APPROVED_MOVE'
  | 'SETTLEMENT_AVAILABLE_MOVE'
  | 'PAYOUT_RESERVE_DEBIT'
  | 'PAYOUT_CONFIRMED_DEBIT'
  | 'PAYOUT_FAILURE_RESTORE'
  | 'COMMISSION_REVERSAL_DEBIT'
  | 'AUTHORIZED_ADJUSTMENT_CREDIT'
  | 'AUTHORIZED_ADJUSTMENT_DEBIT';

export type SettlementStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED_FOR_PAYOUT'
  | 'DISBURSEMENT_PENDING'
  | 'CONFIRMED_PAID'
  | 'REJECTED'
  | 'REVERSED';

export type FinancialPayoutStatus =
  | 'REQUESTED'
  | 'APPROVED'
  | 'DISBURSEMENT_PENDING'
  | 'PAID'
  | 'FAILED'
  | 'REJECTED'
  | 'REVERSED';

export type TaxApplicabilityStatus =
  | 'APPLICABLE'
  | 'EXEMPT'
  | 'PENDING_CA_CONFIRMATION'
  | 'NOT_REGISTERED';

export type GstSupplyType = 'INTRA_STATE_CGST_SGST' | 'INTER_STATE_IGST' | 'NOT_APPLICABLE';

export interface RoundingPolicySummary {
  mode: 'FLOOR_TO_PAISE_REMAINDER_TO_COMPANY';
  roundingRemainderPaise: PaiseAmount;
  reconciled: boolean;
}

export interface CommissionAllocationItem {
  id: string;
  recipientMemberId: string;
  recipientName: string;
  rank: CadreRank;
  cumulativePercent: number;
  differentialPercent: number;
  ratePerSqYdPaise: PaiseAmount;
  cumulativeEligiblePaise: PaiseAmount;
  previouslyAllocatedPaise: PaiseAmount;
  deltaAllocatedPaise: PaiseAmount;
  status: 'ELIGIBLE' | 'SKIPPED_CC' | 'SKIPPED_SAME_OR_LOWER' | 'ZERO_DELTA';
  note: string;
}

export interface CommissionCalculation {
  id: string;
  calculationRef: string;
  workspaceId: string;
  bookingId: string;
  bookingRef: string;
  ventureId: string;
  plotNumber: string;
  paymentId: string;
  paymentRef: string;
  trigger: CommissionCalculationTrigger;
  areaSqYd: number;
  rateColumnInr: CommissionRateColumn;
  agreementAmountPaise: PaiseAmount;
  verifiedPaymentAmountPaise: PaiseAmount;
  cumulativeVerifiedPaidPaise: PaiseAmount;
  collectionRatioBps: number; // 0..10000 basis points (10000 = 100.00%)
  grossPoolTotalPaise: PaiseAmount;
  cumulativeEligiblePoolPaise: PaiseAmount;
  previousEligiblePoolPaise: PaiseAmount;
  incrementalEligiblePoolPaise: PaiseAmount;
  totalAllocatedPercent: number;
  totalAllocatedPaise: PaiseAmount;
  companyRetainedPercent: number;
  companyRetainedBasePaise: PaiseAmount;
  roundingRemainderPaise: PaiseAmount;
  companyRetainedTotalPaise: PaiseAmount;
  roundingPolicy: RoundingPolicySummary;
  allocations: CommissionAllocationItem[];
  reconciled: boolean;
  /** Governance guard: AI is never permitted to run or approve commission math */
  aiInvolved: false;
  deterministicEngineVersion: string;
  supersedesCalculationId?: string;
  recalculationReason?: string;
  createdByActorId: string;
  createdByActorName: string;
  createdByRole: UserRole;
  createdAt: string;
}

export interface CommissionLedgerEntry {
  id: string;
  ledgerRef: string;
  idempotencyKey: string;
  workspaceId: string;
  calculationId: string;
  bookingId: string;
  bookingRef: string;
  ventureId: string;
  plotNumber: string;
  paymentId: string;
  recipientMemberId: string;
  recipientName: string;
  rank: CadreRank;
  entryType: CommissionLedgerEntryType;
  differentialPercent: number;
  cumulativePercent: number;
  eligiblePoolDeltaPaise: PaiseAmount;
  /** Signed integer paise: positive for earned credit, negative for reversal/downward adjustment */
  amountPaise: PaiseAmount;
  status: CommissionLedgerStatus;
  statusHistory: FinancialStatusTransition[];
  sourceEntryId?: string;
  settlementId?: string;
  settlementBatchId?: string;
  taxDeductionId?: string;
  adjustmentReason?: string;
  createdByActorId: string;
  createdByActorName: string;
  createdByRole: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialStatusTransition {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  timestamp: string;
  reason?: string;
}

export interface AgentEarningSummary {
  memberId: string;
  memberName: string;
  rank: CadreRank;
  entryCount: number;
  grossEarnedPaise: PaiseAmount;
  pendingPaise: PaiseAmount;
  managerReviewedPaise: PaiseAmount;
  approvedPaise: PaiseAmount;
  settlementEligiblePaise: PaiseAmount;
  settledPaise: PaiseAmount;
  reversedPaise: PaiseAmount;
  adjustedNetPaise: PaiseAmount;
  remainingPayablePaise: PaiseAmount;
}

export interface FinancialWalletTxn {
  id: string;
  txnRef: string;
  idempotencyKey: string;
  workspaceId: string;
  memberId: string;
  memberName: string;
  type: WalletLedgerTxnType;
  /** Signed paise delta for audit trail */
  amountPaise: PaiseAmount;
  sourceType: 'COMMISSION_LEDGER' | 'SETTLEMENT' | 'PAYOUT' | 'AUTHORIZED_ADJUSTMENT' | 'LEGACY_OPENING';
  sourceRefId: string;
  description: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  createdAt: string;
}

export interface WalletAccountDerived {
  memberId: string;
  memberName: string;
  rank: CadreRank;
  bankMasked: string;
  kycStatus: 'VERIFIED' | 'PENDING' | 'REJECTED';
  /** Strictly derived from immutable ledger entries + wallet transactions + payouts */
  pendingPaise: PaiseAmount;
  approvedPaise: PaiseAmount;
  availableForSettlementPaise: PaiseAmount;
  reservedForPayoutPaise: PaiseAmount;
  paidSettledPaise: PaiseAmount;
  reversedPaise: PaiseAmount;
  adjustedNetPaise: PaiseAmount;
  totalLifetimeNetPaise: PaiseAmount;
  isCommissionEligible: boolean;
  reconciledAgainstLedger: boolean;
  lastActivityAt: string | null;
}

export interface WalletStatementSummary {
  memberId: string;
  memberName: string;
  fromDate: string;
  toDate: string;
  openingAvailablePaise: PaiseAmount;
  periodCreditsPaise: PaiseAmount;
  periodDebitsPaise: PaiseAmount;
  periodReversalsPaise: PaiseAmount;
  closingAvailablePaise: PaiseAmount;
  transactions: FinancialWalletTxn[];
}

export interface FinancialApprovalRecord {
  id: string;
  approvalRef: string;
  workspaceId: string;
  entityType: 'COMMISSION_LEDGER' | 'SETTLEMENT' | 'SETTLEMENT_BATCH' | 'PAYOUT' | 'TAX_CONFIG' | 'ADJUSTMENT';
  entityId: string;
  decision: 'MANAGER_REVIEWED' | 'APPROVED' | 'SETTLEMENT_ELIGIBLE' | 'REJECTED' | 'RETURNED_FOR_CORRECTION' | 'REVERSED';
  previousStatus: string;
  nextStatus: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  notes: string;
  timestamp: string;
}

export interface SettlementRecord {
  id: string;
  settlementRef: string;
  workspaceId: string;
  batchId?: string;
  memberId: string;
  memberName: string;
  rank: CadreRank;
  ledgerEntryIds: string[];
  grossAmountPaise: PaiseAmount;
  tdsAmountPaise: PaiseAmount;
  gstAmountPaise: PaiseAmount;
  netPayablePaise: PaiseAmount;
  taxRuleVersion: string;
  taxIsEstimate: boolean;
  status: SettlementStatus;
  payoutId?: string;
  bankConfirmationRef?: string;
  createdByActorId: string;
  createdByActorName: string;
  createdByRole: UserRole;
  approvedByActorId?: string;
  approvedByActorName?: string;
  approvedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SettlementBatch {
  id: string;
  batchRef: string;
  workspaceId: string;
  title: string;
  periodLabel: string;
  settlementIds: string[];
  memberCount: number;
  totalGrossPaise: PaiseAmount;
  totalTdsPaise: PaiseAmount;
  totalGstPaise: PaiseAmount;
  totalNetPayablePaise: PaiseAmount;
  status: SettlementStatus;
  createdByActorId: string;
  createdByActorName: string;
  createdByRole: UserRole;
  approvedByActorId?: string;
  approvedByActorName?: string;
  approvedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaxRuleConfig {
  id: string;
  version: string;
  workspaceId: string;
  effectiveFrom: string;
  /** Configurable; NEVER assumes an unverified universal statutory rate */
  tdsApplicable: boolean;
  tdsSectionRef: string;
  tdsRateBps: number; // e.g. 500 = 5.00%, 0 if pending/exempt
  tdsThresholdAnnualPaise: PaiseAmount;
  /** GST is disabled/unregistered by default unless verified CA configuration enables it */
  gstRegistered: boolean;
  gstSupplyType: GstSupplyType;
  gstTotalRateBps: number; // e.g. 1800 = 18.00% when registered, 0 when unregistered
  cgstRateBps: number;
  sgstRateBps: number;
  igstRateBps: number;
  /** Explicit governance flags: prevents issuing statutory claims without CA approval */
  isOfficialCaApproved: boolean;
  caConfirmationNote: string;
  companyGstinConfigured: string | null; // Must remain null unless explicitly provided by authorized user
  updatedByActorId: string;
  updatedByActorName: string;
  updatedAt: string;
}

export interface TaxDeductionRecord {
  id: string;
  taxRecordRef: string;
  workspaceId: string;
  settlementId: string;
  payoutId?: string;
  memberId: string;
  memberName: string;
  financialYear: string;
  taxRuleVersion: string;
  tdsStatus: TaxApplicabilityStatus;
  tdsSectionRef: string;
  tdsRateBps: number;
  grossCommissionPaise: PaiseAmount;
  tdsAmountPaise: PaiseAmount;
  gstRegistered: boolean;
  gstSupplyType: GstSupplyType;
  cgstAmountPaise: PaiseAmount;
  sgstAmountPaise: PaiseAmount;
  igstAmountPaise: PaiseAmount;
  totalGstPaise: PaiseAmount;
  netPayablePaise: PaiseAmount;
  isEstimate: boolean;
  statutoryInvoiceIssued: false;
  challanRef?: string;
  certificateRef?: string;
  panProvidedStatus: 'NOT_PROVIDED' | 'MASKED_VERIFIED';
  correctionNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialPayoutRecord {
  id: string;
  payoutRef: string;
  workspaceId: string;
  settlementId?: string;
  batchId?: string;
  memberId: string;
  memberName: string;
  rank: CadreRank;
  bankMasked: string;
  grossAmountPaise: PaiseAmount;
  tdsAmountPaise: PaiseAmount;
  netPayablePaise: PaiseAmount;
  taxRuleVersion: string;
  taxIsEstimate: boolean;
  status: FinancialPayoutStatus;
  utrReference?: string;
  disbursementChannel: 'MANUAL_BANK_UTR' | 'BANK_ADAPTER_NOT_CONFIGURED';
  failureReason?: string;
  reversalReason?: string;
  requestedByActorId: string;
  requestedByActorName: string;
  requestedAt: string;
  approvedByActorId?: string;
  approvedByActorName?: string;
  approvedAt?: string;
  confirmedByActorId?: string;
  confirmedByActorName?: string;
  confirmedPaidAt?: string;
  updatedAt: string;
}

export interface BankDisbursementAdapterStatus {
  providerType: 'BANK_DISBURSEMENT';
  status: 'PROVIDER_NOT_CONFIGURED';
  configured: false;
  message: string;
  checkedAt: string;
}

export interface ReconciliationDiscrepancy {
  id: string;
  code:
    | 'POOL_VS_ALLOCATION_MISMATCH'
    | 'LEDGER_VS_WALLET_MISMATCH'
    | 'SETTLEMENT_VS_PAYOUT_MISMATCH'
    | 'TAX_NET_PAYABLE_MISMATCH'
    | 'UNRECONCILED_CALCULATION'
    | 'CC_NONZERO_VIOLATION';
  severity: 'CRITICAL' | 'WARNING';
  entityRef: string;
  expectedPaise: PaiseAmount;
  actualPaise: PaiseAmount;
  variancePaise: PaiseAmount;
  description: string;
}

export interface ReconciliationRecord {
  id: string;
  reconciliationRef: string;
  workspaceId: string;
  runAt: string;
  runByActorId: string;
  runByActorName: string;
  runByRole: UserRole;
  verifiedCollectionsPaise: PaiseAmount;
  totalEligibleCommissionPoolPaise: PaiseAmount;
  totalAllocatedCommissionPaise: PaiseAmount;
  totalCompanyRetainedPaise: PaiseAmount;
  totalRoundingRemainderPaise: PaiseAmount;
  totalLedgerNetPaise: PaiseAmount;
  totalWalletDerivedSumPaise: PaiseAmount;
  totalTaxWithheldPaise: PaiseAmount;
  totalConfirmedPayoutsNetPaise: PaiseAmount;
  totalPendingPayoutsNetPaise: PaiseAmount;
  discrepancyCount: number;
  discrepancies: ReconciliationDiscrepancy[];
  status: 'BALANCED' | 'DISCREPANCY_DETECTED';
  notes: string;
}

export interface FinancialAuditRecord {
  id: string;
  workspaceId: string;
  entityType:
    | 'COMMISSION_CALCULATION'
    | 'COMMISSION_LEDGER'
    | 'WALLET'
    | 'APPROVAL'
    | 'SETTLEMENT'
    | 'SETTLEMENT_BATCH'
    | 'TAX_CONFIG'
    | 'TAX_DEDUCTION'
    | 'PAYOUT'
    | 'RECONCILIATION';
  entityId: string;
  action: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  previousState?: string;
  nextState?: string;
  amountPaise?: PaiseAmount;
  timestamp: string;
  details: string;
}

export interface FinanceActionResult<T = unknown> {
  ok: boolean;
  error?: string;
  data?: T;
}
