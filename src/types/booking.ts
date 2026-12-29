import type {
  Booking,
  CommissionRateColumn,
  Payment,
  PlotStatus,
  UserRole,
} from './aja';

/**
 * Chapter 7 — Property Booking and Sales Management Domain Models
 * Preserves and extends existing Booking and Payment records without breaking
 * live firestore.rules compatibility.
 */

export type ExtendedBookingStatus =
  | 'DRAFT'
  | 'PENDING_VERIFICATION'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'CONFIRMED'
  | 'PAYMENT_PENDING'
  | 'PARTIALLY_PAID'
  | 'FULLY_PAID'
  | 'CANCEL_REQUESTED'
  | 'CANCELLED'
  | 'REFUND_PENDING'
  | 'REFUNDED'
  | 'REJECTED';

export type LegacyFirestoreBookingStatus = 'CONFIRMED' | 'PENDING_APPROVAL' | 'CANCELLED';

export type ExtendedPaymentStatus =
  | 'INITIATED'
  | 'PENDING'
  | 'SUBMITTED'
  | 'VERIFIED'
  | 'FAILED'
  | 'REJECTED'
  | 'REVERSED';

export type LegacyFirestorePaymentStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export type ExtendedPaymentMethod =
  | 'UPI'
  | 'BANK_TRANSFER'
  | 'NEFT'
  | 'RTGS'
  | 'IMPS'
  | 'CHEQUE'
  | 'DD'
  | 'CASH'
  | 'ONLINE_GATEWAY';

export type PaymentCategory =
  | 'BOOKING_AMOUNT'
  | 'ADVANCE_PAYMENT'
  | 'INSTALLMENT'
  | 'BALANCE_PAYMENT'
  | 'OTHER_APPROVED';

export type InventoryAvailabilityState =
  | 'AVAILABLE'
  | 'RESERVED'
  | 'BOOKED'
  | 'PENDING_VERIFICATION'
  | 'BLOCKED'
  | 'UNAVAILABLE';

export type ReservationStatus = 'ACTIVE' | 'CONVERTED' | 'EXPIRED' | 'RELEASED' | 'CANCELLED';

export type ApprovalStage =
  | 'SUBMISSION'
  | 'VERIFICATION'
  | 'MANAGER_REVIEW'
  | 'MANAGEMENT_APPROVAL'
  | 'CONFIRMATION'
  | 'PRICE_NEGOTIATION'
  | 'REJECTION'
  | 'RETURN_FOR_CORRECTION';

export type ApprovalDecision = 'APPROVED' | 'REJECTED' | 'RETURNED' | 'VERIFIED' | 'CONFIRMED';

export type PricingApprovalStatus =
  | 'PUBLISHED_PRICE'
  | 'NEGOTIATION_PENDING'
  | 'NEGOTIATION_APPROVED'
  | 'NEGOTIATION_REJECTED';

export type CancellationReason =
  | 'CUSTOMER_REQUEST'
  | 'PAYMENT_FAILURE'
  | 'VERIFICATION_FAILURE'
  | 'INVENTORY_ISSUE'
  | 'COMPLIANCE_ISSUE'
  | 'MANAGEMENT_DECISION';

export type CancellationWorkflowStatus =
  | 'REQUESTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED';

export type RefundStatus =
  | 'NOT_APPLICABLE'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'REJECTED'
  | 'FAILED';

export type BookingDocumentCategory =
  | 'BOOKING_SUMMARY'
  | 'ALLOTMENT_LETTER'
  | 'BOOKING_APPLICATION_FORM'
  | 'PAYMENT_RECEIPT'
  | 'CUSTOMER_KYC_METADATA'
  | 'SIGNED_AGREEMENT_UPLOAD'
  | 'CANCELLATION_REQUEST_DOC'
  | 'REFUND_CONFIRMATION'
  | 'VERIFICATION_EVIDENCE'
  | 'LEGAL_DISCLOSURE';

export type DocumentVerificationStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'SUPERSEDED';

export type DocumentAccessScope =
  | 'PRIVATE_STAFF'
  | 'AUTHORIZED_CUSTOMER_OWNER'
  | 'MANAGEMENT_ONLY';

export interface BookingItem {
  id: string;
  bookingId: string;
  ventureId: string;
  plotId: string;
  plotNumber: string;
  areaSqYd: number;
  facing: string;
  publishedPrice: number;
  agreedPrice: number;
  rateColumn: CommissionRateColumn;
}

