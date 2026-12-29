import type { Member, UserRole } from '../../types/aja';
import type {
  BookingAuditRecord,
  BookingDocumentRecord,
  EnrichedBooking,
  EnrichedBookingPayment,
} from '../../types/booking';

export interface BookingRoleCapabilities {
  canViewAllWorkspaceBookings: boolean;
  canViewTeamBookings: boolean;
  canViewAssignedBookings: boolean;
  canViewOwnCustomerBookings: boolean;
  canReservePlot: boolean;
  canReleaseAnyReservation: boolean;
  canCreateBooking: boolean;
  canVerifyBooking: boolean;
  canManagerReviewBooking: boolean;
  canApproveBooking: boolean;
  canConfirmBooking: boolean;
  canApproveNegotiatedPrice: boolean;
  canRecordPayment: boolean;
  canVerifyPayment: boolean;
  canReversePayment: boolean;
  canRequestCancellation: boolean;
  canApproveCancellation: boolean;
  canReleaseInventoryAfterCancel: boolean;
  canApproveRefund: boolean;
  canUploadDocuments: boolean;
  canReviewDocuments: boolean;
  canViewAuditTrail: boolean;
  canExportAnalytics: boolean;
}

export const BOOKING_ROLE_MATRIX: Record<UserRole, BookingRoleCapabilities> = {
  CHAIRMAN: {
    canViewAllWorkspaceBookings: true,
    canViewTeamBookings: true,
    canViewAssignedBookings: true,
    canViewOwnCustomerBookings: false,
    canReservePlot: true,
    canReleaseAnyReservation: true,
    canCreateBooking: true,
    canVerifyBooking: true,
    canManagerReviewBooking: true,
    canApproveBooking: true,
    canConfirmBooking: true,
    canApproveNegotiatedPrice: true,
    canRecordPayment: true,
    canVerifyPayment: true,
    canReversePayment: true,
    canRequestCancellation: true,
    canApproveCancellation: true,
    canReleaseInventoryAfterCancel: true,
    canApproveRefund: true,
    canUploadDocuments: true,
    canReviewDocuments: true,
    canViewAuditTrail: true,
    canExportAnalytics: true,
  },
  SENIOR_MANAGEMENT: {
    canViewAllWorkspaceBookings: true,
    canViewTeamBookings: true,
    canViewAssignedBookings: true,
    canViewOwnCustomerBookings: false,
    canReservePlot: true,
    canReleaseAnyReservation: true,
    canCreateBooking: true,
    canVerifyBooking: true,
    canManagerReviewBooking: true,
    canApproveBooking: true,
    canConfirmBooking: true,
    canApproveNegotiatedPrice: true,
    canRecordPayment: true,
    canVerifyPayment: true,
    canReversePayment: true,
    canRequestCancellation: true,
    canApproveCancellation: true,
    canReleaseInventoryAfterCancel: true,
    canApproveRefund: true,
    canUploadDocuments: true,
    canReviewDocuments: true,
    canViewAuditTrail: true,
    canExportAnalytics: true,
  },
  MANAGER: {
    canViewAllWorkspaceBookings: false,
    canViewTeamBookings: true,
    canViewAssignedBookings: true,
    canViewOwnCustomerBookings: false,
    canReservePlot: true,
    canReleaseAnyReservation: false,
    canCreateBooking: true,
    canVerifyBooking: true,
    canManagerReviewBooking: true,
    canApproveBooking: false,
    canConfirmBooking: false,
    canApproveNegotiatedPrice: false,
    canRecordPayment: true,
    canVerifyPayment: false,
    canReversePayment: false,
    canRequestCancellation: true,
    canApproveCancellation: false,
    canReleaseInventoryAfterCancel: false,
    canApproveRefund: false,
    canUploadDocuments: true,
    canReviewDocuments: true,
    canViewAuditTrail: true,
    canExportAnalytics: true,
  },
  AGENT: {
    canViewAllWorkspaceBookings: false,
    canViewTeamBookings: false,
    canViewAssignedBookings: true,
    canViewOwnCustomerBookings: false,
    canReservePlot: true,
    canReleaseAnyReservation: false,
    canCreateBooking: true,
    canVerifyBooking: false,
    canManagerReviewBooking: false,
    canApproveBooking: false,
    canConfirmBooking: false,
    canApproveNegotiatedPrice: false,
    canRecordPayment: true,
    canVerifyPayment: false,
    canReversePayment: false,
    canRequestCancellation: true,
    canApproveCancellation: false,
    canReleaseInventoryAfterCancel: false,
    canApproveRefund: false,
    canUploadDocuments: true,
    canReviewDocuments: false,
    canViewAuditTrail: false,
    canExportAnalytics: false,
  },
  CUSTOMER: {
    canViewAllWorkspaceBookings: false,
    canViewTeamBookings: false,
    canViewAssignedBookings: false,
    canViewOwnCustomerBookings: true,
    canReservePlot: false,
    canReleaseAnyReservation: false,
    canCreateBooking: false,
    canVerifyBooking: false,
    canManagerReviewBooking: false,
    canApproveBooking: false,
    canConfirmBooking: false,
    canApproveNegotiatedPrice: false,
    canRecordPayment: false,
    canVerifyPayment: false,
    canReversePayment: false,
    canRequestCancellation: true,
    canApproveCancellation: false,
    canReleaseInventoryAfterCancel: false,
    canApproveRefund: false,
    canUploadDocuments: true,
    canReviewDocuments: false,
    canViewAuditTrail: false,
    canExportAnalytics: false,
  },
};

