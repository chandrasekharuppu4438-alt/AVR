import crypto from 'node:crypto';
import { Firestore } from 'firebase-admin/firestore';
import {
  IdempotencyRecord,
  IdempotencyReservationOutcome,
  IdempotencyStore,
  IdempotencyTransaction,
} from './idempotencyTypes.js';

export const IDEMPOTENCY_KEY_MAX_LENGTH = 128;
export const IDEMPOTENCY_KEY_REGEX = /^[a-zA-Z0-9_.:-]+$/;
export const DEFAULT_IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const DEFAULT_IN_PROGRESS_LOCK_MS = 2 * 60 * 1000; // 2 minutes

export function validateIdempotencyKey(rawKey: unknown): {
  valid: boolean;
  key?: string;
  reason?: string;
} {
  if (typeof rawKey !== 'string') {
    return { valid: false, reason: 'Idempotency-Key must be a string.' };
  }
  const trimmed = rawKey.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Idempotency-Key cannot be blank.' };
  }
  if (trimmed.length > IDEMPOTENCY_KEY_MAX_LENGTH) {
    return {
      valid: false,
      reason: `Idempotency-Key exceeds maximum length of ${IDEMPOTENCY_KEY_MAX_LENGTH} characters.`,
    };
  }
  if (!IDEMPOTENCY_KEY_REGEX.test(trimmed)) {
    return {
      valid: false,
      reason: 'Idempotency-Key contains disallowed characters.',
    };
  }
  return { valid: true, key: trimmed };
}