export interface BookingStatusHistoryEntry {
  id: string;
  fromStatus: ExtendedBookingStatus | null;
  toStatus: ExtendedBookingStatus;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  timestamp: string;
  reason?: string;
}

export interface BookingRecordMeta {
  bookingId: string;
  workspaceId: string;
  customerId?: string;
  leadId?: string;
  siteVisitId?: string;
  reservationId?: string;
  customerEmail?: string;
  publishedPrice: number;
  agreedPrice: number;
  pricingApprovalStatus: PricingApprovalStatus;
  negotiatedDiscountReason?: string;
  negotiatedPriceApprovedBy?: string;
  negotiatedPriceApprovedAt?: string;
  extendedStatus: ExtendedBookingStatus;
  preferredPaymentMethod: ExtendedPaymentMethod;
  customerRemarks: string;
  termsAcknowledged: boolean;
  termsAcknowledgedAt?: string;
  bookingItems: BookingItem[];
  statusHistory: BookingStatusHistoryEntry[];
  createdByActorId: string;
  createdByRole: UserRole;
  verifiedByActorId?: string;
  verifiedAt?: string;
  managerReviewedByActorId?: string;
  managerReviewedAt?: string;
  approvedByActorId?: string;
  approvedAt?: string;
  confirmedByActorId?: string;
  confirmedAt?: string;
  rejectionReason?: string;
  returnReason?: string;
  /** Explicit commission governance guard: booking actions never auto-award commission */
  commissionAutoAwarded: false;
  requiresCommissionGovernanceApproval: true;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface EnrichedBooking extends Booking {
  meta: BookingRecordMeta;
  ventureName: string;
  agentName: string;
  verifiedPaidAmount: number;
  pendingPaymentAmount: number;
  outstandingBalance: number;
}

export interface PropertyReservation {
  id: string;
  reservationRef: string;
  workspaceId: string;
  ventureId: string;
  plotId: string;
  plotNumber: string;
  customerId?: string;
  customerName: string;
  customerMobile: string;
  leadId?: string;
  reservedByActorId: string;
  reservedByActorName: string;
  reservedByRole: UserRole;
  assignedAgentId: string;
  status: ReservationStatus;
  holdDurationHours: number;
  reservedAt: string;
  expiresAt: string;
  releasedAt?: string;
  releasedByActorId?: string;
  releaseReason?: string;
  convertedBookingId?: string;
  plotVersionAtLock: number;
  notes?: string;
  updatedAt: string;
}

export interface BookingApprovalRecord {
  id: string;
  approvalRef: string;
  workspaceId: string;
  bookingId: string;
  stage: ApprovalStage;
  decision: ApprovalDecision;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  notes: string;
  previousStatus: ExtendedBookingStatus;
  nextStatus: ExtendedBookingStatus;
  timestamp: string;
}

export interface BookingPaymentMeta {
  paymentId: string;
  workspaceId: string;
  bookingId: string;
  customerId?: string;
  category: PaymentCategory;
  extendedMethod: ExtendedPaymentMethod;
  extendedStatus: ExtendedPaymentStatus;
  idempotencyKey: string;
  transactionReference: string;
  recordedByActorId: string;
  recordedByActorName: string;
  recordedByRole: UserRole;
  evidenceSummary?: string;
  evidenceVerified: boolean;
  verifiedByActorId?: string;
  verifiedByActorName?: string;
  verifiedByRole?: UserRole;
  verifiedAt?: string;
  rejectedReason?: string;
  reversedAt?: string;
  reversedByActorId?: string;
  reversalReason?: string;
  receiptId?: string;
  provisionalAckId?: string;
  /** Explicit guard: unverified or Ch.7 payment entries never auto-mutate commission */
  commissionAutoTriggered: false;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EnrichedBookingPayment extends Payment {
  meta: BookingPaymentMeta;
  bookingRef: string;
  plotNumber: string;
  ventureId: string;
  ventureName: string;
}

export interface PaymentAllocationSummary {
  bookingId: string;
  publishedPrice: number;
  agreedPrice: number;
  verifiedPaidTotal: number;
  pendingSubmittedTotal: number;
  failedOrRejectedTotal: number;
  reversedTotal: number;
  outstandingVerifiedBalance: number;
  verifiedPercent: number;
  derivedPaymentStatus: 'PAYMENT_PENDING' | 'PARTIALLY_PAID' | 'FULLY_PAID';
  verifiedCount: number;
  pendingCount: number;
}

export interface PaymentReceiptRecord {
  id: string;
  receiptNumber: string;
  workspaceId: string;
  receiptType: 'VERIFIED_RECEIPT' | 'PROVISIONAL_ACK';
  bookingId: string;
  paymentId: string;
  customerName: string;
  customerMobile: string;
  ventureName: string;
  plotNumber: string;
  amount: number;
  paymentCategory: PaymentCategory;
  paymentMethod: ExtendedPaymentMethod;
  transactionReference: string;
  paymentDate: string;
  issuedAt: string;
  issuedByActorId: string;
  issuedByActorName: string;
  verifiedByActorName?: string;
  originalReceiptId?: string;
  reissueNumber: number;
  reissueReason?: string;
  isReversed: boolean;
  reversedAt?: string;
  reversalNote?: string;
  /** Honest compliance guard: never fabricate GSTIN or tax breakdown */
  gstClaimed: false;
  complianceNotice: string;
}

export interface CancellationRecord {
  id: string;
  cancellationRef: string;
  workspaceId: string;
  bookingId: string;
  plotId: string;
  plotNumber: string;
  ventureId: string;
  customerName: string;
  reason: CancellationReason;
  reasonDetails: string;
  workflowStatus: CancellationWorkflowStatus;
  requestedByActorId: string;
  requestedByActorName: string;
  requestedByRole: UserRole;
  requestedAt: string;
  reviewedByActorId?: string;
  reviewedByActorName?: string;
  reviewedByRole?: UserRole;
  reviewedAt?: string;
  decisionNotes?: string;
  inventoryReleased: boolean;
  inventoryReleasedAt?: string;
  inventoryReleasedByActorId?: string;
  refundRequestId?: string;
}

export interface RefundRequestRecord {
  id: string;
  refundRef: string;
  workspaceId: string;
  bookingId: string;
  cancellationId: string;
  customerName: string;
  verifiedPaidAmount: number;
  /** Contractual deduction is ONLY set when an explicitly confirmed rule reference is provided */
  contractualRuleReference?: string;
  confirmedDeductionAmount: number;
  eligibleRefundAmount: number;
  status: RefundStatus;
  payoutMode?: 'BANK_TRANSFER' | 'NEFT' | 'RTGS' | 'CHEQUE' | 'REVERSAL';
  payoutReference?: string;
  policyDisclosure: string;
  requestedByActorId: string;
  requestedAt: string;
  approvedByActorId?: string;
  approvedByActorName?: string;
  approvedAt?: string;
  completedAt?: string;
  rejectionReason?: string;
  notes?: string;
  updatedAt: string;
}

export interface BookingDocumentRecord {
  id: string;
  documentRef: string;
  workspaceId: string;
  bookingId: string;
  category: BookingDocumentCategory;
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  /** Private cloud storage object path reference — never raw public binary in Firestore */
  storageObjectPath: string;
  version: number;
  previousVersionId?: string;
  verificationStatus: DocumentVerificationStatus;
  accessScope: DocumentAccessScope;
  uploadedByActorId: string;
  uploadedByActorName: string;
  uploadedByRole: UserRole;
  uploadedAt: string;
  reviewedByActorId?: string;
  reviewedByActorName?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  isSystemGeneratedTemplate: boolean;
  legalExecutionDisclaimer?: string;
}

export interface BookingAuditRecord {
  id: string;
  workspaceId: string;
  entityType: 'BOOKING' | 'RESERVATION' | 'APPROVAL' | 'PAYMENT' | 'RECEIPT' | 'CANCELLATION' | 'REFUND' | 'DOCUMENT';
  entityId: string;
  bookingId?: string;
  action: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  timestamp: string;
  details: string;
}

export interface ExternalProviderAdapterStatus {
  providerType: 'PAYMENT_GATEWAY' | 'ESIGNATURE' | 'CLOUD_STORAGE';
  status: 'PROVIDER_NOT_CONFIGURED';
  configured: false;
  message: string;
  checkedAt: string;
}

export interface PlotAvailabilityView {
  plotId: string;
  plotNumber: string;
  ventureId: string;
  ventureName: string;
  areaSqYd: number;
  facing: string;
  publishedPrice: number;
  legacyPlotStatus: PlotStatus;
  availabilityState: InventoryAvailabilityState;
  activeReservation?: PropertyReservation;
  activeBookingId?: string;
  activeBookingStatus?: ExtendedBookingStatus;
  isReservationExpired: boolean;
  version: number;
}
