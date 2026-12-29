export type BookingStatus =
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'CONFIRMED'
  | 'CANCELLED';

export type CommissionRateColumn = 2000 | 1800 | 1500 | 1200 | 1000;

export interface BookingRecord {
  bookingId: string;
  workspaceId: string;
  ownerId: string;
  ventureId: string;
  plotId?: string;
  plotNumber: string;
  customerName: string;
  customerUid?: string;
  agentMemberId: string;
  assignedAgentUid?: string;
  managerUid?: string;
  seniorManagementUid?: string;
  teamId?: string;
  orgUnitId?: string;
  sponsorChainIds?: string[];
  areaSqYd: number;
  rateColumn: CommissionRateColumn;
  agreementAmount: number;
  collectedAmount: number;
  currency?: string;
  status: BookingStatus;
  verifiedPaymentCount?: number;
  submittedForApprovalByUid?: string;
  submittedForApprovalAtMs?: number;
  approvedByUid?: string;
  approvedAtMs?: number;
  rejectedByUid?: string;
  rejectedAtMs?: number;
  rejectionReason?: string;
  confirmedByUid?: string;
  confirmedAtMs?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BookingStatusProjection {
  bookingId: string;
  workspaceId: string;
  ventureId: string;
  plotNumber: string;
  customerName: string;
  agentMemberId: string;
  areaSqYd: number;
  rateColumn: CommissionRateColumn;
  agreementAmount: number;
  collectedAmount: number;
  currency: string;
  status: BookingStatus;
  verifiedPaymentCount: number;
  approvedByUid?: string;
  rejectedByUid?: string;
  rejectionReason?: string;
  confirmedByUid?: string;
}

export interface BookingOperationContext {
  correlationId: string;
  idempotencyRecordId?: string;
  requestFingerprint?: string;
}
