import crypto from 'node:crypto';
import { FieldValue, Firestore } from 'firebase-admin/firestore';
import { buildAuditRecordForTransaction } from '../audit/auditService.js';
import { CommissionLedgerEntry } from '../commission/commissionTypes.js';
import { ServerOrgMembership } from '../middleware/orgRoleMiddleware.js';
import {
  settlementBusinessError,
  settlementConflictError,
  settlementForbiddenError,
  settlementNotFoundError,
} from './settlementErrors.js';
import { reconcileSettlementBatch } from './settlementReconciliationService.js';
import {
  SettlementBatchRecord,
  SettlementBatchStatus,
  SettlementEntryRecord,
  SettlementEventRecord,
  SettlementOperationContext,
  SettlementReconciliationReport,
} from './settlementTypes.js';

function assertManagementAuthority(
  actor: ServerOrgMembership,
  orgUnitId?: string
): void {
  if (actor.role === 'CHAIRMAN') return;
  if (actor.role === 'SENIOR_MANAGEMENT') {
    if (!actor.orgUnitId || (orgUnitId && orgUnitId !== actor.orgUnitId)) {
      throw settlementForbiddenError(
        'Settlement operation is outside your Senior Management organization unit.'
      );
    }
    return;
  }
  throw settlementForbiddenError(
    `Role "${actor.role}" is not authorized to manage settlement batches.`
  );
}

