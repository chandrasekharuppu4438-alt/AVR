import type { UserRole } from '../../types/aja';
import type {
  BookingPaymentMeta,
  EnrichedBooking,
  EnrichedBookingPayment,
  ExtendedPaymentMethod,
  ExtendedPaymentStatus,
  ExternalProviderAdapterStatus,
  PaymentAllocationSummary,
  PaymentCategory,
  PaymentReceiptRecord,
} from '../../types/booking';
import { checkPaymentVerificationAuthorization } from './bookingPermissions';

export const PROVISIONAL_COMPLIANCE_NOTICE =
  'PROVISIONAL ACKNOWLEDGEMENT ONLY — Payment is pending finance verification. Not an official receipt. No GSTIN or statutory tax invoice is issued by this acknowledgement.';

export const VERIFIED_RECEIPT_COMPLIANCE_NOTICE =
  'OFFICIAL VERIFIED PAYMENT RECEIPT — Verified against recorded transaction reference. Statutory tax / GST invoicing (if applicable) is governed separately by authorized accounting records; no GSTIN is fabricated on this receipt.';

/**
 * Honest payment gateway adapter interface.
 * Never simulates a successful gateway charge when credentials/provider are absent.
 */
export function getPaymentGatewayAdapterStatus(): ExternalProviderAdapterStatus {
  return {
    providerType: 'PAYMENT_GATEWAY',
    status: 'PROVIDER_NOT_CONFIGURED',
    configured: false,
    message:
      'Online payment gateway provider is not configured in this environment. Record offline / bank / UPI payment references for manual finance verification.',
    checkedAt: new Date().toISOString(),
  };
}

export function buildPaymentIdempotencyKey(params: {
  bookingId: string;
  amount: number;
  method: ExtendedPaymentMethod;
  transactionReference: string;
}): string {
  const normalizedRef = params.transactionReference.trim().toUpperCase().replace(/\s+/g, '');
  return `${params.bookingId.toUpperCase()}::${params.method}::${Math.round(params.amount)}::${normalizedRef}`;
}

export interface ValidatePaymentEntryInput {
  booking: EnrichedBooking | undefined;
  amount: number;
  category: PaymentCategory;
  method: ExtendedPaymentMethod;
  transactionReference: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  existingPayments: EnrichedBookingPayment[];
  evidenceSummary?: string;
}

export interface ValidatePaymentEntryResult {
  valid: boolean;
  error?: string;
  idempotencyKey?: string;
  initialStatus?: ExtendedPaymentStatus;
}

export function validateNewBookingPayment(
  input: ValidatePaymentEntryInput
): ValidatePaymentEntryResult {
  if (!input.booking) {
    return { valid: false, error: 'A valid booking must be linked to record a payment.' };
  }

  if (input.actorRole === 'CUSTOMER') {
    return {
      valid: false,
      error: 'Customer self-declarations cannot be directly recorded as verified payments. Submit payment reference through your assigned sales representative.',
    };
  }

  if (
    input.booking.meta.extendedStatus === 'CANCELLED' ||
    input.booking.meta.extendedStatus === 'REFUNDED' ||
    input.booking.meta.extendedStatus === 'REJECTED'
  ) {
    return {
      valid: false,
      error: `Cannot record new payments for booking ${input.booking.bookingId} in status ${input.booking.meta.extendedStatus}.`,
    };
  }

  if (input.method === 'ONLINE_GATEWAY') {
    return {
      valid: false,
      error: 'PROVIDER_NOT_CONFIGURED: Online payment gateway is not configured. Use bank transfer, NEFT/RTGS/IMPS, UPI reference, cheque, DD, or approved cash receipt.',
    };
  }

  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return { valid: false, error: 'Payment amount must be a positive number.' };
  }

  const refTrimmed = input.transactionReference.trim();
  if (refTrimmed.length < 4) {
    return {
      valid: false,
      error: 'A valid transaction / UTR / cheque / receipt reference (min 4 chars) is required.',
    };
  }

  const idempotencyKey = buildPaymentIdempotencyKey({
    bookingId: input.booking.bookingId,
    amount: input.amount,
    method: input.method,
    transactionReference: refTrimmed,
  });

  // Duplicate transaction protection (by idempotency key or exact reference on active/verified payment)
  const duplicate = input.existingPayments.find(
    (p) =>
      p.meta.extendedStatus !== 'REJECTED' &&
      p.meta.extendedStatus !== 'FAILED' &&
      (p.meta.idempotencyKey === idempotencyKey ||
        p.reference.trim().toUpperCase() === refTrimmed.toUpperCase())
  );

  if (duplicate) {
    return {
      valid: false,
      error: `Duplicate payment detected: reference "${refTrimmed}" is already recorded under payment ${duplicate.paymentId}.`,
    };
  }

  // Ensure verified + new payment does not exceed agreed price beyond valid balance
  const allocation = calculateBookingPaymentAllocation(input.booking, input.existingPayments);
  if (allocation.verifiedPaidTotal + input.amount > input.booking.meta.agreedPrice) {
    return {
      valid: false,
      error: `Payment of ₹${input.amount.toLocaleString('en-IN')} exceeds remaining verified balance of ₹${allocation.outstandingVerifiedBalance.toLocaleString('en-IN')}.`,
    };
  }

  return {
    valid: true,
    idempotencyKey,
    initialStatus: input.evidenceSummary?.trim() ? 'SUBMITTED' : 'PENDING',
  };
}