export function getBookingCapabilities(role: UserRole): BookingRoleCapabilities {
  return BOOKING_ROLE_MATRIX[role];
}

/**
 * BFS traversal to resolve a Manager's full downline member IDs (inclusive of self).
 */
export function resolveManagerTeamIds(managerMemberId: string, members: Member[]): Set<string> {
  const team = new Set<string>([managerMemberId]);
  const queue: string[] = [managerMemberId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const member of members) {
      if (
        (member.parentMemberId === current || member.sponsorId === current) &&
        !team.has(member.id)
      ) {
        team.add(member.id);
        queue.push(member.id);
      }
    }
  }
  return team;
}

/**
 * Anti-self-approval guard:
 * Prevents the booking creator / assigned agent from approving or confirming
 * their own booking (even if they hold a higher role in a test/demo toggle,
 * unless no separate actor exists — strictly enforced when actorId matches creator/agent).
 */
export function checkApprovalAuthorization(params: {
  actorId: string;
  actorRole: UserRole;
  bookingCreatorId: string;
  bookingAgentId: string;
  stage: 'VERIFICATION' | 'MANAGER_REVIEW' | 'MANAGEMENT_APPROVAL' | 'CONFIRMATION' | 'PRICE_NEGOTIATION';
}): { allowed: boolean; reason?: string } {
  const caps = getBookingCapabilities(params.actorRole);

  if (params.stage === 'VERIFICATION' && !caps.canVerifyBooking) {
    return { allowed: false, reason: 'Role is not authorized to verify bookings.' };
  }
  if (params.stage === 'MANAGER_REVIEW' && !caps.canManagerReviewBooking) {
    return { allowed: false, reason: 'Role is not authorized for Manager review.' };
  }
  if (params.stage === 'MANAGEMENT_APPROVAL' && !caps.canApproveBooking) {
    return { allowed: false, reason: 'Only Senior Management or Chairman can approve bookings.' };
  }
  if (params.stage === 'CONFIRMATION' && !caps.canConfirmBooking) {
    return { allowed: false, reason: 'Only Senior Management or Chairman can confirm bookings.' };
  }
  if (params.stage === 'PRICE_NEGOTIATION' && !caps.canApproveNegotiatedPrice) {
    return { allowed: false, reason: 'Only Senior Management or Chairman can approve negotiated prices.' };
  }

  // Strictly block self-approval for management approval, confirmation, and negotiated pricing
  const isCreatorOrAgent =
    params.actorId === params.bookingCreatorId || params.actorId === params.bookingAgentId;
  if (
    isCreatorOrAgent &&
    (params.stage === 'MANAGEMENT_APPROVAL' ||
      params.stage === 'CONFIRMATION' ||
      params.stage === 'PRICE_NEGOTIATION' ||
      params.stage === 'MANAGER_REVIEW')
  ) {
    return {
      allowed: false,
      reason: 'Self-approval is prohibited: the booking creator or assigned agent cannot approve their own booking.',
    };
  }

  return { allowed: true };
}

