import type { UserRole } from '../../types/aja';
import type {
  CancellationReason,
  CancellationRecord,
  EnrichedBooking,
  RefundRequestRecord,
  RefundStatus,
} from '../../types/booking';
import { getBookingCapabilities } from './bookingPermissions';

export const REFUND_POLICY_DISCLOSURE =
  'Refund eligibility and any applicable contractual deductions are subject to management review under an explicitly confirmed booking agreement clause. No automatic legal deduction is computed and no payout timeline is promised without approved policy authorization.';

export function createCancellationRequest(params: {
  workspaceId: string;
  booking: EnrichedBooking;
  reason: CancellationReason;
  reasonDetails: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  existingCancellations: CancellationRecord[];
  nowIso?: string;
}): { success: boolean; error?: string; record?: CancellationRecord } {
  const { workspaceId, booking, reason, reasonDetails, actorId, actorName, actorRole, existingCancellations } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();

  const caps = getBookingCapabilities(actorRole);
  if (!caps.canRequestCancellation) {
    return { success: false, error: 'Role is not authorized to submit a cancellation request.' };
  }

  if (
    booking.meta.extendedStatus === 'CANCELLED' ||
    booking.meta.extendedStatus === 'REFUND_PENDING' ||
    booking.meta.extendedStatus === 'REFUNDED' ||
    booking.meta.extendedStatus === 'REJECTED'
  ) {
    return {
      success: false,
      error: `Booking ${booking.bookingId} is already in terminal/cancelled state (${booking.meta.extendedStatus}).`,
    };
  }

  const openRequest = existingCancellations.find(
    (c) =>
      c.bookingId === booking.bookingId &&
      (c.workflowStatus === 'REQUESTED' || c.workflowStatus === 'UNDER_REVIEW')
  );
  if (openRequest) {
    return {
      success: false,
      error: `An active cancellation request (${openRequest.cancellationRef}) already exists for booking ${booking.bookingId}.`,
    };
  }

  if (!reasonDetails || reasonDetails.trim().length < 6) {
    return {
      success: false,
      error: 'Cancellation reason details (at least 6 characters) are mandatory.',
    };
  }

  const seq = existingCancellations.length + 1;
  const cancellationRef = `CAN-${new Date(nowIso).getFullYear()}-${String(seq).padStart(4, '0')}`;

  const record: CancellationRecord = {
    id: `can-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    cancellationRef,
    workspaceId,
    bookingId: booking.bookingId,
    plotId: booking.plotId,
    plotNumber: booking.plotNumber,
    ventureId: booking.ventureId,
    customerName: booking.customerName,
    reason,
    reasonDetails: reasonDetails.trim(),
    workflowStatus: 'REQUESTED',
    requestedByActorId: actorId,
    requestedByActorName: actorName,
    requestedByRole: actorRole,
    requestedAt: nowIso,
    inventoryReleased: false,
  };

  return { success: true, record };
}

export function reviewCancellationRequest(params: {
  cancellation: CancellationRecord;
  decision: 'APPROVED' | 'REJECTED';
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  decisionNotes: string;
  releaseInventoryOnApproval: boolean;
  verifiedPaidAmount: number;
  existingRefunds: RefundRequestRecord[];
  contractualRuleReference?: string;
  confirmedDeductionAmount?: number;
  nowIso?: string;
}): {
  success: boolean;
  error?: string;
  updatedCancellation?: CancellationRecord;
  createdRefund?: RefundRequestRecord;
} {
  const {
    cancellation,
    decision,
    actorId,
    actorName,
    actorRole,
    decisionNotes,
    releaseInventoryOnApproval,
    verifiedPaidAmount,
    existingRefunds,
    contractualRuleReference,
    confirmedDeductionAmount = 0,
  } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();

  const caps = getBookingCapabilities(actorRole);
  if (!caps.canApproveCancellation) {
    return {
      success: false,
      error: 'Only Chairman or Senior Management can approve or reject booking cancellations.',
    };
  }

  if (cancellation.workflowStatus !== 'REQUESTED' && cancellation.workflowStatus !== 'UNDER_REVIEW') {
    return {
      success: false,
      error: `Cancellation ${cancellation.cancellationRef} is already ${cancellation.workflowStatus}.`,
    };
  }

  if (!decisionNotes || decisionNotes.trim().length < 5) {
    return {
      success: false,
      error: 'Management review notes (at least 5 characters) are required.',
    };
  }

  if (decision === 'REJECTED') {
    return {
      success: true,
      updatedCancellation: {
        ...cancellation,
        workflowStatus: 'REJECTED',
        reviewedByActorId: actorId,
        reviewedByActorName: actorName,
        reviewedByRole: actorRole,
        reviewedAt: nowIso,
        decisionNotes: decisionNotes.trim(),
        inventoryReleased: false,
      },
    };
  }

  // Strictly block any deduction unless an explicitly confirmed contractual rule reference is supplied
  const safeDeduction = Math.max(0, Math.round(confirmedDeductionAmount));
  if (safeDeduction > 0 && (!contractualRuleReference || contractualRuleReference.trim().length < 4)) {
    return {
      success: false,
      error:
        'Contractual deductions cannot be applied without an explicitly confirmed booking agreement rule reference.',
    };
  }
  if (safeDeduction > verifiedPaidAmount) {
    return {
      success: false,
      error: 'Confirmed deduction cannot exceed verified paid amount.',
    };
  }

  const eligibleRefundAmount = Math.max(0, verifiedPaidAmount - safeDeduction);
  const refundStatus: RefundStatus =
    verifiedPaidAmount > 0 ? 'PENDING_REVIEW' : 'NOT_APPLICABLE';

  const seq = existingRefunds.length + 1;
  const refundRef = `RFD-${new Date(nowIso).getFullYear()}-${String(seq).padStart(4, '0')}`;

  const createdRefund: RefundRequestRecord = {
    id: `rfd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    refundRef,
    workspaceId: cancellation.workspaceId,
    bookingId: cancellation.bookingId,
    cancellationId: cancellation.id,
    customerName: cancellation.customerName,
    verifiedPaidAmount,
    contractualRuleReference: contractualRuleReference?.trim() || undefined,
    confirmedDeductionAmount: safeDeduction,
    eligibleRefundAmount,
    status: refundStatus,
    policyDisclosure: REFUND_POLICY_DISCLOSURE,
    requestedByActorId: actorId,
    requestedAt: nowIso,
    notes: decisionNotes.trim(),
    updatedAt: nowIso,
  };

  const canRelease = releaseInventoryOnApproval && caps.canReleaseInventoryAfterCancel;

  const updatedCancellation: CancellationRecord = {
    ...cancellation,
    workflowStatus: 'APPROVED',
    reviewedByActorId: actorId,
    reviewedByActorName: actorName,
    reviewedByRole: actorRole,
    reviewedAt: nowIso,
    decisionNotes: decisionNotes.trim(),
    inventoryReleased: canRelease,
    inventoryReleasedAt: canRelease ? nowIso : undefined,
    inventoryReleasedByActorId: canRelease ? actorId : undefined,
    refundRequestId: createdRefund.id,
  };

  return {
    success: true,
    updatedCancellation,
    createdRefund,
  };
}