/**
 * Separates verified payment totals strictly from pending/unverified/failed/reversed totals.
 * Unverified payments NEVER reduce outstandingVerifiedBalance.
 */
export function calculateBookingPaymentAllocation(
  booking: Pick<EnrichedBooking, 'bookingId' | 'agreementAmount' | 'meta'>,
  payments: EnrichedBookingPayment[]
): PaymentAllocationSummary {
  const bookingPayments = payments.filter((p) => p.bookingId === booking.bookingId);

  let verifiedPaidTotal = 0;
  let pendingSubmittedTotal = 0;
  let failedOrRejectedTotal = 0;
  let reversedTotal = 0;
  let verifiedCount = 0;
  let pendingCount = 0;

  for (const payment of bookingPayments) {
    const st = payment.meta.extendedStatus;
    if (st === 'VERIFIED') {
      verifiedPaidTotal += payment.amount;
      verifiedCount += 1;
    } else if (st === 'INITIATED' || st === 'PENDING' || st === 'SUBMITTED') {
      pendingSubmittedTotal += payment.amount;
      pendingCount += 1;
    } else if (st === 'REVERSED') {
      reversedTotal += payment.amount;
    } else {
      failedOrRejectedTotal += payment.amount;
    }
  }

  const agreedPrice = booking.meta.agreedPrice || booking.agreementAmount;
  const outstandingVerifiedBalance = Math.max(0, agreedPrice - verifiedPaidTotal);
  const verifiedPercent =
    agreedPrice > 0 ? Math.min(100, Math.round((verifiedPaidTotal / agreedPrice) * 100)) : 0;

  let derivedPaymentStatus: PaymentAllocationSummary['derivedPaymentStatus'] = 'PAYMENT_PENDING';
  if (verifiedPaidTotal >= agreedPrice && agreedPrice > 0) {
    derivedPaymentStatus = 'FULLY_PAID';
  } else if (verifiedPaidTotal > 0) {
    derivedPaymentStatus = 'PARTIALLY_PAID';
  }

  return {
    bookingId: booking.bookingId,
    publishedPrice: booking.meta.publishedPrice || agreedPrice,
    agreedPrice,
    verifiedPaidTotal,
    pendingSubmittedTotal,
    failedOrRejectedTotal,
    reversedTotal,
    outstandingVerifiedBalance,
    verifiedPercent,
    derivedPaymentStatus,
    verifiedCount,
    pendingCount,
  };
}

