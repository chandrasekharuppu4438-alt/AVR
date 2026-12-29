import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { BackendEnvConfig } from '../src/config/env.js';

const TEST_CONFIG: BackendEnvConfig = {
  nodeEnv: 'test',
  port: 0,
  firebaseProjectId: 'ajarealventures',
  firestoreDatabaseId: '(default)',
  orgWorkspaceId: 'ws_aja_org',
  allowedCorsOrigins: ['https://ajarealventures.web.app'],
  rateLimitWindowMs: 60000,
  rateLimitMaxRequests: 5,
};

test('Stage 15.2 Integration: Correlation IDs, rate limiting (429), and locked financial routes', async () => {
  const app = createApp({
    config: TEST_CONFIG,
    verifyIdToken: async (token) => {
      if (token === 'valid-chair') return { uid: 'chair_1', email_verified: true };
      throw new Error('invalid');
    },
    resolveMembership: async (uid, workspaceId) =>
      uid === 'chair_1'
        ? { uid, workspaceId, role: 'CHAIRMAN', status: 'ACTIVE', isAdmin: true }
        : null,
  });

  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const res1 = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'X-Correlation-Id': 'corr_upstream_1234' },
    });
    assert.equal(res1.status, 200);
    assert.equal(res1.headers.get('x-correlation-id'), 'corr_upstream_1234');
    const body1 = (await res1.json()) as { data: Record<string, unknown> };
    assert.equal(body1.data.idempotencyFoundationReady, true);
    assert.equal(body1.data.auditFoundationReady, true);
    assert.equal(body1.data.financialMutationsEnabled, false);

    // Locked financial route returns 501 with correlationId in error envelope
    const locked = await fetch(`${baseUrl}/api/v1/bookings/B1/approve`, { method: 'POST' });
    assert.equal(locked.status, 501);
    const lockedJson = (await locked.json()) as { error: { code: string; requestId: string } };
    assert.equal(lockedJson.error.code, 'POLICY_LOCKED');
    assert.match(lockedJson.error.requestId, /^corr_/);

    // Exhaust rate limit (max 5 requests in window)
    await fetch(`${baseUrl}/health`);
    await fetch(`${baseUrl}/health`);
    await fetch(`${baseUrl}/health`);
    const rateLimited = await fetch(`${baseUrl}/health`);
    assert.equal(rateLimited.status, 429);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
});
