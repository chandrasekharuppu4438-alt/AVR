export type WalletTransactionType =
  | 'COMMISSION_CREDIT'
  | 'COMMISSION_REVERSAL'
  | 'COMMISSION_ADJUSTMENT';

export type WalletDirection = 'CREDIT' | 'DEBIT';

export interface WalletTransactionRecord {
  walletTransactionId: string;
  workspaceId: string;
  beneficiaryUid: string;
  beneficiaryMemberId: string;
  ledgerEntryId: string;
  originalLedgerEntryId?: string;
  transactionType: WalletTransactionType;
  amountPaise: number;
  direction: WalletDirection;
  status: 'POSTED';
  teamId?: string;
  orgUnitId?: string;
  managerUid?: string;
  createdAt: unknown;
  correlationId: string;
  idempotencyRecordId?: string;
  schemaVersion: string;
}

export interface WalletSummaryProjection {
  workspaceId: string;
  beneficiaryUid: string;
  totalCommissionCreditsPaise: number;
  totalReversalsPaise: number;
  totalAdjustmentsPaise: number;
  netEarnedCommissionPaise: number;
  availableAmountPaise: null;
  pendingAmountPaise: null;
  payoutEligibilityStatus: 'LOCKED_PENDING_DEC_02_DEC_03';
  ledgerEntryCount: number;
  walletTransactionCount: number;
  reconciledWithLedger: boolean;
}
