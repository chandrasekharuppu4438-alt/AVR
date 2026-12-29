import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { BackendEnvConfig, parseBackendEnv } from '../src/config/env.js';
import { TokenVerifier } from '../src/middleware/authMiddleware.js';
import { MembershipResolver, assertNotSelfApproval } from '../src/middleware/orgRoleMiddleware.js';

const BASE_CONFIG: BackendEnvConfig = {
  nodeEnv: 'test',
  port: 0,
  firebaseProjectId: 'ajarealventures',
  firestoreDatabaseId: '(default)',
  orgWorkspaceId: 'ws_aja_org',
  allowedCorsOrigins: ['http://localhost:3000', 'https://ajarealventures.web.app'],
  rateLimitWindowMs: 60000,
  rateLimitMaxRequests: 120,
};

async function withServer(
  opts: {
    verifyIdToken?: TokenVerifier;
    resolveMembership?: MembershipResolver;
  },
  fn: (baseUrl: string) => Promise<void>
) {
  const app = createApp({
    config: BASE_CONFIG,
    verifyIdToken:
      opts.verifyIdToken ??
      (async (token) => {
        if (token === 'valid-chair') return { uid: 'chair_1', email: 'c@aja.in', email_verified: true };
        if (token === 'valid-agent') return { uid: 'ag_1', email: 'a@aja.in', email_verified: true };
        if (token === 'unverified') return { uid: 'unv_1', email: 'u@aja.in', email_verified: false };
        if (token === 'revoked') {
          const err = new Error('Revoked') as Error & { code: string };
          err.code = 'auth/id-token-revoked';
          throw err;
        }
        throw new Error('Invalid token');
      }),
    resolveMembership:
      opts.resolveMembership ??
      (async (uid, workspaceId) => {
        if (uid === 'chair_1') {
          return {
            uid,
            workspaceId,
            role: 'CHAIRMAN',
            status: 'ACTIVE',
            cadreRank: 'CC',
            memberId: 'AJA000001',
            isAdmin: true,
          };
        }
        if (uid === 'ag_1') {
          return {
            uid,
            workspaceId,
            role: 'AGENT',
            status: 'ACTIVE',
            cadreRank: 'MM',
            memberId: 'AJA000009',
            teamId: 'team_1',
            managerUid: 'mgr_1',
            isAdmin: false,
          };
        }
        return null;
      }),
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('Stage 15.1.1: Environment validation rejects missing project ID, wildcard CORS, and invalid port', () => {
  const valid = parseBackendEnv({
    NODE_ENV: 'development',
    PORT: '8080',
    FIREBASE_PROJECT_ID: 'ajarealventures',
    ALLOWED_CORS_ORIGINS: 'http://localhost:3000,https://ajarealventures.web.app',
  });
  assert.equal(valid.firebaseProjectId, 'ajarealventures');
  assert.equal(valid.allowedCorsOrigins.length, 2);

  assert.throws(() =>
    parseBackendEnv({ PORT: '8080', ALLOWED_CORS_ORIGINS: 'http://localhost:3000' })
  );
  assert.throws(() =>
    parseBackendEnv({ FIREBASE_PROJECT_ID: 'ajarealventures', ALLOWED_CORS_ORIGINS: '*' })
  );
  assert.throws(() =>
    parseBackendEnv({
      FIREBASE_PROJECT_ID: 'ajarealventures',
      ALLOWED_CORS_ORIGINS: 'http://localhost:3000',
      PORT: '99999',
    })
  );
});

test('Stage 15.1.2: Health endpoints return OK with financial mutations and Storage/RTDB disabled', async () => {
  await withServer({}, async (baseUrl) => {
    const r1 = await fetch(`${baseUrl}/health`);
    assert.equal(r1.status, 200);
    const b1 = (await r1.json()) as { success: boolean; data: Record<string, unknown> };
    assert.equal(b1.success, true);
    assert.equal(b1.data.financialMutationsEnabled, false);
    assert.equal(b1.data.storageEnabled, false);
    assert.equal(b1.data.realtimeDatabaseEnabled, false);

    const r2 = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(r2.status, 200);
  });
});

test('Stage 15.1.3: Missing, invalid, revoked, and unverified tokens are strictly rejected', async () => {
  await withServer({}, async (baseUrl) => {
    const missing = await fetch(`${baseUrl}/api/v1/auth/session`);
    assert.equal(missing.status, 401);

    const invalid = await fetch(`${baseUrl}/api/v1/auth/session`, {
      headers: { Authorization: 'Bearer bad-token' },
    });
    assert.equal(invalid.status, 401);

    const revoked = await fetch(`${baseUrl}/api/v1/auth/session`, {
      headers: { Authorization: 'Bearer revoked' },
    });
    assert.equal(revoked.status, 401);
    const revBody = (await revoked.json()) as { error: { code: string; message: string } };
    assert.match(revBody.error.message, /revoked/i);

    const unverified = await fetch(`${baseUrl}/api/v1/auth/session`, {
      headers: { Authorization: 'Bearer unverified' },
    });
    assert.equal(unverified.status, 403);
  });
});

test('Stage 15.1.4: Inactive/suspended membership & unauthorized role access are blocked', async () => {
  await withServer(
    {
      verifyIdToken: async (token) => {
        if (token === 'suspended-uid') return { uid: 'susp_1', email_verified: true };
        if (token === 'valid-agent') return { uid: 'ag_1', email_verified: true };
        if (token === 'valid-chair') return { uid: 'chair_1', email_verified: true };
        throw new Error('Invalid');
      },
    },
    async (baseUrl) => {
      // Inactive / missing membership
      const susp = await fetch(`${baseUrl}/api/v1/auth/session`, {
        headers: { Authorization: 'Bearer suspended-uid' },
      });
      assert.equal(susp.status, 403);

      // Agent can read own session, but cannot access executive route
      const agSession = await fetch(`${baseUrl}/api/v1/auth/session`, {
        headers: { Authorization: 'Bearer valid-agent' },
      });
      assert.equal(agSession.status, 200);

      const agAdmin = await fetch(`${baseUrl}/api/v1/admin/status`, {
        headers: { Authorization: 'Bearer valid-agent' },
      });
      assert.equal(agAdmin.status, 403);

      // Chairman succeeds on executive status route
      const chAdmin = await fetch(`${baseUrl}/api/v1/admin/status`, {
        headers: { Authorization: 'Bearer valid-chair' },
      });
      assert.equal(chAdmin.status, 200);

      // Anti-self-approval check
      assert.throws(() => assertNotSelfApproval('uid_1', 'uid_1'));
      assert.throws(() => assertNotSelfApproval('uid_1', 'uid_2', 'AJA000009', 'AJA000009'));
      assert.doesNotThrow(() => assertNotSelfApproval('uid_1', 'uid_2', 'AJA000001', 'AJA000009'));
    }
  );
});

test('Stage 15.1.5: CORS allowlist, 404/JSON error handling, and locked financial routes', async () => {
  await withServer({}, async (baseUrl) => {
    const allowedCors = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://ajarealventures.web.app' },
    });
    assert.equal(allowedCors.status, 200);
    assert.equal(
      allowedCors.headers.get('access-control-allow-origin'),
      'https://ajarealventures.web.app'
    );

    const blockedCors = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(blockedCors.status, 403);

    const lockedPayment = await fetch(`${baseUrl}/api/v1/payments/PAY-1/verify`, {
      method: 'POST',
    });
    assert.equal(lockedPayment.status, 501);
    const lockedBody = (await lockedPayment.json()) as { error: { code: string } };
    assert.equal(lockedBody.error.code, 'POLICY_LOCKED');

    const notFound = await fetch(`${baseUrl}/api/v1/nonexistent`);
    assert.equal(notFound.status, 404);
  });
});
