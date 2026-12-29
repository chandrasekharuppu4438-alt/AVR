import { TrustedOrgRole } from '../middleware/orgRoleMiddleware.js';

export type AuditCategory = 'FINANCIAL' | 'SECURITY';

export const AUDIT_EVENT_TYPES = [
  'BOOKING_APPROVAL_REQUESTED',
  'BOOKING_APPROVED',
  'BOOKING_REJECTED',
  'PAYMENT_VERIFICATION_REQUESTED',
  'PAYMENT_VERIFIED',
  'PAYMENT_REJECTED',
  'COMMISSION_LEDGER_CREATED',
  'COMMISSION_LEDGER_REVERSED',
  'COMMISSION_ADJUSTMENT_CREATED',
  'WALLET_TRANSACTION_CREATED',
  'SETTLEMENT_BATCH_CREATED',
  'SETTLEMENT_SUBMITTED',
  'SETTLEMENT_APPROVED',
  'SETTLEMENT_REJECTED',
  'SETTLEMENT_CANCELLED',
  'SETTLEMENT_RECONCILIATION_FAILED',
  'PAYOUT_REQUESTED',
  'PAYOUT_APPROVED',
  'PAYOUT_REJECTED',
  'PAYOUT_REFERENCE_RECORDED',
  'PAYOUT_CONFIRMATION_PENDING',
  'PAYOUT_CONFIRMED',
  'PAYOUT_CANCELLED',
  'AUTHORIZATION_DENIED',
  'IDEMPOTENCY_CONFLICT',
  'IDEMPOTENCY_REPLAY',
] as const;

export type AuditEventType = (typeof AUDIT_EVENT_TYPES)[number];

export const AUDIT_OUTCOMES = [
  'ALLOWED',
  'DENIED',
  'FAILED',
  'REPLAYED',
  'CONFLICT',
] as const;

export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

export const AUDIT_SCHEMA_VERSION = '1.0.0' as const;

export interface AuditEventInput {
  eventId?: string;
  eventType: AuditEventType;
  category: AuditCategory;
  actorUid: string;
  actorRole: TrustedOrgRole | 'SYSTEM' | 'UNAUTHENTICATED';
  workspaceId: string;
  targetType: string;
  targetId: string;
  action: string;
  outcome: AuditOutcome;
  correlationId: string;
  idempotencyRecordId?: string;
  requestFingerprint?: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface PersistedAuditEvent {
  eventId: string;
  eventType: AuditEventType;
  category: AuditCategory;
  actorUid: string;
  actorRole: TrustedOrgRole | 'SYSTEM' | 'UNAUTHENTICATED';
  workspaceId: string;
  targetType: string;
  targetId: string;
  action: string;
  outcome: AuditOutcome;
  timestamp: unknown;
  correlationId: string;
  idempotencyRecordId?: string;
  requestFingerprint?: string;
  metadata: Record<string, string | number | boolean | null>;
  schemaVersion: typeof AUDIT_SCHEMA_VERSION;
}

export interface AuditStore {
  createAppendOnly(params: {
    collectionPath: string;
    eventId: string;
    record: PersistedAuditEvent;
  }): Promise<'CREATED' | 'ALREADY_EXISTS'>;
  serverTimestamp(): unknown;
}
