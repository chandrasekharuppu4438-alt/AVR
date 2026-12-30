import crypto from 'node:crypto';
import { FieldValue, Firestore } from 'firebase-admin/firestore';
import { buildAuditRecordForTransaction } from '../audit/auditService.js';
import { assertBookingManagementAuthority } from '../booking/bookingService.js';
import { BookingRecord } from '../booking/bookingTypes.js';
import { PaiseAmount } from '../finance/moneyMathAdapter.js';
import { ServerOrgMembership } from '../middleware/orgRoleMiddleware.js';
import { PaymentRecord } from '../payment/paymentTypes.js';
import { WalletTransactionRecord } from '../wallet/walletTypes.js';
import {
  buildOrderedSponsorChain,
  calculateIncrementalCommission,
} from './commissionEngineAdapter.js';
import {
  commissionBusinessError,
  commissionConflictError,
  commissionForbiddenError,
  commissionNotFoundError,
} from './commissionErrors.js';
import {
  CommissionLedgerEntry,
  CommissionMemberNode,
  CommissionOperationContext,
  CommissionProcessingEvent,
} from './commissionTypes.js';

export const COMMISSION_LEDGER_SCHEMA_VERSION = '1.0.0';

export function deterministicLedgerEntryId(
  workspaceId: string,
  paymentId: string,
  beneficiaryUid: string
): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${workspaceId}|${paymentId}|${beneficiaryUid}`)
    .digest('hex')
    .slice(0, 28);
  return `led_${hash}`;
}

export function deterministicWalletTxId(workspaceId: string, ledgerEntryId: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${workspaceId}|${ledgerEntryId}`)
    .digest('hex')
    .slice(0, 28);
  return `wtx_${hash}`;
}

export function canReadCommissionEntry(
  actor: ServerOrgMembership,
  entry: CommissionLedgerEntry
): boolean {
  if (entry.workspaceId !== actor.workspaceId) return false;
  switch (actor.role) {
    case 'CHAIRMAN':
      return true;
    case 'SENIOR_MANAGEMENT':
      return Boolean(actor.orgUnitId) && entry.orgUnitId === actor.orgUnitId;
    case 'MANAGER':
      return (
        entry.beneficiaryUid === actor.uid ||
        (Boolean(actor.teamId) &&
          entry.teamId === actor.teamId &&
          entry.managerUid === actor.uid)
      );
    case 'AGENT':
      return entry.beneficiaryUid === actor.uid;
    case 'CUSTOMER':
    default:
      return false;
  }
}