export function validatePaymentVerificationAction(params: {
  payment: EnrichedBookingPayment;
  decision: 'VERIFIED' | 'REJECTED' | 'REVERSED';
  actorId: string;
  actorRole: UserRole;
  evidenceChecked?: boolean;
  reason?: string;
}): { valid: boolean; error?: string } {
  const { payment, decision, actorId, actorRole, evidenceChecked, reason } = params;

  const auth = checkPaymentVerificationAuthorization({
    actorId,
    actorRole,
    recordedByActorId: payment.meta.recordedByActorId,
  });
  if (!auth.allowed) {
    return { valid: false, error: auth.reason };
  }

  if (decision === 'VERIFIED') {
    if (
      payment.meta.extendedStatus !== 'PENDING' &&
      payment.meta.extendedStatus !== 'SUBMITTED' &&
      payment.meta.extendedStatus !== 'INITIATED'
    ) {
      return {
        valid: false,
        error: `Payment ${payment.paymentId} is ${payment.meta.extendedStatus} and cannot be verified.`,
      };
    }
    if (!evidenceChecked) {
      return {
        valid: false,
        error: 'Finance evidence check confirmation is required before marking a payment VERIFIED.',
      };
    }
  }

  if (decision === 'REJECTED') {
    if (payment.meta.extendedStatus === 'VERIFIED' || payment.meta.extendedStatus === 'REVERSED') {
      return {
        valid: false,
        error: `Cannot reject payment ${payment.paymentId} once ${payment.meta.extendedStatus}. Use reversal workflow for verified payments.`,
      };
    }
    if (!reason || reason.trim().length < 5) {
      return { valid: false, error: 'Rejection reason (at least 5 characters) is mandatory.' };
    }
  }

  if (decision === 'REVERSED') {
    if (payment.meta.extendedStatus !== 'VERIFIED') {
      return {
        valid: false,
        error: 'Only VERIFIED payments can be reversed.',
      };
    }
    if (!reason || reason.trim().length < 5) {
      return { valid: false, error: 'Reversal reason (at least 5 characters) is mandatory.' };
    }
  }

  return { valid: true };
}

/**
 * Generates an Official Verified Payment Receipt (RCPT-XXXX) strictly for VERIFIED payments,
 * or a clearly demarcated Provisional Acknowledgement (PROV-XXXX) for pending/submitted payments.
 */
