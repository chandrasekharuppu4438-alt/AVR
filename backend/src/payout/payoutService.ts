import crypto from 'node:crypto';
import { FieldValue, Firestore } from 'firebase-admin/firestore';
import { buildAuditRecordForTransaction } from '../audit/auditService.js';
import { CommissionLedgerEntry } from '../commission/commissionTypes.js';
import { ServerOrgMembership } from '../middleware/orgRoleMiddleware.js';
import { computeDerivedWalletSummary } from '../wallet/walletSummaryService.js';
import { WalletTransactionRecord } from '../wallet/walletTypes.js';
import {
  payoutBusinessError,
  payoutConflictError,
  payoutForbiddenError,
  payoutNotFoundError,
} from './payoutErrors.js';
import {
  PayoutEventRecord,
  PayoutOperationContext,
  PayoutRequestRecord,
  PayoutStatus,
} from './payoutTypes.js';

function normalizeUtrHash(utr: string): string {
  return crypto
    .createHash('sha256')
    .update(utr.trim().toUpperCase())
    .digest('hex')
    .slice(0, 40);
}

function assertPayoutManagementAuthority(
  actor: ServerOrgMembership,
  orgUnitId?: string
): void {
  if (actor.role === 'CHAIRMAN') return;
  if (actor.role === 'SENIOR_MANAGEMENT') {
    if (!actor.orgUnitId || (orgUnitId && orgUnitId !== actor.orgUnitId)) {
      throw payoutForbiddenError(
        'Payout operation is outside your Senior Management organization unit.'
      );
    }
    return;
  }
  throw payoutForbiddenError(
    `Role "${actor.role}" is not authorized to approve, reject, or record payout references.`
  );
}

function canReadPayout(actor: ServerOrgMembership, payout: PayoutRequestRecord): boolean {
  if (payout.workspaceId !== actor.workspaceId) return false;
  switch (actor.role) {
    case 'CHAIRMAN':
      return true;
    case 'SENIOR_MANAGEMENT':
      return Boolean(actor.orgUnitId) && payout.orgUnitId === actor.orgUnitId;
    case 'MANAGER':
      return (
        payout.beneficiaryUid === actor.uid ||
        (Boolean(actor.teamId) &&
          payout.teamId === actor.teamId &&
          payout.managerUid === actor.uid)
      );
    case 'AGENT':
      return payout.beneficiaryUid === actor.uid;
    case 'CUSTOMER':
    default:
      return false;
  }
}

