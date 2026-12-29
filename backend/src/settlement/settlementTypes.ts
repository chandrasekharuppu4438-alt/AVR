import { TrustedOrgRole } from '../middleware/orgRoleMiddleware.js';

export type SettlementBatchStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'RECONCILIATION_REQUIRED';

export interface SettlementExclusion {
  ledgerEntryId: string;
  reason: string;
}

export interface SettlementReconciliationReport {
  batchId: string;
  workspaceId: string;
  totalSourceEntries: number;
  includedEntries: number;
  excludedEntries: SettlementExclusion[];
  totalCreditsPaise: number;
  totalReversalsPaise: number;
  discrepancies: string[];
  finalBatchTotalPaise: number;
  passed: boolean;
  reconciledAtMs: number;
}

export interface SettlementBatchRecord {
  batchId: string;
  workspaceId: string;
  status: SettlementBatchStatus;
  ledgerEntryIds: string[];
  beneficiaryUids: string[];
  totalGrossAmountPaise: number;
  entryCount: number;
  orgUnitId?: string;
  reconciliationPassed: boolean;
  lastReconciliationReport?: SettlementReconciliationReport;
  createdByUid: string;
  createdByRole: TrustedOrgRole;
  submittedByUid?: string;
  approvedByUid?: string;
  rejectedByUid?: string;
  rejectionReason?: string;
  cancelledByUid?: string;
  cancellationReason?: string;
  notes?: string;
  createdAt: unknown;
  updatedAt: unknown;
  correlationId: string;
}

export interface SettlementEntryRecord {
  settlementEntryId: string;
  batchId: string;
  workspaceId: string;
  beneficiaryUid: string;
  beneficiaryMemberId: string;
  ledgerEntryIds: string[];
  grossAmountPaise: number;
  orgUnitId?: string;
  teamId?: string;
  createdAt: unknown;
}

export interface SettlementEventRecord {
  eventId: string;
  batchId: string;
  workspaceId: string;
  eventType:
    | 'CREATED'
    | 'RECONCILED'
    | 'RECONCILIATION_FAILED'
    | 'SUBMITTED'
    | 'APPROVED'
    | 'REJECTED'
    | 'CANCELLED';
  fromStatus: SettlementBatchStatus | null;
  toStatus: SettlementBatchStatus;
  actorUid: string;
  actorRole: TrustedOrgRole;
  reason?: string;
  createdAt: unknown;
  correlationId: string;
}

export interface SettlementOperationContext {
  correlationId: string;
  idempotencyRecordId?: string;
  requestFingerprint?: string;
}
