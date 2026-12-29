import crypto from 'node:crypto';
import { FieldValue, Firestore } from 'firebase-admin/firestore';
import { buildAuditRecordForTransaction } from '../audit/auditService.js';
import { assertBookingManagementAuthority, canReadBooking } from '../booking/bookingService.js';
import { BookingRecord } from '../booking/bookingTypes.js';
import {
  computeCollectionRatioBps,
  paiseToRupees,
  rupeesToPaise,
} from '../finance/moneyMathAdapter.js';
import { ServerOrgMembership } from '../middleware/orgRoleMiddleware.js';
import {
  paymentBusinessError,
  paymentConflictError,
  paymentForbiddenError,
  paymentNotFoundError,
} from './paymentErrors.js';
import {
  PaymentMethod,
  PaymentOperationContext,
  PaymentRecord,
  PaymentStatusProjection,
} from './paymentTypes.js';

export function normalizePaymentReferenceHash(reference: string): string {
  const normalized = reference.trim().toUpperCase();
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 40);
}

export function toPaymentStatusProjection(
  payment: PaymentRecord,
  fallbackWorkspaceId: string
): PaymentStatusProjection {
  return {
    paymentId: payment.paymentId,
    workspaceId: payment.workspaceId || fallbackWorkspaceId,
    bookingId: payment.bookingId,
    customerName: payment.customerName,
    amount: payment.amount,
    currency: payment.currency ?? 'INR',
    method: payment.method,
    reference: payment.reference,
    status: payment.status,
    ...(payment.verifiedByUid ? { verifiedByUid: payment.verifiedByUid } : {}),
    ...(payment.rejectedByUid ? { rejectedByUid: payment.rejectedByUid } : {}),
    ...(payment.rejectionReason ? { rejectionReason: payment.rejectionReason } : {}),
    ...(payment.commissionTriggerBoundary
      ? { commissionTriggerBoundary: payment.commissionTriggerBoundary }
      : {}),
  };
}

function canReadPayment(actor: ServerOrgMembership, payment: PaymentRecord): boolean {
  if (payment.workspaceId && payment.workspaceId !== actor.workspaceId) {
    return false;
  }
  switch (actor.role) {
    case 'CHAIRMAN':
      return true;
    case 'SENIOR_MANAGEMENT':
      return (
        Boolean(actor.orgUnitId) &&
        payment.orgUnitId === actor.orgUnitId &&
        payment.seniorManagementUid === actor.uid
      );
    case 'MANAGER':
      return (
        Boolean(actor.teamId) &&
        payment.teamId === actor.teamId &&
        payment.managerUid === actor.uid
      );
    case 'AGENT':
      return payment.assignedAgentUid === actor.uid || payment.ownerId === actor.uid;
    case 'CUSTOMER':
      return payment.customerUid === actor.uid;
    default:
      return false;
  }
}