export function createPayoutService(db: Firestore) {
  function payoutRef(workspaceId: string, payoutId: string) {
    return db.doc(`workspaces/${workspaceId}/payoutRequests/${payoutId}`);
  }

  function idempotencyRef(workspaceId: string, recordId: string) {
    return db.doc(`workspaces/${workspaceId}/idempotencyKeys/${recordId}`);
  }

  function makeEvent(params: {
    payoutId: string;
    workspaceId: string;
    eventType: PayoutEventRecord['eventType'];
    fromStatus: PayoutStatus | null;
    toStatus: PayoutStatus;
    actor: ServerOrgMembership;
    correlationId: string;
    reason?: string;
    serverTs: unknown;
  }): PayoutEventRecord {
    return {
      eventId: `pye_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`,
      payoutId: params.payoutId,
      workspaceId: params.workspaceId,
      eventType: params.eventType,
      fromStatus: params.fromStatus,
      toStatus: params.toStatus,
      actorUid: params.actor.uid,
      actorRole: params.actor.role,
      ...(params.reason ? { reason: params.reason } : {}),
      createdAt: params.serverTs,
      correlationId: params.correlationId,
    };
  }

  return {
    async createPayoutRequest(
      actor: ServerOrgMembership,
      input: {
        payoutId?: string;
        beneficiaryUid?: string;
        amountPaise: number;
        notes?: string;
      },
      ctx: PayoutOperationContext
    ): Promise<PayoutRequestRecord> {
      if (actor.role === 'CUSTOMER') {
        throw payoutForbiddenError('Customers cannot create payout requests.');
      }

      const targetUid = input.beneficiaryUid ?? actor.uid;
      if (targetUid !== actor.uid) {
        assertPayoutManagementAuthority(actor);
      }

      const nowMs = Date.now();
      const workspaceId = actor.workspaceId;
      const payoutId =
        input.payoutId ?? `PAYOUT_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

      return db.runTransaction(async (tx) => {
        const pRef = payoutRef(workspaceId, payoutId);
        const memberRef = db.doc(`workspaces/${workspaceId}/members/${targetUid}`);
        const ledgerQuery = db
          .collection(`workspaces/${workspaceId}/commissionLedger`)
          .where('beneficiaryUid', '==', targetUid);
        const walletQuery = db
          .collection(`workspaces/${workspaceId}/walletTransactions`)
          .where('beneficiaryUid', '==', targetUid);
        const existingPayoutsQuery = db
          .collection(`workspaces/${workspaceId}/payoutRequests`)
          .where('beneficiaryUid', '==', targetUid);
        const idemRef = ctx.idempotencyRecordId
          ? idempotencyRef(workspaceId, ctx.idempotencyRecordId)
          : null;

        const [
          pSnap,
          memberSnap,
          ledgerSnap,
          walletSnap,
          existingPayoutsSnap,
          idemSnap,
        ] = await Promise.all([
          tx.get(pRef),
          tx.get(memberRef),
          tx.get(ledgerQuery),
          tx.get(walletQuery),
          tx.get(existingPayoutsQuery),
          idemRef ? tx.get(idemRef) : Promise.resolve(null),
        ]);

        if (pSnap.exists) {
          throw payoutConflictError(`Payout request "${payoutId}" already exists.`);
        }
        if (!memberSnap.exists) {
          throw payoutNotFoundError(targetUid);
        }
        const memberData = memberSnap.data() as Record<string, unknown>;
        if (memberData.status !== 'ACTIVE') {
          throw payoutForbiddenError('Beneficiary membership is not active.');
        }
        if (memberData.rank === 'CC') {
          throw payoutBusinessError(
            'Chairman Club (CC) members have 0% commission entitlement and cannot request payouts.'
          );
        }
        if (
          actor.role === 'SENIOR_MANAGEMENT' &&
          targetUid !== actor.uid &&
          (!actor.orgUnitId || memberData.orgUnitId !== actor.orgUnitId)
        ) {
          throw payoutForbiddenError(
            'Beneficiary is outside your Senior Management organization unit.'
          );
        }

        const ledgerEntries = ledgerSnap.docs.map((d) => d.data() as CommissionLedgerEntry);
        const walletTransactions = walletSnap.docs.map(
          (d) => d.data() as WalletTransactionRecord
        );
        const walletSummary = computeDerivedWalletSummary({
          workspaceId,
          beneficiaryUid: targetUid,
          ledgerEntries,
          walletTransactions,
        });

        let reservedPaise = 0;
        for (const doc of existingPayoutsSnap.docs) {
          const existing = doc.data() as PayoutRequestRecord;
          if (
            existing.status === 'PENDING_APPROVAL' ||
            existing.status === 'APPROVED' ||
            existing.status === 'CONFIRMATION_PENDING' ||
            existing.status === 'CONFIRMED'
          ) {
            reservedPaise += existing.amountPaise;
          }
        }

        const remainingEligiblePaise = Math.max(
          0,
          walletSummary.netEarnedCommissionPaise - reservedPaise
        );
        if (input.amountPaise > remainingEligiblePaise) {
          throw payoutBusinessError(
            `Requested payout (${input.amountPaise} paise) exceeds eligible net earned balance (${remainingEligiblePaise} paise).`
          );
        }

        const serverTs = FieldValue.serverTimestamp();
        const record: PayoutRequestRecord = {
          payoutId,
          workspaceId,
          beneficiaryUid: targetUid,
          beneficiaryMemberId: String(memberData.memberId ?? targetUid),
          requestedByUid: actor.uid,
          requestedByRole: actor.role,
          amountPaise: input.amountPaise,
          currency: 'INR',
          status: 'PENDING_APPROVAL',
          bankExecutionStatus: 'PROCESSING_DISABLED_PENDING_DEC_02_DEC_03',
          utrVerified: false,
          ...(typeof memberData.orgUnitId === 'string'
            ? { orgUnitId: memberData.orgUnitId }
            : {}),
          ...(typeof memberData.teamId === 'string' ? { teamId: memberData.teamId } : {}),
          ...(typeof memberData.managerUid === 'string'
            ? { managerUid: memberData.managerUid }
            : {}),
          ...(input.notes ? { notes: input.notes } : {}),
          createdAt: serverTs,
          updatedAt: serverTs,
          correlationId: ctx.correlationId,
        };

        tx.create(pRef, record);

        const evt = makeEvent({
          payoutId,
          workspaceId,
          eventType: 'REQUESTED',
          fromStatus: null,
          toStatus: 'PENDING_APPROVAL',
          actor,
          correlationId: ctx.correlationId,
          serverTs,
        });
        tx.create(db.doc(`workspaces/${workspaceId}/payoutEvents/${evt.eventId}`), evt);

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'PAYOUT_REQUESTED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId,
            targetType: 'PAYOUT_REQUEST',
            targetId: payoutId,
            action: 'CREATE_PAYOUT_REQUEST',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            requestFingerprint: ctx.requestFingerprint,
            metadata: {
              beneficiaryUid: targetUid,
              amountPaise: input.amountPaise,
            },
          },
          serverTs
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        if (idemRef && idemSnap && idemSnap.exists && idemSnap.data()?.status !== 'COMPLETED') {
          tx.update(idemRef, {
            status: 'COMPLETED',
            statusCode: 201,
            responseBody: {
              success: true,
              data: { ...record, createdAt: nowMs, updatedAt: nowMs },
            },
            updatedAtMs: nowMs,
          });
        }

        return record;
      });
    },

    async approvePayout(
      actor: ServerOrgMembership,
      payoutId: string,
      ctx: PayoutOperationContext
    ): Promise<PayoutRequestRecord> {
      const nowMs = Date.now();
      const workspaceId = actor.workspaceId;

      return db.runTransaction(async (tx) => {
        const pRef = payoutRef(workspaceId, payoutId);
        const idemRef = ctx.idempotencyRecordId
          ? idempotencyRef(workspaceId, ctx.idempotencyRecordId)
          : null;
        const [pSnap, idemSnap] = await Promise.all([
          tx.get(pRef),
          idemRef ? tx.get(idemRef) : Promise.resolve(null),
        ]);
        if (!pSnap.exists) throw payoutNotFoundError(payoutId);

        const payout = pSnap.data() as PayoutRequestRecord;
        assertPayoutManagementAuthority(actor, payout.orgUnitId);

        if (actor.uid === payout.beneficiaryUid || actor.uid === payout.requestedByUid) {
          throw payoutForbiddenError('Self-approval of own payout request is strictly forbidden.');
        }
        if (payout.status !== 'PENDING_APPROVAL') {
          throw payoutConflictError(
            `Payout "${payoutId}" cannot be approved from status "${payout.status}".`
          );
        }

        const serverTs = FieldValue.serverTimestamp();
        tx.update(pRef, {
          status: 'APPROVED',
          approvedByUid: actor.uid,
          updatedAt: serverTs,
        });

        const evt = makeEvent({
          payoutId,
          workspaceId,
          eventType: 'APPROVED',
          fromStatus: 'PENDING_APPROVAL',
          toStatus: 'APPROVED',
          actor,
          correlationId: ctx.correlationId,
          serverTs,
        });
        tx.create(db.doc(`workspaces/${workspaceId}/payoutEvents/${evt.eventId}`), evt);

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'PAYOUT_APPROVED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId,
            targetType: 'PAYOUT_REQUEST',
            targetId: payoutId,
            action: 'APPROVE_PAYOUT_REQUEST',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            metadata: {
              beneficiaryUid: payout.beneficiaryUid,
              amountPaise: payout.amountPaise,
            },
          },
          serverTs
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const updated: PayoutRequestRecord = {
          ...payout,
          status: 'APPROVED',
          approvedByUid: actor.uid,
        };
        if (idemRef && idemSnap && idemSnap.exists && idemSnap.data()?.status !== 'COMPLETED') {
          tx.update(idemRef, {
            status: 'COMPLETED',
            statusCode: 200,
            responseBody: { success: true, data: { ...updated, createdAt: nowMs, updatedAt: nowMs } },
            updatedAtMs: nowMs,
          });
        }
        return updated;
      });
    },

    async recordPayoutReference(
      actor: ServerOrgMembership,
      payoutId: string,
      input: { utrReference: string },
      ctx: PayoutOperationContext
    ): Promise<PayoutRequestRecord> {
      const nowMs = Date.now();
      const workspaceId = actor.workspaceId;
      const utrLockRef = db.doc(
        `workspaces/${workspaceId}/payoutReferences/${normalizeUtrHash(input.utrReference)}`
      );

      return db.runTransaction(async (tx) => {
        const pRef = payoutRef(workspaceId, payoutId);
        const idemRef = ctx.idempotencyRecordId
          ? idempotencyRef(workspaceId, ctx.idempotencyRecordId)
          : null;
        const [pSnap, utrSnap, idemSnap] = await Promise.all([
          tx.get(pRef),
          tx.get(utrLockRef),
          idemRef ? tx.get(idemRef) : Promise.resolve(null),
        ]);
        if (!pSnap.exists) throw payoutNotFoundError(payoutId);

        const payout = pSnap.data() as PayoutRequestRecord;
        assertPayoutManagementAuthority(actor, payout.orgUnitId);

        if (payout.status !== 'APPROVED') {
          throw payoutConflictError(
            `Payout "${payoutId}" must be APPROVED before recording UTR reference.`
          );
        }
        if (utrSnap.exists) {
          throw payoutConflictError(
            `UTR reference "${input.utrReference}" has already been recorded.`
          );
        }

        const serverTs = FieldValue.serverTimestamp();
        tx.update(pRef, {
          status: 'CONFIRMATION_PENDING',
          utrReference: input.utrReference,
          utrVerified: false,
          referenceRecordedByUid: actor.uid,
          updatedAt: serverTs,
        });

        tx.create(utrLockRef, {
          payoutId,
          utrReference: input.utrReference,
          recordedByUid: actor.uid,
          createdAt: serverTs,
        });

        const evt = makeEvent({
          payoutId,
          workspaceId,
          eventType: 'REFERENCE_RECORDED',
          fromStatus: 'APPROVED',
          toStatus: 'CONFIRMATION_PENDING',
          actor,
          correlationId: ctx.correlationId,
          serverTs,
        });
        tx.create(db.doc(`workspaces/${workspaceId}/payoutEvents/${evt.eventId}`), evt);

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'PAYOUT_REFERENCE_RECORDED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId,
            targetType: 'PAYOUT_REQUEST',
            targetId: payoutId,
            action: 'RECORD_PAYOUT_REFERENCE',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            metadata: {
              utrVerified: false,
              nextStatus: 'CONFIRMATION_PENDING',
            },
          },
          serverTs
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const updated: PayoutRequestRecord = {
          ...payout,
          status: 'CONFIRMATION_PENDING',
          utrReference: input.utrReference,
          utrVerified: false,
          referenceRecordedByUid: actor.uid,
        };
        if (idemRef && idemSnap && idemSnap.exists && idemSnap.data()?.status !== 'COMPLETED') {
          tx.update(idemRef, {
            status: 'COMPLETED',
            statusCode: 200,
            responseBody: { success: true, data: { ...updated, createdAt: nowMs, updatedAt: nowMs } },
            updatedAtMs: nowMs,
          });
        }
        return updated;
      });
    },

    async confirmPayout(
      actor: ServerOrgMembership,
      payoutId: string
    ): Promise<never> {
      const snap = await payoutRef(actor.workspaceId, payoutId).get();
      if (!snap.exists) throw payoutNotFoundError(payoutId);
      const payout = snap.data() as PayoutRequestRecord;
      assertPayoutManagementAuthority(actor, payout.orgUnitId);
      throw payoutBusinessError(
        'Payout confirmation is blocked: independent bank verification and statutory approvals DEC-02/DEC-03 are required; unverified UTR cannot be marked CONFIRMED.'
      );
    },

    async rejectPayout(
      actor: ServerOrgMembership,
      payoutId: string,
      input: { reason: string },
      ctx: PayoutOperationContext
    ): Promise<PayoutRequestRecord> {
      const nowMs = Date.now();
      const workspaceId = actor.workspaceId;

      return db.runTransaction(async (tx) => {
        const pRef = payoutRef(workspaceId, payoutId);
        const idemRef = ctx.idempotencyRecordId
          ? idempotencyRef(workspaceId, ctx.idempotencyRecordId)
          : null;
        const [pSnap, idemSnap] = await Promise.all([
          tx.get(pRef),
          idemRef ? tx.get(idemRef) : Promise.resolve(null),
        ]);
        if (!pSnap.exists) throw payoutNotFoundError(payoutId);

        const payout = pSnap.data() as PayoutRequestRecord;
        assertPayoutManagementAuthority(actor, payout.orgUnitId);

        if (payout.status !== 'PENDING_APPROVAL' && payout.status !== 'APPROVED') {
          throw payoutConflictError(
            `Payout "${payoutId}" cannot be rejected from status "${payout.status}".`
          );
        }

        const serverTs = FieldValue.serverTimestamp();
        tx.update(pRef, {
          status: 'REJECTED',
          rejectedByUid: actor.uid,
          rejectionReason: input.reason,
          updatedAt: serverTs,
        });

        const evt = makeEvent({
          payoutId,
          workspaceId,
          eventType: 'REJECTED',
          fromStatus: payout.status,
          toStatus: 'REJECTED',
          actor,
          correlationId: ctx.correlationId,
          reason: input.reason,
          serverTs,
        });
        tx.create(db.doc(`workspaces/${workspaceId}/payoutEvents/${evt.eventId}`), evt);

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'PAYOUT_REJECTED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId,
            targetType: 'PAYOUT_REQUEST',
            targetId: payoutId,
            action: 'REJECT_PAYOUT_REQUEST',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            metadata: { reason: input.reason },
          },
          serverTs
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const updated: PayoutRequestRecord = {
          ...payout,
          status: 'REJECTED',
          rejectedByUid: actor.uid,
          rejectionReason: input.reason,
        };
        if (idemRef && idemSnap && idemSnap.exists && idemSnap.data()?.status !== 'COMPLETED') {
          tx.update(idemRef, {
            status: 'COMPLETED',
            statusCode: 200,
            responseBody: { success: true, data: { ...updated, createdAt: nowMs, updatedAt: nowMs } },
            updatedAtMs: nowMs,
          });
        }
        return updated;
      });
    },

    async cancelPayout(
      actor: ServerOrgMembership,
      payoutId: string,
      input: { reason: string },
      ctx: PayoutOperationContext
    ): Promise<PayoutRequestRecord> {
      const nowMs = Date.now();
      const workspaceId = actor.workspaceId;

      return db.runTransaction(async (tx) => {
        const pRef = payoutRef(workspaceId, payoutId);
        const idemRef = ctx.idempotencyRecordId
          ? idempotencyRef(workspaceId, ctx.idempotencyRecordId)
          : null;
        const [pSnap, idemSnap] = await Promise.all([
          tx.get(pRef),
          idemRef ? tx.get(idemRef) : Promise.resolve(null),
        ]);
        if (!pSnap.exists) throw payoutNotFoundError(payoutId);

        const payout = pSnap.data() as PayoutRequestRecord;
        const isRequester = actor.uid === payout.requestedByUid || actor.uid === payout.beneficiaryUid;
        if (!isRequester) {
          assertPayoutManagementAuthority(actor, payout.orgUnitId);
        }

        if (payout.status !== 'PENDING_APPROVAL') {
          throw payoutConflictError(
            `Payout "${payoutId}" cannot be cancelled from status "${payout.status}".`
          );
        }

        const serverTs = FieldValue.serverTimestamp();
        tx.update(pRef, {
          status: 'CANCELLED',
          cancelledByUid: actor.uid,
          cancellationReason: input.reason,
          updatedAt: serverTs,
        });

        const evt = makeEvent({
          payoutId,
          workspaceId,
          eventType: 'CANCELLED',
          fromStatus: payout.status,
          toStatus: 'CANCELLED',
          actor,
          correlationId: ctx.correlationId,
          reason: input.reason,
          serverTs,
        });
        tx.create(db.doc(`workspaces/${workspaceId}/payoutEvents/${evt.eventId}`), evt);

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'PAYOUT_CANCELLED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId,
            targetType: 'PAYOUT_REQUEST',
            targetId: payoutId,
            action: 'CANCEL_PAYOUT_REQUEST',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            metadata: { reason: input.reason },
          },
          serverTs
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const updated: PayoutRequestRecord = {
          ...payout,
          status: 'CANCELLED',
          cancelledByUid: actor.uid,
          cancellationReason: input.reason,
        };
        if (idemRef && idemSnap && idemSnap.exists && idemSnap.data()?.status !== 'COMPLETED') {
          tx.update(idemRef, {
            status: 'COMPLETED',
            statusCode: 200,
            responseBody: { success: true, data: { ...updated, createdAt: nowMs, updatedAt: nowMs } },
            updatedAtMs: nowMs,
          });
        }
        return updated;
      });
    },

    async getPayout(actor: ServerOrgMembership, payoutId: string): Promise<PayoutRequestRecord> {
      const snap = await payoutRef(actor.workspaceId, payoutId).get();
      if (!snap.exists) throw payoutNotFoundError(payoutId);
      const payout = snap.data() as PayoutRequestRecord;
      if (!canReadPayout(actor, payout)) {
        throw payoutForbiddenError('You are not authorized to view this payout request.');
      }
      return payout;
    },

    async listPayouts(
      actor: ServerOrgMembership,
      opts: { limit: number }
    ): Promise<PayoutRequestRecord[]> {
      if (actor.role === 'CUSTOMER') {
        throw payoutForbiddenError('Customers cannot access payout requests.');
      }
      const base = db.collection(`workspaces/${actor.workspaceId}/payoutRequests`);
      const q =
        actor.role === 'CHAIRMAN'
          ? base.limit(opts.limit)
          : actor.role === 'SENIOR_MANAGEMENT' && actor.orgUnitId
          ? base.where('orgUnitId', '==', actor.orgUnitId).limit(opts.limit)
          : actor.role === 'MANAGER' && actor.teamId
          ? base.where('teamId', '==', actor.teamId).where('managerUid', '==', actor.uid).limit(opts.limit)
          : base.where('beneficiaryUid', '==', actor.uid).limit(opts.limit);

      const snap = await q.get();
      return snap.docs.map((d) => d.data() as PayoutRequestRecord);
    },
  };
}