export function createPaymentReceiptRecord(params: {
  workspaceId: string;
  booking: EnrichedBooking;
  payment: EnrichedBookingPayment;
  receiptType: 'VERIFIED_RECEIPT' | 'PROVISIONAL_ACK';
  existingReceipts: PaymentReceiptRecord[];
  actorId: string;
  actorName: string;
  nowIso?: string;
}): { success: boolean; error?: string; receipt?: PaymentReceiptRecord } {
  const { workspaceId, booking, payment, receiptType, existingReceipts, actorId, actorName } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();

  if (receiptType === 'VERIFIED_RECEIPT' && payment.meta.extendedStatus !== 'VERIFIED') {
    return {
      success: false,
      error: `Official verified receipt cannot be issued for ${payment.paymentId} while status is ${payment.meta.extendedStatus}.`,
    };
  }

  if (
    receiptType === 'PROVISIONAL_ACK' &&
    (payment.meta.extendedStatus === 'REJECTED' ||
      payment.meta.extendedStatus === 'FAILED' ||
      payment.meta.extendedStatus === 'REVERSED')
  ) {
    return {
      success: false,
      error: `Provisional acknowledgement cannot be issued for ${payment.meta.extendedStatus} payment.`,
    };
  }

  const prefix = receiptType === 'VERIFIED_RECEIPT' ? 'RCPT' : 'PROV';
  const samePrefixCount = existingReceipts.filter((r) => r.receiptNumber.startsWith(prefix)).length;
  const year = new Date(nowIso).getFullYear();
  const receiptNumber = `${prefix}-${year}-${String(samePrefixCount + 1).padStart(4, '0')}`;

  const receipt: PaymentReceiptRecord = {
    id: `rcp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    receiptNumber,
    workspaceId,
    receiptType,
    bookingId: booking.bookingId,
    paymentId: payment.paymentId,
    customerName: booking.customerName,
    customerMobile: booking.customerMobile,
    ventureName: booking.ventureName,
    plotNumber: booking.plotNumber,
    amount: payment.amount,
    paymentCategory: payment.meta.category,
    paymentMethod: payment.meta.extendedMethod,
    transactionReference: payment.reference,
    paymentDate: payment.paidAt,
    issuedAt: nowIso,
    issuedByActorId: actorId,
    issuedByActorName: actorName,
    verifiedByActorName:
      receiptType === 'VERIFIED_RECEIPT'
        ? payment.meta.verifiedByActorName ?? payment.verifiedBy ?? actorName
        : undefined,
    reissueNumber: 0,
    isReversed: false,
    gstClaimed: false,
    complianceNotice:
      receiptType === 'VERIFIED_RECEIPT'
        ? VERIFIED_RECEIPT_COMPLIANCE_NOTICE
        : PROVISIONAL_COMPLIANCE_NOTICE,
  };

  return { success: true, receipt };
}

/**
 * Reissues an immutable verified receipt by creating a new linked copy (never mutating the original).
 */
export function reissuePaymentReceipt(params: {
  originalReceipt: PaymentReceiptRecord;
  existingReceipts: PaymentReceiptRecord[];
  actorId: string;
  actorName: string;
  reason: string;
  nowIso?: string;
}): { success: boolean; error?: string; reissued?: PaymentReceiptRecord } {
  const { originalReceipt, existingReceipts, actorId, actorName, reason } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();

  if (originalReceipt.receiptType !== 'VERIFIED_RECEIPT') {
    return {
      success: false,
      error: 'Only official VERIFIED payment receipts support tracked reissues.',
    };
  }
  if (originalReceipt.isReversed) {
    return {
      success: false,
      error: `Cannot reissue receipt ${originalReceipt.receiptNumber} because the payment was reversed.`,
    };
  }
  if (!reason || reason.trim().length < 4) {
    return { success: false, error: 'A clear reissue reason is required.' };
  }

  const rootId = originalReceipt.originalReceiptId ?? originalReceipt.id;
  const previousReissues = existingReceipts.filter(
    (r) => r.originalReceiptId === rootId
  ).length;
  const reissueNumber = previousReissues + 1;

  const reissued: PaymentReceiptRecord = {
    ...originalReceipt,
    id: `rcp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    receiptNumber: `${originalReceipt.receiptNumber}-R${reissueNumber}`,
    originalReceiptId: rootId,
    reissueNumber,
    reissueReason: reason.trim(),
    issuedAt: nowIso,
    issuedByActorId: actorId,
    issuedByActorName: actorName,
  };

  return { success: true, reissued };
}

export function markReceiptsReversedForPayment(
  receipts: PaymentReceiptRecord[],
  paymentId: string,
  reversalNote: string,
  nowIso = new Date().toISOString()
): PaymentReceiptRecord[] {
  return receipts.map((r) =>
    r.paymentId === paymentId
      ? {
          ...r,
          isReversed: true,
          reversedAt: nowIso,
          reversalNote,
        }
      : r
  );
}

export function buildPaymentMetaForNewRecord(params: {
  paymentId: string;
  workspaceId: string;
  bookingId: string;
  customerId?: string;
  category: PaymentCategory;
  method: ExtendedPaymentMethod;
  status: ExtendedPaymentStatus;
  idempotencyKey: string;
  transactionReference: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  evidenceSummary?: string;
  notes?: string;
  nowIso?: string;
}): BookingPaymentMeta {
  const nowIso = params.nowIso ?? new Date().toISOString();
  return {
    paymentId: params.paymentId,
    workspaceId: params.workspaceId,
    bookingId: params.bookingId,
    customerId: params.customerId,
    category: params.category,
    extendedMethod: params.method,
    extendedStatus: params.status,
    idempotencyKey: params.idempotencyKey,
    transactionReference: params.transactionReference.trim(),
    recordedByActorId: params.actorId,
    recordedByActorName: params.actorName,
    recordedByRole: params.actorRole,
    evidenceSummary: params.evidenceSummary?.trim() || undefined,
    evidenceVerified: false,
    commissionAutoTriggered: false,
    notes: params.notes?.trim() || undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
