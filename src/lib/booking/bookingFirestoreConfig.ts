import type {
  ExtendedBookingStatus,
  ExtendedPaymentMethod,
  ExtendedPaymentStatus,
  LegacyFirestoreBookingStatus,
  LegacyFirestorePaymentStatus,
} from '../../types/booking';
import type { Payment } from '../../types/aja';

export interface Chapter7SubmoduleSpec {
  id: string;
  title: string;
  serviceModule: string;
  documentationFile: string;
}

export const CHAPTER_7_SUBMODULES: Chapter7SubmoduleSpec[] = [
  {
    id: '7.1',
    title: 'Booking Management Architecture',
    serviceModule: 'src/lib/booking/bookingStateMachine.ts',
    documentationFile: 'docs/BOOKING_MANAGEMENT_ARCHITECTURE.md',
  },
  {
    id: '7.2',
    title: 'Property Availability & Reservation Engine',
    serviceModule: 'src/lib/booking/propertyReservationService.ts',
    documentationFile: 'docs/PROPERTY_AVAILABILITY_AND_RESERVATION.md',
  },
  {
    id: '7.3',
    title: 'Customer Booking & Plot Selection Workflow',
    serviceModule: 'src/lib/booking/bookingStateMachine.ts',
    documentationFile: 'docs/CUSTOMER_BOOKING_AND_PLOT_SELECTION.md',
  },
  {
    id: '7.4',
    title: 'Booking Approval & Verification Flow',
    serviceModule: 'src/lib/booking/bookingPermissions.ts',
    documentationFile: 'docs/BOOKING_APPROVAL_AND_VERIFICATION.md',
  },
  {
    id: '7.5',
    title: 'Booking Payment Management',
    serviceModule: 'src/lib/booking/bookingPaymentService.ts',
    documentationFile: 'docs/BOOKING_PAYMENT_MANAGEMENT.md',
  },
  {
    id: '7.6',
    title: 'Payment Receipts & Transaction History',
    serviceModule: 'src/lib/booking/bookingPaymentService.ts',
    documentationFile: 'docs/PAYMENT_RECEIPTS_AND_TRANSACTIONS.md',
  },
  {
    id: '7.7',
    title: 'Booking Cancellation & Refund Workflow',
    serviceModule: 'src/lib/booking/bookingCancellationService.ts',
    documentationFile: 'docs/BOOKING_CANCELLATION_AND_REFUNDS.md',
  },
  {
    id: '7.8',
    title: 'Booking Document & Agreement Management',
    serviceModule: 'src/lib/booking/bookingDocumentService.ts',
    documentationFile: 'docs/BOOKING_DOCUMENT_MANAGEMENT.md',
  },
  {
    id: '7.9',
    title: 'Booking & Sales Analytics',
    serviceModule: 'src/lib/booking/bookingAnalyticsService.ts',
    documentationFile: 'docs/BOOKING_ANALYTICS.md',
  },
];

export interface BookingFirestoreCollectionSpec {
  collectionName: string;
  firestorePath: string;
  purpose: string;
  workspaceScoped: boolean;
  keyFields: string[];
  ownerReadScope: string;
  writeAuthority: string;
  immutableAuditRequired: boolean;
  retentionPolicy: string;
}

/**
 * Authoritative Firebase-first Firestore architecture for Chapter 7.
 * Existing live rules enforce /workspaces/{wsId}/bookings and /workspaces/{wsId}/payments;
 * extended collections are workspace-scoped with strict RBAC and server-side transaction plans.
 */
