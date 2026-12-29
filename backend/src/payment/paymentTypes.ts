export type PaymentStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export type PaymentMethod = 'BANK_TRANSFER' | 'UPI' | 'CHEQUE' | 'CASH';

export interface CommissionTriggerBoundary {
  readyForStage15_4: true;
  bookingId: string;
  collectionRatioBps: number;
  verifiedCollectedPaise: number;
  agreementAmountPaise: number;
  rateColumn: number;
  areaSqYd: number;
}

export interface PaymentRecord {
  paymentId: string;
  workspaceId: string;
  bookingId: string;
  ownerId: string;
  customerName: string;
  customerUid?: string;
  assignedAgentUid?: string;
  managerUid?: string;
  seniorManagementUid?: string;
  teamId?: string;
  orgUnitId?: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  reference: string;
  status: PaymentStatus;
  verifiedByUid?: string;
  verifiedAtMs?: number;
  rejectedByUid?: string;
  rejectedAtMs?: number;
  rejectionReason?: string;
  commissionTriggerBoundary?: CommissionTriggerBoundary;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentStatusProjection {
  paymentId: string;
  workspaceId: string;
  bookingId: string;
  customerName: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  reference: string;
  status: PaymentStatus;
  verifiedByUid?: string;
  rejectedByUid?: string;
  rejectionReason?: string;
  commissionTriggerBoundary?: CommissionTriggerBoundary;
}

export interface PaymentOperationContext {
  correlationId: string;
  idempotencyRecordId?: string;
  requestFingerprint?: string;
}