export function createSettlementService(db: Firestore) {
  function batchRef(workspaceId: string, batchId: string) {
    return db.doc(`workspaces/${workspaceId}/settlementBatches/${batchId}`);
  }

  function idempotencyRef(workspaceId: string, recordId: string) {
    return db.doc(`workspaces/${workspaceId}/idempotencyKeys/${recordId}`);
  }

  function makeEvent(params: {
    batchId: string;
    workspaceId: string;
    eventType: SettlementEventRecord['eventType'];
    fromStatus: SettlementBatchStatus | null;
    toStatus: SettlementBatchStatus;
    actor: ServerOrgMembership;
    correlationId: string;
    reason?: string;
    serverTs: unknown;
  }): SettlementEventRecord {
    const eventId = `ste_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    return {
      eventId,
      batchId: params.batchId,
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
    async createBatch(
      actor: ServerOrgMembership,
      input: { batchId?: string; ledgerEntryIds: string[]; notes?: string },
      ctx: SettlementOperationContext
    ): Promise<{ batch: SettlementBatchRecord; entries: SettlementEntryRecord[] }> {
      assertManagementAuthority(actor);

      // Reject duplicate ledger IDs in payload
      const uniqueIds = new Set(input.ledgerEntryIds);
      if (uniqueIds.size !== input.ledgerEntryIds.length) {
        throw settlementConflictError('Duplicate ledgerEntryIds in batch creation request.');
      }

      const nowMs = Date.now();
      const workspaceId = actor.workspaceId;
      const batchId =
        input.batchId ?? `STL_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

      return db.runTransaction(async (tx) => {
        const bRef = batchRef(workspaceId, batchId);
        const idemRef = ctx.idempotencyRecordId
          ? idempotencyRef(workspaceId, ctx.idempotencyRecordId)
          : null;

        const ledgerRefs = input.ledgerEntryIds.map((id) =>
          db.doc(`workspaces/${workspaceId}/commissionLedger/${id}`)
        );
        const reversalRefs = input.ledgerEntryIds.map((id) =>
          db.doc(`workspaces/${workspaceId}/commissionReversals/${id}`)
        );
        const lockRefs = input.ledgerEntryIds.map((id) =>
          db.doc(`workspaces/${workspaceId}/settlementLedgerLocks/${id}`)
        );

        // Fetch all point documents in a single atomic RPC to prevent concurrent tx.get races
        const allSnaps = await tx.getAll(
          bRef,
          ...(idemRef ? [idemRef] : []),
          ...ledgerRefs,
          ...reversalRefs,
          ...lockRefs
        );
        let offset = 0;
        const batchSnap = allSnaps[offset++];
        const idemSnap = idemRef ? allSnaps[offset++] : null;
        const n = input.ledgerEntryIds.length;
        const ledgerSnaps = allSnaps.slice(offset, offset + n);
        offset += n;
        const reversalSnaps = allSnaps.slice(offset, offset + n);
        offset += n;
        const lockSnaps = allSnaps.slice(offset, offset + n);

        if (batchSnap.exists) {
          throw settlementConflictError(`Settlement batch "${batchId}" already exists.`);
        }

        const byBeneficiary = new Map<
          string,
          {
            beneficiaryUid: string;
            beneficiaryMemberId: string;
            ledgerEntryIds: string[];
            grossAmountPaise: number;
            orgUnitId?: string;
            teamId?: string;
          }
        >();

        let totalGrossAmountPaise = 0;
        let batchOrgUnitId: string | undefined = actor.orgUnitId;

        input.ledgerEntryIds.forEach((id, idx) => {
          const lSnap = ledgerSnaps[idx];
          const revSnap = reversalSnaps[idx];
          const lockSnap = lockSnaps[idx];

          if (!lSnap.exists) {
            throw settlementNotFoundError(id);
          }
          const entry = lSnap.data() as CommissionLedgerEntry;

          if (entry.workspaceId !== workspaceId) {
            throw settlementForbiddenError('Cross-workspace ledger inclusion is forbidden.');
          }
          if (actor.role === 'SENIOR_MANAGEMENT') {
            if (!actor.orgUnitId || entry.orgUnitId !== actor.orgUnitId) {
              throw settlementForbiddenError(
                `Ledger entry "${id}" is outside your organization unit.`
              );
            }
          }
          if (entry.entryType !== 'COMMISSION_CREDIT') {
            throw settlementBusinessError(
              `Ledger entry "${id}" has type "${entry.entryType}"; only COMMISSION_CREDIT can be settled.`
            );
          }
          if (entry.beneficiaryCadre === 'CC') {
            throw settlementBusinessError(
              `Chairman Club (CC) ledger entry "${id}" is ineligible for settlement.`
            );
          }
          if (entry.status === 'REVERSED' || revSnap.exists) {
            throw settlementConflictError(
              `Reversed ledger entry "${id}" cannot be included in a settlement batch.`
            );
          }
          if (lockSnap.exists) {
            throw settlementConflictError(
              `Ledger entry "${id}" is already included in an active or approved settlement.`
            );
          }
          if (entry.commissionAmountPaise <= 0) {
            throw settlementBusinessError(`Ledger entry "${id}" has non-positive amount.`);
          }

          if (!batchOrgUnitId && entry.orgUnitId) {
            batchOrgUnitId = entry.orgUnitId;
          }

          totalGrossAmountPaise += entry.commissionAmountPaise;
          const existing = byBeneficiary.get(entry.beneficiaryUid);
          if (existing) {
            existing.ledgerEntryIds.push(id);
            existing.grossAmountPaise += entry.commissionAmountPaise;
          } else {
            byBeneficiary.set(entry.beneficiaryUid, {
              beneficiaryUid: entry.beneficiaryUid,
              beneficiaryMemberId: entry.beneficiaryMemberId,
              ledgerEntryIds: [id],
              grossAmountPaise: entry.commissionAmountPaise,
              orgUnitId: entry.orgUnitId,
              teamId: entry.teamId,
            });
          }
        });

        const serverTs = FieldValue.serverTimestamp();
        const batch: SettlementBatchRecord = {
          batchId,
          workspaceId,
          status: 'DRAFT',
          ledgerEntryIds: [...input.ledgerEntryIds],
          beneficiaryUids: Array.from(byBeneficiary.keys()),
          totalGrossAmountPaise,
          entryCount: input.ledgerEntryIds.length,
          ...(batchOrgUnitId ? { orgUnitId: batchOrgUnitId } : {}),
          reconciliationPassed: false,
          createdByUid: actor.uid,
          createdByRole: actor.role,
          ...(input.notes ? { notes: input.notes } : {}),
          createdAt: serverTs,
          updatedAt: serverTs,
          correlationId: ctx.correlationId,
        };

        const entries: SettlementEntryRecord[] = [];
        for (const group of byBeneficiary.values()) {
          const settlementEntryId = `${batchId}_${group.beneficiaryUid}`;
          const rec: SettlementEntryRecord = {
            settlementEntryId,
            batchId,
            workspaceId,
            beneficiaryUid: group.beneficiaryUid,
            beneficiaryMemberId: group.beneficiaryMemberId,
            ledgerEntryIds: group.ledgerEntryIds,
            grossAmountPaise: group.grossAmountPaise,
            ...(group.orgUnitId ? { orgUnitId: group.orgUnitId } : {}),
            ...(group.teamId ? { teamId: group.teamId } : {}),
            createdAt: serverTs,
          };
          entries.push(rec);
          tx.create(
            db.doc(`workspaces/${workspaceId}/settlementEntries/${settlementEntryId}`),
            rec
          );
        }

        for (const id of input.ledgerEntryIds) {
          tx.create(db.doc(`workspaces/${workspaceId}/settlementLedgerLocks/${id}`), {
            ledgerEntryId: id,
            batchId,
            createdAt: serverTs,
          });
        }

        tx.create(bRef, batch);

        const evt = makeEvent({
          batchId,
          workspaceId,
          eventType: 'CREATED',
          fromStatus: null,
          toStatus: 'DRAFT',
          actor,
          correlationId: ctx.correlationId,
          serverTs,
        });
        tx.create(db.doc(`workspaces/${workspaceId}/settlementEvents/${evt.eventId}`), evt);

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'SETTLEMENT_BATCH_CREATED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId,
            targetType: 'SETTLEMENT_BATCH',
            targetId: batchId,
            action: 'CREATE_SETTLEMENT_BATCH',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            requestFingerprint: ctx.requestFingerprint,
            metadata: {
              entryCount: batch.entryCount,
              totalGrossAmountPaise,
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
              data: {
                ...batch,
                createdAt: nowMs,
                updatedAt: nowMs,
              },
            },
            updatedAtMs: nowMs,
          });
        }

        return { batch, entries };
      });
    },

    async reconcileBatch(
      actor: ServerOrgMembership,
      batchId: string,
      ctx: SettlementOperationContext
    ): Promise<SettlementReconciliationReport> {
      const nowMs = Date.now();
      const workspaceId = actor.workspaceId;

      return db.runTransaction(async (tx) => {
        const bRef = batchRef(workspaceId, batchId);
        const idemRef = ctx.idempotencyRecordId
          ? idempotencyRef(workspaceId, ctx.idempotencyRecordId)
          : null;

        const headerSnaps = idemRef ? await tx.getAll(bRef, idemRef) : await tx.getAll(bRef);
        const bSnap = headerSnaps[0];
        const idemSnap = idemRef ? headerSnaps[1] : null;
        if (!bSnap.exists) {
          throw settlementNotFoundError(batchId);
        }
        const batch = bSnap.data() as SettlementBatchRecord;
        assertManagementAuthority(actor, batch.orgUnitId);

        if (batch.status === 'APPROVED' || batch.status === 'CANCELLED' || batch.status === 'REJECTED') {
          throw settlementConflictError(
            `Settlement batch "${batchId}" in status "${batch.status}" cannot be reconciled.`
          );
        }

        const n = batch.ledgerEntryIds.length;
        const detailSnaps =
          n > 0
            ? await tx.getAll(
                ...batch.ledgerEntryIds.map((id) =>
                  db.doc(`workspaces/${workspaceId}/commissionLedger/${id}`)
                ),
                ...batch.ledgerEntryIds.map((id) =>
                  db.doc(`workspaces/${workspaceId}/commissionReversals/${id}`)
                ),
                ...batch.ledgerEntryIds.map((id) =>
                  db.doc(`workspaces/${workspaceId}/settlementLedgerLocks/${id}`)
                )
              )
            : [];
        const ledgerSnaps = detailSnaps.slice(0, n);
        const reversalSnaps = detailSnaps.slice(n, n * 2);
        const lockSnaps = detailSnaps.slice(n * 2, n * 3);

        const sourceEntries = ledgerSnaps.map((s) =>
          s.exists ? (s.data() as CommissionLedgerEntry) : null
        );
        const reversedIds = new Set<string>();
        const lockedOther = new Set<string>();

        batch.ledgerEntryIds.forEach((id, idx) => {
          if (reversalSnaps[idx].exists) reversedIds.add(id);
          const lSnap = lockSnaps[idx];
          if (lSnap.exists && (lSnap.data() as { batchId?: string }).batchId !== batchId) {
            lockedOther.add(id);
          }
        });

        const report = reconcileSettlementBatch({
          batch,
          sourceEntries,
          reversedEntryIds: reversedIds,
          lockedByOtherBatchIds: lockedOther,
          nowMs,
        });

        const serverTs = FieldValue.serverTimestamp();
        const nextStatus: SettlementBatchStatus = report.passed
          ? batch.status === 'RECONCILIATION_REQUIRED'
            ? 'DRAFT'
            : batch.status
          : 'RECONCILIATION_REQUIRED';

        tx.update(bRef, {
          status: nextStatus,
          reconciliationPassed: report.passed,
          lastReconciliationReport: report,
          updatedAt: serverTs,
        });

        const evt = makeEvent({
          batchId,
          workspaceId,
          eventType: report.passed ? 'RECONCILED' : 'RECONCILIATION_FAILED',
          fromStatus: batch.status,
          toStatus: nextStatus,
          actor,
          correlationId: ctx.correlationId,
          reason: report.passed ? undefined : report.discrepancies.join('; ').slice(0, 400),
          serverTs,
        });
        tx.create(db.doc(`workspaces/${workspaceId}/settlementEvents/${evt.eventId}`), evt);

        if (!report.passed) {
          const audit = buildAuditRecordForTransaction(
            {
              eventType: 'SETTLEMENT_RECONCILIATION_FAILED',
              category: 'FINANCIAL',
              actorUid: actor.uid,
              actorRole: actor.role,
              workspaceId,
              targetType: 'SETTLEMENT_BATCH',
              targetId: batchId,
              action: 'RECONCILE_SETTLEMENT_BATCH',
              outcome: 'FAILED',
              correlationId: ctx.correlationId,
              idempotencyRecordId: ctx.idempotencyRecordId,
              metadata: {
                discrepancyCount: report.discrepancies.length,
              },
            },
            serverTs
          );
          tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);
        }

        if (idemRef && idemSnap && idemSnap.exists && idemSnap.data()?.status !== 'COMPLETED') {
          tx.update(idemRef, {
            status: 'COMPLETED',
            statusCode: 200,
            responseBody: { success: true, data: report },
            updatedAtMs: nowMs,
          });
        }

        return report;
      });
    },

    async submitBatch(
      actor: ServerOrgMembership,
      batchId: string,
      ctx: SettlementOperationContext
    ): Promise<SettlementBatchRecord> {
      const nowMs = Date.now();
      const workspaceId = actor.workspaceId;

      return db.runTransaction(async (tx) => {
        const bRef = batchRef(workspaceId, batchId);
        const idemRef = ctx.idempotencyRecordId
          ? idempotencyRef(workspaceId, ctx.idempotencyRecordId)
          : null;
        const headerSnaps = idemRef ? await tx.getAll(bRef, idemRef) : await tx.getAll(bRef);
        const bSnap = headerSnaps[0];
        const idemSnap = idemRef ? headerSnaps[1] : null;
        if (!bSnap.exists) throw settlementNotFoundError(batchId);

        const batch = bSnap.data() as SettlementBatchRecord;
        assertManagementAuthority(actor, batch.orgUnitId);

        if (batch.status === 'RECONCILIATION_REQUIRED') {
          throw settlementBusinessError(
            'Batch has reconciliation discrepancies and cannot be submitted.'
          );
        }
        if (batch.status !== 'DRAFT') {
          throw settlementConflictError(
            `Settlement batch "${batchId}" cannot be submitted from status "${batch.status}".`
          );
        }

        const serverTs = FieldValue.serverTimestamp();
        tx.update(bRef, {
          status: 'PENDING_APPROVAL',
          submittedByUid: actor.uid,
          updatedAt: serverTs,
        });

        const evt = makeEvent({
          batchId,
          workspaceId,
          eventType: 'SUBMITTED',
          fromStatus: 'DRAFT',
          toStatus: 'PENDING_APPROVAL',
          actor,
          correlationId: ctx.correlationId,
          serverTs,
        });
        tx.create(db.doc(`workspaces/${workspaceId}/settlementEvents/${evt.eventId}`), evt);

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'SETTLEMENT_SUBMITTED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId,
            targetType: 'SETTLEMENT_BATCH',
            targetId: batchId,
            action: 'SUBMIT_SETTLEMENT_BATCH',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
          },
          serverTs
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const updated: SettlementBatchRecord = {
          ...batch,
          status: 'PENDING_APPROVAL',
          submittedByUid: actor.uid,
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

    async approveBatch(
      actor: ServerOrgMembership,
      batchId: string,
      ctx: SettlementOperationContext
    ): Promise<SettlementBatchRecord> {
      const nowMs = Date.now();
      const workspaceId = actor.workspaceId;

      return db.runTransaction(async (tx) => {
        const bRef = batchRef(workspaceId, batchId);
        const idemRef = ctx.idempotencyRecordId
          ? idempotencyRef(workspaceId, ctx.idempotencyRecordId)
          : null;
        const headerSnaps = idemRef ? await tx.getAll(bRef, idemRef) : await tx.getAll(bRef);
        const bSnap = headerSnaps[0];
        const idemSnap = idemRef ? headerSnaps[1] : null;
        if (!bSnap.exists) throw settlementNotFoundError(batchId);

        const batch = bSnap.data() as SettlementBatchRecord;
        assertManagementAuthority(actor, batch.orgUnitId);

        if (actor.uid === batch.createdByUid || batch.beneficiaryUids.includes(actor.uid)) {
          throw settlementForbiddenError(
            'Self-approval of own created or beneficiary settlement batch is forbidden.'
          );
        }
        if (batch.status === 'RECONCILIATION_REQUIRED' || !batch.reconciliationPassed) {
          throw settlementBusinessError(
            'Settlement batch must pass reconciliation before approval.'
          );
        }
        if (batch.status !== 'PENDING_APPROVAL') {
          throw settlementConflictError(
            `Settlement batch "${batchId}" cannot be approved from status "${batch.status}".`
          );
        }

        const serverTs = FieldValue.serverTimestamp();
        tx.update(bRef, {
          status: 'APPROVED',
          approvedByUid: actor.uid,
          updatedAt: serverTs,
        });

        const evt = makeEvent({
          batchId,
          workspaceId,
          eventType: 'APPROVED',
          fromStatus: 'PENDING_APPROVAL',
          toStatus: 'APPROVED',
          actor,
          correlationId: ctx.correlationId,
          serverTs,
        });
        tx.create(db.doc(`workspaces/${workspaceId}/settlementEvents/${evt.eventId}`), evt);

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'SETTLEMENT_APPROVED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId,
            targetType: 'SETTLEMENT_BATCH',
            targetId: batchId,
            action: 'APPROVE_SETTLEMENT_BATCH',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            metadata: {
              totalGrossAmountPaise: batch.totalGrossAmountPaise,
            },
          },
          serverTs
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const updated: SettlementBatchRecord = {
          ...batch,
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

    async rejectBatch(
      actor: ServerOrgMembership,
      batchId: string,
      input: { reason: string },
      ctx: SettlementOperationContext
    ): Promise<SettlementBatchRecord> {
      const nowMs = Date.now();
      const workspaceId = actor.workspaceId;

      return db.runTransaction(async (tx) => {
        const bRef = batchRef(workspaceId, batchId);
        const idemRef = ctx.idempotencyRecordId
          ? idempotencyRef(workspaceId, ctx.idempotencyRecordId)
          : null;
        const headerSnaps = idemRef ? await tx.getAll(bRef, idemRef) : await tx.getAll(bRef);
        const bSnap = headerSnaps[0];
        const idemSnap = idemRef ? headerSnaps[1] : null;
        if (!bSnap.exists) throw settlementNotFoundError(batchId);

        const batch = bSnap.data() as SettlementBatchRecord;
        assertManagementAuthority(actor, batch.orgUnitId);

        if (batch.status !== 'PENDING_APPROVAL' && batch.status !== 'DRAFT' && batch.status !== 'RECONCILIATION_REQUIRED') {
          throw settlementConflictError(
            `Settlement batch "${batchId}" cannot be rejected from status "${batch.status}".`
          );
        }

        const serverTs = FieldValue.serverTimestamp();
        tx.update(bRef, {
          status: 'REJECTED',
          rejectedByUid: actor.uid,
          rejectionReason: input.reason,
          updatedAt: serverTs,
        });

        for (const id of batch.ledgerEntryIds) {
          tx.delete(db.doc(`workspaces/${workspaceId}/settlementLedgerLocks/${id}`));
        }

        const evt = makeEvent({
          batchId,
          workspaceId,
          eventType: 'REJECTED',
          fromStatus: batch.status,
          toStatus: 'REJECTED',
          actor,
          correlationId: ctx.correlationId,
          reason: input.reason,
          serverTs,
        });
        tx.create(db.doc(`workspaces/${workspaceId}/settlementEvents/${evt.eventId}`), evt);

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'SETTLEMENT_REJECTED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId,
            targetType: 'SETTLEMENT_BATCH',
            targetId: batchId,
            action: 'REJECT_SETTLEMENT_BATCH',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            metadata: { reason: input.reason },
          },
          serverTs
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const updated: SettlementBatchRecord = {
          ...batch,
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

    async getBatch(actor: ServerOrgMembership, batchId: string): Promise<SettlementBatchRecord> {
      const snap = await batchRef(actor.workspaceId, batchId).get();
      if (!snap.exists) throw settlementNotFoundError(batchId);
      const batch = snap.data() as SettlementBatchRecord;
      assertManagementAuthority(actor, batch.orgUnitId);
      return batch;
    },

    async listBatches(
      actor: ServerOrgMembership,
      opts: { limit: number }
    ): Promise<SettlementBatchRecord[]> {
      assertManagementAuthority(actor);
      const base = db.collection(`workspaces/${actor.workspaceId}/settlementBatches`);
      const q =
        actor.role === 'SENIOR_MANAGEMENT' && actor.orgUnitId
          ? base.where('orgUnitId', '==', actor.orgUnitId).limit(opts.limit)
          : base.limit(opts.limit);
      const snap = await q.get();
      return snap.docs.map((d) => d.data() as SettlementBatchRecord);
    },
  };
}
