import test from 'node:test';
import assert from 'node:assert/strict';
import {
  completeIdempotencyKey,
  computeRequestFingerprint,
  failIdempotencyKeyRetryable,
  reserveIdempotencyKey,
  validateIdempotencyKey,
} from '../src/idempotency/idempotencyService.js';
import {
  IdempotencyRecord,
  IdempotencyStore,
  IdempotencyTransaction,
} from '../src/idempotency/idempotencyTypes.js';

function createInMemoryIdempotencyStore(): IdempotencyStore & {
  records: Map<string, IdempotencyRecord>;
} {
  const records = new Map<string, IdempotencyRecord>();
  let mutex = Promise.resolve();

  return {
    records,
    async runTransaction<T>(fn: (tx: IdempotencyTransaction) => Promise<T>): Promise<T> {
      const prev = mutex;
      let release!: () => void;
      mutex = new Promise<void>((resolve) => {
        release = resolve;
      });
      await prev;
      try {
        // Clone-on-read + stage writes to simulate atomic commit & retry safety
        const stagedCreates = new Map<string, IdempotencyRecord>();
        const stagedUpdates = new Map<string, Partial<IdempotencyRecord>>();

        const tx: IdempotencyTransaction = {
          async get(recordId: string) {
            const base = stagedCreates.get(recordId) ?? records.get(recordId);
            if (!base) return null;
            const patch = stagedUpdates.get(recordId);
            return patch ? { ...base, ...patch } : { ...base };
          },
          create(record: IdempotencyRecord) {
            if (records.has(record.recordId) || stagedCreates.has(record.recordId)) {
              throw new Error('ALREADY_EXISTS');
            }
            stagedCreates.set(record.recordId, { ...record });
          },
          update(recordId: string, patch: Partial<IdempotencyRecord>) {
            stagedUpdates.set(recordId, { ...stagedUpdates.get(recordId), ...patch });
          },
        };

        const result = await fn(tx);
        for (const [id, rec] of stagedCreates.entries()) {
          records.set(id, rec);
        }
        for (const [id, patch] of stagedUpdates.entries()) {
          const cur = records.get(id);
          if (cur) records.set(id, { ...cur, ...patch });
        }
        return result;
      } finally {
        release();
      }
    },
  };
}

test('Idempotency 1–2: Missing, blank, oversized, and invalid-charset keys are rejected', () => {
  assert.equal(validateIdempotencyKey(undefined).valid, false);
  assert.equal(validateIdempotencyKey('   ').valid, false);
  assert.equal(validateIdempotencyKey('a'.repeat(129)).valid, false);
  assert.equal(validateIdempotencyKey('bad key with spaces!').valid, false);
  assert.equal(validateIdempotencyKey('idem-uuid_1234.56:78').valid, true);
});

test('Idempotency 3–5 & 11: First reserve, completed replay (even if expired), and 409 payload mismatch', async () => {
  const store = createInMemoryIdempotencyStore();
  const fp1 = computeRequestFingerprint({
    method: 'POST',
    route: '/api/v1/payments/P1/verify',
    actorUid: 'chair_1',
    payload: { approve: true, note: 'ok' },
  });
  const fp1DifferentKeyOrder = computeRequestFingerprint({
    method: 'POST',
    route: '/api/v1/payments/P1/verify/',
    actorUid: 'chair_1',
    payload: { note: 'ok', approve: true },
  });
  assert.equal(fp1, fp1DifferentKeyOrder);

  const first = await reserveIdempotencyKey(store, {
    actorUid: 'chair_1',
    workspaceId: 'ws_aja_org',
    operationScope: 'POST:/api/v1/payments/P1/verify',
    idempotencyKey: 'key-1',
    requestFingerprint: fp1,
    nowMs: 1000,
    ttlMs: 5000,
  });
  assert.equal(first.kind, 'ACQUIRED');
  assert.equal(first.record.status, 'IN_PROGRESS');

  await completeIdempotencyKey(store, {
    recordId: first.record.recordId,
    statusCode: 200,
    responseBody: { success: true, paymentId: 'P1' },
    nowMs: 1200,
  });

  // Replay even after TTL expiry (nowMs = 999999) MUST still replay COMPLETED, never re-execute
  const replay = await reserveIdempotencyKey(store, {
    actorUid: 'chair_1',
    workspaceId: 'ws_aja_org',
    operationScope: 'POST:/api/v1/payments/P1/verify',
    idempotencyKey: 'key-1',
    requestFingerprint: fp1,
    nowMs: 999999,
  });
  assert.equal(replay.kind, 'REPLAY_COMPLETED');
  assert.equal((replay.record.responseBody as { paymentId: string }).paymentId, 'P1');

  // Different payload with same key -> FINGERPRINT_MISMATCH
  const fp2 = computeRequestFingerprint({
    method: 'POST',
    route: '/api/v1/payments/P1/verify',
    actorUid: 'chair_1',
    payload: { approve: false },
  });
  const mismatch = await reserveIdempotencyKey(store, {
    actorUid: 'chair_1',
    workspaceId: 'ws_aja_org',
    operationScope: 'POST:/api/v1/payments/P1/verify',
    idempotencyKey: 'key-1',
    requestFingerprint: fp2,
  });
  assert.equal(mismatch.kind, 'FINGERPRINT_MISMATCH');
});

