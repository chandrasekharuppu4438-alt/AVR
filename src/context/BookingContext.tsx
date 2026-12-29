import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Booking, Payment, PlotStatus, UserRole } from '../types/aja';
import { auth } from '../lib/firebase';
import {
  OrgActorContext,
  appendOrgClientAuditLog,
  createOrgBookingDraft,
  createOrgPaymentClaim,
  isOrgRoleStaff,
  mergeCloudAndLocalRecords,
  queryOrgCollection,
  resolveAuthorizedOrgWorkspace,
} from '../lib/orgFirestoreSync';
import { fetchTrustedUserRole } from '../lib/roleAuthorization';
import {
  ApprovalStage,
  BookingApprovalRecord,
  BookingAuditRecord,
  BookingDocumentCategory,
  BookingDocumentRecord,
  BookingPaymentMeta,
  BookingRecordMeta,
  CancellationReason,
  CancellationRecord,
  DocumentAccessScope,
  EnrichedBooking,
  EnrichedBookingPayment,
  ExtendedBookingStatus,
  ExtendedPaymentMethod,
  ExtendedPaymentStatus,
  PaymentCategory,
  PaymentReceiptRecord,
  PlotAvailabilityView,
  PropertyReservation,
  RefundRequestRecord,
  RefundStatus,
} from '../types/booking';
import { useAjaStore } from './AjaStoreContext';
import { useFirebaseAuth } from './FirebaseAuthContext';
import { useCrmStore } from './CrmContext';
import {
  mapExtendedBookingStatusToLegacy,
  mapExtendedPaymentMethodToLegacy,
  mapExtendedPaymentStatusToLegacy,
  mapLegacyBookingStatusToExtended,
  mapLegacyPaymentStatusToExtended,
} from '../lib/booking/bookingFirestoreConfig';
import {
  checkApprovalAuthorization,
  filterAuditsForRole,
  filterBookingsForRole,
  filterDocumentsForRole,
  filterPaymentsForRole,
  getBookingCapabilities,
} from '../lib/booking/bookingPermissions';
import {
  appendStatusHistory,
  generateUniqueBookingRef,
  isBookingActiveForInventory,
  validateBookingTransition,
  validateNewBookingRequest,
} from '../lib/booking/bookingStateMachine';
import {
  buildPlotAvailabilityViews,
  createValidatedPlotReservation,
  releasePlotReservation,
} from '../lib/booking/propertyReservationService';
import {
  buildPaymentMetaForNewRecord,
  calculateBookingPaymentAllocation,
  createPaymentReceiptRecord,
  markReceiptsReversedForPayment,
  reissuePaymentReceipt,
  validateNewBookingPayment,
  validatePaymentVerificationAction,
} from '../lib/booking/bookingPaymentService';
import {
  createCancellationRequest,
  reviewCancellationRequest,
  updateRefundStatus,
} from '../lib/booking/bookingCancellationService';
import {
  createBookingDocumentMetadata,
  reviewBookingDocument,
} from '../lib/booking/bookingDocumentService';

const BOOKING_STORAGE_KEY = 'aja_booking_sales_v1';

/**
 * Extended Chapter 7 collections modeled in `bookingFirestoreConfig.ts` that do NOT
 * yet have `match` blocks in `firestore.rules` (they hit default-deny `allow read, write: if false`).
 * Explicitly documented as blocked rather than weakening `firestore.rules`.
 */
export const BOOKING_BLOCKED_SUBCOLLECTIONS = [
  'propertyReservations',
  'bookingApprovals',
  'paymentReceipts',
  'refundRequests',
  'bookingDocuments',
] as const;

export type BookingOrgSyncMode =
  | 'LOCAL_DEMO'
  | 'ORG_FIRESTORE'
  | 'ORG_OFFLINE_FALLBACK'
  | 'RESTRICTED';

export interface BookingOrgSyncState {
  mode: BookingOrgSyncMode;
  workspaceId: string | null;
  actorUid: string | null;
  role: UserRole | null;
  syncing: boolean;
  offline: boolean;
  lastSyncedAt: string | null;
  error: string | null;
  conflictIds: string[];
  localOnlyBookingCount: number;
  localOnlyPaymentCount: number;
  blockedSubcollections: readonly string[];
}

export const INITIAL_BOOKING_ORG_SYNC_STATE: BookingOrgSyncState = {
  mode: 'LOCAL_DEMO',
  workspaceId: null,
  actorUid: null,
  role: null,
  syncing: false,
  offline: false,
  lastSyncedAt: null,
  error: null,
  conflictIds: [],
  localOnlyBookingCount: 0,
  localOnlyPaymentCount: 0,
  blockedSubcollections: BOOKING_BLOCKED_SUBCOLLECTIONS,
};

/**
 * In organization mode (`ws_aja_org`), `bookings` update/delete and `payments` update/delete
 * are strictly `if false` in `firestore.rules`. All booking approvals, payment verifications,
 * receipt reissues, and refund progressions remain backend-only.
 */
export function canExecuteClientBookingApprovalOrFinancialMutation(
  mode: BookingOrgSyncMode
): boolean {
  return mode === 'LOCAL_DEMO';
}

export function isDuplicateBookingRef(bookings: Booking[], bookingRef: string): boolean {
  return bookings.some((b) => b.bookingId === bookingRef);
}

export function isDuplicatePaymentRef(payments: Payment[], reference: string): boolean {
  const norm = reference.trim().toUpperCase();
  return norm.length > 0 && payments.some((p) => p.reference.trim().toUpperCase() === norm);
}

export function applyOrgBookingsAndPaymentsToState(params: {
  localBookingIds: string[];
  localPaymentIds: string[];
  cloudBookingIds: string[];
  cloudPaymentIds: string[];
}): {
  conflictIds: string[];
  localOnlyBookingCount: number;
  localOnlyPaymentCount: number;
} {
  const bMerge = mergeCloudAndLocalRecords(
    params.cloudBookingIds.map((id) => ({ id })),
    params.localBookingIds.map((id) => ({ id })),
    (x) => x.id
  );
  const pMerge = mergeCloudAndLocalRecords(
    params.cloudPaymentIds.map((id) => ({ id })),
    params.localPaymentIds.map((id) => ({ id })),
    (x) => x.id
  );
  return {
    conflictIds: Array.from(new Set([...bMerge.conflictIds, ...pMerge.conflictIds])),
    localOnlyBookingCount: bMerge.localOnlyIds.length,
    localOnlyPaymentCount: pMerge.localOnlyIds.length,
  };
}

interface PersistedBookingState {
  bookingMetaById: Record<string, BookingRecordMeta>;
  reservations: PropertyReservation[];
  approvals: BookingApprovalRecord[];
  paymentMetaById: Record<string, BookingPaymentMeta>;
  receipts: PaymentReceiptRecord[];
  cancellations: CancellationRecord[];
  refunds: RefundRequestRecord[];
  documents: BookingDocumentRecord[];
  audits: BookingAuditRecord[];
  plotVersions: Record<string, number>;
}

export interface BookingActionResult<T = unknown> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface BookingContextValue {
  allBookings: EnrichedBooking[];
  scopedBookings: EnrichedBooking[];
  allPayments: EnrichedBookingPayment[];
  scopedPayments: EnrichedBookingPayment[];
  availabilityViews: PlotAvailabilityView[];
  reservations: PropertyReservation[];
  approvals: BookingApprovalRecord[];
  receipts: PaymentReceiptRecord[];
  scopedReceipts: PaymentReceiptRecord[];
  cancellations: CancellationRecord[];
  scopedCancellations: CancellationRecord[];
  refunds: RefundRequestRecord[];
  scopedRefunds: RefundRequestRecord[];
  documents: BookingDocumentRecord[];
  scopedDocuments: BookingDocumentRecord[];
  audits: BookingAuditRecord[];
  scopedAudits: BookingAuditRecord[];
  plotVersions: Record<string, number>;
  bookingOrgSyncState: BookingOrgSyncState;
  refreshBookingOrgWorkspace: () => Promise<void>;

  // 7.2 Inventory Reservation
  reservePlot: (input: {
    plotId: string;
    customerId?: string;
    customerName: string;
    customerMobile: string;
    leadId?: string;
    assignedAgentId?: string;
    holdDurationHours?: number;
    notes?: string;
  }) => BookingActionResult<PropertyReservation>;
  releaseReservation: (input: {
    reservationId: string;
    reason: string;
    mode: 'RELEASE' | 'EXPIRE';
  }) => BookingActionResult<PropertyReservation>;

  // 7.3 Booking Creation
  createBookingWorkflow: (input: {
    ventureId: string;
    plotId: string;
    customerId?: string;
    leadId?: string;
    siteVisitId?: string;
    reservationId?: string;
    customerName: string;
    customerMobile: string;
    customerEmail?: string;
    agentMemberId: string;
    proposedPrice?: number;
    negotiatedDiscountReason?: string;
    advanceAmount: number;
    preferredPaymentMethod: ExtendedPaymentMethod;
    customerRemarks?: string;
    termsAcknowledged: boolean;
    saveAsDraft?: boolean;
  }) => BookingActionResult<EnrichedBooking>;
  submitDraftBooking: (bookingId: string, termsAcknowledged: boolean) => BookingActionResult;

  // 7.4 Approval & Verification
  verifyBookingStage: (bookingId: string, notes: string) => BookingActionResult;
  managerReviewBooking: (bookingId: string, notes: string) => BookingActionResult;
  approveNegotiatedPricing: (
    bookingId: string,
    approve: boolean,
    notes: string
  ) => BookingActionResult;
  approveBookingStage: (bookingId: string, notes: string) => BookingActionResult;
  confirmBookingStage: (bookingId: string, notes: string) => BookingActionResult;
  rejectBookingStage: (bookingId: string, reason: string) => BookingActionResult;
  returnBookingForCorrection: (bookingId: string, reason: string) => BookingActionResult;

