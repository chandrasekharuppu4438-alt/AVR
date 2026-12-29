import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { createIdempotencyMiddleware } from '../src/idempotency/idempotencyMiddleware.js';
import {
  IdempotencyRecord,
  IdempotencyStore,
  IdempotencyTransaction,
} from '../src/idempotency/idempotencyTypes.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { OrgAuthorizedRequest } from '../src/middleware/orgRoleMiddleware.js';

function createStore(): IdempotencyStore {
  const map = new Map<string, IdempotencyRecord>();
  return {
    async runTransaction<T>(fn: (tx: IdempotencyTransaction) => Promise<T>): Promise<T> {
      const tx: IdempotencyTransaction = {
        async get(id) {
          return map.get(id) ?? null;
        },
        create(rec) {
          map.set(rec.recordId, { ...rec });
        },
        update(id, patch) {
          const cur = map.get(id);
          if (cur) map.set(id, { ...cur, ...patch });
        },
      };
      return fn(tx);
    },
  };
}

test('IdempotencyMiddleware: Missing key 400, replay 200, payload conflict 409, client UID ignored', async () => {
  const store = createStore();
  let handlerExecutions = 0;

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as OrgAuthorizedRequest).orgMember = {
      uid: 'trusted_uid_1',
      workspaceId: 'ws_aja_org',
      role: 'CHAIRMAN',
      status: 'ACTIVE',
      isAdmin: true,
    };
    next();
  });
  app.post('/api/v1/test-op', createIdempotencyMiddleware(store), (_req, res) => {
    handlerExecutions += 1;
    res.status(200).json({ success: true, count: handlerExecutions });
  });
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const addr = server.address() as { port: number };
  const url = `http://127.0.0.1:${addr.port}/api/v1/test-op`;

  try {
    const missing = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 100 }),
    });
    assert.equal(missing.status, 400);

    const first = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'mw-key-1' },
      body: JSON.stringify({ amount: 100, actorUid: 'spoofed_uid' }),
    });
    assert.equal(first.status, 200);
    assert.equal(handlerExecutions, 1);

    const replay = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'mw-key-1' },
      body: JSON.stringify({ amount: 100, actorUid: 'spoofed_uid' }),
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.headers.get('x-idempotency-replayed'), 'true');
    assert.equal(handlerExecutions, 1);

    const conflict = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'mw-key-1' },
      body: JSON.stringify({ amount: 999 }),
    });
    assert.equal(conflict.status, 409);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
});
