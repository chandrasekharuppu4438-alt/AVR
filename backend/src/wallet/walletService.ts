import { Firestore } from 'firebase-admin/firestore';
import { CommissionLedgerEntry } from '../commission/commissionTypes.js';
import { ServerOrgMembership } from '../middleware/orgRoleMiddleware.js';
import { walletForbiddenError } from './walletErrors.js';
import { computeDerivedWalletSummary } from './walletSummaryService.js';
import { WalletSummaryProjection, WalletTransactionRecord } from './walletTypes.js';

export function createWalletService(db: Firestore) {
  async function assertWalletReadScope(
    actor: ServerOrgMembership,
    targetUid: string
  ): Promise<void> {
    if (actor.role === 'CUSTOMER') {
      throw walletForbiddenError('Customers cannot access agent wallet records.');
    }
    if (actor.uid === targetUid) {
      return;
    }
    if (actor.role === 'CHAIRMAN') {
      return;
    }
    if (actor.role === 'AGENT') {
      throw walletForbiddenError('Agents can only view their own wallet.');
    }

    const memberSnap = await db
      .doc(`workspaces/${actor.workspaceId}/members/${targetUid}`)
      .get();
    if (!memberSnap.exists) {
      throw walletForbiddenError('Target member is not in your authorized scope.');
    }
    const memberData = memberSnap.data() as Record<string, unknown>;

    if (actor.role === 'SENIOR_MANAGEMENT') {
      if (!actor.orgUnitId || memberData.orgUnitId !== actor.orgUnitId) {
        throw walletForbiddenError(
          'Target wallet is outside your Senior Management organization unit.'
        );
      }
      return;
    }

    if (actor.role === 'MANAGER') {
      if (
        !actor.teamId ||
        memberData.teamId !== actor.teamId ||
        memberData.managerUid !== actor.uid
      ) {
        throw walletForbiddenError('Target wallet is outside your Manager team scope.');
      }
      return;
    }

    throw walletForbiddenError('Unauthorized wallet access.');
  }

  return {
    async getWalletSummary(
      actor: ServerOrgMembership,
      targetUid: string
    ): Promise<WalletSummaryProjection> {
      await assertWalletReadScope(actor, targetUid);

      const [ledgerSnap, walletSnap] = await Promise.all([
        db
          .collection(`workspaces/${actor.workspaceId}/commissionLedger`)
          .where('beneficiaryUid', '==', targetUid)
          .limit(200)
          .get(),
        db
          .collection(`workspaces/${actor.workspaceId}/walletTransactions`)
          .where('beneficiaryUid', '==', targetUid)
          .limit(200)
          .get(),
      ]);

      const ledgerEntries = ledgerSnap.docs.map((d) => d.data() as CommissionLedgerEntry);
      const walletTransactions = walletSnap.docs.map(
        (d) => d.data() as WalletTransactionRecord
      );

      return computeDerivedWalletSummary({
        workspaceId: actor.workspaceId,
        beneficiaryUid: targetUid,
        ledgerEntries,
        walletTransactions,
      });
    },

    async getWalletTransactions(
      actor: ServerOrgMembership,
      targetUid: string,
      opts: { limit: number }
    ): Promise<WalletTransactionRecord[]> {
      await assertWalletReadScope(actor, targetUid);

      const snap = await db
        .collection(`workspaces/${actor.workspaceId}/walletTransactions`)
        .where('beneficiaryUid', '==', targetUid)
        .limit(opts.limit)
        .get();

      return snap.docs.map((d) => d.data() as WalletTransactionRecord);
    },
  };
}
