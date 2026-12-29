import type { CommissionRateColumn, Plot, UserRole, Venture } from '../../types/aja';
import type {
  BookingRecordMeta,
  ExtendedBookingStatus,
  ExtendedPaymentMethod,
  PricingApprovalStatus,
} from '../../types/booking';
import { checkApprovalAuthorization } from './bookingPermissions';

/**
 * Strict 13-stage booking lifecycle transition map.
 * Prevents skipping verification/approval, protects terminal states, and ensures
 * cancellation/refund paths follow explicit workflow stages.
 */
export const ALLOWED_BOOKING_TRANSITIONS: Record<
  ExtendedBookingStatus,
  ExtendedBookingStatus[]
> = {
  DRAFT: ['PENDING_VERIFICATION', 'CANCELLED'],
  PENDING_VERIFICATION: ['PENDING_APPROVAL', 'DRAFT', 'REJECTED', 'CANCEL_REQUESTED'],
  PENDING_APPROVAL: ['APPROVED', 'DRAFT', 'REJECTED', 'CANCEL_REQUESTED'],
  APPROVED: ['CONFIRMED', 'REJECTED', 'CANCEL_REQUESTED'],
  CONFIRMED: ['PAYMENT_PENDING', 'PARTIALLY_PAID', 'FULLY_PAID', 'CANCEL_REQUESTED'],
  PAYMENT_PENDING: ['PARTIALLY_PAID', 'FULLY_PAID', 'CANCEL_REQUESTED'],
  PARTIALLY_PAID: ['FULLY_PAID', 'CANCEL_REQUESTED'],
  FULLY_PAID: ['CANCEL_REQUESTED'],
  CANCEL_REQUESTED: ['CANCELLED', 'CONFIRMED', 'PARTIALLY_PAID', 'FULLY_PAID', 'PAYMENT_PENDING'],
  CANCELLED: ['REFUND_PENDING'],
  REFUND_PENDING: ['REFUNDED'],
  REFUNDED: [],
  REJECTED: ['DRAFT'],
};

export interface TransitionValidationInput {
  fromStatus: ExtendedBookingStatus;
  toStatus: ExtendedBookingStatus;
  actorId: string;
  actorRole: UserRole;
  bookingCreatorId: string;
  bookingAgentId: string;
  reason?: string;
  pricingApprovalStatus: PricingApprovalStatus;
  verifiedPaidAmount: number;
  agreedPrice: number;
  hasVerifiedBookingStage?: boolean;
}

export interface TransitionValidationResult {
  valid: boolean;
  error?: string;
}

export function validateBookingTransition(
  input: TransitionValidationInput
): TransitionValidationResult {
  const allowedTargets = ALLOWED_BOOKING_TRANSITIONS[input.fromStatus] ?? [];
  if (!allowedTargets.includes(input.toStatus)) {
    return {
      valid: false,
      error: `Invalid booking status transition from ${input.fromStatus} to ${input.toStatus}.`,
    };
  }

  if (input.toStatus === 'PENDING_APPROVAL') {
    const auth = checkApprovalAuthorization({
      actorId: input.actorId,
      actorRole: input.actorRole,
      bookingCreatorId: input.bookingCreatorId,
      bookingAgentId: input.bookingAgentId,
      stage: 'VERIFICATION',
    });
    if (!auth.allowed) return { valid: false, error: auth.reason };
  }

  if (input.toStatus === 'APPROVED') {
    const auth = checkApprovalAuthorization({
      actorId: input.actorId,
      actorRole: input.actorRole,
      bookingCreatorId: input.bookingCreatorId,
      bookingAgentId: input.bookingAgentId,
      stage: 'MANAGEMENT_APPROVAL',
    });
    if (!auth.allowed) return { valid: false, error: auth.reason };

    if (input.pricingApprovalStatus === 'NEGOTIATION_PENDING') {
      return {
        valid: false,
        error: 'Negotiated price requires explicit authorized pricing approval before booking approval.',
      };
    }
    if (input.pricingApprovalStatus === 'NEGOTIATION_REJECTED') {
      return {
        valid: false,
        error: 'Negotiated price was rejected. Reset to published price or re-submit for approval.',
      };
    }
  }

  if (input.toStatus === 'CONFIRMED' && input.fromStatus === 'APPROVED') {
    const auth = checkApprovalAuthorization({
      actorId: input.actorId,
      actorRole: input.actorRole,
      bookingCreatorId: input.bookingCreatorId,
      bookingAgentId: input.bookingAgentId,
      stage: 'CONFIRMATION',
    });
    if (!auth.allowed) return { valid: false, error: auth.reason };
  }

  if (input.toStatus === 'REJECTED' && (!input.reason || input.reason.trim().length < 5)) {
    return {
      valid: false,
      error: 'A rejection reason (at least 5 characters) is mandatory.',
    };
  }

  if (input.toStatus === 'DRAFT' && input.fromStatus !== 'DRAFT' && (!input.reason || input.reason.trim().length < 4)) {
    return {
      valid: false,
      error: 'Returning a booking for correction requires a clear correction note.',
    };
  }

  if (input.toStatus === 'PARTIALLY_PAID' && input.verifiedPaidAmount <= 0) {
    return {
      valid: false,
      error: 'Cannot move booking to PARTIALLY_PAID without at least one VERIFIED payment.',
    };
  }

  if (input.toStatus === 'FULLY_PAID' && input.verifiedPaidAmount < input.agreedPrice) {
    return {
      valid: false,
      error: 'Cannot move booking to FULLY_PAID while verified payments are below agreed price.',
    };
  }

  return { valid: true };
}

