import { FieldValue, Firestore } from 'firebase-admin/firestore';
import { buildAuditRecordForTransaction } from '../audit/auditService.js';
import { rupeesToPaise } from '../finance/moneyMathAdapter.js';
import { ServerOrgMembership } from '../middleware/orgRoleMiddleware.js';
import {
  bookingBusinessError,
  bookingConflictError,
  bookingForbiddenError,
  bookingNotFoundError,
} from './bookingErrors.js';
import {
  BookingOperationContext,
  BookingRecord,
  BookingStatusProjection,
} from './bookingTypes.js';

export function toBookingStatusProjection(
  booking: BookingRecord,
  fallbackWorkspaceId: string
): BookingStatusProjection {
  return {
    bookingId: booking.bookingId,
    workspaceId: booking.workspaceId || fallbackWorkspaceId,
    ventureId: booking.ventureId,
    plotNumber: booking.plotNumber,
    customerName: booking.customerName,
    agentMemberId: booking.agentMemberId,
    areaSqYd: booking.areaSqYd,
    rateColumn: booking.rateColumn,
    agreementAmount: booking.agreementAmount,
    collectedAmount: booking.collectedAmount,
    currency: booking.currency ?? 'INR',
    status: booking.status,
    verifiedPaymentCount: booking.verifiedPaymentCount ?? 0,
    ...(booking.approvedByUid ? { approvedByUid: booking.approvedByUid } : {}),
    ...(booking.rejectedByUid ? { rejectedByUid: booking.rejectedByUid } : {}),
    ...(booking.rejectionReason ? { rejectionReason: booking.rejectionReason } : {}),
    ...(booking.confirmedByUid ? { confirmedByUid: booking.confirmedByUid } : {}),
  };
}

export function canReadBooking(actor: ServerOrgMembership, booking: BookingRecord): boolean {
  if (booking.workspaceId && booking.workspaceId !== actor.workspaceId) {
    return false;
  }
  switch (actor.role) {
    case 'CHAIRMAN':
      return true;
    case 'SENIOR_MANAGEMENT':
      return (
        Boolean(actor.orgUnitId) &&
        booking.orgUnitId === actor.orgUnitId &&
        booking.seniorManagementUid === actor.uid
      );
    case 'MANAGER':
      return (
        Boolean(actor.teamId) &&
        booking.teamId === actor.teamId &&
        booking.managerUid === actor.uid
      );
    case 'AGENT':
      return booking.assignedAgentUid === actor.uid || booking.ownerId === actor.uid;
    case 'CUSTOMER':
      return booking.customerUid === actor.uid;
    default:
      return false;
  }
}

export function canSubmitBookingForApproval(
  actor: ServerOrgMembership,
  booking: BookingRecord
): boolean {
  if (booking.workspaceId && booking.workspaceId !== actor.workspaceId) {
    return false;
  }
  if (actor.role === 'CUSTOMER') return false;
  if (actor.role === 'CHAIRMAN') return true;
  if (actor.role === 'SENIOR_MANAGEMENT') {
    return (
      Boolean(actor.orgUnitId) &&
      booking.orgUnitId === actor.orgUnitId &&
      booking.seniorManagementUid === actor.uid
    );
  }
  if (actor.role === 'MANAGER') {
    return (
      Boolean(actor.teamId) &&
      booking.teamId === actor.teamId &&
      booking.managerUid === actor.uid
    );
  }
  return booking.assignedAgentUid === actor.uid || booking.ownerId === actor.uid;
}

export function assertBookingManagementAuthority(
  actor: ServerOrgMembership,
  booking: BookingRecord
): void {
  if (booking.workspaceId && booking.workspaceId !== actor.workspaceId) {
    throw bookingForbiddenError('Cross-workspace booking operations are strictly forbidden.');
  }
  if (actor.role === 'CHAIRMAN') {
    return;
  }
  if (actor.role === 'SENIOR_MANAGEMENT') {
    const validScope =
      Boolean(actor.orgUnitId) &&
      booking.orgUnitId === actor.orgUnitId &&
      (!booking.seniorManagementUid || booking.seniorManagementUid === actor.uid);
    if (!validScope) {
      throw bookingForbiddenError(
        'Booking is outside your authorized Senior Management organization unit.'
      );
    }
    return;
  }
  throw bookingForbiddenError(
    `Role "${actor.role}" is not authorized to approve, reject, or confirm bookings.`
  );
}

