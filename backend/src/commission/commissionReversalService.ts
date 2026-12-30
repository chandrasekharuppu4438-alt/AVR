import { FieldValue, Firestore } from 'firebase-admin/firestore';
import { buildAuditRecordForTransaction } from '../audit/auditService.js';
import { ServerOrgMembership } from '../middleware/orgRoleMiddleware.js';
import { WalletTransactionRecord } from '../wallet/walletTypes.js';
import {
  commissionConflictError,
  commissionForbiddenError,
  commissionNotFoundError,
} from './commissionErrors.js';
import { COMMISSION_LEDGER_SCHEMA_VERSION, deterministicWalletTxId } from './commissionLedgerService.js';
import { CommissionLedgerEntry, CommissionOperationContext } from './commissionTypes.js';

export function createCommissionReversalService(db: Firestore) {
  function idempotencyRef(workspaceId: string, recordId: string) {
    return db.doc(`workspaces/${workspaceId}/idempotencyKeys/${recordId}`);
  }

  return {
    /**
     * Append-only reversal: NEVER deletes or overwrites the original ledger entry.
     * Creates a new COMMISSION_REVERSAL ledger entry + DEBIT walletTransaction +
     * commissionReversals/{originalId} lock + FINANCIAL audit log in one transaction.
     */
    async reverseLedgerEntry(
      actor: ServerOrgMembership,
      originalLedgerEntryId: string,
      input: { reason: string },
      ctx: CommissionOperationContext
    ): Promise<CommissionLedgerEntry> {
      const nowMs = Date.now();
      const workspaceId = actor.workspaceId;

      if (actor.role !== 'CHAIRMAN' && actor.role !== 'SENIOR_MANAGEMENT') {
        throw commissionForbiddenError(
          `Role "${actor.role}" is not authorized to reverse commission ledger entries.`
        );
      }

      return db.runTransaction(async (tx) => {
        const origRef = db.doc(
          `workspaces/${workspaceId}/commissionLedger/${originalLedgerEntryId}`
        );
        const lockRef = db.doc(
          `workspaces/${workspaceId}/commissionReversals/${originalLedgerEntryId}`
        );
        const idemRef = ctx.idempotencyRecordId
          ? idempotencyRef(workspaceId, ctx.idempotencyRecordId)
          : null;

        // Batch point-document reads into a single atomic RPC to avoid parallel tx.get races
        const initialSnaps = idemRef
          ? await tx.getAll(origRef, lockRef, idemRef)
          : await tx.getAll(origRef, lockRef);
        const origSnap = initialSnaps[0];
        const lockSnap = initialSnaps[1];
        const idemSnap = idemRef ? initialSnaps[2] : null;

        if (!origSnap.exists) {
          throw commissionNotFoundError(originalLedgerEntryId);
        }

        const original = origSnap.data() as CommissionLedgerEntry;
        if (original.workspaceId !== workspaceId) {
          throw commissionForbiddenError('Cross-workspace commission reversal is forbidden.');
        }

        if (
          actor.role === 'SENIOR_MANAGEMENT' &&
          (!actor.orgUnitId || original.orgUnitId !== actor.orgUnitId)
        ) {
          throw commissionForbiddenError(
            'Commission entry is outside your authorized Senior Management organization unit.'
          );
        }

        if (
          actor.uid === original.beneficiaryUid ||
          (actor.memberId && actor.memberId === original.beneficiaryMemberId)
        ) {
          throw commissionForbiddenError('Self-reversal of own commission entry is forbidden.');
        }

        if (original.entryType !== 'COMMISSION_CREDIT') {
          throw commissionConflictError('Only COMMISSION_CREDIT entries can be reversed.');
        }

        if (lockSnap.exists || original.status === 'REVERSED') {
          throw commissionConflictError(
            `Commission ledger entry "${originalLedgerEntryId}" has already been reversed.`
          );
        }

        const reversalEntryId = `rev_${originalLedgerEntryId}`;
        const walletTxId = deterministicWalletTxId(workspaceId, reversalEntryId);
        const serverTs = FieldValue.serverTimestamp();

        const reversalEntry: CommissionLedgerEntry = {
          ledgerEntryId: reversalEntryId,
          workspaceId,
          bookingId: original.bookingId,
          paymentId: original.paymentId,
          sourceCollectionEventId: original.sourceCollectionEventId,
          beneficiaryUid: original.beneficiaryUid,
          beneficiaryMemberId: original.beneficiaryMemberId,
          beneficiaryRole: original.beneficiaryRole,
          beneficiaryCadre: original.beneficiaryCadre,
          commissionRateColumn: original.commissionRateColumn,
          commissionRatePerSqYd: original.commissionRatePerSqYd,
          plotAreaSqYd: original.plotAreaSqYd,
          applicableBaseAmountPaise: original.applicableBaseAmountPaise,
          cumulativeEntitlement: original.cumulativeEntitlement,
          previousEligibleEntitlement: original.previousEligibleEntitlement,
          differentialPercentage: original.differentialPercentage,
          commissionAmountPaise: -Math.abs(original.commissionAmountPaise),
          entryType: 'COMMISSION_REVERSAL',
          status: 'REVERSED',
          originalLedgerEntryId,
          reversalReason: input.reason,
          ...(ctx.idempotencyRecordId ? { idempotencyRecordId: ctx.idempotencyRecordId } : {}),
          calculationVersion: original.calculationVersion,
          calculationReference: `REV-${original.calculationReference}`,
          ...(original.teamId ? { teamId: original.teamId } : {}),
          ...(original.orgUnitId ? { orgUnitId: original.orgUnitId } : {}),
          ...(original.managerUid ? { managerUid: original.managerUid } : {}),
          ...(original.seniorManagementUid
            ? { seniorManagementUid: original.seniorManagementUid }
            : {}),
          createdAt: serverTs,
          createdBy: actor.uid,
          correlationId: ctx.correlationId,
          schemaVersion: COMMISSION_LEDGER_SCHEMA_VERSION,
        };

        const walletTx: WalletTransactionRecord = {
          walletTransactionId: walletTxId,
          workspaceId,
          beneficiaryUid: original.beneficiaryUid,
          beneficiaryMemberId: original.beneficiaryMemberId,
          ledgerEntryId: reversalEntryId,
          originalLedgerEntryId,
          transactionType: 'COMMISSION_REVERSAL',
          amountPaise: -Math.abs(original.commissionAmountPaise),
          direction: 'DEBIT',
          status: 'POSTED',
          ...(original.teamId ? { teamId: original.teamId } : {}),
          ...(original.orgUnitId ? { orgUnitId: original.orgUnitId } : {}),
          ...(original.managerUid ? { managerUid: original.managerUid } : {}),
          createdAt: serverTs,
          correlationId: ctx.correlationId,
          ...(ctx.idempotencyRecordId ? { idempotencyRecordId: ctx.idempotencyRecordId } : {}),
          schemaVersion: COMMISSION_LEDGER_SCHEMA_VERSION,
        };

        // Original ledger entry is preserved untouched; reversal entry + lock + wallet debit created atomically
        tx.create(
          db.doc(`workspaces/${workspaceId}/commissionLedger/${reversalEntryId}`),
          reversalEntry
        );
        tx.create(lockRef, {
          originalLedgerEntryId,
          reversalEntryId,
          reversedByUid: actor.uid,
          reason: input.reason,
          createdAt: serverTs,
        });
        tx.create(
          db.doc(`workspaces/${workspaceId}/walletTransactions/${walletTxId}`),
          walletTx
        );

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'COMMISSION_LEDGER_REVERSED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId,
            targetType: 'COMMISSION_LEDGER',
            targetId: originalLedgerEntryId,
            action: 'REVERSE_COMMISSION_LEDGER',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            requestFingerprint: ctx.requestFingerprint,
            metadata: {
              reversalEntryId,
              beneficiaryUid: original.beneficiaryUid,
              amountPaise: Math.abs(original.commissionAmountPaise),
              reason: input.reason,
            },
          },
          serverTs
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        if (idemRef && idemSnap && idemSnap.exists && idemSnap.data()?.status !== 'COMPLETED') {
          tx.update(idemRef, {
            status: 'COMPLETED',
            statusCode: 200,
            responseBody: {
              success: true,
              data: {
                ...reversalEntry,
                createdAt: nowMs,
              },
            },
            updatedAtMs: nowMs,
          });
        }

        return reversalEntry;
      });
    },
  };
}
