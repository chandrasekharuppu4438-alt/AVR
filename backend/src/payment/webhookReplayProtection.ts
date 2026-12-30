import crypto from 'node:crypto';
import { FieldValue, Firestore } from 'firebase-admin/firestore';
import { buildAuditRecordForTransaction } from '../audit/auditService.js';
import { BookingRecord } from '../booking/bookingTypes.js';
import { rupeesToPaise } from '../finance/moneyMathAdapter.js';
import { paymentConflictError, paymentNotFoundError, paymentValidationError } from './paymentErrors.js';
import { PaymentRecord } from './paymentTypes.js';
import { VerifiedWebhookPayload } from './webhookSchemas.js';

export interface WebhookReplayStore {
  claimAndProcessWebhook(input: {
    workspaceId: string;
    provider: string;
    payload: VerifiedWebhookPayload;
    correlationId: string;
  }): Promise<{ status: 'RECORDED'; eventId: string; paymentId: string; bookingId: string }>;
}

export function buildWebhookReplayDocId(provider: string, eventId: string): string {
  return crypto
    .createHash('sha256')
    .update(`${provider.toLowerCase()}|${eventId}`)
    .digest('hex')
    .slice(0, 40);
}

/**
 * Firestore-backed webhook replay protection and authoritative payment/booking binding.
 * Never activates live payment collection; records verified webhook receipt & audit trail.
 */
export function createFirestoreWebhookReplayStore(db: Firestore): WebhookReplayStore {
  return {
    async claimAndProcessWebhook(input) {
      const replayDocId = buildWebhookReplayDocId(input.provider, input.payload.eventId);
      const replayRef = db.doc(
        `workspaces/${input.workspaceId}/webhookEvents/${replayDocId}`
      );
      const paymentRef = db.doc(
        `workspaces/${input.workspaceId}/payments/${input.payload.paymentId}`
      );
      const bookingRef = db.doc(
        `workspaces/${input.workspaceId}/bookings/${input.payload.bookingId}`
      );

      return db.runTransaction(async (tx) => {
        // Fetch replay marker, payment, and booking in one atomic RPC to prevent concurrent tx.get races
        const [replaySnap, pSnap, bSnap] = await tx.getAll(replayRef, paymentRef, bookingRef);
        if (replaySnap.exists) {
          throw paymentConflictError(
            `Webhook event "${input.payload.eventId}" has already been processed.`
          );
        }

        if (!pSnap.exists) {
          throw paymentNotFoundError(input.payload.paymentId);
        }
        if (!bSnap.exists) {
          throw paymentNotFoundError(input.payload.bookingId);
        }

        const payment = pSnap.data() as PaymentRecord;
        const booking = bSnap.data() as BookingRecord;

        if (payment.bookingId !== booking.bookingId) {
          throw paymentConflictError('Webhook payment does not belong to the specified booking.');
        }

        if (
          rupeesToPaise(payment.amount) !== rupeesToPaise(input.payload.amount) ||
          (payment.currency ?? 'INR') !== input.payload.currency
        ) {
          throw paymentValidationError(
            'Webhook amount or currency does not match the authoritative payment record.'
          );
        }

        tx.create(replayRef, {
          provider: input.provider,
          eventId: input.payload.eventId,
          paymentId: payment.paymentId,
          bookingId: booking.bookingId,
          status: input.payload.status,
          receivedAt: FieldValue.serverTimestamp(),
        });

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'PAYMENT_VERIFICATION_REQUESTED',
            category: 'FINANCIAL',
            actorUid: 'system_webhook',
            actorRole: 'SYSTEM',
            workspaceId: input.workspaceId,
            targetType: 'PAYMENT_WEBHOOK',
            targetId: input.payload.paymentId,
            action: 'WEBHOOK_EVENT_VERIFIED',
            outcome: 'ALLOWED',
            correlationId: input.correlationId,
            metadata: {
              provider: input.provider,
              eventId: input.payload.eventId,
              bookingId: booking.bookingId,
              webhookStatus: input.payload.status,
            },
          },
          FieldValue.serverTimestamp()
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        return {
          status: 'RECORDED' as const,
          eventId: input.payload.eventId,
          paymentId: payment.paymentId,
          bookingId: booking.bookingId,
        };
      });
    },
  };
}
