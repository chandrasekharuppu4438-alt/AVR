import assert from 'node:assert/strict';
import test from 'node:test';
import { createFinancialBackendClient } from '../src/lib/financialBackendClient.js';
import { getPublicReleaseCapabilities, isRestrictedPublicOnlyMode } from '../src/lib/publicReleaseConfig.js';

test('Phase 30 Path A: Restricted public-only isolation flag disables portal, booking modal, and simulator', () => {
  assert.equal(isRestrictedPublicOnlyMode({}), false);
  assert.deepEqual(getPublicReleaseCapabilities({}), {
    restrictedPublicOnly: false,
    allowPortalAccess: true,
    allowPlotBookingModal: true,
    allowDifferentialSimulator: true,
  });

  assert.equal(isRestrictedPublicOnlyMode({ VITE_RESTRICTED_PUBLIC_ONLY: 'true' }), true);
  assert.deepEqual(getPublicReleaseCapabilities({ VITE_RESTRICTED_PUBLIC_ONLY: 'true' }), {
    restrictedPublicOnly: true,
    allowPortalAccess: false,
    allowPlotBookingModal: false,
    allowDifferentialSimulator: false,
  });
});

test('Phase 30 Path B: FinancialBackendClient enforces token, backend URL, idempotency, in-flight dedupe & status mapping', async () => {
  const unconfigured = createFinancialBackendClient({
    baseUrl: '',
    getIdToken: async () => 'tok_1',
  });
  const res501 = await unconfigured.getMyWalletSummary();
  assert.equal(res501.ok, false);
  if (!res501.ok) assert.equal(res501.statusCode, 501);

  const unauth = createFinancialBackendClient({
    baseUrl: 'http://localhost:8080',
    getIdToken: async () => null,
  });
  const res401 = await unauth.getMyWalletSummary();
  assert.equal(res401.ok, false);
  if (!res401.ok) assert.equal(res401.statusCode, 401);

  // Successful replay + in-flight duplicate guard
  let capturedHeaders: Record<string, string> = {};
  let releaseFetch!: () => void;
  const gate = new Promise<void>((r) => {
    releaseFetch = r;
  });

  const client = createFinancialBackendClient({
    baseUrl: 'http://localhost:8080',
    getIdToken: async () => 'valid_id_token',
    fetchImpl: async (_url, init) => {
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
      await gate;
      return new Response(JSON.stringify({ success: true, data: { status: 'APPROVED' } }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'x-correlation-id': 'corr_test_30',
          'x-idempotency-replayed': 'true',
        },
      });
    },
  });

  const p1 = client.approveBooking('BK_1', { notes: 'ok' }, 'idem_fixed_30');
  const p2 = client.approveBooking('BK_1', { notes: 'ok' }, 'idem_fixed_30');
  const dupRes = await p2;
  assert.equal(dupRes.ok, false);
  if (!dupRes.ok) {
    assert.equal(dupRes.statusCode, 409);
    assert.equal(dupRes.code, 'DUPLICATE_IN_FLIGHT');
  }

  releaseFetch();
  const okRes = await p1;
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.replayed, true);
    assert.equal(okRes.correlationId, 'corr_test_30');
    assert.equal(capturedHeaders.Authorization, 'Bearer valid_id_token');
    assert.equal(capturedHeaders['Idempotency-Key'], 'idem_fixed_30');
  }

  // 422 payout confirmation block propagation
  const blockedClient = createFinancialBackendClient({
    baseUrl: 'http://localhost:8080',
    getIdToken: async () => 'valid_id_token',
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: 'BUSINESS_VALIDATION_ERROR',
            message: 'Payout confirmation is blocked pending DEC-02/DEC-03.',
            requestId: 'corr_blk_30',
          },
        }),
        { status: 422, headers: { 'content-type': 'application/json' } }
      ),
  });
  const res422 = await blockedClient.confirmPayout('PO_1');
  assert.equal(res422.ok, false);
  if (!res422.ok) {
    assert.equal(res422.statusCode, 422);
    assert.equal(res422.code, 'BUSINESS_VALIDATION_ERROR');
  }
});