test('Idempotency 6–8: Concurrent duplicate requests, in-progress conflict, and retryable failure recovery', async () => {
  const store = createInMemoryIdempotencyStore();
  const fp = computeRequestFingerprint({
    method: 'POST',
    route: '/api/v1/bookings/B1/approve',
    actorUid: 'chair_1',
    payload: { notes: 'approved' },
  });

  // Concurrent requests: exactly ONE acquires, the other gets IN_PROGRESS_CONFLICT
  const [r1, r2] = await Promise.all([
    reserveIdempotencyKey(store, {
      actorUid: 'chair_1',
      workspaceId: 'ws_aja_org',
      operationScope: 'POST:/api/v1/bookings/B1/approve',
      idempotencyKey: 'conc-key',
      requestFingerprint: fp,
      nowMs: 1000,
    }),
    reserveIdempotencyKey(store, {
      actorUid: 'chair_1',
      workspaceId: 'ws_aja_org',
      operationScope: 'POST:/api/v1/bookings/B1/approve',
      idempotencyKey: 'conc-key',
      requestFingerprint: fp,
      nowMs: 1005,
    }),
  ]);

  const kinds = [r1.kind, r2.kind].sort();
  assert.deepEqual(kinds, ['ACQUIRED', 'IN_PROGRESS_CONFLICT']);

  const acquired = r1.kind === 'ACQUIRED' ? r1.record : r2.record;
  await failIdempotencyKeyRetryable(store, {
    recordId: acquired.recordId,
    failureCode: 'HTTP_503',
    nowMs: 1100,
  });

  // Retryable failure recovers cleanly with attemptCount = 2
  const retry = await reserveIdempotencyKey(store, {
    actorUid: 'chair_1',
    workspaceId: 'ws_aja_org',
    operationScope: 'POST:/api/v1/bookings/B1/approve',
    idempotencyKey: 'conc-key',
    requestFingerprint: fp,
    nowMs: 1200,
  });
  assert.equal(retry.kind, 'ACQUIRED');
  assert.equal(retry.record.attemptCount, 2);
});

test('Idempotency 9–10: Cross-user and cross-operation reuse are strictly isolated', async () => {
  const store = createInMemoryIdempotencyStore();
  const fpA = computeRequestFingerprint({
    method: 'POST',
    route: '/api/v1/payouts/request',
    actorUid: 'user_a',
    payload: { amountPaise: 10000 },
  });
  const fpB = computeRequestFingerprint({
    method: 'POST',
    route: '/api/v1/payouts/request',
    actorUid: 'user_b',
    payload: { amountPaise: 10000 },
  });

  const resA = await reserveIdempotencyKey(store, {
    actorUid: 'user_a',
    workspaceId: 'ws_aja_org',
    operationScope: 'POST:/api/v1/payouts/request',
    idempotencyKey: 'shared-key',
    requestFingerprint: fpA,
  });
  const resB = await reserveIdempotencyKey(store, {
    actorUid: 'user_b',
    workspaceId: 'ws_aja_org',
    operationScope: 'POST:/api/v1/payouts/request',
    idempotencyKey: 'shared-key',
    requestFingerprint: fpB,
  });
  const resOp2 = await reserveIdempotencyKey(store, {
    actorUid: 'user_a',
    workspaceId: 'ws_aja_org',
    operationScope: 'POST:/api/v1/settlements/batches',
    idempotencyKey: 'shared-key',
    requestFingerprint: fpA,
  });

  assert.equal(resA.kind, 'ACQUIRED');
  assert.equal(resB.kind, 'ACQUIRED');
  assert.equal(resOp2.kind, 'ACQUIRED');
  assert.notEqual(resA.record.recordId, resB.record.recordId);
  assert.notEqual(resA.record.recordId, resOp2.record.recordId);
});
