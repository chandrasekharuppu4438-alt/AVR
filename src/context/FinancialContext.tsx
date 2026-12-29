import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { CommissionEntry, Member, PayoutRequest } from '../types/aja';
import type {
  AgentEarningSummary,
  CommissionCalculation,
  CommissionLedgerEntry,
  CommissionLedgerStatus,
  FinanceActionResult,
  FinancialApprovalRecord,
  FinancialAuditRecord,
  FinancialPayoutRecord,
  FinancialWalletTxn,
  GstSupplyType,
  PaiseAmount,
  ReconciliationRecord,
  SettlementBatch,
  SettlementRecord,
  TaxDeductionRecord,
  TaxRuleConfig,
  WalletAccountDerived,
} from '../types/finance';
import { useAjaStore } from './AjaStoreContext';
import { useFirebaseAuth } from './FirebaseAuthContext';
import { useBookingStore } from './BookingContext';
import {
  mapLegacyCommissionStatusToLedgerStatus,
  isFirestoreCommissionRankAllowed,
} from '../lib/finance/financeFirestoreConfig';
import {
  filterBatchesForRole,
  filterCalculationsForRole,
  filterFinancialAuditsForRole,
  filterLedgerForRole,
  filterPayoutsForRole,
  filterReconciliationsForRole,
  filterSettlementsForRole,
  filterTaxDeductionsForRole,
  filterWalletsForRole,
  getFinanceCapabilities,
} from '../lib/finance/financePermissions';
import { calculateVerifiedBookingCommission } from '../lib/finance/commissionCalculationService';
import {
  buildAgentEarningSummaries,
  createLedgerEntriesFromCalculation,
  createReversalLedgerEntry,
} from '../lib/finance/commissionLedgerService';
import {
  createAuthorizedWalletAdjustment,
  createWalletTransactionEntry,
  deriveAllWalletAccounts,
} from '../lib/finance/walletService';
import {
  createMemberSettlement,
  createSettlementBatch,
  reviewOrTransitionCommissionLedgerEntry,
} from '../lib/finance/settlementService';
import {
  createDefaultTaxRuleConfig,
  createTaxDeductionRecord,
  createVersionedTaxRuleConfig,
  updateTaxFilingMetadata,
} from '../lib/finance/taxManagementService';
import {
  createAgentPayoutRequest,
  getBankDisbursementAdapterStatus,
  transitionPayoutStatus,
} from '../lib/finance/payoutService';
import { runFinancialReconciliation } from '../lib/finance/reconciliationService';
import {
  buildFinancialAnalyticsSnapshot,
  type FinancialAnalyticsSnapshot,
} from '../lib/finance/financialAnalyticsService';
import { getCurrentIndianFinancialYear, rupeesToPaise } from '../lib/finance/moneyMath';

const FINANCE_STORAGE_KEY = 'aja_financial_mgmt_v1';

interface PersistedFinanceState {
  calculations: CommissionCalculation[];
  ledgerEntries: CommissionLedgerEntry[];
  walletTransactions: FinancialWalletTxn[];
  approvals: FinancialApprovalRecord[];
  settlements: SettlementRecord[];
  settlementBatches: SettlementBatch[];
  taxConfigs: TaxRuleConfig[];
  taxDeductions: TaxDeductionRecord[];
  payouts: FinancialPayoutRecord[];
  reconciliations: ReconciliationRecord[];
  audits: FinancialAuditRecord[];
  hydratedLegacyCommissionIds: string[];
  hydratedLegacyPayoutIds: string[];
}

function loadInitialFinanceState(workspaceId: string): PersistedFinanceState {
  const defaultTax = createDefaultTaxRuleConfig(workspaceId);
  try {
    const raw = localStorage.getItem(FINANCE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedFinanceState>;
      return {
        calculations: parsed.calculations ?? [],
        ledgerEntries: parsed.ledgerEntries ?? [],
        walletTransactions: parsed.walletTransactions ?? [],
        approvals: parsed.approvals ?? [],
        settlements: parsed.settlements ?? [],
        settlementBatches: parsed.settlementBatches ?? [],
        taxConfigs:
          parsed.taxConfigs && parsed.taxConfigs.length > 0 ? parsed.taxConfigs : [defaultTax],
        taxDeductions: parsed.taxDeductions ?? [],
        payouts: parsed.payouts ?? [],
        reconciliations: parsed.reconciliations ?? [],
        audits: parsed.audits ?? [],
        hydratedLegacyCommissionIds: parsed.hydratedLegacyCommissionIds ?? [],
        hydratedLegacyPayoutIds: parsed.hydratedLegacyPayoutIds ?? [],
      };
    }
  } catch {
    // Fallback to clean state
  }
  return {
    calculations: [],
    ledgerEntries: [],
    walletTransactions: [],
    approvals: [],
    settlements: [],
    settlementBatches: [],
    taxConfigs: [defaultTax],
    taxDeductions: [],
    payouts: [],
    reconciliations: [],
    audits: [],
    hydratedLegacyCommissionIds: [],
    hydratedLegacyPayoutIds: [],
  };
}

interface FinancialContextValue {
  workspaceId: string;
  activeTaxConfig: TaxRuleConfig;
  taxConfigs: TaxRuleConfig[];
  allCalculations: CommissionCalculation[];
  scopedCalculations: CommissionCalculation[];
  allLedgerEntries: CommissionLedgerEntry[];
  scopedLedgerEntries: CommissionLedgerEntry[];
  agentEarningSummaries: AgentEarningSummary[];
  allWalletAccounts: WalletAccountDerived[];
  scopedWalletAccounts: WalletAccountDerived[];
  walletTransactions: FinancialWalletTxn[];
  approvals: FinancialApprovalRecord[];
  allSettlements: SettlementRecord[];
  scopedSettlements: SettlementRecord[];
  scopedBatches: SettlementBatch[];
  scopedTaxDeductions: TaxDeductionRecord[];
  allPayouts: FinancialPayoutRecord[];
  scopedPayouts: FinancialPayoutRecord[];
  scopedReconciliations: ReconciliationRecord[];
  scopedAudits: FinancialAuditRecord[];
  analyticsSnapshot: FinancialAnalyticsSnapshot;
  bankAdapterStatus: ReturnType<typeof getBankDisbursementAdapterStatus>;