export function canonicalizeForFingerprint(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeForFingerprint(item)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const entries = keys
    .filter((k) => record[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalizeForFingerprint(record[k])}`);
  return `{${entries.join(',')}}`;
}

export function normalizeOperationRoute(method: string, route: string): string {
  const cleanMethod = method.trim().toUpperCase();
  const cleanRoute = route.trim().replace(/\/+$/, '') || '/';
  return `${cleanMethod}:${cleanRoute}`;
}

export function computeRequestFingerprint(input: {
  method: string;
  route: string;
  actorUid: string;
  payload: unknown;
}): string {
  const op = normalizeOperationRoute(input.method, input.route);
  const canonical = canonicalizeForFingerprint(input.payload ?? {});
  return crypto
    .createHash('sha256')
    .update(`${op}|${input.actorUid}|${canonical}`)
    .digest('hex');
}

export function computeIdempotencyRecordId(input: {
  actorUid: string;
  workspaceId: string;
  operationScope: string;
  idempotencyKey: string;
}): string {
  return crypto
    .createHash('sha256')
    .update(
      `${input.actorUid}|${input.workspaceId}|${input.operationScope}|${input.idempotencyKey}`
    )
    .digest('hex');
}

/**
 * Atomically reserves an idempotency record inside a Firestore-compatible transaction.
 * - Completed records ALWAYS replay (or conflict on payload mismatch), even after TTL expiry,
 *   so an expired key can never accidentally re-execute a completed financial operation.
 * - `FAILED_RETRYABLE` records (or stale `IN_PROGRESS` locks past lockTimeoutMs) allow safe retry.
 */
export async function reserveIdempotencyKey(
  store: IdempotencyStore,
  input: {
    actorUid: string;
    workspaceId: string;
    operationScope: string;
    idempotencyKey: string;
    requestFingerprint: string;
    nowMs?: number;
    ttlMs?: number;
    lockTimeoutMs?: number;
  }
): Promise<IdempotencyReservationOutcome> {
  const nowMs = input.nowMs ?? Date.now();
  const ttlMs = input.ttlMs ?? DEFAULT_IDEMPOTENCY_TTL_MS;
  const lockTimeoutMs = input.lockTimeoutMs ?? DEFAULT_IN_PROGRESS_LOCK_MS;

  const recordId = computeIdempotencyRecordId({
    actorUid: input.actorUid,
    workspaceId: input.workspaceId,
    operationScope: input.operationScope,
    idempotencyKey: input.idempotencyKey,
  });

  return store.runTransaction(async (tx) => {
    const existing = await tx.get(recordId);

    if (!existing) {
      const created: IdempotencyRecord = {
        recordId,
        actorUid: input.actorUid,
        workspaceId: input.workspaceId,
        operationScope: input.operationScope,
        requestFingerprint: input.requestFingerprint,
        status: 'IN_PROGRESS',
        attemptCount: 1,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        expiresAtMs: nowMs + ttlMs,
      };
      tx.create(created);
      return { kind: 'ACQUIRED', record: created };
    }

    if (existing.requestFingerprint !== input.requestFingerprint) {
      return { kind: 'FINGERPRINT_MISMATCH', record: existing };
    }

    if (existing.status === 'COMPLETED') {
      return { kind: 'REPLAY_COMPLETED', record: existing };
    }

    if (existing.status === 'FAILED_RETRYABLE') {
      const retried: IdempotencyRecord = {
        ...existing,
        status: 'IN_PROGRESS',
        attemptCount: existing.attemptCount + 1,
        updatedAtMs: nowMs,
        expiresAtMs: nowMs + ttlMs,
      };
      tx.update(recordId, {
        status: 'IN_PROGRESS',
        attemptCount: retried.attemptCount,
        updatedAtMs: nowMs,
        expiresAtMs: retried.expiresAtMs,
      });
      return { kind: 'ACQUIRED', record: retried };
    }

    // Status is IN_PROGRESS
    const lockExpired = nowMs - existing.updatedAtMs > lockTimeoutMs;
    if (lockExpired) {
      const recovered: IdempotencyRecord = {
        ...existing,
        status: 'IN_PROGRESS',
        attemptCount: existing.attemptCount + 1,
        updatedAtMs: nowMs,
      };
      tx.update(recordId, {
        attemptCount: recovered.attemptCount,
        updatedAtMs: nowMs,
      });
      return { kind: 'ACQUIRED', record: recovered };
    }

    return { kind: 'IN_PROGRESS_CONFLICT', record: existing };
  });
}

export async function completeIdempotencyKey(
  store: IdempotencyStore,
  input: {
    recordId: string;
    statusCode: number;
    responseBody: unknown;
    nowMs?: number;
  }
): Promise<void> {
  const nowMs = input.nowMs ?? Date.now();
  await store.runTransaction(async (tx) => {
    const existing = await tx.get(input.recordId);
    if (!existing || existing.status === 'COMPLETED') return;
    tx.update(input.recordId, {
      status: 'COMPLETED',
      statusCode: input.statusCode,
      responseBody: input.responseBody,
      updatedAtMs: nowMs,
    });
  });
}

export async function failIdempotencyKeyRetryable(
  store: IdempotencyStore,
  input: {
    recordId: string;
    failureCode: string;
    nowMs?: number;
  }
): Promise<void> {
  const nowMs = input.nowMs ?? Date.now();
  await store.runTransaction(async (tx) => {
    const existing = await tx.get(input.recordId);
    if (!existing || existing.status === 'COMPLETED') return;
    tx.update(input.recordId, {
      status: 'FAILED_RETRYABLE',
      failureCode: input.failureCode,
      updatedAtMs: nowMs,
    });
  });
}

/**
 * Firestore Admin SDK transactional store targeting `/workspaces/{wsId}/idempotencyKeys/{recordId}`.
 */
export function createFirestoreIdempotencyStore(
  db: Firestore,
  workspaceId: string
): IdempotencyStore {
  const col = db.collection(`workspaces/${workspaceId}/idempotencyKeys`);

  return {
    async runTransaction<T>(fn: (tx: IdempotencyTransaction) => Promise<T>): Promise<T> {
      return db.runTransaction(async (fsTx) => {
        const adapter: IdempotencyTransaction = {
          async get(recordId: string): Promise<IdempotencyRecord | null> {
            const snap = await fsTx.get(col.doc(recordId));
            return snap.exists ? (snap.data() as IdempotencyRecord) : null;
          },
          create(record: IdempotencyRecord): void {
            fsTx.create(col.doc(record.recordId), record);
          },
          update(recordId: string, patch: Partial<IdempotencyRecord>): void {
            fsTx.update(col.doc(recordId), patch);
          },
        };
        return fn(adapter);
      });
    },
  };
}