export function createCommissionLedgerService(db: Firestore) {
  function idempotencyRef(workspaceId: string, recordId: string) {
    return db.doc(`workspaces/${workspaceId}/idempotencyKeys/${recordId}`);
  }

  return {
    /**
     * Atomically processes a VERIFIED payment into append-only commissionLedger +
     * walletTransactions + commissionProcessingEvents + financialAuditLogs.
     * Exposes NO update or delete methods on ledger entries.
     */
    async processVerifiedPayment(
      actor: ServerOrgMembership,
      input: { paymentId: string },
      ctx: CommissionOperationContext
    ): Promise<{
      processingEvent: CommissionProcessingEvent;
      createdEntries: CommissionLedgerEntry[];
    }> {
      const nowMs = Date.now();
      const workspaceId = actor.workspaceId;

      return db.runTransaction(async (tx) => {
        const paymentRef = db.doc(`workspaces/${workspaceId}/payments/${input.paymentId}`);
        const procEventRef = db.doc(
          `workspaces/${workspaceId}/commissionProcessingEvents/${input.paymentId}`
        );
        const membersCol = db.collection(`workspaces/${workspaceId}/members`);
        const idemRef = ctx.idempotencyRecordId
          ? idempotencyRef(workspaceId, ctx.idempotencyRecordId)
          : null;

        const initialSnaps = idemRef
          ? await tx.getAll(paymentRef, procEventRef, idemRef)
          : await tx.getAll(paymentRef, procEventRef);
        const pSnap = initialSnaps[0];
        const procSnap = initialSnaps[1];
        const idemSnap = idemRef ? initialSnaps[2] : null;

        if (!pSnap.exists) {
          throw commissionNotFoundError(input.paymentId);
        }
        const payment = pSnap.data() as PaymentRecord;
        if (payment.workspaceId && payment.workspaceId !== workspaceId) {
          throw commissionForbiddenError('Cross-workspace commission processing is forbidden.');
        }
        if (payment.status !== 'VERIFIED') {
          throw commissionConflictError(
            `Payment "${input.paymentId}" is in status "${payment.status}". Only VERIFIED payments generate commissions.`
          );
        }
        if (procSnap.exists) {
          throw commissionConflictError(
            `Payment "${input.paymentId}" has already been processed for commission.`
          );
        }

        const bookingRef = db.doc(`workspaces/${workspaceId}/bookings/${payment.bookingId}`);
        const bookingLedgerQuery = db
          .collection(`workspaces/${workspaceId}/commissionLedger`)
          .where('bookingId', '==', payment.bookingId);
        const bookingPaymentsQuery = db
          .collection(`workspaces/${workspaceId}/payments`)
          .where('bookingId', '==', payment.bookingId);

        // Execute remaining document and query reads sequentially within the transaction
        // so sibling RPCs never race a server-aborted transaction with INVALID_ARGUMENT.
        const bSnap = await tx.get(bookingRef);

        if (!bSnap.exists) {
          throw commissionBusinessError('Linked booking record does not exist.');
        }
        const booking = bSnap.data() as BookingRecord;

        assertBookingManagementAuthority(actor, booking);

        if (booking.status !== 'APPROVED' && booking.status !== 'CONFIRMED') {
          throw commissionConflictError(
            `Booking "${booking.bookingId}" in status "${booking.status}" is not eligible for commission posting.`
          );
        }

        const membersSnap = await tx.get(membersCol);
        const existingLedgerSnap = await tx.get(bookingLedgerQuery);
        const bookingPaymentsSnap = await tx.get(bookingPaymentsQuery);

        const memberNodes: CommissionMemberNode[] = [];
        for (const doc of membersSnap.docs) {
          const d = doc.data() as Record<string, unknown>;
          if (d.status !== 'ACTIVE' || typeof d.memberId !== 'string' || typeof d.rank !== 'string') {
            continue;
          }
          memberNodes.push({
            uid: String(d.uid ?? doc.id),
            memberId: d.memberId,
            name: String(d.name ?? d.memberId),
            role: d.role as CommissionMemberNode['role'],
            rank: d.rank as CommissionMemberNode['rank'],
            parentMemberId: typeof d.parentMemberId === 'string' ? d.parentMemberId : null,
            teamId: typeof d.teamId === 'string' ? d.teamId : booking.teamId,
            orgUnitId: typeof d.orgUnitId === 'string' ? d.orgUnitId : booking.orgUnitId,
            managerUid: typeof d.managerUid === 'string' ? d.managerUid : booking.managerUid,
            seniorManagementUid:
              typeof d.seniorManagementUid === 'string'
                ? d.seniorManagementUid
                : booking.seniorManagementUid,
            status: 'ACTIVE',
          });
        }

        const orderedChain = buildOrderedSponsorChain(
          booking.agentMemberId,
          memberNodes,
          booking.sponsorChainIds
        );
        if (orderedChain.length === 0) {
          throw commissionBusinessError(
            `Unable to resolve active sponsor hierarchy for agent "${booking.agentMemberId}".`
          );
        }

        // Sum previously allocated non-reversed credits per member for this booking
        const prevAllocatedByMemberId = new Map<string, PaiseAmount>();
        for (const doc of existingLedgerSnap.docs) {
          const entry = doc.data() as CommissionLedgerEntry;
          if (entry.entryType === 'COMMISSION_CREDIT' && entry.status !== 'REVERSED') {
            prevAllocatedByMemberId.set(
              entry.beneficiaryMemberId,
              (prevAllocatedByMemberId.get(entry.beneficiaryMemberId) ?? 0) + entry.commissionAmountPaise
            );
          }
        }

        // Authoritative cumulative verified paid amount across all VERIFIED payments for this booking
        let cumulativeVerifiedPaidRupees = 0;
        for (const pDoc of bookingPaymentsSnap.docs) {
          const p = pDoc.data() as PaymentRecord;
          if (p.status === 'VERIFIED' && p.amount > 0) {
            cumulativeVerifiedPaidRupees += p.amount;
          }
        }
        if (cumulativeVerifiedPaidRupees <= 0) {
          throw commissionBusinessError('No verified payment amount found for booking.');
        }

        const calc = calculateIncrementalCommission({
          areaSqYd: booking.areaSqYd,
          rateColumn: booking.rateColumn,
          agreementAmountRupees: booking.agreementAmount,
          cumulativeVerifiedPaidRupees,
          orderedChain,
          previouslyAllocatedByMemberId: prevAllocatedByMemberId,
        });

        const serverTs = FieldValue.serverTimestamp();
        const createdEntries: CommissionLedgerEntry[] = [];
        const createdWalletTxs: WalletTransactionRecord[] = [];
        const calcRef = `CALC-${booking.bookingId}-${payment.paymentId}`;

        for (const item of calc.items) {
          if (item.member.rank === 'CC' || item.deltaAllocatedPaise <= 0) {
            continue;
          }

          const ledgerEntryId = deterministicLedgerEntryId(
            workspaceId,
            payment.paymentId,
            item.member.uid
          );
          const walletTransactionId = deterministicWalletTxId(workspaceId, ledgerEntryId);

          const ledgerEntry: CommissionLedgerEntry = {
            ledgerEntryId,
            workspaceId,
            bookingId: booking.bookingId,
            paymentId: payment.paymentId,
            sourceCollectionEventId: payment.paymentId,
            beneficiaryUid: item.member.uid,
            beneficiaryMemberId: item.member.memberId,
            beneficiaryRole: item.member.role,
            beneficiaryCadre: item.member.rank,
            commissionRateColumn: booking.rateColumn,
            commissionRatePerSqYd: booking.rateColumn,
            plotAreaSqYd: booking.areaSqYd,
            applicableBaseAmountPaise: calc.cumulativeEligiblePoolPaise,
            cumulativeEntitlement: item.cumulativeEntitlement,
            previousEligibleEntitlement: item.previousEligibleEntitlement,
            differentialPercentage: item.differentialPercentage,
            commissionAmountPaise: item.deltaAllocatedPaise,
            entryType: 'COMMISSION_CREDIT',
            status: 'APPROVED',
            ...(ctx.idempotencyRecordId ? { idempotencyRecordId: ctx.idempotencyRecordId } : {}),
            calculationVersion: calc.calculationVersion,
            calculationReference: calcRef,
            ...(item.member.teamId ? { teamId: item.member.teamId } : {}),
            ...(item.member.orgUnitId ? { orgUnitId: item.member.orgUnitId } : {}),
            ...(item.member.managerUid ? { managerUid: item.member.managerUid } : {}),
            ...(item.member.seniorManagementUid
              ? { seniorManagementUid: item.member.seniorManagementUid }
              : {}),
            createdAt: serverTs,
            createdBy: actor.uid,
            correlationId: ctx.correlationId,
            schemaVersion: COMMISSION_LEDGER_SCHEMA_VERSION,
          };

          const walletTx: WalletTransactionRecord = {
            walletTransactionId,
            workspaceId,
            beneficiaryUid: item.member.uid,
            beneficiaryMemberId: item.member.memberId,
            ledgerEntryId,
            transactionType: 'COMMISSION_CREDIT',
            amountPaise: item.deltaAllocatedPaise,
            direction: 'CREDIT',
            status: 'POSTED',
            ...(item.member.teamId ? { teamId: item.member.teamId } : {}),
            ...(item.member.orgUnitId ? { orgUnitId: item.member.orgUnitId } : {}),
            ...(item.member.managerUid ? { managerUid: item.member.managerUid } : {}),
            createdAt: serverTs,
            correlationId: ctx.correlationId,
            ...(ctx.idempotencyRecordId ? { idempotencyRecordId: ctx.idempotencyRecordId } : {}),
            schemaVersion: COMMISSION_LEDGER_SCHEMA_VERSION,
          };

          createdEntries.push(ledgerEntry);
          createdWalletTxs.push(walletTx);
        }

        const processingEvent: CommissionProcessingEvent = {
          sourceCollectionEventId: payment.paymentId,
          workspaceId,
          bookingId: booking.bookingId,
          paymentId: payment.paymentId,
          collectionRatioBps: calc.collectionRatioBps,
          cumulativeEligiblePoolPaise: calc.cumulativeEligiblePoolPaise,
          deltaDistributedPaise: calc.totalDeltaDistributedPaise,
          companyRetainedPaise: calc.companyRetainedTotalPaise,
          ledgerEntryIds: createdEntries.map((e) => e.ledgerEntryId),
          processedByUid: actor.uid,
          createdAt: serverTs,
          correlationId: ctx.correlationId,
        };

        // All writes execute after all reads
        for (const entry of createdEntries) {
          tx.create(
            db.doc(`workspaces/${workspaceId}/commissionLedger/${entry.ledgerEntryId}`),
            entry
          );
        }
        for (const wtx of createdWalletTxs) {
          tx.create(
            db.doc(`workspaces/${workspaceId}/walletTransactions/${wtx.walletTransactionId}`),
            wtx
          );
        }
        tx.create(procEventRef, processingEvent);

        const audit = buildAuditRecordForTransaction(
          {
            eventType: 'COMMISSION_LEDGER_CREATED',
            category: 'FINANCIAL',
            actorUid: actor.uid,
            actorRole: actor.role,
            workspaceId,
            targetType: 'COMMISSION_PROCESSING',
            targetId: payment.paymentId,
            action: 'POST_VERIFIED_PAYMENT_COMMISSION',
            outcome: 'ALLOWED',
            correlationId: ctx.correlationId,
            idempotencyRecordId: ctx.idempotencyRecordId,
            requestFingerprint: ctx.requestFingerprint,
            metadata: {
              bookingId: booking.bookingId,
              collectionRatioBps: calc.collectionRatioBps,
              deltaDistributedPaise: calc.totalDeltaDistributedPaise,
              entriesCount: createdEntries.length,
            },
          },
          serverTs
        );
        tx.create(db.collection(audit.collectionPath).doc(audit.eventId), audit.record);

        const responsePayload = {
          success: true,
          data: {
            processingEvent: {
              ...processingEvent,
              createdAt: nowMs,
            },
            entriesCount: createdEntries.length,
            ledgerEntryIds: processingEvent.ledgerEntryIds,
          },
        };

        if (idemRef && idemSnap && idemSnap.exists && idemSnap.data()?.status !== 'COMPLETED') {
          tx.update(idemRef, {
            status: 'COMPLETED',
            statusCode: 201,
            responseBody: responsePayload,
            updatedAtMs: nowMs,
          });
        }

        return { processingEvent, createdEntries };
      });
    },

    async getLedgerEntry(
      actor: ServerOrgMembership,
      ledgerEntryId: string
    ): Promise<CommissionLedgerEntry> {
      const snap = await db
        .doc(`workspaces/${actor.workspaceId}/commissionLedger/${ledgerEntryId}`)
        .get();
      if (!snap.exists) {
        throw commissionNotFoundError(ledgerEntryId);
      }
      const entry = snap.data() as CommissionLedgerEntry;
      if (!canReadCommissionEntry(actor, entry)) {
        throw commissionForbiddenError('You are not authorized to view this commission entry.');
      }
      return entry;
    },

    async getBeneficiarySummary(actor: ServerOrgMembership, beneficiaryUid: string) {
      if (actor.role === 'CUSTOMER') {
        throw commissionForbiddenError('Customers cannot access internal commission records.');
      }
      if (actor.role === 'AGENT' && actor.uid !== beneficiaryUid) {
        throw commissionForbiddenError('Agents can only view their own commission summary.');
      }

      const snap = await db
        .collection(`workspaces/${actor.workspaceId}/commissionLedger`)
        .where('beneficiaryUid', '==', beneficiaryUid)
        .limit(200)
        .get();

      const entries = snap.docs.map((d) => d.data() as CommissionLedgerEntry);

      if (actor.role === 'MANAGER' && actor.uid !== beneficiaryUid) {
        const outOfScope = entries.some(
          (e) => !actor.teamId || e.teamId !== actor.teamId || e.managerUid !== actor.uid
        );
        if (outOfScope || (entries.length === 0 && !actor.teamId)) {
          throw commissionForbiddenError('Beneficiary is outside your Manager team scope.');
        }
      }
      if (actor.role === 'SENIOR_MANAGEMENT' && actor.uid !== beneficiaryUid) {
        const outOfScope = entries.some((e) => !actor.orgUnitId || e.orgUnitId !== actor.orgUnitId);
        if (outOfScope) {
          throw commissionForbiddenError(
            'Beneficiary is outside your Senior Management organization unit.'
          );
        }
      }

      let totalCreditsPaise = 0;
      let totalReversalsPaise = 0;
      for (const e of entries) {
        if (e.entryType === 'COMMISSION_CREDIT') {
          totalCreditsPaise += e.commissionAmountPaise;
        } else if (e.entryType === 'COMMISSION_REVERSAL') {
          totalReversalsPaise += Math.abs(e.commissionAmountPaise);
        }
      }

      return {
        workspaceId: actor.workspaceId,
        beneficiaryUid,
        entryCount: entries.length,
        totalCreditsPaise,
        totalReversalsPaise,
        netCommissionPaise: totalCreditsPaise - totalReversalsPaise,
      };
    },
  };
}
