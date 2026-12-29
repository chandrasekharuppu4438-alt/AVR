import { TrustedOrgRole } from '../middleware/orgRoleMiddleware.js';

export type PayoutStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'PROCESSING_DISABLED'
  | 'REFERENCE_RECORDED'
  | 'CONFIRMATION_PENDING'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'FAILED';

export interface PayoutRequestRecord {
  payoutId: string;
  workspaceId: string;
  beneficiaryUid: string;
  beneficiaryMemberId: string;
  requestedByUid: string;
  requestedByRole: TrustedOrgRole;
  amountPaise: number;
  currency: 'INR';
  status: PayoutStatus;
  bankExecutionStatus: 'PROCESSING_DISABLED_PENDING_DEC_02_DEC_03';
  utrReference?: string;
  utrVerified: boolean;
  orgUnitId?: string;
  teamId?: string;
  managerUid?: string;
  approvedByUid?: string;
  rejectedByUid?: string;
  rejectionReason?: string;
  cancelledByUid?: string;
  cancellationReason?: string;
  referenceRecordedByUid?: string;
  notes?: string;
  createdAt: unknown;
  updatedAt: unknown;
  correlationId: string;
}

export interface PayoutEventRecord {
  eventId: string;
  payoutId: string;
  workspaceId: string;
  eventType:
    | 'REQUESTED'
    | 'APPROVED'
    | 'REJECTED'
    | 'CANCELLED'
    | 'REFERENCE_RECORDED'
    | 'CONFIRMATION_BLOCKED';
  fromStatus: PayoutStatus | null;
  toStatus: PayoutStatus;
  actorUid: string;
  actorRole: TrustedOrgRole;
  reason?: string;
  createdAt: unknown;
  correlationId: string;
}

export interface PayoutOperationContext {
  correlationId: string;
  idempotencyRecordId?: string;
  requestFingerprint?: string;
}
