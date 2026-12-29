import { CommissionLedgerEntry } from '../commission/commissionTypes.js';
import { WalletSummaryProjection, WalletTransactionRecord } from './walletTypes.js';

/**
 * Computes derived wallet summary strictly from immutable `commissionLedger` and
 * `walletTransactions` records. Zero mutable balance fields are trusted or stored.
 * Payout availability (`availableAmountPaise`) remains locked (`null`) pending DEC-02/DEC-03.
 */
export function computeDerivedWalletSummary(input: {
  workspaceId: string;
  beneficiaryUid: string;
  ledgerEntries: CommissionLedgerEntry[];
  walletTransactions: WalletTransactionRecord[];
}): WalletSummaryProjection {
  let ledgerCreditsPaise = 0;
  let ledgerReversalsPaise = 0;
  let ledgerAdjustmentsPaise = 0;

  for (const entry of input.ledgerEntries) {
    if (entry.entryType === 'COMMISSION_CREDIT') {
      ledgerCreditsPaise += entry.commissionAmountPaise;
    } else if (entry.entryType === 'COMMISSION_REVERSAL') {
      ledgerReversalsPaise += Math.abs(entry.commissionAmountPaise);
    } else if (entry.entryType === 'COMMISSION_ADJUSTMENT') {
      ledgerAdjustmentsPaise += entry.commissionAmountPaise;
    }
  }

  let txCreditsPaise = 0;
  let txReversalsPaise = 0;
  let txAdjustmentsPaise = 0;

  for (const tx of input.walletTransactions) {
    if (tx.transactionType === 'COMMISSION_CREDIT') {
      txCreditsPaise += tx.amountPaise;
    } else if (tx.transactionType === 'COMMISSION_REVERSAL') {
      txReversalsPaise += Math.abs(tx.amountPaise);
    } else if (tx.transactionType === 'COMMISSION_ADJUSTMENT') {
      txAdjustmentsPaise += tx.amountPaise;
    }
  }

  const ledgerNet = ledgerCreditsPaise - ledgerReversalsPaise + ledgerAdjustmentsPaise;
  const txNet = txCreditsPaise - txReversalsPaise + txAdjustmentsPaise;

  return {
    workspaceId: input.workspaceId,
    beneficiaryUid: input.beneficiaryUid,
    totalCommissionCreditsPaise: txCreditsPaise,
    totalReversalsPaise: txReversalsPaise,
    totalAdjustmentsPaise: txAdjustmentsPaise,
    netEarnedCommissionPaise: txNet,
    availableAmountPaise: null,
    pendingAmountPaise: null,
    payoutEligibilityStatus: 'LOCKED_PENDING_DEC_02_DEC_03',
    ledgerEntryCount: input.ledgerEntries.length,
    walletTransactionCount: input.walletTransactions.length,
    reconciledWithLedger: ledgerNet === txNet,
  };
}