export function createPaymentService(db: Firestore) {
  function paymentRef(workspaceId: string, paymentId: string) {
    return db.doc(`workspaces/${workspaceId}/payments/${paymentId}`);
  }

  function bookingRef(workspaceId: string, bookingId: string) {
    return db.doc(`workspaces/${workspaceId}/bookings/${bookingId}`);
  }

  function paymentReferenceLockRef(workspaceId: string, reference: string) {
    return db.doc(
      `workspaces/${workspaceId}/paymentReferences/${normalizePaymentReferenceHash(reference)}`
    );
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
    async getPaymentStatus(
      actor: ServerOrgMembership,
      paymentId: string
    ): Promise<PaymentStatusProjection> {
      const snap = await paymentRef(actor.workspaceId, paymentId).get();
      if (!snap.exists) {
        throw paymentNotFoundError(paymentId);
      }
      const payment = snap.data() as PaymentRecord;
      if (!canReadPayment(actor, payment)) {
        throw paymentForbiddenError('You are not authorized to view this payment.');
      }
      return toPaymentStatusProjection(payment, actor.workspaceId);
    },

    async submitPaymentClaim(
      actor: ServerOrgMembership,
      input: {
        paymentId?: string;
        bookingId: string;
        amount: number;
        currency: 'INR';
        method: PaymentMethod;
        reference: string;
      },
      ctx: PaymentOperationContext
    ): Promise<PaymentStatusProjection> {
      const nowMs = Date.now();
      const paymentId = input.paymentId ?? `PAY_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

      return db.runTransaction(async (tx) => {
        const pRef = paymentRef(actor.workspaceId, paymentId);
        const refLock = paymentReferenceLockRef(actor.workspaceId, input.reference);
        const [bSnap, existingPay, refSnap, idemSnap] = await Promise.all([
          tx.get(bookingRef(actor.workspaceId, input.bookingId)),
          tx.get(pRef),
          tx.get(refLock),
          ctx.idempotencyRecordId ? tx.get(idempotencyRef(actor.workspaceId, ctx.idempotencyRecordId)) : Promise.resolve(null),
        ]);
        if (!bSnap.exists) {
          throw paymentNotFoundError(input.bookingId);
        }
        const booking = bSnap.data() as BookingRecord;
        if (!canReadBooking(actor, booking)) {
          throw paymentForbiddenError('You are not authorized to submit a payment for this booking.');
        }
        if (booking.status === 'REJECTED' || booking.status === 'CANCELLED') {
          throw paymentConflictError(
            `Cannot submit payment claim for booking in status "${booking.status}".`
          );
        }

        const claimPaise = rupeesToPaise(input.amount);
        const agreementPaise = rupeesToPaise(booking.agreementAmount);
        const collectedPaise = rupeesToPaise(booking.collectedAmount);
        if (claimPaise <= 0 || collectedPaise + claimPaise > agreementPaise) {
          throw paymentBusinessError(
            'Payment claim amount exceeds the outstanding booking agreement amount.'
          );
        }

        if (existingPay.exists) {
          throw paymentConflictError(`Payment "${paymentId}" already exists.`);
        }

        if (refSnap.exists) {
          throw paymentConflictError(
            `External payment reference "${input.reference}" has already been claimed or verified.`
          );
        }

        const created: PaymentRecord = {
          paymentId,
          workspaceId: actor.workspaceId,
          bookingId: booking.bookingId,
          ownerId: actor.uid,
          customerName: booking.customerName,
          ...(booking.customerUid ? { customerUid: booking.customerUid } : {}),
          ...(booking.assignedAgentUid ? { assignedAgentUid: booking.assignedAgentUid } : {}),
          ...(booking.managerUid ? { managerUid: booking.managerUid } : {}),
          ...(booking.seniorManagementUid
            ? { seniorManagementUid: booking.seniorManagementUid }
            : {}),
          ...(booking.teamId ? { teamId: booking.teamId } : {}),
          ...(booking.orgUnitId ? { orgUnitId: booking.orgUnitId } : {}),
          amount: paiseToRupees(claimPaise),
          currency: 'INR',
          method: input.method,
          reference: input.reference,
          status: 'PENDING',
        };

        tx.create(pRef, {
          ...created,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

        tx.create(refLock, {
          paymentId,
          bookingId: booking.bookingId,
          reference: input.reference,
          status: 'CLAIMED',
          createdAtMs: nowMs,
        });

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'PAYMENT_VERIFICATION_REQUESTED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId: actor.workspaceId,
            targetType: 'PAYMENT',
            targetId: paymentId,
            action: 'SUBMIT_PAYMENT_CLAIM',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            requestFingerprint: ctx.requestFingerprint,
            metadata: {
              bookingId: booking.bookingId,
              amount: created.amount,
              method: created.method,
            },
          },
          FieldValue.serverTimestamp()
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const projection = toPaymentStatusProjection(created, actor.workspaceId);
        completeIdempotencyWithSnap(
          tx,
          actor.workspaceId,
          ctx.idempotencyRecordId,
          idemSnap,
          201,
          { success: true, data: projection },
          nowMs
        );
        return projection;
      });
    },

    async verifyPayment(
      actor: ServerOrgMembership,
      paymentId: string,
      input: { notes?: string },
      ctx: PaymentOperationContext
    ): Promise<PaymentStatusProjection> {
      const nowMs = Date.now();
      return db.runTransaction(async (tx) => {
        const pRef = paymentRef(actor.workspaceId, paymentId);
        const [pSnap, idemSnap] = await Promise.all([
          tx.get(pRef),
          ctx.idempotencyRecordId ? tx.get(idempotencyRef(actor.workspaceId, ctx.idempotencyRecordId)) : Promise.resolve(null),
        ]);
        if (!pSnap.exists) {
          throw paymentNotFoundError(paymentId);
        }
        const payment = pSnap.data() as PaymentRecord;
        if (payment.workspaceId && payment.workspaceId !== actor.workspaceId) {
          throw paymentForbiddenError('Cross-workspace payment verification is strictly forbidden.');
        }

        const bRef = bookingRef(actor.workspaceId, payment.bookingId);
        const refLock = paymentReferenceLockRef(actor.workspaceId, payment.reference);
        const [bSnap, refSnap] = await Promise.all([tx.get(bRef), tx.get(refLock)]);
        if (!bSnap.exists) {
          throw paymentBusinessError('Linked booking record does not exist.');
        }
        const booking = bSnap.data() as BookingRecord;

        assertBookingManagementAuthority(actor, booking);

        if (
          actor.uid === payment.ownerId ||
          actor.uid === booking.ownerId ||
          (booking.assignedAgentUid && actor.uid === booking.assignedAgentUid) ||
          (actor.memberId && actor.memberId === booking.agentMemberId)
        ) {
          throw paymentForbiddenError(
            'Self-verification of own or assigned payment/booking is strictly forbidden.'
          );
        }

        if (payment.status !== 'PENDING') {
          throw paymentConflictError(
            `Payment "${paymentId}" cannot be verified from status "${payment.status}".`
          );
        }

        if (booking.status === 'REJECTED' || booking.status === 'CANCELLED') {
          throw paymentConflictError(
            `Cannot verify payment against booking "${booking.bookingId}" in status "${booking.status}".`
          );
        }

        if (refSnap.exists) {
          const lockData = refSnap.data() as { paymentId?: string; status?: string };
          if (lockData.status === 'VERIFIED' || (lockData.paymentId && lockData.paymentId !== paymentId)) {
            throw paymentConflictError(
              `Duplicate external payment reference "${payment.reference}" cannot be verified twice.`
            );
          }
        }

        const paymentPaise = rupeesToPaise(payment.amount);
        const currentCollectedPaise = rupeesToPaise(booking.collectedAmount);
        const agreementPaise = rupeesToPaise(booking.agreementAmount);
        const newCollectedPaise = currentCollectedPaise + paymentPaise;

        if (paymentPaise <= 0) {
          throw paymentBusinessError('Payment amount must be greater than zero.');
        }
        if (newCollectedPaise > agreementPaise) {
          throw paymentBusinessError(
            'Verified payment amount exceeds the remaining booking agreement amount.'
          );
        }

        const collectionRatioBps = computeCollectionRatioBps(newCollectedPaise, agreementPaise);
        const newCollectedRupees = paiseToRupees(newCollectedPaise);
        const newVerifiedCount = (booking.verifiedPaymentCount ?? 0) + 1;

        const boundary = {
          readyForStage15_4: true as const,
          bookingId: booking.bookingId,
          collectionRatioBps,
          verifiedCollectedPaise: newCollectedPaise,
          agreementAmountPaise: agreementPaise,
          rateColumn: booking.rateColumn,
          areaSqYd: booking.areaSqYd,
        };

        tx.update(pRef, {
          workspaceId: actor.workspaceId,
          status: 'VERIFIED',
          verifiedByUid: actor.uid,
          verifiedAtMs: nowMs,
          commissionTriggerBoundary: boundary,
          updatedAt: FieldValue.serverTimestamp(),
        });

        tx.update(bRef, {
          collectedAmount: newCollectedRupees,
          verifiedPaymentCount: newVerifiedCount,
          updatedAt: FieldValue.serverTimestamp(),
        });

        if (refSnap.exists) {
          tx.update(refLock, {
            paymentId,
            bookingId: booking.bookingId,
            reference: payment.reference,
            status: 'VERIFIED',
            verifiedByUid: actor.uid,
            verifiedAtMs: nowMs,
          });
        } else {
          tx.create(refLock, {
            paymentId,
            bookingId: booking.bookingId,
            reference: payment.reference,
            status: 'VERIFIED',
            verifiedByUid: actor.uid,
            verifiedAtMs: nowMs,
          });
        }

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'PAYMENT_VERIFIED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId: actor.workspaceId,
            targetType: 'PAYMENT',
            targetId: paymentId,
            action: 'VERIFY_PAYMENT',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            requestFingerprint: ctx.requestFingerprint,
            metadata: {
              bookingId: booking.bookingId,
              amount: payment.amount,
              collectionRatioBps,
              ...(input.notes ? { notes: input.notes } : {}),
            },
          },
          FieldValue.serverTimestamp()
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const updated: PaymentRecord = {
          ...payment,
          workspaceId: actor.workspaceId,
          status: 'VERIFIED',
          verifiedByUid: actor.uid,
          verifiedAtMs: nowMs,
          commissionTriggerBoundary: boundary,
        };

        const projection = toPaymentStatusProjection(updated, actor.workspaceId);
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

    async rejectPayment(
      actor: ServerOrgMembership,
      paymentId: string,
      input: { reason: string },
      ctx: PaymentOperationContext
    ): Promise<PaymentStatusProjection> {
      const nowMs = Date.now();
      return db.runTransaction(async (tx) => {
        const pRef = paymentRef(actor.workspaceId, paymentId);
        const [pSnap, idemSnap] = await Promise.all([
          tx.get(pRef),
          ctx.idempotencyRecordId ? tx.get(idempotencyRef(actor.workspaceId, ctx.idempotencyRecordId)) : Promise.resolve(null),
        ]);
        if (!pSnap.exists) {
          throw paymentNotFoundError(paymentId);
        }
        const payment = pSnap.data() as PaymentRecord;
        if (payment.workspaceId && payment.workspaceId !== actor.workspaceId) {
          throw paymentForbiddenError('Cross-workspace payment rejection is strictly forbidden.');
        }

        const bSnap = await tx.get(bookingRef(actor.workspaceId, payment.bookingId));
        if (!bSnap.exists) {
          throw paymentBusinessError('Linked booking record does not exist.');
        }
        const booking = bSnap.data() as BookingRecord;
        assertBookingManagementAuthority(actor, booking);

        if (payment.status !== 'PENDING') {
          throw paymentConflictError(
            `Payment "${paymentId}" cannot be rejected from status "${payment.status}".`
          );
        }

        tx.update(pRef, {
          workspaceId: actor.workspaceId,
          status: 'REJECTED',
          rejectedByUid: actor.uid,
          rejectedAtMs: nowMs,
          rejectionReason: input.reason,
          updatedAt: FieldValue.serverTimestamp(),
        });

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'PAYMENT_REJECTED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId: actor.workspaceId,
            targetType: 'PAYMENT',
            targetId: paymentId,
            action: 'REJECT_PAYMENT',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            requestFingerprint: ctx.requestFingerprint,
            metadata: {
              bookingId: payment.bookingId,
              reason: input.reason,
            },
          },
          FieldValue.serverTimestamp()
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const updated: PaymentRecord = {
          ...payment,
          workspaceId: actor.workspaceId,
          status: 'REJECTED',
          rejectedByUid: actor.uid,
          rejectedAtMs: nowMs,
          rejectionReason: input.reason,
        };

        const projection = toPaymentStatusProjection(updated, actor.workspaceId);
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
