import { TrustedOrgRole } from '../middleware/orgRoleMiddleware.js';

export type CadreRank =
  | 'MM'
  | 'SMM'
  | 'DGM'
  | 'GM'
  | 'CGM'
  | 'DED'
  | 'ED'
  | 'SRED'
  | 'CC';

export type CommissionRateColumn = 2000 | 1800 | 1500 | 1200 | 1000;

export type LedgerEntryType =
  | 'COMMISSION_CREDIT'
  | 'COMMISSION_REVERSAL'
  | 'COMMISSION_ADJUSTMENT';

export type LedgerStatus = 'PENDING' | 'APPROVED' | 'REVERSED';

export interface CommissionMemberNode {
  uid: string;
  memberId: string;
  name: string;
  role: TrustedOrgRole;
  rank: CadreRank;
  parentMemberId?: string | null;
  teamId?: string;
  orgUnitId?: string;
  managerUid?: string;
  seniorManagementUid?: string;
  status?: 'ACTIVE' | 'SUSPENDED' | 'REVOKED' | 'INACTIVE';
}

export interface CommissionLedgerEntry {
  ledgerEntryId: string;
  workspaceId: string;
  bookingId: string;
  paymentId: string;
  sourceCollectionEventId: string;
  beneficiaryUid: string;
  beneficiaryMemberId: string;
  beneficiaryRole: TrustedOrgRole;
  beneficiaryCadre: CadreRank;
  commissionRateColumn: CommissionRateColumn;
  commissionRatePerSqYd: number;
  plotAreaSqYd: number;
  applicableBaseAmountPaise: number;
  cumulativeEntitlement: number;
  previousEligibleEntitlement: number;
  differentialPercentage: number;
  commissionAmountPaise: number;
  entryType: LedgerEntryType;
  status: LedgerStatus;
  originalLedgerEntryId?: string;
  reversalReason?: string;
  idempotencyRecordId?: string;
  calculationVersion: string;
  calculationReference: string;
  teamId?: string;
  orgUnitId?: string;
  managerUid?: string;
  seniorManagementUid?: string;
  createdAt: unknown;
  createdBy: string;
  correlationId: string;
  schemaVersion: string;
}

export interface CommissionProcessingEvent {
  sourceCollectionEventId: string;
  workspaceId: string;
  bookingId: string;
  paymentId: string;
  collectionRatioBps: number;
  cumulativeEligiblePoolPaise: number;
  deltaDistributedPaise: number;
  companyRetainedPaise: number;
  ledgerEntryIds: string[];
  processedByUid: string;
  createdAt: unknown;
  correlationId: string;
}

export interface CommissionOperationContext {
  correlationId: string;
  idempotencyRecordId?: string;
  requestFingerprint?: string;
}