/**
 * Generates collision-free booking reference IDs (e.g. BK-2026-0008).
 */
export function generateUniqueBookingRef(existingRefs: string[], year = new Date().getFullYear()): string {
  const existingSet = new Set(existingRefs.map((r) => r.toUpperCase()));
  let seq = existingRefs.length + 1;
  let candidate = `BK-${year}-${String(seq).padStart(4, '0')}`;
  while (existingSet.has(candidate.toUpperCase())) {
    seq += 1;
    candidate = `BK-${year}-${String(seq).padStart(4, '0')}`;
  }
  return candidate;
}

export interface CreateBookingValidationInput {
  plot: Plot | undefined;
  venture: Venture | undefined;
  customerName: string;
  customerMobile: string;
  agentMemberId: string;
  proposedPrice?: number;
  advanceAmount: number;
  preferredPaymentMethod: ExtendedPaymentMethod;
  termsAcknowledged: boolean;
  hasActiveBookingOnPlot: boolean;
  activeReservationActorId?: string;
  requestingActorId: string;
  saveAsDraft?: boolean;
}

export interface CreateBookingValidationResult {
  valid: boolean;
  errors: string[];
  publishedPrice: number;
  agreedPrice: number;
  pricingApprovalStatus: PricingApprovalStatus;
  rateColumn: CommissionRateColumn;
}

/**
 * Validates customer plot selection and pricing governance rules.
 * - Never overwrites published price silently.
 * - Flags any proposed price differing from published price as NEGOTIATION_PENDING.
 */
export function validateNewBookingRequest(
  input: CreateBookingValidationInput
): CreateBookingValidationResult {
  const errors: string[] = [];

  if (!input.venture) {
    errors.push('A valid registered venture must be selected.');
  }
  if (!input.plot) {
    errors.push('A valid plot from the selected venture must be selected.');
  }
  if (input.plot) {
    if (input.plot.status === 'SOLD') {
      errors.push(`Plot ${input.plot.plotNumber} is already SOLD and cannot be booked.`);
    }
    if (input.plot.status === 'BLOCKED') {
      errors.push(`Plot ${input.plot.plotNumber} is BLOCKED by management and unavailable.`);
    }
    if (input.hasActiveBookingOnPlot) {
      errors.push(`Plot ${input.plot.plotNumber} already has an active booking.`);
    }
    if (
      input.activeReservationActorId &&
      input.activeReservationActorId !== input.requestingActorId
    ) {
      errors.push(
        `Plot ${input.plot.plotNumber} is currently locked by an active reservation held by another user.`
      );
    }
  }

  if (!input.customerName || input.customerName.trim().length < 2) {
    errors.push('Customer full name is required.');
  }
  const cleanPhone = (input.customerMobile || '').replace(/\D/g, '');
  if (cleanPhone.length < 10) {
    errors.push('A valid 10-digit customer mobile number is required.');
  }
  if (!input.agentMemberId) {
    errors.push('An assigned sales agent / member must be linked.');
  }

  const publishedPrice = input.plot?.totalPrice ?? 0;
  const agreedPrice =
    typeof input.proposedPrice === 'number' && input.proposedPrice > 0
      ? Math.round(input.proposedPrice)
      : publishedPrice;

  if (agreedPrice <= 0) {
    errors.push('Booking amount must be greater than zero.');
  }

  if (input.advanceAmount < 0 || (agreedPrice > 0 && input.advanceAmount > agreedPrice)) {
    errors.push('Booking advance amount must be between ₹0 and the agreed plot price.');
  }

  if (!input.saveAsDraft && !input.termsAcknowledged) {
    errors.push('Customer terms & booking disclosure acknowledgement is required before submission.');
  }

  const pricingApprovalStatus: PricingApprovalStatus =
    publishedPrice > 0 && agreedPrice !== publishedPrice
      ? 'NEGOTIATION_PENDING'
      : 'PUBLISHED_PRICE';

  return {
    valid: errors.length === 0,
    errors,
    publishedPrice,
    agreedPrice,
    pricingApprovalStatus,
    rateColumn: input.plot?.commissionRateColumn ?? input.venture?.defaultRateColumn ?? 1800,
  };
}

export function isBookingActiveForInventory(status: ExtendedBookingStatus): boolean {
  return (
    status !== 'CANCELLED' &&
    status !== 'REFUND_PENDING' &&
    status !== 'REFUNDED' &&
    status !== 'REJECTED'
  );
}

export function isBookingConfirmedStage(status: ExtendedBookingStatus): boolean {
  return (
    status === 'CONFIRMED' ||
    status === 'PAYMENT_PENDING' ||
    status === 'PARTIALLY_PAID' ||
    status === 'FULLY_PAID' ||
    status === 'CANCEL_REQUESTED'
  );
}

export function appendStatusHistory(
  meta: BookingRecordMeta,
  toStatus: ExtendedBookingStatus,
  actorId: string,
  actorName: string,
  actorRole: UserRole,
  reason?: string,
  timestamp = new Date().toISOString()
): BookingRecordMeta {
  return {
    ...meta,
    extendedStatus: toStatus,
    version: meta.version + 1,
    updatedAt: timestamp,
    statusHistory: [
      ...meta.statusHistory,
      {
        id: `bsh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fromStatus: meta.extendedStatus,
        toStatus,
        actorId,
        actorName,
        actorRole,
        timestamp,
        reason,
      },
    ],
  };
}