const ALLOWED_REFUND_TRANSITIONS: Record<RefundStatus, RefundStatus[]> = {
  NOT_APPLICABLE: [],
  PENDING_REVIEW: ['APPROVED', 'REJECTED'],
  APPROVED: ['PROCESSING', 'COMPLETED', 'FAILED'],
  PROCESSING: ['COMPLETED', 'FAILED'],
  COMPLETED: [],
  REJECTED: [],
  FAILED: ['PROCESSING'],
};

export function updateRefundStatus(params: {
  refund: RefundRequestRecord;
  nextStatus: RefundStatus;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  payoutMode?: RefundRequestRecord['payoutMode'];
  payoutReference?: string;
  notes?: string;
  nowIso?: string;
}): { success: boolean; error?: string; updated?: RefundRequestRecord } {
  const { refund, nextStatus, actorId, actorName, actorRole, payoutMode, payoutReference, notes } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();

  const caps = getBookingCapabilities(actorRole);
  if (!caps.canApproveRefund) {
    return {
      success: false,
      error: 'Only Chairman or Senior Management can approve or process refunds.',
    };
  }

  const allowed = ALLOWED_REFUND_TRANSITIONS[refund.status] ?? [];
  if (!allowed.includes(nextStatus)) {
    return {
      success: false,
      error: `Invalid refund transition from ${refund.status} to ${nextStatus}.`,
    };
  }

  if (nextStatus === 'COMPLETED' && (!payoutReference || payoutReference.trim().length < 4)) {
    return {
      success: false,
      error: 'A valid bank/cheque/UTR payout reference is required to mark a refund COMPLETED.',
    };
  }

  if (nextStatus === 'REJECTED' && (!notes || notes.trim().length < 5)) {
    return {
      success: false,
      error: 'A rejection reason (at least 5 characters) is mandatory.',
    };
  }

  return {
    success: true,
    updated: {
      ...refund,
      status: nextStatus,
      payoutMode: payoutMode ?? refund.payoutMode,
      payoutReference: payoutReference?.trim() || refund.payoutReference,
      approvedByActorId: nextStatus === 'APPROVED' ? actorId : refund.approvedByActorId,
      approvedByActorName: nextStatus === 'APPROVED' ? actorName : refund.approvedByActorName,
      approvedAt: nextStatus === 'APPROVED' ? nowIso : refund.approvedAt,
      completedAt: nextStatus === 'COMPLETED' ? nowIso : refund.completedAt,
      rejectionReason: nextStatus === 'REJECTED' ? notes?.trim() : refund.rejectionReason,
      notes: notes?.trim() || refund.notes,
      updatedAt: nowIso,
    },
  };
}