  // 7.5 & 7.6 Payments & Receipts (Strictly NO auto commission mutation)
  recordBookingPayment: (input: {
    bookingId: string;
    amount: number;
    category: PaymentCategory;
    method: ExtendedPaymentMethod;
    transactionReference: string;
    evidenceSummary?: string;
    notes?: string;
  }) => BookingActionResult<{ payment: EnrichedBookingPayment; provisionalAck?: PaymentReceiptRecord }>;
  verifyBookingPayment: (input: {
    paymentId: string;
    decision: 'VERIFIED' | 'REJECTED' | 'REVERSED';
    evidenceChecked?: boolean;
    reason?: string;
  }) => BookingActionResult<{ receipt?: PaymentReceiptRecord }>;
  reissueVerifiedReceipt: (input: {
    receiptId: string;
    reason: string;
  }) => BookingActionResult<PaymentReceiptRecord>;

  // 7.7 Cancellations & Refunds
  submitCancellationRequest: (input: {
    bookingId: string;
    reason: CancellationReason;
    reasonDetails: string;
  }) => BookingActionResult<CancellationRecord>;
  reviewCancellation: (input: {
    cancellationId: string;
    decision: 'APPROVED' | 'REJECTED';
    decisionNotes: string;
    releaseInventoryOnApproval: boolean;
    contractualRuleReference?: string;
    confirmedDeductionAmount?: number;
  }) => BookingActionResult<{ cancellation: CancellationRecord; refund?: RefundRequestRecord }>;
  releaseCancelledInventory: (cancellationId: string, notes: string) => BookingActionResult;
  progressRefundStatus: (input: {
    refundId: string;
    nextStatus: RefundStatus;
    payoutMode?: RefundRequestRecord['payoutMode'];
    payoutReference?: string;
    notes?: string;
  }) => BookingActionResult<RefundRequestRecord>;

  // 7.8 Documents
  uploadBookingDocument: (input: {
    bookingId: string;
    category: BookingDocumentCategory;
    title: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    accessScope: DocumentAccessScope;
    isSystemGeneratedTemplate?: boolean;
  }) => BookingActionResult<BookingDocumentRecord>;
  reviewDocument: (input: {
    documentId: string;
    decision: 'APPROVED' | 'REJECTED';
    reviewNotes: string;
  }) => BookingActionResult<BookingDocumentRecord>;
}

const BookingContext = createContext<BookingContextValue | null>(null);

function loadPersistedBookingState(): PersistedBookingState {
  try {
    const raw = localStorage.getItem(BOOKING_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedBookingState>;
      return {
        bookingMetaById: parsed.bookingMetaById ?? {},
        reservations: parsed.reservations ?? [],
        approvals: parsed.approvals ?? [],
        paymentMetaById: parsed.paymentMetaById ?? {},
        receipts: parsed.receipts ?? [],
        cancellations: parsed.cancellations ?? [],
        refunds: parsed.refunds ?? [],
        documents: parsed.documents ?? [],
        audits: parsed.audits ?? [],
        plotVersions: parsed.plotVersions ?? {},
      };
    }
  } catch {
    // Fallback to clean deterministic state
  }
  return {
    bookingMetaById: {},
    reservations: [],
    approvals: [],
    paymentMetaById: {},
    receipts: [],
    cancellations: [],
    refunds: [],
    documents: [],
    audits: [],
    plotVersions: {},
  };
}