export const FIRESTORE_BOOKING_COLLECTIONS: BookingFirestoreCollectionSpec[] = [
  {
    collectionName: 'bookings',
    firestorePath: '/workspaces/{workspaceId}/bookings/{bookingId}',
    purpose: 'Core plot booking header, customer/agent linkage, published vs agreed price, and lifecycle state.',
    workspaceScoped: true,
    keyFields: [
      'id',
      'bookingId',
      'ventureId',
      'plotId',
      'plotNumber',
      'customerName',
      'customerMobile',
      'agentMemberId',
      'agreementAmount',
      'advanceAmount',
      'collectedAmount',
      'status',
      'bookedAt',
    ],
    ownerReadScope: 'Chairman/Senior Mgmt: workspace; Manager: downline team; Agent: assigned bookings; Customer: own bookings only.',
    writeAuthority: 'Authenticated staff with role check; approval/confirmation requires non-self authorized reviewer; terminal CANCELLED locked.',
    immutableAuditRequired: true,
    retentionPolicy: 'Permanent financial & legal record (never hard-deleted).',
  },
  {
    collectionName: 'propertyReservations',
    firestorePath: '/workspaces/{workspaceId}/propertyReservations/{reservationId}',
    purpose: 'Plot reservation locks with actor attribution, version guard, hold duration, expiry timestamp, and explicit release logs.',
    workspaceScoped: true,
    keyFields: [
      'id',
      'reservationRef',
      'ventureId',
      'plotId',
      'status',
      'reservedByActorId',
      'reservedAt',
      'expiresAt',
      'plotVersionAtLock',
      'convertedBookingId',
    ],
    ownerReadScope: 'Internal staff scoped by role; public projection receives only sanitized plot availability status.',
    writeAuthority: 'Trusted atomic transaction checking plot availability + active lock absence.',
    immutableAuditRequired: true,
    retentionPolicy: 'Retain full reservation & release history for auditability.',
  },
  {
    collectionName: 'bookingApprovals',
    firestorePath: '/workspaces/{workspaceId}/bookingApprovals/{approvalId}',
    purpose: 'Append-only approval, verification, price negotiation, return, and rejection decision history.',
    workspaceScoped: true,
    keyFields: ['id', 'approvalRef', 'bookingId', 'stage', 'decision', 'actorId', 'actorRole', 'notes', 'timestamp'],
    ownerReadScope: 'Staff scoped to authorized booking visibility; internal-only (excluded from public projection).',
    writeAuthority: 'Append-only by authorized verifier/manager/senior management/chairman; self-approval rejected.',
    immutableAuditRequired: true,
    retentionPolicy: 'Immutable append-only audit chain.',
  },
  {
    collectionName: 'bookingPayments',
    firestorePath: '/workspaces/{workspaceId}/payments/{paymentId}',
    purpose: 'Customer booking payment entries separating submission from finance verification with idempotency key.',
    workspaceScoped: true,
    keyFields: [
      'id',
      'paymentId',
      'bookingId',
      'customerName',
      'amount',
      'method',
      'reference',
      'status',
      'paidAt',
      'verifiedBy',
    ],
    ownerReadScope: 'Staff scoped by booking ownership; Customer sees only own booking payments.',
    writeAuthority: 'Creation by authorized staff; verification restricted to Chairman/Senior Mgmt/Finance (anti-self-verification); terminal status locked.',
    immutableAuditRequired: true,
    retentionPolicy: 'Permanent accounting ledger (reversals appended, never deleted).',
  },
  {
    collectionName: 'paymentReceipts',
    firestorePath: '/workspaces/{workspaceId}/paymentReceipts/{receiptId}',
    purpose: 'Immutable verified payment receipts (RCPT-*) and provisional acknowledgements (PROV-*) with reissue and reversal tracking.',
    workspaceScoped: true,
    keyFields: ['id', 'receiptNumber', 'receiptType', 'bookingId', 'paymentId', 'amount', 'issuedAt', 'reissueNumber', 'isReversed'],
    ownerReadScope: 'Authorized staff + owning customer for own verified receipts.',
    writeAuthority: 'Generated only upon valid payment record; official VERIFIED_RECEIPT restricted strictly to VERIFIED payments.',
    immutableAuditRequired: true,
    retentionPolicy: 'Original receipt immutable; reissues create linked records.',
  },
  {
    collectionName: 'refundRequests',
    firestorePath: '/workspaces/{workspaceId}/refundRequests/{refundId}',
    purpose: 'Cancellation and refund eligibility assessments, contractual rule references, approvals, and payout completion references.',
    workspaceScoped: true,
    keyFields: [
      'id',
      'refundRef',
      'bookingId',
      'cancellationId',
      'verifiedPaidAmount',
      'confirmedDeductionAmount',
      'eligibleRefundAmount',
      'status',
      'approvedByActorId',
    ],
    ownerReadScope: 'Management & assigned reviewer; owning customer sees sanitized refund status only.',
    writeAuthority: 'Request by authorized actor; approval & completion restricted to Chairman/Senior Management.',
    immutableAuditRequired: true,
    retentionPolicy: 'Permanent financial refund audit record.',
  },
  {
    collectionName: 'bookingDocuments',
    firestorePath: '/workspaces/{workspaceId}/bookingDocuments/{documentId}',
    purpose: 'Document metadata, private storage object path references, versioning, access scopes, and review status.',
    workspaceScoped: true,
    keyFields: [
      'id',
      'documentRef',
      'bookingId',
      'category',
      'storageObjectPath',
      'version',
      'verificationStatus',
      'accessScope',
      'uploadedAt',
    ],
    ownerReadScope: 'Private staff or authorized customer owner per accessScope; zero public binary exposure.',
    writeAuthority: 'Authorized uploader; review/approval by Chairman/Senior Mgmt/Manager.',
    immutableAuditRequired: true,
    retentionPolicy: 'Versioned metadata preserved; superseded versions retained.',
  },
];