  // 8.2 Commission calculation & recalculation
  runCommissionForVerifiedPayment: (input: {
    bookingId: string;
    paymentId: string;
    recalculationReason?: string;
    supersedesCalculationId?: string;
  }) => FinanceActionResult<{
    calculation: CommissionCalculation;
    createdEntries: CommissionLedgerEntry[];
  }>;

  // 8.3 Ledger reversal
  reverseCommissionLedgerEntry: (input: {
    entryId: string;
    reason: string;
  }) => FinanceActionResult<CommissionLedgerEntry>;

  // 8.4 Wallet authorized adjustment
  recordWalletAdjustment: (input: {
    memberId: string;
    direction: 'CREDIT' | 'DEBIT';
    amountInr: number;
    reason: string;
  }) => FinanceActionResult<FinancialWalletTxn>;

  // 8.5 Commission approval & settlements
  transitionLedgerApproval: (input: {
    entryId: string;
    targetStatus: Exclude<CommissionLedgerStatus, 'PENDING' | 'SETTLED'>;
    notes: string;
  }) => FinanceActionResult<CommissionLedgerEntry>;
  createSettlementForMember: (input: {
    memberId: string;
    notes?: string;
  }) => FinanceActionResult<SettlementRecord>;
  createBatchSettlement: (input: {
    title: string;
    periodLabel: string;
    notes?: string;
  }) => FinanceActionResult<SettlementBatch>;

  // 8.6 Tax rule configuration & filing metadata
  updateTaxConfiguration: (input: {
    tdsApplicable: boolean;
    tdsSectionRef: string;
    tdsRatePercent: number;
    tdsThresholdAnnualInr: number;
    gstRegistered: boolean;
    gstSupplyType: GstSupplyType;
    gstTotalRatePercent: number;
    isOfficialCaApproved: boolean;
    caConfirmationNote: string;
    companyGstinConfigured: string | null;
  }) => FinanceActionResult<TaxRuleConfig>;
  saveTaxFilingMetadata: (input: {
    taxRecordId: string;
    challanRef?: string;
    certificateRef?: string;
    correctionNotes?: string;
  }) => FinanceActionResult<TaxDeductionRecord>;

  // 8.7 Agent payouts
  submitAgentPayoutRequest: (input: {
    memberId: string;
    amountInr: number;
    settlementId?: string;
  }) => FinanceActionResult<FinancialPayoutRecord>;
  processPayoutAction: (input: {
    payoutId: string;
    action: 'APPROVE' | 'CONFIRM_PAID' | 'MARK_FAILED' | 'REJECT' | 'REVERSE';
    utrReference?: string;
    reason?: string;
  }) => FinanceActionResult<FinancialPayoutRecord>;

  // 8.8 Financial reconciliation
  executeFinancialReconciliation: (notes?: string) => FinanceActionResult<ReconciliationRecord>;
}

const FinancialContext = createContext<FinancialContextValue | null>(null);

function convertLegacyCommissionToLedgerEntry(
  legacy: CommissionEntry,
  workspaceId: string,
  bookingRef: string,
  ventureId: string,
  plotNumber: string
): CommissionLedgerEntry | null {
  if (!isFirestoreCommissionRankAllowed(legacy.rank)) return null;
  const mappedStatus = mapLegacyCommissionStatusToLedgerStatus(legacy.status);
  const amountPaise = rupeesToPaise(legacy.commissionAmount);
  return {
    id: `led_legacy_${legacy.id}`,
    ledgerRef: legacy.commissionId,
    idempotencyKey: `${legacy.bookingId}::${legacy.paymentId}::${legacy.recipientMemberId}::ALLOC`,
    workspaceId,
    calculationId: `calc_legacy_${legacy.bookingId}_${legacy.paymentId}`,
    bookingId: legacy.bookingId,
    bookingRef,
    ventureId,
    plotNumber,
    paymentId: legacy.paymentId,
    recipientMemberId: legacy.recipientMemberId,
    recipientName: legacy.recipientName,
    rank: legacy.rank,
    entryType: 'COMMISSION_ALLOCATION',
    differentialPercent: legacy.differentialPercent,
    cumulativePercent: legacy.differentialPercent,
    eligiblePoolDeltaPaise: rupeesToPaise(legacy.eligiblePoolAmount),
    amountPaise,
    status: mappedStatus,
    statusHistory: [
      {
        id: `st_legacy_${legacy.id}`,
        fromStatus: null,
        toStatus: mappedStatus,
        actorId: 'LEGACY_SYNC',
        actorName: 'Baseline Ledger Sync',
        actorRole: 'CHAIRMAN',
        timestamp: legacy.approvedAt ?? legacy.createdAt,
        reason: 'Hydrated deterministically from existing verified commission ledger record.',
      },
    ],
    createdByActorId: 'LEGACY_SYNC',
    createdByActorName: 'Baseline Ledger Sync',
    createdByRole: 'CHAIRMAN',
    createdAt: legacy.createdAt,
    updatedAt: legacy.approvedAt ?? legacy.createdAt,
  };
}

function convertLegacyPayoutToFinancialPayout(
  legacy: PayoutRequest,
  workspaceId: string
): FinancialPayoutRecord | null {
  if (legacy.rank === 'CC') return null;
  return {
    id: `pay_legacy_${legacy.id}`,
    payoutRef: legacy.payoutId,
    workspaceId,
    memberId: legacy.memberId,
    memberName: legacy.memberName,
    rank: legacy.rank,
    bankMasked: legacy.bankMasked,
    grossAmountPaise: rupeesToPaise(legacy.amount),
    tdsAmountPaise: rupeesToPaise(legacy.tdsAmount),
    netPayablePaise: rupeesToPaise(legacy.netPayable),
    taxRuleVersion: 'TAX-CFG-v1.0-ESTIMATE',
    taxIsEstimate: true,
    status: legacy.status,
    utrReference: legacy.utrReference,
    disbursementChannel: 'MANUAL_BANK_UTR',
    requestedByActorId: legacy.memberId,
    requestedByActorName: legacy.memberName,
    requestedAt: legacy.requestedAt,
    confirmedPaidAt: legacy.status === 'PAID' ? legacy.processedAt : undefined,
    updatedAt: legacy.processedAt ?? legacy.requestedAt,
  };
}