export function assertNoSelfApproval(actor: ServerOrgMembership, booking: BookingRecord): void {
  if (
    actor.uid === booking.ownerId ||
    (booking.assignedAgentUid && actor.uid === booking.assignedAgentUid) ||
    (actor.memberId && actor.memberId === booking.agentMemberId)
  ) {
    throw bookingForbiddenError('Self-approval of own or assigned bookings is strictly forbidden.');
  }
}

export function assertValidBookingFinancialIntegrity(booking: BookingRecord): void {
  if (!Number.isFinite(booking.areaSqYd) || booking.areaSqYd <= 0) {
    throw bookingBusinessError('Booking areaSqYd must be greater than zero.');
  }
  if (![2000, 1800, 1500, 1200, 1000].includes(booking.rateColumn)) {
    throw bookingBusinessError('Booking rateColumn must be one of the 5 approved rate columns.');
  }
  const agreementPaise = rupeesToPaise(booking.agreementAmount);
  const collectedPaise = rupeesToPaise(booking.collectedAmount);
  if (agreementPaise <= 0) {
    throw bookingBusinessError('Booking agreementAmount must be greater than zero.');
  }
  if (collectedPaise < 0 || collectedPaise > agreementPaise) {
    throw bookingBusinessError('Booking collectedAmount cannot be negative or exceed agreementAmount.');
  }
}