export interface BookingCompositeIndexSpec {
  collection: string;
  fields: string[];
  queryUseCase: string;
}

export const FIRESTORE_BOOKING_INDEX_PLAN: BookingCompositeIndexSpec[] = [
  {
    collection: 'bookings',
    fields: ['ventureId ASC', 'status ASC', 'bookedAt DESC'],
    queryUseCase: 'Venture-wise booking queue & analytics filtering.',
  },
  {
    collection: 'bookings',
    fields: ['agentMemberId ASC', 'status ASC', 'bookedAt DESC'],
    queryUseCase: 'Agent & Manager role-scoped booking list.',
  },
  {
    collection: 'bookings',
    fields: ['plotId ASC', 'status ASC'],
    queryUseCase: 'Prevent duplicate active bookings per plot.',
  },
  {
    collection: 'propertyReservations',
    fields: ['plotId ASC', 'status ASC', 'expiresAt ASC'],
    queryUseCase: 'Active reservation collision guard & expiry sweep.',
  },
  {
    collection: 'bookingApprovals',
    fields: ['bookingId ASC', 'timestamp DESC'],
    queryUseCase: 'Booking approval decision timeline.',
  },
  {
    collection: 'payments',
    fields: ['bookingId ASC', 'status ASC', 'paidAt DESC'],
    queryUseCase: 'Booking payment ledger & verified balance aggregation.',
  },
  {
    collection: 'refundRequests',
    fields: ['status ASC', 'requestedAt DESC'],
    queryUseCase: 'Refund approval and payout operations queue.',
  },
  {
    collection: 'bookingDocuments',
    fields: ['bookingId ASC', 'category ASC', 'version DESC'],
    queryUseCase: 'Document version lookup by booking and category.',
  },
];

/**
 * Lossless mapping from Chapter 7's 13-stage extended status into the 3-value
 * enum enforced by existing live firestore.rules.
 */
export function mapExtendedBookingStatusToLegacy(
  status: ExtendedBookingStatus
): LegacyFirestoreBookingStatus {
  switch (status) {
    case 'CANCELLED':
    case 'REFUND_PENDING':
    case 'REFUNDED':
    case 'REJECTED':
      return 'CANCELLED';
    case 'APPROVED':
    case 'CONFIRMED':
    case 'PAYMENT_PENDING':
    case 'PARTIALLY_PAID':
    case 'FULLY_PAID':
    case 'CANCEL_REQUESTED':
      return 'CONFIRMED';
    case 'DRAFT':
    case 'PENDING_VERIFICATION':
    case 'PENDING_APPROVAL':
    default:
      return 'PENDING_APPROVAL';
  }
}

export function mapLegacyBookingStatusToExtended(
  legacyStatus: LegacyFirestoreBookingStatus,
  collectedAmount: number,
  agreementAmount: number
): ExtendedBookingStatus {
  if (legacyStatus === 'CANCELLED') return 'CANCELLED';
  if (legacyStatus === 'PENDING_APPROVAL') return 'PENDING_APPROVAL';
  if (agreementAmount > 0 && collectedAmount >= agreementAmount) return 'FULLY_PAID';
  if (collectedAmount > 0) return 'PARTIALLY_PAID';
  return 'CONFIRMED';
}

export function mapExtendedPaymentStatusToLegacy(
  status: ExtendedPaymentStatus
): LegacyFirestorePaymentStatus {
  if (status === 'VERIFIED') return 'VERIFIED';
  if (status === 'REJECTED' || status === 'FAILED' || status === 'REVERSED') return 'REJECTED';
  return 'PENDING';
}

export function mapLegacyPaymentStatusToExtended(
  status: LegacyFirestorePaymentStatus
): ExtendedPaymentStatus {
  if (status === 'VERIFIED') return 'VERIFIED';
  if (status === 'REJECTED') return 'REJECTED';
  return 'PENDING';
}

export function mapExtendedPaymentMethodToLegacy(
  method: ExtendedPaymentMethod
): Payment['method'] {
  switch (method) {
    case 'UPI':
      return 'UPI';
    case 'CHEQUE':
    case 'DD':
      return 'CHEQUE';
    case 'CASH':
      return 'CASH';
    case 'BANK_TRANSFER':
    case 'NEFT':
    case 'RTGS':
    case 'IMPS':
    case 'ONLINE_GATEWAY':
    default:
      return 'BANK_TRANSFER';
  }
}