export function BookingProvider({ children }: { children: React.ReactNode }) {
  const aja = useAjaStore();
  const { user } = useFirebaseAuth();
  const crm = useCrmStore();

  const workspaceId = user?.uid ? `ws-${user.uid.slice(0, 12)}` : 'ws-aja-default';
  const [state, setState] = useState<PersistedBookingState>(() => loadPersistedBookingState());
  const [bookingOrgSyncState, setBookingOrgSyncState] = useState<BookingOrgSyncState>(
    INITIAL_BOOKING_ORG_SYNC_STATE
  );
  const bookingActorRef = useRef<OrgActorContext | null>(null);

  const loadBookingOrgWorkspace = useCallback(
    async (actor: OrgActorContext) => {
      const wsRes = resolveAuthorizedOrgWorkspace(actor);
      if (!wsRes.ok || !wsRes.data) {
        setBookingOrgSyncState({
          ...INITIAL_BOOKING_ORG_SYNC_STATE,
          mode: 'RESTRICTED',
          actorUid: actor.uid,
          role: actor.resolvedRole.role,
          error: wsRes.message ?? 'Organization booking access restricted.',
        });
        setState({
          bookingMetaById: {},
          reservations: [],
          approvals: [],
          paymentMetaById: {},
          receipts: [],
          cancellations: [],
          refunds: [],
          documents: [],
          audits: [],
          plotVersions: {},
        });
        return;
      }

      const orgWsId = wsRes.data;
      setBookingOrgSyncState((prev) => ({
        ...prev,
        mode: 'ORG_FIRESTORE',
        workspaceId: orgWsId,
        actorUid: actor.uid,
        role: actor.resolvedRole.role,
        syncing: true,
        offline: false,
        error: null,
      }));

      const [bookingsRes, paymentsRes] = await Promise.all([
        queryOrgCollection<Record<string, unknown>>(actor, 'bookings'),
        queryOrgCollection<Record<string, unknown>>(actor, 'payments'),
      ]);

      const firstFailure = [bookingsRes, paymentsRes].find((r) => !r.ok);
      if (firstFailure && !firstFailure.ok) {
        const isOffline = firstFailure.code === 'OFFLINE_UNAVAILABLE';
        setBookingOrgSyncState((prev) => ({
          ...prev,
          mode: isOffline ? 'ORG_OFFLINE_FALLBACK' : 'RESTRICTED',
          syncing: false,
          offline: isOffline,
          error: firstFailure.message ?? 'Unable to load organization bookings.',
        }));
        return;
      }

      const cloudBookingIds = (bookingsRes.data ?? []).map((d) => String(d.data.bookingId ?? d.id));
      const cloudPaymentIds = (paymentsRes.data ?? []).map((d) => String(d.data.paymentId ?? d.id));

      setState((prev) => {
        const mergeSummary = applyOrgBookingsAndPaymentsToState({
          localBookingIds: Object.keys(prev.bookingMetaById),
          localPaymentIds: Object.keys(prev.paymentMetaById),
          cloudBookingIds,
          cloudPaymentIds,
        });
        setBookingOrgSyncState((syncPrev) => ({
          ...syncPrev,
          mode: 'ORG_FIRESTORE',
          syncing: false,
          offline: false,
          lastSyncedAt: new Date().toLocaleTimeString(),
          error: null,
          conflictIds: mergeSummary.conflictIds,
          localOnlyBookingCount: mergeSummary.localOnlyBookingCount,
          localOnlyPaymentCount: mergeSummary.localOnlyPaymentCount,
        }));
        const isStaff = isOrgRoleStaff(actor.resolvedRole.role);
        if (!isStaff) {
          return {
            ...prev,
            approvals: [],
            audits: [],
          };
        }
        return prev;
      });
    },
    []
  );

  const refreshBookingOrgWorkspace = useCallback(async () => {
    if (!bookingActorRef.current) return;
    await loadBookingOrgWorkspace(bookingActorRef.current);
  }, [loadBookingOrgWorkspace]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        bookingActorRef.current = null;
        setBookingOrgSyncState(INITIAL_BOOKING_ORG_SYNC_STATE);
        setState(loadPersistedBookingState());
        return;
      }
      try {
        const resolvedRole = await fetchTrustedUserRole(nextUser);
        const actor: OrgActorContext = {
          uid: nextUser.uid,
          emailVerified: nextUser.emailVerified,
          resolvedRole,
        };
        bookingActorRef.current = actor;
        await loadBookingOrgWorkspace(actor);
      } catch (err) {
        bookingActorRef.current = null;
        setBookingOrgSyncState({
          ...INITIAL_BOOKING_ORG_SYNC_STATE,
          mode: 'RESTRICTED',
          actorUid: nextUser.uid,
          error: err instanceof Error ? err.message : 'Unable to resolve organization booking role.',
        });
      }
    });
    return unsub;
  }, [loadBookingOrgWorkspace]);

  useEffect(() => {
    if (bookingOrgSyncState.mode !== 'LOCAL_DEMO') return;
    try {
      localStorage.setItem(BOOKING_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }, [state, bookingOrgSyncState.mode]);

  const activeMember = useMemo(
    () => aja.members.find((m) => m.id === aja.activeMemberId),
    [aja.members, aja.activeMemberId]
  );

  const actorId = activeMember?.id ?? aja.activeMemberId;
  const actorName =
    aja.activeRole === 'CUSTOMER'
      ? crm.customers.find((c) => c.id === crm.customerSelfId)?.fullName ?? 'Portal Customer'
      : activeMember?.name ?? aja.activeRole;
  const actorRole: UserRole = aja.activeRole;

  const ventureMap = useMemo(() => new Map(aja.ventures.map((v) => [v.id, v])), [aja.ventures]);
  const memberMap = useMemo(() => new Map(aja.members.map((m) => [m.id, m])), [aja.members]);
  const plotMap = useMemo(() => new Map(aja.plots.map((p) => [p.id, p])), [aja.plots]);

  const appendAudit = (entry: Omit<BookingAuditRecord, 'id' | 'workspaceId' | 'actorId' | 'actorName' | 'actorRole' | 'timestamp'>) => {
    const nowIso = new Date().toISOString();
    const record: BookingAuditRecord = {
      id: `baud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      workspaceId,
      ...entry,
      actorId,
      actorName,
      actorRole,
      timestamp: nowIso,
    };
    setState((prev) => ({
      ...prev,
      audits: [record, ...prev.audits].slice(0, 400),
    }));
    aja.appendExternalAuditLog({
      action: entry.action,
      entityRef: entry.bookingId ?? entry.entityId,
      details: entry.details,
      actorName,
    });
  };

  // Enrich payments deterministically from AjaStoreContext.payments + Chapter 7 metadata
  const allPayments: EnrichedBookingPayment[] = useMemo(() => {
    const bookingMap = new Map(aja.bookings.map((b) => [b.bookingId, b]));
    return aja.payments.map((p) => {
      const existingMeta = state.paymentMetaById[p.paymentId];
      const booking = bookingMap.get(p.bookingId);
      const venture = booking ? ventureMap.get(booking.ventureId) : undefined;
      const meta: BookingPaymentMeta = existingMeta ?? {
        paymentId: p.paymentId,
        workspaceId,
        bookingId: p.bookingId,
        category: 'BOOKING_AMOUNT',
        extendedMethod: p.method,
        extendedStatus: mapLegacyPaymentStatusToExtended(p.status),
        idempotencyKey: `${p.bookingId}::${p.method}::${Math.round(p.amount)}::${p.reference.toUpperCase()}`,
        transactionReference: p.reference,
        recordedByActorId: booking?.agentMemberId ?? 'system-seed',
        recordedByActorName: memberMap.get(booking?.agentMemberId ?? '')?.name ?? 'Workspace Member',
        recordedByRole: 'AGENT',
        evidenceVerified: p.status === 'VERIFIED',
        verifiedByActorName: p.verifiedBy,
        verifiedAt: p.status === 'VERIFIED' ? p.paidAt : undefined,
        commissionAutoTriggered: false,
        createdAt: p.paidAt,
        updatedAt: p.paidAt,
      };
      return {
        ...p,
        meta,
        bookingRef: p.bookingId,
        plotNumber: booking?.plotNumber ?? '—',
        ventureId: booking?.ventureId ?? '',
        ventureName: venture?.name ?? 'Registered Venture',
      };
    });
  }, [aja.payments, aja.bookings, state.paymentMetaById, ventureMap, memberMap, workspaceId]);

  // Enrich bookings deterministically from AjaStoreContext.bookings + Chapter 7 metadata
  const allBookings: EnrichedBooking[] = useMemo(() => {
    return aja.bookings.map((b) => {
      const plot = plotMap.get(b.plotId);
      const venture = ventureMap.get(b.ventureId);
      const agent = memberMap.get(b.agentMemberId);
      const existingMeta = state.bookingMetaById[b.bookingId];
      const publishedPrice = plot?.totalPrice ?? b.agreementAmount;
      const baseMeta: BookingRecordMeta = existingMeta ?? {
        bookingId: b.bookingId,
        workspaceId,
        publishedPrice,
        agreedPrice: b.agreementAmount,
        pricingApprovalStatus:
          publishedPrice === b.agreementAmount ? 'PUBLISHED_PRICE' : 'NEGOTIATION_APPROVED',
        extendedStatus: mapLegacyBookingStatusToExtended(b.status, b.collectedAmount, b.agreementAmount),
        preferredPaymentMethod: 'BANK_TRANSFER',
        customerRemarks: '',
        termsAcknowledged: true,
        termsAcknowledgedAt: b.bookedAt,
        bookingItems: [
          {
            id: `bi-${b.bookingId}`,
            bookingId: b.bookingId,
            ventureId: b.ventureId,
            plotId: b.plotId,
            plotNumber: b.plotNumber,
            areaSqYd: b.areaSqYd,
            facing: plot?.facing ?? 'East',
            publishedPrice,
            agreedPrice: b.agreementAmount,
            rateColumn: b.rateColumn,
          },
        ],
        statusHistory: [
          {
            id: `bsh-init-${b.bookingId}`,
            fromStatus: null,
            toStatus: mapLegacyBookingStatusToExtended(b.status, b.collectedAmount, b.agreementAmount),
            actorId: b.agentMemberId,
            actorName: agent?.name ?? 'Workspace Member',
            actorRole: agent?.role ?? 'AGENT',
            timestamp: b.bookedAt,
            reason: 'Initial workspace booking record',
          },
        ],
        createdByActorId: b.agentMemberId,
        createdByRole: agent?.role ?? 'AGENT',
        commissionAutoAwarded: false,
        requiresCommissionGovernanceApproval: true,
        version: 1,
        createdAt: b.bookedAt,
        updatedAt: b.bookedAt,
      };

      const allocation = calculateBookingPaymentAllocation(
        { bookingId: b.bookingId, agreementAmount: b.agreementAmount, meta: baseMeta },
        allPayments
      );

      // Use authoritative payment allocation if booking has recorded payments in ledger,
      // otherwise respect legacy collectedAmount on seed records without fabricating payments.
      const hasLedgerPayments = allPayments.some((p) => p.bookingId === b.bookingId);
      const verifiedPaidAmount = hasLedgerPayments
        ? allocation.verifiedPaidTotal
        : b.collectedAmount;
      const outstandingBalance = Math.max(0, baseMeta.agreedPrice - verifiedPaidAmount);

      return {
        ...b,
        meta: baseMeta,
        ventureName: venture?.name ?? b.ventureId,
        agentName: agent?.name ?? b.agentMemberId,
        verifiedPaidAmount,
        pendingPaymentAmount: allocation.pendingSubmittedTotal,
        outstandingBalance,
      };
    });
  }, [aja.bookings, state.bookingMetaById, plotMap, ventureMap, memberMap, allPayments, workspaceId]);

  const customerIdentity = useMemo(() => {
    const c = crm.customers.find((cust) => cust.id === crm.customerSelfId);
    if (c) {
      return { customerId: c.id, customerName: c.fullName, customerMobile: c.mobile };
    }
    const firstBooking = allBookings[0];
    return firstBooking
      ? { customerName: firstBooking.customerName, customerMobile: firstBooking.customerMobile }
      : undefined;
  }, [crm.customers, crm.customerSelfId, allBookings]);

  const scopedBookings = useMemo(
    () =>
      filterBookingsForRole({
        bookings: allBookings,
        role: actorRole,
        actorMemberId: actorId,
        members: aja.members,
        customerIdentity,
      }),
    [allBookings, actorRole, actorId, aja.members, customerIdentity]
  );

  const authorizedBookingIds = useMemo(
    () => new Set(scopedBookings.map((b) => b.bookingId)),
    [scopedBookings]
  );

  const scopedPayments = useMemo(
    () => filterPaymentsForRole({ payments: allPayments, authorizedBookingIds }),
    [allPayments, authorizedBookingIds]
  );

  const scopedReceipts = useMemo(
    () => state.receipts.filter((r) => authorizedBookingIds.has(r.bookingId)),
    [state.receipts, authorizedBookingIds]
  );

  const scopedCancellations = useMemo(
    () => state.cancellations.filter((c) => authorizedBookingIds.has(c.bookingId)),
    [state.cancellations, authorizedBookingIds]
  );

  const scopedRefunds = useMemo(
    () => state.refunds.filter((r) => authorizedBookingIds.has(r.bookingId)),
    [state.refunds, authorizedBookingIds]
  );

  const scopedDocuments = useMemo(
    () =>
      filterDocumentsForRole({
        documents: state.documents,
        role: actorRole,
        authorizedBookingIds,
      }),
    [state.documents, actorRole, authorizedBookingIds]
  );

  const scopedAudits = useMemo(
    () =>
      filterAuditsForRole({
        audits: state.audits,
        role: actorRole,
        authorizedBookingIds,
      }),
    [state.audits, actorRole, authorizedBookingIds]
  );

  const availabilityViews = useMemo(
    () =>
      buildPlotAvailabilityViews({
        plots: aja.plots,
        ventures: aja.ventures,
        reservations: state.reservations,
        bookings: allBookings,
        plotVersions: state.plotVersions,
      }),
    [aja.plots, aja.ventures, state.reservations, allBookings, state.plotVersions]
  );

  // =========================================================================
  // 7.2 Property Availability & Reservation Actions
  // =========================================================================

  const reservePlot: BookingContextValue['reservePlot'] = (input) => {
    const plot = plotMap.get(input.plotId);
    if (!plot) return { ok: false, error: 'Selected plot was not found.' };
    const currentVersion = state.plotVersions[plot.id] ?? 1;

    const result = createValidatedPlotReservation({
      workspaceId,
      plot,
      expectedPlotVersion: currentVersion,
      currentPlotVersion: currentVersion,
      existingReservations: state.reservations,
      existingBookings: allBookings,
      customerId: input.customerId,
      customerName: input.customerName,
      customerMobile: input.customerMobile,
      leadId: input.leadId,
      reservedByActorId: actorId,
      reservedByActorName: actorName,
      reservedByRole: actorRole,
      assignedAgentId: input.assignedAgentId ?? actorId,
      holdDurationHours: input.holdDurationHours,
      notes: input.notes,
    });

    if (!result.success || !result.reservation) {
      return { ok: false, error: result.error };
    }

    const reservation = result.reservation;
    setState((prev) => ({
      ...prev,
      reservations: [reservation, ...prev.reservations],
      plotVersions: {
        ...prev.plotVersions,
        [plot.id]: result.nextPlotVersion ?? currentVersion + 1,
      },
    }));

    aja.syncPlotReservationFromChapter7(plot.id, 'RESERVED', {
      customerName: reservation.customerName,
      reservedByMemberId: reservation.assignedAgentId,
    });

    appendAudit({
      entityType: 'RESERVATION',
      entityId: reservation.reservationRef,
      action: 'PLOT_RESERVED',
      details: `Plot ${plot.plotNumber} locked for ${reservation.customerName} until ${reservation.expiresAt} (hold ${reservation.holdDurationHours}h).`,
    });

    if (input.customerId) {
      crm.logCustomerInteraction({
        customerId: input.customerId,
        leadId: input.leadId,
        type: 'BOOKING_INITIATED',
        summary: `Plot ${plot.plotNumber} reserved (${reservation.reservationRef}) for ${reservation.holdDurationHours}h.`,
        internalNotes: input.notes,
      });
    }

    return { ok: true, data: reservation };
  };

  const releaseReservation: BookingContextValue['releaseReservation'] = (input) => {
    const target = state.reservations.find((r) => r.id === input.reservationId);
    if (!target) return { ok: false, error: 'Reservation record not found.' };

    const result = releasePlotReservation({
      reservation: target,
      actorId,
      actorRole,
      reason: input.reason,
      mode: input.mode,
    });

    if (!result.success || !result.updated) {
      return { ok: false, error: result.error };
    }

    const updated = result.updated;
    setState((prev) => ({
      ...prev,
      reservations: prev.reservations.map((r) => (r.id === updated.id ? updated : r)),
      plotVersions: {
        ...prev.plotVersions,
        [updated.plotId]: (prev.plotVersions[updated.plotId] ?? 1) + 1,
      },
    }));

    // Only release plot back to AVAILABLE if no active booking exists on that plot
    const hasActiveBooking = allBookings.some(
      (b) => b.plotId === updated.plotId && isBookingActiveForInventory(b.meta.extendedStatus)
    );
    if (!hasActiveBooking) {
      aja.syncPlotReservationFromChapter7(updated.plotId, 'AVAILABLE', {
        customerName: undefined,
        reservedByMemberId: undefined,
      });
    }

    appendAudit({
      entityType: 'RESERVATION',
      entityId: updated.reservationRef,
      action: input.mode === 'EXPIRE' ? 'RESERVATION_EXPIRED_RELEASED' : 'RESERVATION_RELEASED',
      details: `Plot ${updated.plotNumber} reservation ${updated.reservationRef} marked ${updated.status}. Reason: ${updated.releaseReason}`,
    });

    return { ok: true, data: updated };
  };

  // =========================================================================
  // 7.3 Customer Booking & Plot Selection Workflow
  // =========================================================================

  const createBookingWorkflow: BookingContextValue['createBookingWorkflow'] = (input) => {
    const caps = getBookingCapabilities(actorRole);
    if (!caps.canCreateBooking) {
      return { ok: false, error: 'Current role is not authorized to create property bookings.' };
    }

    const plot = plotMap.get(input.plotId);
    const venture = ventureMap.get(input.ventureId);
    const hasActiveBookingOnPlot = allBookings.some(
      (b) => b.plotId === input.plotId && isBookingActiveForInventory(b.meta.extendedStatus)
    );
    const activeRes = state.reservations.find(
      (r) => r.plotId === input.plotId && r.status === 'ACTIVE'
    );

    const validation = validateNewBookingRequest({
      plot,
      venture,
      customerName: input.customerName,
      customerMobile: input.customerMobile,
      agentMemberId: input.agentMemberId,
      proposedPrice: input.proposedPrice,
      advanceAmount: input.advanceAmount,
      preferredPaymentMethod: input.preferredPaymentMethod,
      termsAcknowledged: input.termsAcknowledged,
      hasActiveBookingOnPlot,
      activeReservationActorId: activeRes?.reservedByActorId,
      requestingActorId: actorId,
      saveAsDraft: input.saveAsDraft,
    });

    if (!validation.valid || !plot || !venture) {
      return { ok: false, error: validation.errors.join(' ') };
    }

    const nowIso = new Date().toISOString();
    const bookingRef = generateUniqueBookingRef(aja.bookings.map((b) => b.bookingId));
    const initialStatus: ExtendedBookingStatus = input.saveAsDraft
      ? 'DRAFT'
      : 'PENDING_VERIFICATION';

    // Resolve sponsor chain for downstream governance compatibility (without triggering commission)
    const sponsorChainIds: string[] = [];
    let cursor = memberMap.get(input.agentMemberId);
    const visited = new Set<string>();
    while (cursor && !visited.has(cursor.id)) {
      visited.add(cursor.id);
      sponsorChainIds.push(cursor.id);
      cursor = cursor.parentMemberId ? memberMap.get(cursor.parentMemberId) : undefined;
    }

    const bookingRecord: Booking = {
      id: `bk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      bookingId: bookingRef,
      ventureId: venture.id,
      plotId: plot.id,
      plotNumber: plot.plotNumber,
      customerName: input.customerName.trim(),
      customerMobile: input.customerMobile.trim(),
      agentMemberId: input.agentMemberId,
      sponsorChainIds,
      areaSqYd: plot.areaSqYd,
      rateColumn: validation.rateColumn,
      agreementAmount: validation.agreedPrice,
      advanceAmount: Math.round(input.advanceAmount),
      collectedAmount: 0,
      status: mapExtendedBookingStatusToLegacy(initialStatus),
      bookedAt: nowIso.slice(0, 10),
    };

    const meta: BookingRecordMeta = {
      bookingId: bookingRef,
      workspaceId,
      customerId: input.customerId,
      leadId: input.leadId,
      siteVisitId: input.siteVisitId,
      reservationId: activeRes?.id ?? input.reservationId,
      customerEmail: input.customerEmail?.trim() || undefined,
      publishedPrice: validation.publishedPrice,
      agreedPrice: validation.agreedPrice,
      pricingApprovalStatus: validation.pricingApprovalStatus,
      negotiatedDiscountReason:
        validation.pricingApprovalStatus === 'NEGOTIATION_PENDING'
          ? input.negotiatedDiscountReason?.trim() || 'Negotiated price awaiting authorized approval'
          : undefined,
      extendedStatus: initialStatus,
      preferredPaymentMethod: input.preferredPaymentMethod,
      customerRemarks: input.customerRemarks?.trim() ?? '',
      termsAcknowledged: input.termsAcknowledged,
      termsAcknowledgedAt: input.termsAcknowledged ? nowIso : undefined,
      bookingItems: [
        {
          id: `bi-${bookingRef}`,
          bookingId: bookingRef,
          ventureId: venture.id,
          plotId: plot.id,
          plotNumber: plot.plotNumber,
          areaSqYd: plot.areaSqYd,
          facing: plot.facing,
          publishedPrice: validation.publishedPrice,
          agreedPrice: validation.agreedPrice,
          rateColumn: validation.rateColumn,
        },
      ],
      statusHistory: [
        {
          id: `bsh-${Date.now()}`,
          fromStatus: null,
          toStatus: initialStatus,
          actorId,
          actorName,
          actorRole,
          timestamp: nowIso,
          reason: input.saveAsDraft
            ? 'Booking draft created'
            : 'Booking submitted for verification',
        },
      ],
      createdByActorId: actorId,
      createdByRole: actorRole,
      commissionAutoAwarded: false,
      requiresCommissionGovernanceApproval: true,
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setState((prev) => ({
      ...prev,
      bookingMetaById: {
        ...prev.bookingMetaById,
        [bookingRef]: meta,
      },
      reservations: activeRes
        ? prev.reservations.map((r) =>
            r.id === activeRes.id
              ? { ...r, status: 'CONVERTED', convertedBookingId: bookingRef, updatedAt: nowIso }
              : r
          )
        : prev.reservations,
      plotVersions: {
        ...prev.plotVersions,
        [plot.id]: (prev.plotVersions[plot.id] ?? 1) + 1,
      },
    }));

    // Sync to AjaStoreContext & plot status (RESERVED until booking is CONFIRMED)
    aja.syncBookingFromChapter7(bookingRecord, {
      plotId: plot.id,
      status: 'RESERVED',
      customerName: bookingRecord.customerName,
      bookingId: bookingRef,
      reservedByMemberId: bookingRecord.agentMemberId,
    });

    if (
      bookingOrgSyncState.mode === 'ORG_FIRESTORE' &&
      bookingActorRef.current &&
      !input.saveAsDraft
    ) {
      const actor = bookingActorRef.current;
      void createOrgBookingDraft(actor, {
        ...bookingRecord,
        collectedAmount: 0,
        status: 'PENDING_APPROVAL',
      }).then((res) => {
        if (!res.ok) {
          setBookingOrgSyncState((prev) => ({
            ...prev,
            error: res.message ?? 'Could not submit booking draft to organization Firestore.',
          }));
        } else {
          void appendOrgClientAuditLog(actor, {
            id: `aud-${Date.now()}-bkg`,
            action: 'BOOKING_DRAFT_SUBMITTED',
            entityRef: bookingRef,
            details: `Submitted PENDING_APPROVAL booking draft ${bookingRef} for Plot ${plot.plotNumber}.`,
            actorName,
          });
        }
      });
    }

    appendAudit({
      entityType: 'BOOKING',
      entityId: bookingRef,
      bookingId: bookingRef,
      action: input.saveAsDraft ? 'BOOKING_DRAFT_CREATED' : 'BOOKING_SUBMITTED',
      details: `Booking ${bookingRef} for Plot ${plot.plotNumber} (${venture.name}) created as ${initialStatus}. Published ₹${validation.publishedPrice.toLocaleString('en-IN')}, Agreed ₹${validation.agreedPrice.toLocaleString('en-IN')}.`,
    });

    // CRM Integration: record booking event in customer timeline & advance lead if linked
    if (input.customerId) {
      crm.logCustomerInteraction({
        customerId: input.customerId,
        leadId: input.leadId,
        type: 'BOOKING_INITIATED',
        summary: `Plot ${plot.plotNumber} booking ${bookingRef} created (${initialStatus}).`,
        internalNotes: `Agreed price ₹${validation.agreedPrice.toLocaleString('en-IN')}; pricing status: ${validation.pricingApprovalStatus}.`,
        customerVisibleNote: `Booking reference ${bookingRef} registered for Plot ${plot.plotNumber} (${initialStatus}).`,
        customerVisibleAuthorized: true,
      });
    }
    if (input.leadId && !input.saveAsDraft) {
      crm.transitionLeadStage({
        leadId: input.leadId,
        targetStage: 'BOOKING_IN_PROGRESS',
        via: 'STAGE_ACTION',
        convertedBookingId: bookingRef,
      });
    }

    const enriched: EnrichedBooking = {
      ...bookingRecord,
      meta,
      ventureName: venture.name,
      agentName: memberMap.get(input.agentMemberId)?.name ?? input.agentMemberId,
      verifiedPaidAmount: 0,
      pendingPaymentAmount: 0,
      outstandingBalance: validation.agreedPrice,
    };

    return { ok: true, data: enriched };
  };

  const submitDraftBooking: BookingContextValue['submitDraftBooking'] = (
    bookingId,
    termsAcknowledged
  ) => {
    const booking = allBookings.find((b) => b.bookingId === bookingId);
    if (!booking) return { ok: false, error: 'Booking not found.' };
    if (!termsAcknowledged && !booking.meta.termsAcknowledged) {
      return { ok: false, error: 'Terms acknowledgement is mandatory before submission.' };
    }
    const check = validateBookingTransition({
      fromStatus: booking.meta.extendedStatus,
      toStatus: 'PENDING_VERIFICATION',
      actorId,
      actorRole,
      bookingCreatorId: booking.meta.createdByActorId,
      bookingAgentId: booking.agentMemberId,
      pricingApprovalStatus: booking.meta.pricingApprovalStatus,
      verifiedPaidAmount: booking.verifiedPaidAmount,
      agreedPrice: booking.meta.agreedPrice,
    });
    if (!check.valid) return { ok: false, error: check.error };

    const nowIso = new Date().toISOString();
    const updatedMeta: BookingRecordMeta = {
      ...appendStatusHistory(
        booking.meta,
        'PENDING_VERIFICATION',
        actorId,
        actorName,
        actorRole,
        'Draft submitted for verification',
        nowIso
      ),
      termsAcknowledged: true,
      termsAcknowledgedAt: booking.meta.termsAcknowledgedAt ?? nowIso,
    };

    setState((prev) => ({
      ...prev,
      bookingMetaById: { ...prev.bookingMetaById, [bookingId]: updatedMeta },
    }));

    appendAudit({
      entityType: 'BOOKING',
      entityId: bookingId,
      bookingId,
      action: 'BOOKING_SUBMITTED',
      details: `Draft booking ${bookingId} submitted for verification.`,
    });

    return { ok: true };
  };

  // =========================================================================
  // 7.4 Booking Approval & Verification Flow
  // =========================================================================

  const recordApprovalDecision = (params: {
    booking: EnrichedBooking;
    stage: ApprovalStage;
    decision: BookingApprovalRecord['decision'];
    nextStatus: ExtendedBookingStatus;
    notes: string;
    metaPatch?: Partial<BookingRecordMeta>;
    plotStatusSync?: PlotStatus;
  }): BookingActionResult => {
    const nowIso = new Date().toISOString();
    const updatedMeta: BookingRecordMeta = {
      ...appendStatusHistory(
        params.booking.meta,
        params.nextStatus,
        actorId,
        actorName,
        actorRole,
        params.notes,
        nowIso
      ),
      ...params.metaPatch,
    };

    const approvalRecord: BookingApprovalRecord = {
      id: `bapp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      approvalRef: `APR-${new Date(nowIso).getFullYear()}-${String(state.approvals.length + 1).padStart(4, '0')}`,
      workspaceId,
      bookingId: params.booking.bookingId,
      stage: params.stage,
      decision: params.decision,
      actorId,
      actorName,
      actorRole,
      notes: params.notes.trim(),
      previousStatus: params.booking.meta.extendedStatus,
      nextStatus: params.nextStatus,
      timestamp: nowIso,
    };

    setState((prev) => ({
      ...prev,
      bookingMetaById: { ...prev.bookingMetaById, [params.booking.bookingId]: updatedMeta },
      approvals: [approvalRecord, ...prev.approvals],
    }));

    const legacyStatus = mapExtendedBookingStatusToLegacy(params.nextStatus);
    const updatedBooking: Booking = {
      id: params.booking.id,
      bookingId: params.booking.bookingId,
      ventureId: params.booking.ventureId,
      plotId: params.booking.plotId,
      plotNumber: params.booking.plotNumber,
      customerName: params.booking.customerName,
      customerMobile: params.booking.customerMobile,
      agentMemberId: params.booking.agentMemberId,
      sponsorChainIds: params.booking.sponsorChainIds,
      areaSqYd: params.booking.areaSqYd,
      rateColumn: params.booking.rateColumn,
      agreementAmount: updatedMeta.agreedPrice,
      advanceAmount: params.booking.advanceAmount,
      collectedAmount: params.booking.verifiedPaidAmount,
      status: legacyStatus,
      bookedAt: params.booking.bookedAt,
    };

    aja.syncBookingFromChapter7(
      updatedBooking,
      params.plotStatusSync
        ? {
            plotId: params.booking.plotId,
            status: params.plotStatusSync,
            customerName:
              params.plotStatusSync === 'AVAILABLE' ? undefined : params.booking.customerName,
            bookingId:
              params.plotStatusSync === 'AVAILABLE' ? undefined : params.booking.bookingId,
          }
        : undefined
    );

    appendAudit({
      entityType: 'APPROVAL',
      entityId: approvalRecord.approvalRef,
      bookingId: params.booking.bookingId,
      action: `BOOKING_${params.stage}_${params.decision}`,
      details: `${params.booking.bookingId}: ${params.booking.meta.extendedStatus} → ${params.nextStatus}. Notes: ${params.notes}`,
    });

    if (params.booking.meta.customerId) {
      crm.logCustomerInteraction({
        customerId: params.booking.meta.customerId,
        leadId: params.booking.meta.leadId,
        type: 'BOOKING_VERIFIED',
        summary: `Booking ${params.booking.bookingId} ${params.decision} (${params.nextStatus}).`,
        internalNotes: params.notes,
      });
    }

    if (params.nextStatus === 'CONFIRMED' && params.booking.meta.leadId) {
      crm.transitionLeadStage({
        leadId: params.booking.meta.leadId,
        targetStage: 'CONVERTED',
        via: 'STAGE_ACTION',
        convertedBookingId: params.booking.bookingId,
      });
    }

    return { ok: true };
  };

  const verifyBookingStage: BookingContextValue['verifyBookingStage'] = (bookingId, notes) => {
    if (!canExecuteClientBookingApprovalOrFinancialMutation(bookingOrgSyncState.mode)) {
      return {
        ok: false,
        error: 'Booking verification and status transitions require a trusted backend in organization mode.',
      };
    }
    const booking = allBookings.find((b) => b.bookingId === bookingId);
    if (!booking) return { ok: false, error: 'Booking not found.' };
    const check = validateBookingTransition({
      fromStatus: booking.meta.extendedStatus,
      toStatus: 'PENDING_APPROVAL',
      actorId,
      actorRole,
      bookingCreatorId: booking.meta.createdByActorId,
      bookingAgentId: booking.agentMemberId,
      pricingApprovalStatus: booking.meta.pricingApprovalStatus,
      verifiedPaidAmount: booking.verifiedPaidAmount,
      agreedPrice: booking.meta.agreedPrice,
    });
    if (!check.valid) return { ok: false, error: check.error };
    const nowIso = new Date().toISOString();
    return recordApprovalDecision({
      booking,
      stage: 'VERIFICATION',
      decision: 'VERIFIED',
      nextStatus: 'PENDING_APPROVAL',
      notes: notes || 'Plot availability, customer data, and pricing verified.',
      metaPatch: { verifiedByActorId: actorId, verifiedAt: nowIso },
    });
  };

  const managerReviewBooking: BookingContextValue['managerReviewBooking'] = (bookingId, notes) => {
    if (!canExecuteClientBookingApprovalOrFinancialMutation(bookingOrgSyncState.mode)) {
      return {
        ok: false,
        error: 'Manager booking review requires a trusted backend in organization mode.',
      };
    }
    const booking = allBookings.find((b) => b.bookingId === bookingId);
    if (!booking) return { ok: false, error: 'Booking not found.' };
    const auth = checkApprovalAuthorization({
      actorId,
      actorRole,
      bookingCreatorId: booking.meta.createdByActorId,
      bookingAgentId: booking.agentMemberId,
      stage: 'MANAGER_REVIEW',
    });
    if (!auth.allowed) return { ok: false, error: auth.reason };
    if (booking.meta.extendedStatus !== 'PENDING_APPROVAL') {
      return { ok: false, error: 'Manager review applies to bookings in PENDING_APPROVAL stage.' };
    }
    const nowIso = new Date().toISOString();
    return recordApprovalDecision({
      booking,
      stage: 'MANAGER_REVIEW',
      decision: 'VERIFIED',
      nextStatus: 'PENDING_APPROVAL',
      notes: notes || 'Manager review completed; forwarded to Senior Management / Chairman.',
      metaPatch: { managerReviewedByActorId: actorId, managerReviewedAt: nowIso },
    });
  };

  const approveNegotiatedPricing: BookingContextValue['approveNegotiatedPricing'] = (
    bookingId,
    approve,
    notes
  ) => {
    if (!canExecuteClientBookingApprovalOrFinancialMutation(bookingOrgSyncState.mode)) {
      return {
        ok: false,
        error: 'Negotiated pricing approval requires a trusted backend in organization mode.',
      };
    }
    const booking = allBookings.find((b) => b.bookingId === bookingId);
    if (!booking) return { ok: false, error: 'Booking not found.' };
    const auth = checkApprovalAuthorization({
      actorId,
      actorRole,
      bookingCreatorId: booking.meta.createdByActorId,
      bookingAgentId: booking.agentMemberId,
      stage: 'PRICE_NEGOTIATION',
    });
    if (!auth.allowed) return { ok: false, error: auth.reason };

    const nowIso = new Date().toISOString();
    return recordApprovalDecision({
      booking,
      stage: 'PRICE_NEGOTIATION',
      decision: approve ? 'APPROVED' : 'REJECTED',
      nextStatus: booking.meta.extendedStatus,
      notes:
        notes ||
        (approve
          ? `Negotiated price ₹${booking.meta.agreedPrice.toLocaleString('en-IN')} approved.`
          : 'Negotiated price rejected; revert to published price.'),
      metaPatch: {
        pricingApprovalStatus: approve ? 'NEGOTIATION_APPROVED' : 'NEGOTIATION_REJECTED',
        negotiatedPriceApprovedBy: approve ? actorName : undefined,
        negotiatedPriceApprovedAt: approve ? nowIso : undefined,
      },
    });
  };

  const approveBookingStage: BookingContextValue['approveBookingStage'] = (bookingId, notes) => {
    if (!canExecuteClientBookingApprovalOrFinancialMutation(bookingOrgSyncState.mode)) {
      return {
        ok: false,
        error: 'Booking approval requires a trusted backend in organization mode.',
      };
    }
    const booking = allBookings.find((b) => b.bookingId === bookingId);
    if (!booking) return { ok: false, error: 'Booking not found.' };
    const check = validateBookingTransition({
      fromStatus: booking.meta.extendedStatus,
      toStatus: 'APPROVED',
      actorId,
      actorRole,
      bookingCreatorId: booking.meta.createdByActorId,
      bookingAgentId: booking.agentMemberId,
      pricingApprovalStatus: booking.meta.pricingApprovalStatus,
      verifiedPaidAmount: booking.verifiedPaidAmount,
      agreedPrice: booking.meta.agreedPrice,
    });
    if (!check.valid) return { ok: false, error: check.error };
    const nowIso = new Date().toISOString();
    return recordApprovalDecision({
      booking,
      stage: 'MANAGEMENT_APPROVAL',
      decision: 'APPROVED',
      nextStatus: 'APPROVED',
      notes: notes || 'Approved by authorized management.',
      metaPatch: { approvedByActorId: actorId, approvedAt: nowIso },
    });
  };

  const confirmBookingStage: BookingContextValue['confirmBookingStage'] = (bookingId, notes) => {
    if (!canExecuteClientBookingApprovalOrFinancialMutation(bookingOrgSyncState.mode)) {
      return {
        ok: false,
        error: 'Booking confirmation requires a trusted backend in organization mode.',
      };
    }
    const booking = allBookings.find((b) => b.bookingId === bookingId);
    if (!booking) return { ok: false, error: 'Booking not found.' };
    const check = validateBookingTransition({
      fromStatus: booking.meta.extendedStatus,
      toStatus: 'CONFIRMED',
      actorId,
      actorRole,
      bookingCreatorId: booking.meta.createdByActorId,
      bookingAgentId: booking.agentMemberId,
      pricingApprovalStatus: booking.meta.pricingApprovalStatus,
      verifiedPaidAmount: booking.verifiedPaidAmount,
      agreedPrice: booking.meta.agreedPrice,
    });
    if (!check.valid) return { ok: false, error: check.error };

    const nowIso = new Date().toISOString();
    return recordApprovalDecision({
      booking,
      stage: 'CONFIRMATION',
      decision: 'CONFIRMED',
      nextStatus: 'CONFIRMED',
      notes: notes || 'Plot booking confirmed and inventory marked SOLD/BOOKED.',
      metaPatch: { confirmedByActorId: actorId, confirmedAt: nowIso },
      plotStatusSync: 'SOLD',
    });
  };

  const rejectBookingStage: BookingContextValue['rejectBookingStage'] = (bookingId, reason) => {
    if (!canExecuteClientBookingApprovalOrFinancialMutation(bookingOrgSyncState.mode)) {
      return {
        ok: false,
        error: 'Booking rejection requires a trusted backend in organization mode.',
      };
    }
    const booking = allBookings.find((b) => b.bookingId === bookingId);
    if (!booking) return { ok: false, error: 'Booking not found.' };
    const caps = getBookingCapabilities(actorRole);
    if (!caps.canApproveBooking && !caps.canVerifyBooking) {
      return { ok: false, error: 'Role is not authorized to reject bookings.' };
    }
    const check = validateBookingTransition({
      fromStatus: booking.meta.extendedStatus,
      toStatus: 'REJECTED',
      actorId,
      actorRole,
      bookingCreatorId: booking.meta.createdByActorId,
      bookingAgentId: booking.agentMemberId,
      reason,
      pricingApprovalStatus: booking.meta.pricingApprovalStatus,
      verifiedPaidAmount: booking.verifiedPaidAmount,
      agreedPrice: booking.meta.agreedPrice,
    });
    if (!check.valid) return { ok: false, error: check.error };

    return recordApprovalDecision({
      booking,
      stage: 'REJECTION',
      decision: 'REJECTED',
      nextStatus: 'REJECTED',
      notes: reason,
      metaPatch: { rejectionReason: reason.trim() },
      plotStatusSync: 'AVAILABLE',
    });
  };

  const returnBookingForCorrection: BookingContextValue['returnBookingForCorrection'] = (
    bookingId,
    reason
  ) => {
    if (!canExecuteClientBookingApprovalOrFinancialMutation(bookingOrgSyncState.mode)) {
      return {
        ok: false,
        error: 'Returning a booking for correction requires a trusted backend in organization mode.',
      };
    }
    const booking = allBookings.find((b) => b.bookingId === bookingId);
    if (!booking) return { ok: false, error: 'Booking not found.' };
    const caps = getBookingCapabilities(actorRole);
    if (!caps.canVerifyBooking && !caps.canApproveBooking) {
      return { ok: false, error: 'Role is not authorized to return bookings for correction.' };
    }
    const check = validateBookingTransition({
      fromStatus: booking.meta.extendedStatus,
      toStatus: 'DRAFT',
      actorId,
      actorRole,
      bookingCreatorId: booking.meta.createdByActorId,
      bookingAgentId: booking.agentMemberId,
      reason,
      pricingApprovalStatus: booking.meta.pricingApprovalStatus,
      verifiedPaidAmount: booking.verifiedPaidAmount,
      agreedPrice: booking.meta.agreedPrice,
    });
    if (!check.valid) return { ok: false, error: check.error };

    return recordApprovalDecision({
      booking,
      stage: 'RETURN_FOR_CORRECTION',
      decision: 'RETURNED',
      nextStatus: 'DRAFT',
      notes: reason,
      metaPatch: { returnReason: reason.trim() },
    });
  };

  // =========================================================================
  // 7.5 & 7.6 Booking Payments & Receipts (Strictly NO auto commission)
  // =========================================================================

  const recordBookingPayment: BookingContextValue['recordBookingPayment'] = (input) => {
    const booking = allBookings.find((b) => b.bookingId === input.bookingId);
    const validation = validateNewBookingPayment({
      booking,
      amount: input.amount,
      category: input.category,
      method: input.method,
      transactionReference: input.transactionReference,
      actorId,
      actorName,
      actorRole,
      existingPayments: allPayments,
      evidenceSummary: input.evidenceSummary,
    });

    if (!validation.valid || !booking || !validation.idempotencyKey || !validation.initialStatus) {
      return { ok: false, error: validation.error };
    }

    const nowIso = new Date().toISOString();
    const paymentId = `PAY-${new Date(nowIso).getFullYear()}-${String(aja.payments.length + 1).padStart(4, '0')}`;

    const legacyPayment: Payment = {
      id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      paymentId,
      bookingId: booking.bookingId,
      customerName: booking.customerName,
      amount: Math.round(input.amount),
      method: mapExtendedPaymentMethodToLegacy(input.method),
      reference: input.transactionReference.trim(),
      status: mapExtendedPaymentStatusToLegacy(validation.initialStatus),
      paidAt: nowIso.slice(0, 10),
    };

    const paymentMeta = buildPaymentMetaForNewRecord({
      paymentId,
      workspaceId,
      bookingId: booking.bookingId,
      customerId: booking.meta.customerId,
      category: input.category,
      method: input.method,
      status: validation.initialStatus,
      idempotencyKey: validation.idempotencyKey,
      transactionReference: input.transactionReference,
      actorId,
      actorName,
      actorRole,
      evidenceSummary: input.evidenceSummary,
      notes: input.notes,
      nowIso,
    });

    const enrichedPayment: EnrichedBookingPayment = {
      ...legacyPayment,
      meta: paymentMeta,
      bookingRef: booking.bookingId,
      plotNumber: booking.plotNumber,
      ventureId: booking.ventureId,
      ventureName: booking.ventureName,
    };

    if (
      bookingOrgSyncState.mode === 'ORG_FIRESTORE' &&
      bookingActorRef.current
    ) {
      const actor = bookingActorRef.current;
      void createOrgPaymentClaim(actor, {
        ...legacyPayment,
        status: 'PENDING',
      }).then((res) => {
        if (!res.ok) {
          setBookingOrgSyncState((prev) => ({
            ...prev,
            error: res.message ?? 'Could not submit payment claim to organization Firestore.',
          }));
        } else {
          void appendOrgClientAuditLog(actor, {
            id: `aud-${Date.now()}-pay`,
            action: 'PAYMENT_CLAIM_SUBMITTED',
            entityRef: legacyPayment.paymentId,
            details: `Submitted PENDING payment claim ${legacyPayment.paymentId} against ${booking.bookingId}.`,
            actorName,
          });
        }
      });
    }

    // Issue a PROVISIONAL acknowledgement (never an official VERIFIED receipt!)
    const provResult = createPaymentReceiptRecord({
      workspaceId,
      booking,
      payment: enrichedPayment,
      receiptType: 'PROVISIONAL_ACK',
      existingReceipts: state.receipts,
      actorId,
      actorName,
      nowIso,
    });

    const finalMeta: BookingPaymentMeta = {
      ...paymentMeta,
      provisionalAckId: provResult.receipt?.id,
    };

    setState((prev) => ({
      ...prev,
      paymentMetaById: {
        ...prev.paymentMetaById,
        [paymentId]: finalMeta,
      },
      receipts: provResult.receipt ? [provResult.receipt, ...prev.receipts] : prev.receipts,
    }));

    // Append to AjaStoreContext payments WITHOUT touching commissions or collectedAmount
    aja.addPaymentFromChapter7(legacyPayment);

    appendAudit({
      entityType: 'PAYMENT',
      entityId: paymentId,
      bookingId: booking.bookingId,
      action: 'BOOKING_PAYMENT_SUBMITTED',
      details: `Recorded ${input.category} payment ${paymentId} of ₹${legacyPayment.amount.toLocaleString('en-IN')} via ${input.method} (Ref: ${legacyPayment.reference}) as ${validation.initialStatus}. Pending finance verification.`,
    });

    return {
      ok: true,
      data: {
        payment: { ...enrichedPayment, meta: finalMeta },
        provisionalAck: provResult.receipt,
      },
    };
  };

  const verifyBookingPayment: BookingContextValue['verifyBookingPayment'] = (input) => {
    if (!canExecuteClientBookingApprovalOrFinancialMutation(bookingOrgSyncState.mode)) {
      return {
        ok: false,
        error: 'Payment verification and receipt issuance are strictly backend-only in organization mode.',
      };
    }
    const payment = allPayments.find((p) => p.paymentId === input.paymentId);
    if (!payment) return { ok: false, error: 'Payment record not found.' };
    const booking = allBookings.find((b) => b.bookingId === payment.bookingId);
    if (!booking) return { ok: false, error: 'Linked booking record not found.' };

    const check = validatePaymentVerificationAction({
      payment,
      decision: input.decision,
      actorId,
      actorRole,
      evidenceChecked: input.evidenceChecked,
      reason: input.reason,
    });

    if (!check.valid) return { ok: false, error: check.error };

    const nowIso = new Date().toISOString();
    const updatedPaymentMeta: BookingPaymentMeta = {
      ...payment.meta,
      extendedStatus: input.decision,
      evidenceVerified: input.decision === 'VERIFIED' ? true : payment.meta.evidenceVerified,
      verifiedByActorId: input.decision === 'VERIFIED' ? actorId : payment.meta.verifiedByActorId,
      verifiedByActorName: input.decision === 'VERIFIED' ? actorName : payment.meta.verifiedByActorName,
      verifiedByRole: input.decision === 'VERIFIED' ? actorRole : payment.meta.verifiedByRole,
      verifiedAt: input.decision === 'VERIFIED' ? nowIso : payment.meta.verifiedAt,
      rejectedReason: input.decision === 'REJECTED' ? input.reason?.trim() : payment.meta.rejectedReason,
      reversedAt: input.decision === 'REVERSED' ? nowIso : payment.meta.reversedAt,
      reversedByActorId: input.decision === 'REVERSED' ? actorId : payment.meta.reversedByActorId,
      reversalReason: input.decision === 'REVERSED' ? input.reason?.trim() : payment.meta.reversalReason,
      commissionAutoTriggered: false,
      updatedAt: nowIso,
    };

    // Recompute authoritative verified totals across booking payments
    const nextPaymentsList = allPayments.map((p) =>
      p.paymentId === payment.paymentId ? { ...p, meta: updatedPaymentMeta } : p
    );
    const allocation = calculateBookingPaymentAllocation(booking, nextPaymentsList);

    let generatedReceipt: PaymentReceiptRecord | undefined;
    if (input.decision === 'VERIFIED') {
      const receiptRes = createPaymentReceiptRecord({
        workspaceId,
        booking,
        payment: { ...payment, meta: updatedPaymentMeta },
        receiptType: 'VERIFIED_RECEIPT',
        existingReceipts: state.receipts,
        actorId,
        actorName,
        nowIso,
      });
      if (receiptRes.success && receiptRes.receipt) {
        generatedReceipt = receiptRes.receipt;
        updatedPaymentMeta.receiptId = generatedReceipt.id;
      }
    }

    // Advance confirmed booking payment lifecycle status automatically from verified balance
    let nextBookingMeta = booking.meta;
    if (
      booking.meta.extendedStatus === 'CONFIRMED' ||
      booking.meta.extendedStatus === 'PAYMENT_PENDING' ||
      booking.meta.extendedStatus === 'PARTIALLY_PAID' ||
      booking.meta.extendedStatus === 'FULLY_PAID'
    ) {
      const derivedStatus = allocation.derivedPaymentStatus;
      if (derivedStatus !== booking.meta.extendedStatus) {
        nextBookingMeta = appendStatusHistory(
          booking.meta,
          derivedStatus,
          actorId,
          actorName,
          actorRole,
          `Payment ${payment.paymentId} ${input.decision}; verified total ₹${allocation.verifiedPaidTotal.toLocaleString('en-IN')}.`,
          nowIso
        );
      }
    }

    setState((prev) => ({
      ...prev,
      paymentMetaById: {
        ...prev.paymentMetaById,
        [payment.paymentId]: updatedPaymentMeta,
      },
      bookingMetaById: {
        ...prev.bookingMetaById,
        [booking.bookingId]: nextBookingMeta,
      },
      receipts:
        input.decision === 'REVERSED'
          ? markReceiptsReversedForPayment(
              prev.receipts,
              payment.paymentId,
              input.reason?.trim() ?? 'Payment reversed',
              nowIso
            )
          : generatedReceipt
            ? [generatedReceipt, ...prev.receipts]
            : prev.receipts,
    }));

    // CRITICAL Commission Protection Rule:
    // Updates payment status & booking collectedAmount WITHOUT auto-mutating commission ledger!
    aja.updatePaymentFromChapter7(
      payment.paymentId,
      mapExtendedPaymentStatusToLegacy(input.decision),
      input.decision === 'VERIFIED' ? actorName : undefined,
      allocation.verifiedPaidTotal
    );

    appendAudit({
      entityType: 'PAYMENT',
      entityId: payment.paymentId,
      bookingId: booking.bookingId,
      action: `BOOKING_PAYMENT_${input.decision}`,
      details: `Payment ${payment.paymentId} (₹${payment.amount.toLocaleString('en-IN')}) marked ${input.decision} by ${actorName}. Verified total: ₹${allocation.verifiedPaidTotal.toLocaleString('en-IN')}. Commission auto-trigger: DISABLED.`,
    });

    if (booking.meta.customerId) {
      crm.logCustomerInteraction({
        customerId: booking.meta.customerId,
        leadId: booking.meta.leadId,
        type: 'BOOKING_VERIFIED',
        summary: `Payment ${payment.paymentId} (₹${payment.amount.toLocaleString('en-IN')}) ${input.decision}${generatedReceipt ? ` — Receipt ${generatedReceipt.receiptNumber}` : ''}.`,
        customerVisibleNote:
          input.decision === 'VERIFIED' && generatedReceipt
            ? `Payment of ₹${payment.amount.toLocaleString('en-IN')} verified. Official Receipt: ${generatedReceipt.receiptNumber}.`
            : undefined,
        customerVisibleAuthorized: input.decision === 'VERIFIED',
      });
    }

    return { ok: true, data: { receipt: generatedReceipt } };
  };

  const reissueVerifiedReceipt: BookingContextValue['reissueVerifiedReceipt'] = (input) => {
    if (!canExecuteClientBookingApprovalOrFinancialMutation(bookingOrgSyncState.mode)) {
      return {
        ok: false,
        error: 'Reissuing verified receipts is strictly backend-only in organization mode.',
      };
    }
    const original = state.receipts.find((r) => r.id === input.receiptId);
    if (!original) return { ok: false, error: 'Receipt record not found.' };

    const res = reissuePaymentReceipt({
      originalReceipt: original,
      existingReceipts: state.receipts,
      actorId,
      actorName,
      reason: input.reason,
    });

    if (!res.success || !res.reissued) {
      return { ok: false, error: res.error };
    }

    const reissued = res.reissued;
    setState((prev) => ({
      ...prev,
      receipts: [reissued, ...prev.receipts],
    }));

    appendAudit({
      entityType: 'RECEIPT',
      entityId: reissued.receiptNumber,
      bookingId: reissued.bookingId,
      action: 'RECEIPT_REISSUED',
      details: `Reissued ${reissued.receiptNumber} from ${original.receiptNumber}. Reason: ${reissued.reissueReason}`,
    });

    return { ok: true, data: reissued };
  };

  // =========================================================================
  // 7.7 Cancellations & Refunds
  // =========================================================================

  const submitCancellationRequest: BookingContextValue['submitCancellationRequest'] = (input) => {
    const booking = allBookings.find((b) => b.bookingId === input.bookingId);
    if (!booking) return { ok: false, error: 'Booking not found.' };

    const res = createCancellationRequest({
      workspaceId,
      booking,
      reason: input.reason,
      reasonDetails: input.reasonDetails,
      actorId,
      actorName,
      actorRole,
      existingCancellations: state.cancellations,
    });

    if (!res.success || !res.record) {
      return { ok: false, error: res.error };
    }

    const record = res.record;
    const updatedMeta = appendStatusHistory(
      booking.meta,
      'CANCEL_REQUESTED',
      actorId,
      actorName,
      actorRole,
      `Cancellation requested (${record.reason}): ${record.reasonDetails}`
    );

    setState((prev) => ({
      ...prev,
      cancellations: [record, ...prev.cancellations],
      bookingMetaById: { ...prev.bookingMetaById, [booking.bookingId]: updatedMeta },
    }));

    appendAudit({
      entityType: 'CANCELLATION',
      entityId: record.cancellationRef,
      bookingId: booking.bookingId,
      action: 'CANCELLATION_REQUESTED',
      details: `Cancellation ${record.cancellationRef} requested for ${booking.bookingId} (${record.reason}).`,
    });

    return { ok: true, data: record };
  };

  const reviewCancellation: BookingContextValue['reviewCancellation'] = (input) => {
    if (!canExecuteClientBookingApprovalOrFinancialMutation(bookingOrgSyncState.mode)) {
      return {
        ok: false,
        error: 'Cancellation approval and refund calculation are strictly backend-only in organization mode.',
      };
    }
    const cancellation = state.cancellations.find((c) => c.id === input.cancellationId);
    if (!cancellation) return { ok: false, error: 'Cancellation request not found.' };
    const booking = allBookings.find((b) => b.bookingId === cancellation.bookingId);
    if (!booking) return { ok: false, error: 'Linked booking not found.' };

    const res = reviewCancellationRequest({
      cancellation,
      decision: input.decision,
      actorId,
      actorName,
      actorRole,
      decisionNotes: input.decisionNotes,
      releaseInventoryOnApproval: input.releaseInventoryOnApproval,
      verifiedPaidAmount: booking.verifiedPaidAmount,
      existingRefunds: state.refunds,
      contractualRuleReference: input.contractualRuleReference,
      confirmedDeductionAmount: input.confirmedDeductionAmount,
    });

    if (!res.success || !res.updatedCancellation) {
      return { ok: false, error: res.error };
    }

    const updatedCancellation = res.updatedCancellation;
    const createdRefund = res.createdRefund;

    let nextBookingStatus: ExtendedBookingStatus;
    if (input.decision === 'REJECTED') {
      nextBookingStatus =
        booking.verifiedPaidAmount >= booking.meta.agreedPrice
          ? 'FULLY_PAID'
          : booking.verifiedPaidAmount > 0
            ? 'PARTIALLY_PAID'
            : 'CONFIRMED';
    } else {
      nextBookingStatus =
        createdRefund && createdRefund.status === 'PENDING_REVIEW'
          ? 'REFUND_PENDING'
          : 'CANCELLED';
    }

    const updatedMeta = appendStatusHistory(
      booking.meta,
      nextBookingStatus,
      actorId,
      actorName,
      actorRole,
      `Cancellation ${input.decision}: ${input.decisionNotes}`
    );

    setState((prev) => ({
      ...prev,
      cancellations: prev.cancellations.map((c) =>
        c.id === updatedCancellation.id ? updatedCancellation : c
      ),
      refunds: createdRefund ? [createdRefund, ...prev.refunds] : prev.refunds,
      bookingMetaById: { ...prev.bookingMetaById, [booking.bookingId]: updatedMeta },
      plotVersions: updatedCancellation.inventoryReleased
        ? {
            ...prev.plotVersions,
            [booking.plotId]: (prev.plotVersions[booking.plotId] ?? 1) + 1,
          }
        : prev.plotVersions,
    }));

    const syncedBooking: Booking = {
      id: booking.id,
      bookingId: booking.bookingId,
      ventureId: booking.ventureId,
      plotId: booking.plotId,
      plotNumber: booking.plotNumber,
      customerName: booking.customerName,
      customerMobile: booking.customerMobile,
      agentMemberId: booking.agentMemberId,
      sponsorChainIds: booking.sponsorChainIds,
      areaSqYd: booking.areaSqYd,
      rateColumn: booking.rateColumn,
      agreementAmount: booking.meta.agreedPrice,
      advanceAmount: booking.advanceAmount,
      collectedAmount: booking.verifiedPaidAmount,
      status: mapExtendedBookingStatusToLegacy(nextBookingStatus),
      bookedAt: booking.bookedAt,
    };

    aja.syncBookingFromChapter7(
      syncedBooking,
      updatedCancellation.inventoryReleased
        ? {
            plotId: booking.plotId,
            status: 'AVAILABLE',
            customerName: undefined,
            bookingId: undefined,
            reservedByMemberId: undefined,
          }
        : undefined
    );

    appendAudit({
      entityType: 'CANCELLATION',
      entityId: updatedCancellation.cancellationRef,
      bookingId: booking.bookingId,
      action: `CANCELLATION_${input.decision}`,
      details: `Cancellation ${updatedCancellation.cancellationRef} ${input.decision}. Inventory released: ${updatedCancellation.inventoryReleased ? 'YES' : 'NO'}.${createdRefund ? ` Refund ${createdRefund.refundRef} (${createdRefund.status}, eligible ₹${createdRefund.eligibleRefundAmount.toLocaleString('en-IN')}).` : ''}`,
    });

    return { ok: true, data: { cancellation: updatedCancellation, refund: createdRefund } };
  };

  const releaseCancelledInventory: BookingContextValue['releaseCancelledInventory'] = (
    cancellationId,
    notes
  ) => {
    if (!canExecuteClientBookingApprovalOrFinancialMutation(bookingOrgSyncState.mode)) {
      return {
        ok: false,
        error: 'Releasing cancelled inventory requires a trusted backend in organization mode.',
      };
    }
    const caps = getBookingCapabilities(actorRole);
    if (!caps.canReleaseInventoryAfterCancel) {
      return { ok: false, error: 'Only Chairman or Senior Management can release cancelled inventory.' };
    }
    const cancellation = state.cancellations.find((c) => c.id === cancellationId);
    if (!cancellation) return { ok: false, error: 'Cancellation record not found.' };
    if (cancellation.workflowStatus !== 'APPROVED') {
      return { ok: false, error: 'Inventory can only be released after cancellation is APPROVED.' };
    }
    if (cancellation.inventoryReleased) {
      return { ok: false, error: 'Plot inventory has already been released for this cancellation.' };
    }

    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      cancellations: prev.cancellations.map((c) =>
        c.id === cancellation.id
          ? {
              ...c,
              inventoryReleased: true,
              inventoryReleasedAt: nowIso,
              inventoryReleasedByActorId: actorId,
            }
          : c
      ),
      plotVersions: {
        ...prev.plotVersions,
        [cancellation.plotId]: (prev.plotVersions[cancellation.plotId] ?? 1) + 1,
      },
    }));

    aja.syncPlotReservationFromChapter7(cancellation.plotId, 'AVAILABLE', {
      customerName: undefined,
      bookingId: undefined,
      reservedByMemberId: undefined,
    });

    appendAudit({
      entityType: 'CANCELLATION',
      entityId: cancellation.cancellationRef,
      bookingId: cancellation.bookingId,
      action: 'CANCELLED_INVENTORY_RELEASED',
      details: `Plot ${cancellation.plotNumber} returned to AVAILABLE after approved cancellation ${cancellation.cancellationRef}. ${notes}`,
    });

    return { ok: true };
  };

  const progressRefundStatus: BookingContextValue['progressRefundStatus'] = (input) => {
    if (!canExecuteClientBookingApprovalOrFinancialMutation(bookingOrgSyncState.mode)) {
      return {
        ok: false,
        error: 'Refund progression and payout settlement are strictly backend-only in organization mode.',
      };
    }
    const refund = state.refunds.find((r) => r.id === input.refundId);
    if (!refund) return { ok: false, error: 'Refund record not found.' };
    const booking = allBookings.find((b) => b.bookingId === refund.bookingId);

    const res = updateRefundStatus({
      refund,
      nextStatus: input.nextStatus,
      actorId,
      actorName,
      actorRole,
      payoutMode: input.payoutMode,
      payoutReference: input.payoutReference,
      notes: input.notes,
    });

    if (!res.success || !res.updated) {
      return { ok: false, error: res.error };
    }

    const updated = res.updated;
    setState((prev) => ({
      ...prev,
      refunds: prev.refunds.map((r) => (r.id === updated.id ? updated : r)),
      bookingMetaById:
        booking && updated.status === 'COMPLETED'
          ? {
              ...prev.bookingMetaById,
              [booking.bookingId]: appendStatusHistory(
                booking.meta,
                'REFUNDED',
                actorId,
                actorName,
                actorRole,
                `Refund ${updated.refundRef} completed (Ref: ${updated.payoutReference}).`
              ),
            }
          : prev.bookingMetaById,
    }));

    appendAudit({
      entityType: 'REFUND',
      entityId: updated.refundRef,
      bookingId: updated.bookingId,
      action: `REFUND_${updated.status}`,
      details: `Refund ${updated.refundRef} updated to ${updated.status} (Eligible ₹${updated.eligibleRefundAmount.toLocaleString('en-IN')}${updated.payoutReference ? `, Ref: ${updated.payoutReference}` : ''}).`,
    });

    return { ok: true, data: updated };
  };

  // =========================================================================
  // 7.8 Booking Documents & Agreements
  // =========================================================================

  const uploadBookingDocument: BookingContextValue['uploadBookingDocument'] = (input) => {
    const res = createBookingDocumentMetadata({
      workspaceId,
      bookingId: input.bookingId,
      category: input.category,
      title: input.title,
      fileName: input.fileName,
      mimeType: input.mimeType,
      fileSizeBytes: input.fileSizeBytes,
      accessScope: input.accessScope,
      actorId,
      actorName,
      actorRole,
      existingDocuments: state.documents,
      isSystemGeneratedTemplate: input.isSystemGeneratedTemplate,
    });

    if (!res.success || !res.document) {
      return { ok: false, error: res.error };
    }

    const doc = res.document;
    setState((prev) => ({
      ...prev,
      documents: [
        doc,
        ...prev.documents.map((existing) =>
          existing.id === doc.previousVersionId
            ? { ...existing, verificationStatus: 'SUPERSEDED' as const }
            : existing
        ),
      ],
    }));

    appendAudit({
      entityType: 'DOCUMENT',
      entityId: doc.documentRef,
      bookingId: doc.bookingId,
      action: 'BOOKING_DOCUMENT_METADATA_REGISTERED',
      details: `Document metadata ${doc.documentRef} (${doc.category} v${doc.version}) registered (binary upload disabled on Firebase Spark; intended private path ${doc.storageObjectPath}).`,
    });

    if (
      bookingOrgSyncState.mode === 'ORG_FIRESTORE' &&
      bookingActorRef.current &&
      isOrgRoleStaff(bookingActorRef.current.resolvedRole.role)
    ) {
      void appendOrgClientAuditLog(bookingActorRef.current, {
        id: `aud-${Date.now()}-doc`,
        action: 'DOCUMENT_METADATA_REGISTERED',
        entityRef: doc.documentRef,
        details: `Registered booking document metadata ${doc.documentRef} (${doc.category}).`,
        actorName,
      });
    }

    return { ok: true, data: doc };
  };

  const reviewDocument: BookingContextValue['reviewDocument'] = (input) => {
    const target = state.documents.find((d) => d.id === input.documentId);
    if (!target) return { ok: false, error: 'Document record not found.' };

    const res = reviewBookingDocument({
      document: target,
      decision: input.decision,
      actorId,
      actorName,
      actorRole,
      reviewNotes: input.reviewNotes,
    });

    if (!res.success || !res.updated) {
      return { ok: false, error: res.error };
    }

    const updated = res.updated;
    setState((prev) => ({
      ...prev,
      documents: prev.documents.map((d) => (d.id === updated.id ? updated : d)),
    }));

    appendAudit({
      entityType: 'DOCUMENT',
      entityId: updated.documentRef,
      bookingId: updated.bookingId,
      action: `BOOKING_DOCUMENT_${updated.verificationStatus}`,
      details: `Document ${updated.documentRef} (${updated.title}) marked ${updated.verificationStatus}. Notes: ${updated.reviewNotes}`,
    });

    return { ok: true, data: updated };
  };

  return (
    <BookingContext.Provider
      value={{
        allBookings,
        scopedBookings,
        allPayments,
        scopedPayments,
        availabilityViews,
        reservations: state.reservations,
        approvals: state.approvals,
        receipts: state.receipts,
        scopedReceipts,
        cancellations: state.cancellations,
        scopedCancellations,
        refunds: state.refunds,
        scopedRefunds,
        documents: state.documents,
        scopedDocuments,
        audits: state.audits,
        scopedAudits,
        plotVersions: state.plotVersions,
        bookingOrgSyncState,
        refreshBookingOrgWorkspace,
        reservePlot,
        releaseReservation,
        createBookingWorkflow,
        submitDraftBooking,
        verifyBookingStage,
        managerReviewBooking,
        approveNegotiatedPricing,
        approveBookingStage,
        confirmBookingStage,
        rejectBookingStage,
        returnBookingForCorrection,
        recordBookingPayment,
        verifyBookingPayment,
        reissueVerifiedReceipt,
        submitCancellationRequest,
        reviewCancellation,
        releaseCancelledInventory,
        progressRefundStatus,
        uploadBookingDocument,
        reviewDocument,
      }}
    >
      {children}
    </BookingContext.Provider>
  );
}

export function useBookingStore(): BookingContextValue {
  const ctx = useContext(BookingContext);
  if (!ctx) throw new Error('useBookingStore must be used inside BookingProvider');
  return ctx;
}