export function createBookingService(db: Firestore) {
  function bookingRef(workspaceId: string, bookingId: string) {
    return db.doc(`workspaces/${workspaceId}/bookings/${bookingId}`);
  }

  function idempotencyRef(workspaceId: string, recordId: string) {
    return db.doc(`workspaces/${workspaceId}/idempotencyKeys/${recordId}`);
  }

  function completeIdempotencyWithSnap(
    tx: FirebaseFirestore.Transaction,
    workspaceId: string,
    recordId: string | undefined,
    snap: FirebaseFirestore.DocumentSnapshot | null,
    statusCode: number,
    responseBody: unknown,
    nowMs: number
  ) {
    if (!recordId || !snap || !snap.exists || snap.data()?.status === 'COMPLETED') return;
    tx.update(idempotencyRef(workspaceId, recordId), {
      status: 'COMPLETED',
      statusCode,
      responseBody,
      updatedAtMs: nowMs,
    });
  }

  return {
    async getBookingStatus(
      actor: ServerOrgMembership,
      bookingId: string
    ): Promise<BookingStatusProjection> {
      const snap = await bookingRef(actor.workspaceId, bookingId).get();
      if (!snap.exists) {
        throw bookingNotFoundError(bookingId);
      }
      const booking = snap.data() as BookingRecord;
      if (!canReadBooking(actor, booking)) {
        throw bookingForbiddenError('You are not authorized to view this booking.');
      }
      return toBookingStatusProjection(booking, actor.workspaceId);
    },

    async submitForApproval(
      actor: ServerOrgMembership,
      bookingId: string,
      input: { notes?: string },
      ctx: BookingOperationContext
    ): Promise<BookingStatusProjection> {
      const nowMs = Date.now();
      return db.runTransaction(async (tx) => {
        const ref = bookingRef(actor.workspaceId, bookingId);
        const [snap, idemSnap] = await Promise.all([
          tx.get(ref),
          ctx.idempotencyRecordId ? tx.get(idempotencyRef(actor.workspaceId, ctx.idempotencyRecordId)) : Promise.resolve(null),
        ]);
        if (!snap.exists) {
          throw bookingNotFoundError(bookingId);
        }

        const booking = snap.data() as BookingRecord;
        if (!canSubmitBookingForApproval(actor, booking)) {
          throw bookingForbiddenError('You are not authorized to submit this booking for approval.');
        }

        assertValidBookingFinancialIntegrity(booking);

        if (booking.status !== 'PENDING_APPROVAL') {
          throw bookingConflictError(
            `Booking "${bookingId}" in status "${booking.status}" cannot be submitted for approval.`
          );
        }

        const updated: BookingRecord = {
          ...booking,
          workspaceId: booking.workspaceId || actor.workspaceId,
          submittedForApprovalByUid: actor.uid,
          submittedForApprovalAtMs: nowMs,
        };

        tx.update(ref, {
          workspaceId: updated.workspaceId,
          submittedForApprovalByUid: actor.uid,
          submittedForApprovalAtMs: nowMs,
          updatedAt: FieldValue.serverTimestamp(),
        });

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'BOOKING_APPROVAL_REQUESTED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId: actor.workspaceId,
            targetType: 'BOOKING',
            targetId: bookingId,
            action: 'SUBMIT_BOOKING_APPROVAL',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            requestFingerprint: ctx.requestFingerprint,
            metadata: {
              ventureId: booking.ventureId,
              plotNumber: booking.plotNumber,
              ...(input.notes ? { notes: input.notes } : {}),
            },
          },
          FieldValue.serverTimestamp()
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const projection = toBookingStatusProjection(updated, actor.workspaceId);
        completeIdempotencyWithSnap(
          tx,
          actor.workspaceId,
          ctx.idempotencyRecordId,
          idemSnap,
          200,
          { success: true, data: projection },
          nowMs
        );
        return projection;
      });
    },

    async approveBooking(
      actor: ServerOrgMembership,
      bookingId: string,
      input: { sponsorChainIds?: string[]; notes?: string },
      ctx: BookingOperationContext
    ): Promise<BookingStatusProjection> {
      const nowMs = Date.now();
      return db.runTransaction(async (tx) => {
        const ref = bookingRef(actor.workspaceId, bookingId);
        const [snap, idemSnap] = await Promise.all([
          tx.get(ref),
          ctx.idempotencyRecordId ? tx.get(idempotencyRef(actor.workspaceId, ctx.idempotencyRecordId)) : Promise.resolve(null),
        ]);
        if (!snap.exists) {
          throw bookingNotFoundError(bookingId);
        }

        const booking = snap.data() as BookingRecord;
        assertBookingManagementAuthority(actor, booking);
        assertNoSelfApproval(actor, booking);
        assertValidBookingFinancialIntegrity(booking);

        if (booking.status !== 'PENDING_APPROVAL') {
          throw bookingConflictError(
            `Booking "${bookingId}" cannot be approved from status "${booking.status}".`
          );
        }

        const sponsorChainIds = input.sponsorChainIds ?? booking.sponsorChainIds ?? [];
        const updated: BookingRecord = {
          ...booking,
          workspaceId: booking.workspaceId || actor.workspaceId,
          sponsorChainIds,
          status: 'APPROVED',
          approvedByUid: actor.uid,
          approvedAtMs: nowMs,
        };

        tx.update(ref, {
          workspaceId: updated.workspaceId,
          sponsorChainIds,
          status: 'APPROVED',
          approvedByUid: actor.uid,
          approvedAtMs: nowMs,
          updatedAt: FieldValue.serverTimestamp(),
        });

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'BOOKING_APPROVED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId: actor.workspaceId,
            targetType: 'BOOKING',
            targetId: bookingId,
            action: 'APPROVE_BOOKING',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            requestFingerprint: ctx.requestFingerprint,
            metadata: {
              ventureId: booking.ventureId,
              plotNumber: booking.plotNumber,
              agreementAmount: booking.agreementAmount,
              ...(input.notes ? { notes: input.notes } : {}),
            },
          },
          FieldValue.serverTimestamp()
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const projection = toBookingStatusProjection(updated, actor.workspaceId);
        completeIdempotencyWithSnap(
          tx,
          actor.workspaceId,
          ctx.idempotencyRecordId,
          idemSnap,
          200,
          { success: true, data: projection },
          nowMs
        );
        return projection;
      });
    },

    async rejectBooking(
      actor: ServerOrgMembership,
      bookingId: string,
      input: { reason: string },
      ctx: BookingOperationContext
    ): Promise<BookingStatusProjection> {
      const nowMs = Date.now();
      return db.runTransaction(async (tx) => {
        const ref = bookingRef(actor.workspaceId, bookingId);
        const [snap, idemSnap] = await Promise.all([
          tx.get(ref),
          ctx.idempotencyRecordId ? tx.get(idempotencyRef(actor.workspaceId, ctx.idempotencyRecordId)) : Promise.resolve(null),
        ]);
        if (!snap.exists) {
          throw bookingNotFoundError(bookingId);
        }

        const booking = snap.data() as BookingRecord;
        assertBookingManagementAuthority(actor, booking);

        if (booking.status !== 'PENDING_APPROVAL') {
          throw bookingConflictError(
            `Booking "${bookingId}" cannot be rejected from status "${booking.status}".`
          );
        }

        const updated: BookingRecord = {
          ...booking,
          workspaceId: booking.workspaceId || actor.workspaceId,
          status: 'REJECTED',
          rejectedByUid: actor.uid,
          rejectedAtMs: nowMs,
          rejectionReason: input.reason,
        };

        tx.update(ref, {
          workspaceId: updated.workspaceId,
          status: 'REJECTED',
          rejectedByUid: actor.uid,
          rejectedAtMs: nowMs,
          rejectionReason: input.reason,
          updatedAt: FieldValue.serverTimestamp(),
        });

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'BOOKING_REJECTED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId: actor.workspaceId,
            targetType: 'BOOKING',
            targetId: bookingId,
            action: 'REJECT_BOOKING',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            requestFingerprint: ctx.requestFingerprint,
            metadata: {
              ventureId: booking.ventureId,
              plotNumber: booking.plotNumber,
              reason: input.reason,
            },
          },
          FieldValue.serverTimestamp()
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const projection = toBookingStatusProjection(updated, actor.workspaceId);
        completeIdempotencyWithSnap(
          tx,
          actor.workspaceId,
          ctx.idempotencyRecordId,
          idemSnap,
          200,
          { success: true, data: projection },
          nowMs
        );
        return projection;
      });
    },

    async confirmBooking(
      actor: ServerOrgMembership,
      bookingId: string,
      input: { notes?: string },
      ctx: BookingOperationContext
    ): Promise<BookingStatusProjection> {
      const nowMs = Date.now();
      return db.runTransaction(async (tx) => {
        const ref = bookingRef(actor.workspaceId, bookingId);
        const [snap, idemSnap] = await Promise.all([
          tx.get(ref),
          ctx.idempotencyRecordId ? tx.get(idempotencyRef(actor.workspaceId, ctx.idempotencyRecordId)) : Promise.resolve(null),
        ]);
        if (!snap.exists) {
          throw bookingNotFoundError(bookingId);
        }

        const booking = snap.data() as BookingRecord;
        assertBookingManagementAuthority(actor, booking);
        assertNoSelfApproval(actor, booking);
        assertValidBookingFinancialIntegrity(booking);

        if (booking.status !== 'APPROVED') {
          throw bookingConflictError(
            `Booking "${bookingId}" must be APPROVED before confirmation (current: "${booking.status}").`
          );
        }

        const collectedPaise = rupeesToPaise(booking.collectedAmount);
        if (collectedPaise <= 0 || (booking.verifiedPaymentCount ?? 0) <= 0) {
          throw bookingBusinessError(
            'Booking cannot be confirmed without at least one verified payment.'
          );
        }

        const updated: BookingRecord = {
          ...booking,
          workspaceId: booking.workspaceId || actor.workspaceId,
          status: 'CONFIRMED',
          confirmedByUid: actor.uid,
          confirmedAtMs: nowMs,
        };

        tx.update(ref, {
          workspaceId: updated.workspaceId,
          status: 'CONFIRMED',
          confirmedByUid: actor.uid,
          confirmedAtMs: nowMs,
          updatedAt: FieldValue.serverTimestamp(),
        });

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'BOOKING_APPROVED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId: actor.workspaceId,
            targetType: 'BOOKING',
            targetId: bookingId,
            action: 'CONFIRM_BOOKING',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            requestFingerprint: ctx.requestFingerprint,
            metadata: {
              ventureId: booking.ventureId,
              plotNumber: booking.plotNumber,
              collectedAmount: booking.collectedAmount,
              verifiedPaymentCount: booking.verifiedPaymentCount ?? 0,
              ...(input.notes ? { notes: input.notes } : {}),
            },
          },
          FieldValue.serverTimestamp()
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const projection = toBookingStatusProjection(updated, actor.workspaceId);
        completeIdempotencyWithSnap(
          tx,
          actor.workspaceId,
          ctx.idempotencyRecordId,
          idemSnap,
          200,
          { success: true, data: projection },
          nowMs
        );
        return projection;
      });
    },
  };
}
