import crypto from 'node:crypto';
import { FieldValue, Firestore } from 'firebase-admin/firestore';
import {
  AUDIT_SCHEMA_VERSION,
  AuditCategory,
  AuditEventInput,
  AuditStore,
  PersistedAuditEvent,
} from './auditTypes.js';
import { auditDuplicateError } from './auditErrors.js';
import { validateAuditEventInput } from './auditValidation.js';

/**
 * Resolves the authoritative Firestore collection path aligned with `firestore.rules`
 * and `docs/FIRESTORE_COLLECTION_PERMISSION_MATRIX.md`.
 */
export function resolveAuditCollectionPath(workspaceId: string, category: AuditCategory): string {
  return category === 'FINANCIAL'
    ? `workspaces/${workspaceId}/financialAuditLogs`
    : `workspaces/${workspaceId}/securityAuditLogs`;
}

export function computeDeterministicAuditEventId(input: {
  workspaceId: string;
  eventType: string;
  actorUid: string;
  targetId: string;
  idempotencyRecordId?: string;
  correlationId: string;
}): string {
  const seed = input.idempotencyRecordId
    ? `${input.workspaceId}|${input.eventType}|${input.idempotencyRecordId}|${input.targetId}`
    : `${input.workspaceId}|${input.eventType}|${input.actorUid}|${input.targetId}|${input.correlationId}`;
  return `evt_${crypto.createHash('sha256').update(seed).digest('hex').slice(0, 32)}`;
}

/**
 * Append-only Firestore Admin SDK audit store.
 * Uses `.create()` exclusively — NEVER `.set()` (overwrite), `.update()`, or `.delete()`.
 */
export function createFirestoreAuditStore(db: Firestore): AuditStore {
  return {
    async createAppendOnly({ collectionPath, eventId, record }) {
      const ref = db.collection(collectionPath).doc(eventId);
      try {
        await ref.create(record);
        return 'CREATED';
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code: unknown }).code)
            : '';
        // gRPC ALREADY_EXISTS = 6
        if (code === '6' || /already exists/i.test(err instanceof Error ? err.message : '')) {
          return 'ALREADY_EXISTS';
        }
        throw err;
      }
    },
    serverTimestamp() {
      return FieldValue.serverTimestamp();
    },
  };
}

export function buildAuditRecordForTransaction(
  input: AuditEventInput,
  serverTimestampValue: unknown
): {
  collectionPath: string;
  eventId: string;
  record: PersistedAuditEvent;
} {
  const { sanitizedMetadata } = validateAuditEventInput(input);
  const eventId =
    input.eventId ??
    computeDeterministicAuditEventId({
      workspaceId: input.workspaceId,
      eventType: input.eventType,
      actorUid: input.actorUid,
      targetId: input.targetId,
      idempotencyRecordId: input.idempotencyRecordId,
      correlationId: input.correlationId,
    });

  const collectionPath = resolveAuditCollectionPath(input.workspaceId, input.category);

  const record: PersistedAuditEvent = {
    eventId,
    eventType: input.eventType,
    category: input.category,
    actorUid: input.actorUid,
    actorRole: input.actorRole,
    workspaceId: input.workspaceId,
    targetType: input.targetType.trim(),
    targetId: input.targetId.trim(),
    action: input.action.trim(),
    outcome: input.outcome,
    timestamp: serverTimestampValue,
    correlationId: input.correlationId,
    ...(input.idempotencyRecordId ? { idempotencyRecordId: input.idempotencyRecordId } : {}),
    ...(input.requestFingerprint ? { requestFingerprint: input.requestFingerprint } : {}),
    metadata: sanitizedMetadata,
    schemaVersion: AUDIT_SCHEMA_VERSION,
  };

  return { collectionPath, eventId, record };
}

/**
 * Append-only Audit Service. Exposes ONLY creation (`recordAuditEvent`) —
 * update and delete operations are intentionally non-existent.
 */
export function createAuditService(store: AuditStore) {
  return {
    async recordAuditEvent(
      input: AuditEventInput,
      options?: { rejectDuplicate?: boolean }
    ): Promise<{ status: 'CREATED' | 'ALREADY_EXISTS'; event: PersistedAuditEvent }> {
      const { sanitizedMetadata } = validateAuditEventInput(input);

      const eventId =
        input.eventId ??
        computeDeterministicAuditEventId({
          workspaceId: input.workspaceId,
          eventType: input.eventType,
          actorUid: input.actorUid,
          targetId: input.targetId,
          idempotencyRecordId: input.idempotencyRecordId,
          correlationId: input.correlationId,
        });

      const collectionPath = resolveAuditCollectionPath(input.workspaceId, input.category);

      const record: PersistedAuditEvent = {
        eventId,
        eventType: input.eventType,
        category: input.category,
        actorUid: input.actorUid,
        actorRole: input.actorRole,
        workspaceId: input.workspaceId,
        targetType: input.targetType.trim(),
        targetId: input.targetId.trim(),
        action: input.action.trim(),
        outcome: input.outcome,
        timestamp: store.serverTimestamp(),
        correlationId: input.correlationId,
        ...(input.idempotencyRecordId ? { idempotencyRecordId: input.idempotencyRecordId } : {}),
        ...(input.requestFingerprint ? { requestFingerprint: input.requestFingerprint } : {}),
        metadata: sanitizedMetadata,
        schemaVersion: AUDIT_SCHEMA_VERSION,
      };

      const outcome = await store.createAppendOnly({
        collectionPath,
        eventId,
        record,
      });

      if (outcome === 'ALREADY_EXISTS' && options?.rejectDuplicate) {
        throw auditDuplicateError(eventId);
      }

      return { status: outcome, event: record };
    },
  };
}