export function FinancialProvider({ children }: { children: React.ReactNode }) {
  const store = useAjaStore();
  const { user } = useFirebaseAuth();
  const bookingStore = useBookingStore();

  const workspaceId = user?.uid ? `ws_${user.uid}` : 'ws_default';
  const [state, setState] = useState<PersistedFinanceState>(() =>
    loadInitialFinanceState(workspaceId)
  );

  // Persist changes to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [state]);

  // Deterministically hydrate any un-ingested legacy commissions/payouts from AjaStoreContext
  useEffect(() => {
    const newCommissions = store.commissions.filter(
      (c) => !state.hydratedLegacyCommissionIds.includes(c.id)
    );
    const newPayouts = store.payouts.filter(
      (p) => !state.hydratedLegacyPayoutIds.includes(p.id)
    );

    if (newCommissions.length === 0 && newPayouts.length === 0) return;

    setState((prev) => {
      const bookingById = new Map(store.bookings.map((b) => [b.id, b]));
      const existingKeys = new Set(prev.ledgerEntries.map((e) => e.idempotencyKey));
      const addedLedger: CommissionLedgerEntry[] = [];
      const addedWalletTxns: FinancialWalletTxn[] = [];

      for (const c of newCommissions) {
        if (prev.hydratedLegacyCommissionIds.includes(c.id)) continue;
        const b = bookingById.get(c.bookingId);
        const converted = convertLegacyCommissionToLedgerEntry(
          c,
          workspaceId,
          b?.bookingId ?? c.bookingId,
          b?.ventureId ?? '',
          b?.plotNumber ?? ''
        );
        if (converted && !existingKeys.has(converted.idempotencyKey)) {
          existingKeys.add(converted.idempotencyKey);
          addedLedger.push(converted);
          const txnRes = createWalletTransactionEntry({
            workspaceId,
            memberId: converted.recipientMemberId,
            memberName: converted.recipientName,
            type:
              converted.status === 'APPROVED'
                ? 'COMMISSION_APPROVED_MOVE'
                : 'COMMISSION_PENDING_CREDIT',
            amountPaise: converted.amountPaise,
            sourceType: 'LEGACY_OPENING',
            sourceRefId: converted.ledgerRef,
            idempotencyKey: `LEGACY_OPENING::${converted.id}`,
            description: `Opening ledger sync from ${converted.ledgerRef} (${converted.bookingRef})`,
            actorId: 'LEGACY_SYNC',
            actorName: 'Baseline Ledger Sync',
            actorRole: 'CHAIRMAN',
            existingTransactions: [...prev.walletTransactions, ...addedWalletTxns],
          });
          if (txnRes.ok && txnRes.data) {
            addedWalletTxns.push(txnRes.data);
          }
        }
      }

      const addedPayouts: FinancialPayoutRecord[] = [];
      const addedTaxRecords: TaxDeductionRecord[] = [];
      const existingPayoutIds = new Set(prev.payouts.map((p) => p.id));

      for (const p of newPayouts) {
        if (prev.hydratedLegacyPayoutIds.includes(p.id)) continue;
        const converted = convertLegacyPayoutToFinancialPayout(p, workspaceId);
        if (converted && !existingPayoutIds.has(converted.id)) {
          existingPayoutIds.add(converted.id);
          addedPayouts.push(converted);
          if (converted.tdsAmountPaise > 0) {
            addedTaxRecords.push({
              id: `taxrec_legacy_${p.id}`,
              taxRecordRef: `TAX-LEG-${p.payoutId}`,
              workspaceId,
              settlementId: `stl_legacy_${p.id}`,
              payoutId: converted.id,
              memberId: converted.memberId,
              memberName: converted.memberName,
              financialYear: getCurrentIndianFinancialYear(),
              taxRuleVersion: converted.taxRuleVersion,
              tdsStatus: 'PENDING_CA_CONFIRMATION',
              tdsSectionRef: 'Pending CA Confirmation (DEC-03)',
              tdsRateBps:
                converted.grossAmountPaise > 0
                  ? Math.round((converted.tdsAmountPaise * 10000) / converted.grossAmountPaise)
                  : 0,
              grossCommissionPaise: converted.grossAmountPaise,
              tdsAmountPaise: converted.tdsAmountPaise,
              gstRegistered: false,
              gstSupplyType: 'NOT_APPLICABLE',
              cgstAmountPaise: 0,
              sgstAmountPaise: 0,
              igstAmountPaise: 0,
              totalGstPaise: 0,
              netPayablePaise: converted.netPayablePaise,
              isEstimate: true,
              statutoryInvoiceIssued: false,
              panProvidedStatus: 'MASKED_VERIFIED',
              createdAt: converted.requestedAt,
              updatedAt: converted.updatedAt,
            });
          }
        }
      }

      return {
        ...prev,
        ledgerEntries: [...addedLedger, ...prev.ledgerEntries],
        walletTransactions: [...addedWalletTxns, ...prev.walletTransactions],
        payouts: [...addedPayouts, ...prev.payouts],
        taxDeductions: [...addedTaxRecords, ...prev.taxDeductions],
        hydratedLegacyCommissionIds: [
          ...prev.hydratedLegacyCommissionIds,
          ...newCommissions.map((c) => c.id),
        ],
        hydratedLegacyPayoutIds: [
          ...prev.hydratedLegacyPayoutIds,
          ...newPayouts.map((p) => p.id),
        ],
      };
    });
  }, [store.commissions, store.payouts, store.bookings, workspaceId, state.hydratedLegacyCommissionIds, state.hydratedLegacyPayoutIds]);

  const activeActor = useMemo(() => {
    const member = store.members.find((m) => m.id === store.activeMemberId);
    return {
      actorId: store.activeMemberId,
      actorName: member?.name ?? user?.displayName ?? store.activeRole,
      actorRole: store.activeRole,
    };
  }, [store.members, store.activeMemberId, store.activeRole, user?.displayName]);

  const activeTaxConfig = useMemo(
    () => state.taxConfigs[0] ?? createDefaultTaxRuleConfig(workspaceId),
    [state.taxConfigs, workspaceId]
  );

  // Authoritative ledger-derived wallet accounts
  const allWalletAccounts = useMemo(
    () =>
      deriveAllWalletAccounts({
        members: store.members,
        ledgerEntries: state.ledgerEntries,
        walletTransactions: state.walletTransactions,
        payouts: state.payouts,
      }),
    [store.members, state.ledgerEntries, state.walletTransactions, state.payouts]
  );

  // Role-scoped projections
  const scopedCalculations = useMemo(
    () =>
      filterCalculationsForRole(
        state.calculations,
        store.activeRole,
        store.activeMemberId,
        store.members
      ),
    [state.calculations, store.activeRole, store.activeMemberId, store.members]
  );

  const scopedLedgerEntries = useMemo(
    () =>
      filterLedgerForRole(
        state.ledgerEntries,
        store.activeRole,
        store.activeMemberId,
        store.members
      ),
    [state.ledgerEntries, store.activeRole, store.activeMemberId, store.members]
  );

  const agentEarningSummaries = useMemo(
    () => buildAgentEarningSummaries(scopedLedgerEntries, store.members),
    [scopedLedgerEntries, store.members]
  );

  const scopedWalletAccounts = useMemo(
    () =>
      filterWalletsForRole(
        allWalletAccounts,
        store.activeRole,
        store.activeMemberId,
        store.members
      ),
    [allWalletAccounts, store.activeRole, store.activeMemberId, store.members]
  );

  const scopedSettlements = useMemo(
    () =>
      filterSettlementsForRole(
        state.settlements,
        store.activeRole,
        store.activeMemberId,
        store.members
      ),
    [state.settlements, store.activeRole, store.activeMemberId, store.members]
  );

  const scopedBatches = useMemo(
    () => filterBatchesForRole(state.settlementBatches, store.activeRole),
    [state.settlementBatches, store.activeRole]
  );

  const scopedTaxDeductions = useMemo(
    () =>
      filterTaxDeductionsForRole(
        state.taxDeductions,
        store.activeRole,
        store.activeMemberId,
        store.members
      ),
    [state.taxDeductions, store.activeRole, store.activeMemberId, store.members]
  );

  const scopedPayouts = useMemo(
    () =>
      filterPayoutsForRole(
        state.payouts,
        store.activeRole,
        store.activeMemberId,
        store.members
      ),
    [state.payouts, store.activeRole, store.activeMemberId, store.members]
  );

  const scopedReconciliations = useMemo(
    () => filterReconciliationsForRole(state.reconciliations, store.activeRole),
    [state.reconciliations, store.activeRole]
  );

  const scopedAudits = useMemo(
    () => filterFinancialAuditsForRole(state.audits, store.activeRole, store.activeMemberId),
    [state.audits, store.activeRole, store.activeMemberId]
  );

  const analyticsSnapshot = useMemo(
    () =>
      buildFinancialAnalyticsSnapshot({
        role: store.activeRole,
        activeMemberId: store.activeMemberId,
        members: store.members,
        bookings: store.bookings,
        payments: store.payments,
        calculations: state.calculations,
        ledgerEntries: state.ledgerEntries,
        settlements: state.settlements,
        taxDeductions: state.taxDeductions,
        payouts: state.payouts,
      }),
    [
      store.activeRole,
      store.activeMemberId,
      store.members,
      store.bookings,
      store.payments,
      state.calculations,
      state.ledgerEntries,
      state.settlements,
      state.taxDeductions,
      state.payouts,
    ]
  );

  const bankAdapterStatus = useMemo(() => getBankDisbursementAdapterStatus(), []);

  const appendAudit = (
    entityType: FinancialAuditRecord['entityType'],
    entityId: string,
    action: string,
    details: string,
    extra?: { previousState?: string; nextState?: string; amountPaise?: PaiseAmount }
  ): FinancialAuditRecord => {
    const audit: FinancialAuditRecord = {
      id: `faud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      workspaceId,
      entityType,
      entityId,
      action,
      actorId: activeActor.actorId,
      actorName: activeActor.actorName,
      actorRole: activeActor.actorRole,
      previousState: extra?.previousState,
      nextState: extra?.nextState,
      amountPaise: extra?.amountPaise,
      timestamp: new Date().toISOString(),
      details,
    };
    store.appendExternalAuditLog({
      action,
      entityRef: entityId,
      details,
      actorName: activeActor.actorName,
    });
    return audit;
  };

  const runCommissionForVerifiedPayment: FinancialContextValue['runCommissionForVerifiedPayment'] = (
    input
  ) => {
    const caps = getFinanceCapabilities(activeActor.actorRole);
    if (!caps.canRunCommissionCalculation) {
      return { ok: false, error: `Role ${activeActor.actorRole} cannot run commission calculations.` };
    }

    const booking =
      bookingStore.allBookings.find((b) => b.id === input.bookingId) ??
      store.bookings.find((b) => b.id === input.bookingId);
    if (!booking) {
      return { ok: false, error: 'Selected booking not found.' };
    }

    const payment =
      bookingStore.allPayments.find((p) => p.id === input.paymentId) ??
      store.payments.find((p) => p.id === input.paymentId);
    if (!payment) {
      return { ok: false, error: 'Selected payment record not found.' };
    }

    const calcRes = calculateVerifiedBookingCommission({
      workspaceId,
      booking,
      triggerPayment: payment,
      allBookingPayments: bookingStore.allPayments.length > 0 ? bookingStore.allPayments : store.payments,
      existingLedgerEntries: state.ledgerEntries,
      members: store.members,
      cadrePercentages: store.cadrePercentages,
      actorId: activeActor.actorId,
      actorName: activeActor.actorName,
      actorRole: activeActor.actorRole,
      supersedesCalculationId: input.supersedesCalculationId,
      recalculationReason: input.recalculationReason,
    });

    if (!calcRes.ok || !calcRes.data) {
      return { ok: false, error: calcRes.error ?? 'Commission calculation failed.' };
    }

    const calculation = calcRes.data;
    const ledgerRes = createLedgerEntriesFromCalculation({
      calculation,
      existingEntries: state.ledgerEntries,
      actorId: activeActor.actorId,
      actorName: activeActor.actorName,
      actorRole: activeActor.actorRole,
    });

    if (!ledgerRes.ok || !ledgerRes.data) {
      return { ok: false, error: ledgerRes.error };
    }

    const createdEntries = ledgerRes.data;
    const newWalletTxns: FinancialWalletTxn[] = [];
    for (const entry of createdEntries) {
      const txnRes = createWalletTransactionEntry({
        workspaceId,
        memberId: entry.recipientMemberId,
        memberName: entry.recipientName,
        type: 'COMMISSION_PENDING_CREDIT',
        amountPaise: entry.amountPaise,
        sourceType: 'COMMISSION_LEDGER',
        sourceRefId: entry.ledgerRef,
        idempotencyKey: `LEDGER_CREDIT::${entry.id}`,
        description: `Pending commission from ${entry.bookingRef} (${entry.differentialPercent}% diff)`,
        actorId: activeActor.actorId,
        actorName: activeActor.actorName,
        actorRole: activeActor.actorRole,
        existingTransactions: [...state.walletTransactions, ...newWalletTxns],
      });
      if (txnRes.ok && txnRes.data) {
        newWalletTxns.push(txnRes.data);
      }
    }

    const audit = appendAudit(
      'COMMISSION_CALCULATION',
      calculation.calculationRef,
      calculation.trigger === 'RECALCULATION_ADJUSTMENT'
        ? 'COMMISSION_RECALCULATED'
        : 'COMMISSION_CALCULATED',
      `Calculated ${createdEntries.length} differential ledger entry(s) for ${booking.bookingId} / ${payment.paymentId} (delta ${calculation.totalAllocatedPaise} paise, company retained ${calculation.companyRetainedTotalPaise} paise).`,
      { amountPaise: calculation.totalAllocatedPaise }
    );

    setState((prev) => ({
      ...prev,
      calculations: [calculation, ...prev.calculations],
      ledgerEntries: [...createdEntries, ...prev.ledgerEntries],
      walletTransactions: [...newWalletTxns, ...prev.walletTransactions],
      audits: [audit, ...prev.audits],
    }));

    return { ok: true, data: { calculation, createdEntries } };
  };

  const reverseCommissionLedgerEntry: FinancialContextValue['reverseCommissionLedgerEntry'] = (
    input
  ) => {
    const caps = getFinanceCapabilities(activeActor.actorRole);
    if (!caps.canRecalculateOrAdjust) {
      return { ok: false, error: `Role ${activeActor.actorRole} cannot reverse ledger entries.` };
    }
    const source = state.ledgerEntries.find((e) => e.id === input.entryId);
    if (!source) return { ok: false, error: 'Commission ledger entry not found.' };

    const revRes = createReversalLedgerEntry({
      sourceEntry: source,
      existingEntries: state.ledgerEntries,
      reason: input.reason,
      actorId: activeActor.actorId,
      actorName: activeActor.actorName,
      actorRole: activeActor.actorRole,
    });
    if (!revRes.ok || !revRes.data) return revRes;

    const reversal = revRes.data;
    const wTxnRes = createWalletTransactionEntry({
      workspaceId,
      memberId: reversal.recipientMemberId,
      memberName: reversal.recipientName,
      type: 'COMMISSION_REVERSAL_DEBIT',
      amountPaise: reversal.amountPaise,
      sourceType: 'COMMISSION_LEDGER',
      sourceRefId: reversal.ledgerRef,
      idempotencyKey: `LEDGER_REV::${reversal.id}`,
      description: `Commission reversal for ${source.ledgerRef}: ${input.reason}`,
      actorId: activeActor.actorId,
      actorName: activeActor.actorName,
      actorRole: activeActor.actorRole,
      existingTransactions: state.walletTransactions,
    });

    const audit = appendAudit(
      'COMMISSION_LEDGER',
      source.ledgerRef,
      'COMMISSION_REVERSED',
      `Reversed ${source.ledgerRef} via ${reversal.ledgerRef}. Reason: ${input.reason}`,
      { previousState: source.status, nextState: 'REVERSED', amountPaise: reversal.amountPaise }
    );

    setState((prev) => ({
      ...prev,
      ledgerEntries: [
        reversal,
        ...prev.ledgerEntries.map((e) =>
          e.id === source.id
            ? { ...e, status: 'REVERSED' as const, updatedAt: reversal.createdAt }
            : e
        ),
      ],
      walletTransactions:
        wTxnRes.ok && wTxnRes.data
          ? [wTxnRes.data, ...prev.walletTransactions]
          : prev.walletTransactions,
      audits: [audit, ...prev.audits],
    }));

    return { ok: true, data: reversal };
  };

  const recordWalletAdjustment: FinancialContextValue['recordWalletAdjustment'] = (input) => {
    const member = store.members.find((m) => m.id === input.memberId);
    if (!member) return { ok: false, error: 'Member not found.' };
    const derived = allWalletAccounts.find((w) => w.memberId === member.id);
    if (!derived) return { ok: false, error: 'Derived wallet account not found.' };

    const res = createAuthorizedWalletAdjustment({
      workspaceId,
      targetMember: member,
      direction: input.direction,
      amountPaise: rupeesToPaise(input.amountInr),
      reason: input.reason,
      currentDerivedWallet: derived,
      actorId: activeActor.actorId,
      actorName: activeActor.actorName,
      actorRole: activeActor.actorRole,
      members: store.members,
      existingTransactions: state.walletTransactions,
    });
    if (!res.ok || !res.data) return res;

    const txn = res.data;
    const audit = appendAudit(
      'WALLET',
      txn.txnRef,
      `WALLET_ADJUSTMENT_${input.direction}`,
      `${input.direction} ${txn.amountPaise} paise for ${member.name}: ${input.reason}`,
      { amountPaise: txn.amountPaise }
    );

    setState((prev) => ({
      ...prev,
      walletTransactions: [txn, ...prev.walletTransactions],
      audits: [audit, ...prev.audits],
    }));
    return { ok: true, data: txn };
  };

  const transitionLedgerApproval: FinancialContextValue['transitionLedgerApproval'] = (input) => {
    const entry = state.ledgerEntries.find((e) => e.id === input.entryId);
    if (!entry) return { ok: false, error: 'Ledger entry not found.' };

    const res = reviewOrTransitionCommissionLedgerEntry({
      workspaceId,
      entry,
      targetStatus: input.targetStatus,
      notes: input.notes,
      actorId: activeActor.actorId,
      actorName: activeActor.actorName,
      actorRole: activeActor.actorRole,
      members: store.members,
      existingApprovalCount: state.approvals.length,
    });

    if (!res.ok || !res.data) {
      return { ok: false, error: res.error };
    }

    const { updatedEntry, approvalRecord } = res.data;
    const audit = appendAudit(
      'APPROVAL',
      updatedEntry.ledgerRef,
      `COMMISSION_${input.targetStatus}`,
      `${updatedEntry.ledgerRef} (${updatedEntry.recipientName}) transitioned ${entry.status} -> ${input.targetStatus}. ${input.notes}`,
      { previousState: entry.status, nextState: input.targetStatus, amountPaise: updatedEntry.amountPaise }
    );

    setState((prev) => ({
      ...prev,
      ledgerEntries: prev.ledgerEntries.map((e) => (e.id === entry.id ? updatedEntry : e)),
      approvals: [approvalRecord, ...prev.approvals],
      audits: [audit, ...prev.audits],
    }));

    return { ok: true, data: updatedEntry };
  };

  const createSettlementForMember: FinancialContextValue['createSettlementForMember'] = (input) => {
    const member = store.members.find((m) => m.id === input.memberId);
    if (!member) return { ok: false, error: 'Member not found.' };

    const res = createMemberSettlement({
      workspaceId,
      member,
      ledgerEntries: state.ledgerEntries,
      taxConfig: activeTaxConfig,
      existingSettlementCount: state.settlements.length,
      existingTaxRecordCount: state.taxDeductions.length,
      actorId: activeActor.actorId,
      actorName: activeActor.actorName,
      actorRole: activeActor.actorRole,
      members: store.members,
      notes: input.notes,
    });

    if (!res.ok || !res.data) return { ok: false, error: res.error };
    const { settlement, taxDeduction, updatedLedgerEntryIds } = res.data;
    const idSet = new Set(updatedLedgerEntryIds);

    const audit = appendAudit(
      'SETTLEMENT',
      settlement.settlementRef,
      'SETTLEMENT_CREATED',
      `Created settlement ${settlement.settlementRef} for ${member.name}: gross ${settlement.grossAmountPaise}p, TDS ${settlement.tdsAmountPaise}p, net ${settlement.netPayablePaise}p.`,
      { nextState: settlement.status, amountPaise: settlement.netPayablePaise }
    );

    setState((prev) => ({
      ...prev,
      settlements: [settlement, ...prev.settlements],
      taxDeductions: [taxDeduction, ...prev.taxDeductions],
      ledgerEntries: prev.ledgerEntries.map((e) =>
        idSet.has(e.id)
          ? {
              ...e,
              status: 'SETTLEMENT_ELIGIBLE',
              settlementId: settlement.id,
              taxDeductionId: taxDeduction.id,
              updatedAt: settlement.createdAt,
            }
          : e
      ),
      audits: [audit, ...prev.audits],
    }));

    return { ok: true, data: settlement };
  };

  const createBatchSettlement: FinancialContextValue['createBatchSettlement'] = (input) => {
    const res = createSettlementBatch({
      workspaceId,
      title: input.title,
      periodLabel: input.periodLabel,
      members: store.members,
      ledgerEntries: state.ledgerEntries,
      taxConfig: activeTaxConfig,
      existingSettlementCount: state.settlements.length,
      existingBatchCount: state.settlementBatches.length,
      existingTaxRecordCount: state.taxDeductions.length,
      actorId: activeActor.actorId,
      actorName: activeActor.actorName,
      actorRole: activeActor.actorRole,
      notes: input.notes,
    });

    if (!res.ok || !res.data) return { ok: false, error: res.error };
    const { batch, settlements, taxDeductions, settledLedgerEntryIds } = res.data;
    const settlementByEntryId = new Map<string, { settlementId: string; taxId: string }>();
    for (let i = 0; i < settlements.length; i++) {
      const s = settlements[i];
      const t = taxDeductions[i];
      for (const eid of s.ledgerEntryIds) {
        settlementByEntryId.set(eid, { settlementId: s.id, taxId: t.id });
      }
    }
    const idSet = new Set(settledLedgerEntryIds);

    const audit = appendAudit(
      'SETTLEMENT_BATCH',
      batch.batchRef,
      'SETTLEMENT_BATCH_CREATED',
      `Created batch ${batch.batchRef} (${batch.memberCount} member settlements, gross ${batch.totalGrossPaise}p, net ${batch.totalNetPayablePaise}p).`,
      { nextState: batch.status, amountPaise: batch.totalNetPayablePaise }
    );

    setState((prev) => ({
      ...prev,
      settlementBatches: [batch, ...prev.settlementBatches],
      settlements: [...settlements, ...prev.settlements],
      taxDeductions: [...taxDeductions, ...prev.taxDeductions],
      ledgerEntries: prev.ledgerEntries.map((e) => {
        if (!idSet.has(e.id)) return e;
        const link = settlementByEntryId.get(e.id);
        return {
          ...e,
          status: 'SETTLEMENT_ELIGIBLE',
          settlementId: link?.settlementId,
          settlementBatchId: batch.id,
          taxDeductionId: link?.taxId,
          updatedAt: batch.createdAt,
        };
      }),
      audits: [audit, ...prev.audits],
    }));

    return { ok: true, data: batch };
  };

  const updateTaxConfiguration: FinancialContextValue['updateTaxConfiguration'] = (input) => {
    const res = createVersionedTaxRuleConfig({
      workspaceId,
      previousConfig: activeTaxConfig,
      tdsApplicable: input.tdsApplicable,
      tdsSectionRef: input.tdsSectionRef,
      tdsRateBps: Math.round(input.tdsRatePercent * 100),
      tdsThresholdAnnualPaise: rupeesToPaise(input.tdsThresholdAnnualInr),
      gstRegistered: input.gstRegistered,
      gstSupplyType: input.gstSupplyType,
      gstTotalRateBps: Math.round(input.gstTotalRatePercent * 100),
      isOfficialCaApproved: input.isOfficialCaApproved,
      caConfirmationNote: input.caConfirmationNote,
      companyGstinConfigured: input.companyGstinConfigured,
      actorId: activeActor.actorId,
      actorName: activeActor.actorName,
      actorRole: activeActor.actorRole,
      existingConfigCount: state.taxConfigs.length,
    });

    if (!res.ok || !res.data) return res;
    const nextCfg = res.data;

    const audit = appendAudit(
      'TAX_CONFIG',
      nextCfg.version,
      'TAX_RULE_VERSION_CREATED',
      `Published ${nextCfg.version}: TDS ${nextCfg.tdsRateBps / 100}%, GST registered=${nextCfg.gstRegistered}, CA approved=${nextCfg.isOfficialCaApproved}.`
    );

    setState((prev) => ({
      ...prev,
      taxConfigs: [nextCfg, ...prev.taxConfigs],
      audits: [audit, ...prev.audits],
    }));

    return { ok: true, data: nextCfg };
  };

  const saveTaxFilingMetadata: FinancialContextValue['saveTaxFilingMetadata'] = (input) => {
    const existing = state.taxDeductions.find((t) => t.id === input.taxRecordId);
    if (!existing) return { ok: false, error: 'Tax deduction record not found.' };

    const res = updateTaxFilingMetadata({
      record: existing,
      challanRef: input.challanRef,
      certificateRef: input.certificateRef,
      correctionNotes: input.correctionNotes,
      actorRole: activeActor.actorRole,
    });
    if (!res.ok || !res.data) return res;

    const updated = res.data;
    const audit = appendAudit(
      'TAX_DEDUCTION',
      updated.taxRecordRef,
      'TAX_FILING_METADATA_UPDATED',
      `Updated challan/certificate metadata on ${updated.taxRecordRef}.`
    );

    setState((prev) => ({
      ...prev,
      taxDeductions: prev.taxDeductions.map((t) => (t.id === updated.id ? updated : t)),
      audits: [audit, ...prev.audits],
    }));
    return { ok: true, data: updated };
  };

  const submitAgentPayoutRequest: FinancialContextValue['submitAgentPayoutRequest'] = (input) => {
    const member = store.members.find((m) => m.id === input.memberId);
    if (!member) return { ok: false, error: 'Member not found.' };
    const derived = allWalletAccounts.find((w) => w.memberId === member.id);
    if (!derived) return { ok: false, error: 'Derived wallet not found.' };
    const settlement = input.settlementId
      ? state.settlements.find((s) => s.id === input.settlementId)
      : undefined;

    if (settlement && settlement.payoutId) {
      return { ok: false, error: `Settlement ${settlement.settlementRef} already has a linked payout.` };
    }

    const amountPaise = settlement ? settlement.grossAmountPaise : rupeesToPaise(input.amountInr);
    const res = createAgentPayoutRequest({
      workspaceId,
      member,
      derivedWallet: derived,
      amountPaise,
      taxConfig: activeTaxConfig,
      settlement,
      actorId: activeActor.actorId,
      actorName: activeActor.actorName,
      actorRole: activeActor.actorRole,
      existingPayoutCount: state.payouts.length,
    });
    if (!res.ok || !res.data) return res;

    const payout = res.data;
    const newTaxRecord =
      !settlement && payout.tdsAmountPaise > 0
        ? createTaxDeductionRecord({
            workspaceId,
            settlementId: `stl_direct_${payout.id}`,
            payoutId: payout.id,
            memberId: member.id,
            memberName: member.name,
            grossCommissionPaise: payout.grossAmountPaise,
            taxConfig: activeTaxConfig,
            existingRecordCount: state.taxDeductions.length,
            panProvidedStatus: member.kycStatus === 'VERIFIED' ? 'MASKED_VERIFIED' : 'NOT_PROVIDED',
          })
        : null;

    const reserveTxnRes = createWalletTransactionEntry({
      workspaceId,
      memberId: member.id,
      memberName: member.name,
      type: 'PAYOUT_RESERVE_DEBIT',
      amountPaise: -payout.grossAmountPaise,
      sourceType: 'PAYOUT',
      sourceRefId: payout.payoutRef,
      idempotencyKey: `PAYOUT_RESERVE::${payout.id}`,
      description: `Reserved funds for payout request ${payout.payoutRef}`,
      actorId: activeActor.actorId,
      actorName: activeActor.actorName,
      actorRole: activeActor.actorRole,
      existingTransactions: state.walletTransactions,
    });

    const audit = appendAudit(
      'PAYOUT',
      payout.payoutRef,
      'PAYOUT_REQUESTED',
      `Payout ${payout.payoutRef} queued for ${member.name}: gross ${payout.grossAmountPaise}p, net ${payout.netPayablePaise}p.`,
      { nextState: payout.status, amountPaise: payout.netPayablePaise }
    );

    setState((prev) => ({
      ...prev,
      payouts: [payout, ...prev.payouts],
      settlements: settlement
        ? prev.settlements.map((s) =>
            s.id === settlement.id
              ? { ...s, payoutId: payout.id, status: 'DISBURSEMENT_PENDING', updatedAt: payout.requestedAt }
              : s
          )
        : prev.settlements,
      taxDeductions: newTaxRecord
        ? [newTaxRecord, ...prev.taxDeductions]
        : settlement
          ? prev.taxDeductions.map((t) =>
              t.settlementId === settlement.id ? { ...t, payoutId: payout.id } : t
            )
          : prev.taxDeductions,
      walletTransactions:
        reserveTxnRes.ok && reserveTxnRes.data
          ? [reserveTxnRes.data, ...prev.walletTransactions]
          : prev.walletTransactions,
      audits: [audit, ...prev.audits],
    }));

    return { ok: true, data: payout };
  };

  const processPayoutAction: FinancialContextValue['processPayoutAction'] = (input) => {
    const existing = state.payouts.find((p) => p.id === input.payoutId);
    if (!existing) return { ok: false, error: 'Payout record not found.' };

    const res = transitionPayoutStatus({
      payout: existing,
      action: input.action,
      utrReference: input.utrReference,
      reason: input.reason,
      actorId: activeActor.actorId,
      actorName: activeActor.actorName,
      actorRole: activeActor.actorRole,
      members: store.members,
    });
    if (!res.ok || !res.data) return res;

    const updated = res.data;
    const isRestoring =
      updated.status === 'FAILED' || updated.status === 'REJECTED' || updated.status === 'REVERSED';

    const walletTxnRes = isRestoring
      ? createWalletTransactionEntry({
          workspaceId,
          memberId: updated.memberId,
          memberName: updated.memberName,
          type: 'PAYOUT_FAILURE_RESTORE',
          amountPaise: updated.grossAmountPaise,
          sourceType: 'PAYOUT',
          sourceRefId: updated.payoutRef,
          idempotencyKey: `PAYOUT_RESTORE::${updated.id}::${updated.status}`,
          description: `Restored reserved funds after payout ${updated.payoutRef} ${updated.status}: ${input.reason ?? ''}`,
          actorId: activeActor.actorId,
          actorName: activeActor.actorName,
          actorRole: activeActor.actorRole,
          existingTransactions: state.walletTransactions,
        })
      : updated.status === 'PAID'
        ? createWalletTransactionEntry({
            workspaceId,
            memberId: updated.memberId,
            memberName: updated.memberName,
            type: 'PAYOUT_CONFIRMED_DEBIT',
            amountPaise: 0,
            sourceType: 'PAYOUT',
            sourceRefId: updated.payoutRef,
            idempotencyKey: `PAYOUT_CONFIRMED::${updated.id}`,
            description: `Confirmed bank disbursement ${updated.payoutRef} via UTR ${updated.utrReference}`,
            actorId: activeActor.actorId,
            actorName: activeActor.actorName,
            actorRole: activeActor.actorRole,
            existingTransactions: state.walletTransactions,
          })
        : { ok: false as const };

    const audit = appendAudit(
      'PAYOUT',
      updated.payoutRef,
      `PAYOUT_${updated.status}`,
      updated.status === 'PAID'
        ? `Confirmed bank payout ${updated.payoutRef} for ${updated.memberName} (UTR: ${updated.utrReference}, net ${updated.netPayablePaise}p).`
        : `Transitioned payout ${updated.payoutRef} from ${existing.status} to ${updated.status}. ${input.reason ?? ''}`,
      { previousState: existing.status, nextState: updated.status, amountPaise: updated.netPayablePaise }
    );

    setState((prev) => {
      const linkedSettlement = updated.settlementId
        ? prev.settlements.find((s) => s.id === updated.settlementId)
        : undefined;
      const settledEntryIdSet = new Set(linkedSettlement?.ledgerEntryIds ?? []);

      return {
        ...prev,
        payouts: prev.payouts.map((p) => (p.id === updated.id ? updated : p)),
        settlements: linkedSettlement
          ? prev.settlements.map((s) =>
              s.id === linkedSettlement.id
                ? {
                    ...s,
                    status:
                      updated.status === 'PAID'
                        ? 'CONFIRMED_PAID'
                        : isRestoring
                          ? 'REVERSED'
                          : s.status,
                    bankConfirmationRef: updated.utrReference ?? s.bankConfirmationRef,
                    updatedAt: updated.updatedAt,
                  }
                : s
            )
          : prev.settlements,
        ledgerEntries:
          updated.status === 'PAID' && settledEntryIdSet.size > 0
            ? prev.ledgerEntries.map((e) =>
                settledEntryIdSet.has(e.id)
                  ? { ...e, status: 'SETTLED', updatedAt: updated.updatedAt }
                  : e
              )
            : prev.ledgerEntries,
        walletTransactions:
          walletTxnRes.ok && walletTxnRes.data
            ? [walletTxnRes.data, ...prev.walletTransactions]
            : prev.walletTransactions,
        audits: [audit, ...prev.audits],
      };
    });

    return { ok: true, data: updated };
  };

  const executeFinancialReconciliation: FinancialContextValue['executeFinancialReconciliation'] = (
    notes
  ) => {
    const caps = getFinanceCapabilities(activeActor.actorRole);
    if (!caps.canRunReconciliation) {
      return { ok: false, error: `Role ${activeActor.actorRole} cannot run financial reconciliation.` };
    }

    const record = runFinancialReconciliation({
      workspaceId,
      bookings: store.bookings,
      payments: store.payments,
      calculations: state.calculations,
      ledgerEntries: state.ledgerEntries,
      walletAccounts: allWalletAccounts,
      walletTransactions: state.walletTransactions,
      settlements: state.settlements,
      taxDeductions: state.taxDeductions,
      payouts: state.payouts,
      actorId: activeActor.actorId,
      actorName: activeActor.actorName,
      actorRole: activeActor.actorRole,
      existingReconciliationCount: state.reconciliations.length,
      notes,
    });

    const audit = appendAudit(
      'RECONCILIATION',
      record.reconciliationRef,
      'FINANCIAL_RECONCILIATION_RUN',
      `Reconciliation ${record.reconciliationRef}: status=${record.status}, discrepancies=${record.discrepancyCount}.`
    );

    setState((prev) => ({
      ...prev,
      reconciliations: [record, ...prev.reconciliations],
      audits: [audit, ...prev.audits],
    }));

    return { ok: true, data: record };
  };

  return (
    <FinancialContext.Provider
      value={{
        workspaceId,
        activeTaxConfig,
        taxConfigs: state.taxConfigs,
        allCalculations: state.calculations,
        scopedCalculations,
        allLedgerEntries: state.ledgerEntries,
        scopedLedgerEntries,
        agentEarningSummaries,
        allWalletAccounts,
        scopedWalletAccounts,
        walletTransactions: state.walletTransactions,
        approvals: state.approvals,
        allSettlements: state.settlements,
        scopedSettlements,
        scopedBatches,
        scopedTaxDeductions,
        allPayouts: state.payouts,
        scopedPayouts,
        scopedReconciliations,
        scopedAudits,
        analyticsSnapshot,
        bankAdapterStatus,
        runCommissionForVerifiedPayment,
        reverseCommissionLedgerEntry,
        recordWalletAdjustment,
        transitionLedgerApproval,
        createSettlementForMember,
        createBatchSettlement,
        updateTaxConfiguration,
        saveTaxFilingMetadata,
        submitAgentPayoutRequest,
        processPayoutAction,
        executeFinancialReconciliation,
      }}
    >
      {children}
    </FinancialContext.Provider>
  );
}

export function useFinancialStore(): FinancialContextValue {
  const ctx = useContext(FinancialContext);
  if (!ctx) {
    throw new Error('useFinancialStore must be used inside FinancialProvider');
  }
  return ctx;
}