/**
 * Anti-self-verification guard for payment verification.
 */
export function checkPaymentVerificationAuthorization(params: {
  actorId: string;
  actorRole: UserRole;
  recordedByActorId: string;
}): { allowed: boolean; reason?: string } {
  const caps = getBookingCapabilities(params.actorRole);
  if (!caps.canVerifyPayment) {
    return {
      allowed: false,
      reason: 'Only Chairman or Senior Management (authorized finance reviewers) may verify payments.',
    };
  }
  if (params.actorId === params.recordedByActorId && params.actorRole !== 'CHAIRMAN') {
    return {
      allowed: false,
      reason: 'Self-verification is restricted: a different authorized finance reviewer must verify this payment.',
    };
  }
  return { allowed: true };
}

export function filterBookingsForRole(params: {
  bookings: EnrichedBooking[];
  role: UserRole;
  actorMemberId: string;
  members: Member[];
  customerIdentity?: { customerId?: string; customerName?: string; customerMobile?: string };
}): EnrichedBooking[] {
  const { bookings, role, actorMemberId, members, customerIdentity } = params;
  if (role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT') {
    return bookings;
  }
  if (role === 'MANAGER') {
    const teamIds = resolveManagerTeamIds(actorMemberId, members);
    return bookings.filter(
      (b) => teamIds.has(b.agentMemberId) || b.sponsorChainIds.some((id) => teamIds.has(id))
    );
  }
  if (role === 'AGENT') {
    return bookings.filter((b) => b.agentMemberId === actorMemberId);
  }
  // CUSTOMER: strict isolation — only own bookings
  return bookings.filter((b) => {
    if (customerIdentity?.customerId && b.meta.customerId === customerIdentity.customerId) {
      return true;
    }
    if (
      customerIdentity?.customerMobile &&
      b.customerMobile.replace(/\D/g, '') === customerIdentity.customerMobile.replace(/\D/g, '')
    ) {
      return true;
    }
    if (
      customerIdentity?.customerName &&
      b.customerName.trim().toLowerCase() === customerIdentity.customerName.trim().toLowerCase()
    ) {
      return true;
    }
    return false;
  });
}

export function filterPaymentsForRole(params: {
  payments: EnrichedBookingPayment[];
  authorizedBookingIds: Set<string>;
}): EnrichedBookingPayment[] {
  return params.payments.filter((p) => params.authorizedBookingIds.has(p.bookingId));
}

export function filterDocumentsForRole(params: {
  documents: BookingDocumentRecord[];
  role: UserRole;
  authorizedBookingIds: Set<string>;
}): BookingDocumentRecord[] {
  const { documents, role, authorizedBookingIds } = params;
  return documents.filter((doc) => {
    if (!authorizedBookingIds.has(doc.bookingId)) return false;
    if (role === 'CUSTOMER') {
      return doc.accessScope === 'AUTHORIZED_CUSTOMER_OWNER';
    }
    if (doc.accessScope === 'MANAGEMENT_ONLY') {
      return role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT';
    }
    return true;
  });
}

export function filterAuditsForRole(params: {
  audits: BookingAuditRecord[];
  role: UserRole;
  authorizedBookingIds: Set<string>;
}): BookingAuditRecord[] {
  if (params.role === 'CUSTOMER' || params.role === 'AGENT') {
    return [];
  }
  if (params.role === 'CHAIRMAN' || params.role === 'SENIOR_MANAGEMENT') {
    return params.audits;
  }
  return params.audits.filter(
    (a) => !a.bookingId || params.authorizedBookingIds.has(a.bookingId)
  );
}
