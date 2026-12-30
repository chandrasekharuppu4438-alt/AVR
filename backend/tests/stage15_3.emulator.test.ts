import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createApp } from '../src/app.js';
import { createAuditService, createFirestoreAuditStore } from '../src/audit/auditService.js';
import { createBookingService } from '../src/booking/bookingService.js';
import { BookingRecord } from '../src/booking/bookingTypes.js';
import { BackendEnvConfig } from '../src/config/env.js';
import { createFirestoreIdempotencyStore } from '../src/idempotency/idempotencyService.js';
import { ServerOrgMembership } from '../src/middleware/orgRoleMiddleware.js';
import { createPaymentService } from '../src/payment/paymentService.js';
import { createFirestoreWebhookReplayStore } from '../src/payment/webhookReplayProtection.js';
import { computeWebhookHmacSignature } from '../src/payment/webhookVerification.js';

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '';
if (!EMULATOR_HOST || !/^(127\.0\.0\.1|localhost):\d+$/.test(EMULATOR_HOST)) {
  throw new Error(
    `BLOCKED: FIRESTORE_EMULATOR_HOST must point to local emulator (got "${EMULATOR_HOST}"). Refusing to run against production Firestore.`
  );
}

const EMULATOR_PROJECT_ID = 'demo-aja-stage15-3';
const WORKSPACE_ID = 'ws_aja_org';
const OTHER_WORKSPACE_ID = 'ws_other_org';
const WEBHOOK_SECRET = 'whsec_emulator_test_secret_12345678';

const appInstance =
  getApps().length > 0 ? getApps()[0] : initializeApp({ projectId: EMULATOR_PROJECT_ID });
const db = getFirestore(appInstance);

const MEMBERS: Record<string, ServerOrgMembership> = {
  token_chair: {
    uid: 'uid_chair',
    workspaceId: WORKSPACE_ID,
    role: 'CHAIRMAN',
    status: 'ACTIVE',
    memberId: 'MEM_CHAIR',
    isAdmin: true,
  },
  token_sm_hyd: {
    uid: 'uid_sm_hyd',
    workspaceId: WORKSPACE_ID,
    role: 'SENIOR_MANAGEMENT',
    status: 'ACTIVE',
    orgUnitId: 'org_hyd',
    memberId: 'MEM_SM_HYD',
    isAdmin: false,
  },
  token_sm_other: {
    uid: 'uid_sm_other',
    workspaceId: WORKSPACE_ID,
    role: 'SENIOR_MANAGEMENT',
    status: 'ACTIVE',
    orgUnitId: 'org_vizag',
    memberId: 'MEM_SM_OTHER',
    isAdmin: false,
  },
  token_mgr: {
    uid: 'uid_mgr',
    workspaceId: WORKSPACE_ID,
    role: 'MANAGER',
    status: 'ACTIVE',
    orgUnitId: 'org_hyd',
    teamId: 'team_alpha',
    memberId: 'MEM_MGR',
    isAdmin: false,
  },
  token_agent: {
    uid: 'uid_agent',
    workspaceId: WORKSPACE_ID,
    role: 'AGENT',
    status: 'ACTIVE',
    orgUnitId: 'org_hyd',
    teamId: 'team_alpha',
    managerUid: 'uid_mgr',
    seniorManagementUid: 'uid_sm_hyd',
    memberId: 'MEM_AGENT_1',
    isAdmin: false,
  },
  token_cust: {
    uid: 'uid_cust',
    workspaceId: WORKSPACE_ID,
    role: 'CUSTOMER',
    status: 'ACTIVE',
    isAdmin: false,
  },
};

function startEmulatorApp() {
  const config: BackendEnvConfig = {
    nodeEnv: 'test',
    port: 0,
    firebaseProjectId: EMULATOR_PROJECT_ID,
    firestoreDatabaseId: '(default)',
    orgWorkspaceId: WORKSPACE_ID,
    allowedCorsOrigins: ['http://localhost:3000'],
    rateLimitWindowMs: 60000,
    rateLimitMaxRequests: 500,
  };

  const idempotencyStore = createFirestoreIdempotencyStore(db, WORKSPACE_ID);
  const auditStore = createFirestoreAuditStore(db);
  const bookingService = createBookingService(db);
  const paymentService = createPaymentService(db);
  const webhookReplayStore = createFirestoreWebhookReplayStore(db);

  const app = createApp({
    config,
    verifyIdToken: async (token) => {
      const m = MEMBERS[token];
      if (!m) throw new Error('Invalid token');
      return { uid: m.uid, email: `${m.uid}@aja.test`, email_verified: true };
    },
    resolveMembership: async (uid, wsId) => {
      const found = Object.values(MEMBERS).find((m) => m.uid === uid && m.workspaceId === wsId);
      return found ?? null;
    },
    idempotencyStore,
    auditStore,
    bookingService,
    paymentService,
    webhookReplayStore,
    webhookSecrets: { razorpay: WEBHOOK_SECRET },
  });

  const server = http.createServer(app);
  return { server, auditStore };
}

async function httpJson(
  port: number,
  method: string,
  path: string,
  opts?: { token?: string; idempotencyKey?: string; body?: unknown; headers?: Record<string, string> }
) {
  const headers: Record<string, string> = {
    ...(opts?.headers ?? {}),
  };
  if (opts?.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts?.idempotencyKey) headers['idempotency-key'] = opts.idempotencyKey;
  if (opts?.body !== undefined) headers['content-type'] = 'application/json';

  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers,
    body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, headers: res.headers, body: json };
}

async function seedBooking(booking: BookingRecord) {
  await db.doc(`workspaces/${booking.workspaceId}/bookings/${booking.bookingId}`).set(booking);
}

test('Emulator A & B & D & E: Booking approval/rejection, payment verification, audit & idempotency in Firestore Emulator', async () => {
  const { server, auditStore } = startEmulatorApp();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;

  try {
    // A1: Seed bookings in Emulator
    await seedBooking({
      bookingId: 'BK_EMU_1',
      workspaceId: WORKSPACE_ID,
      ownerId: 'uid_agent',
      ventureId: 'V_1',
      plotNumber: 'P-101',
      customerName: 'Sita Devi',
      customerUid: 'uid_cust',
      agentMemberId: 'MEM_AGENT_1',
      assignedAgentUid: 'uid_agent',
      managerUid: 'uid_mgr',
      seniorManagementUid: 'uid_sm_hyd',
      teamId: 'team_alpha',
      orgUnitId: 'org_hyd',
      areaSqYd: 200,
      rateColumn: 2000,
      agreementAmount: 1_000_000,
      collectedAmount: 0,
      status: 'PENDING_APPROVAL',
    });

    await seedBooking({
      bookingId: 'BK_EMU_REJECT',
      workspaceId: WORKSPACE_ID,
      ownerId: 'uid_agent',
      ventureId: 'V_1',
      plotNumber: 'P-102',
      customerName: 'Mohan Rao',
      customerUid: 'uid_cust',
      agentMemberId: 'MEM_AGENT_1',
      assignedAgentUid: 'uid_agent',
      managerUid: 'uid_mgr',
      seniorManagementUid: 'uid_sm_hyd',
      teamId: 'team_alpha',
      orgUnitId: 'org_hyd',
      areaSqYd: 150,
      rateColumn: 1800,
      agreementAmount: 500_000,
      collectedAmount: 0,
      status: 'PENDING_APPROVAL',
    });

    await seedBooking({
      bookingId: 'BK_EMU_SELF',
      workspaceId: WORKSPACE_ID,
      ownerId: 'uid_sm_hyd',
      ventureId: 'V_1',
      plotNumber: 'P-103',
      customerName: 'Self Test',
      agentMemberId: 'MEM_SM_HYD',
      assignedAgentUid: 'uid_sm_hyd',
      seniorManagementUid: 'uid_sm_hyd',
      orgUnitId: 'org_hyd',
      areaSqYd: 100,
      rateColumn: 1500,
      agreementAmount: 300_000,
      collectedAmount: 0,
      status: 'PENDING_APPROVAL',
    });

    await seedBooking({
      bookingId: 'BK_EMU_CROSS_WS',
      workspaceId: OTHER_WORKSPACE_ID,
      ownerId: 'uid_agent',
      ventureId: 'V_2',
      plotNumber: 'P-201',
      customerName: 'Other WS',
      agentMemberId: 'MEM_AGENT_1',
      areaSqYd: 100,
      rateColumn: 1500,
      agreementAmount: 300_000,
      collectedAmount: 0,
      status: 'PENDING_APPROVAL',
    });

    // A4: Unauthorized roles (AGENT, MANAGER, CUSTOMER, out-of-org SM) rejected
    for (const badToken of ['token_agent', 'token_mgr', 'token_cust', 'token_sm_other']) {
      const res = await httpJson(port, 'POST', '/api/v1/bookings/BK_EMU_1/approve', {
        token: badToken,
        idempotencyKey: `idem_unauth_${badToken}`,
        body: {},
      });
      assert.equal(res.status, 403);
    }

    // A5: Self-approval rejected
    const selfRes = await httpJson(port, 'POST', '/api/v1/bookings/BK_EMU_SELF/approve', {
      token: 'token_sm_hyd',
      idempotencyKey: 'idem_self_approve_1',
      body: {},
    });
    assert.equal(selfRes.status, 403);

    // A6: Cross-workspace booking access rejected (not in ws_aja_org -> 404 concealed)
    const crossWsRes = await httpJson(port, 'GET', '/api/v1/bookings/BK_EMU_CROSS_WS/status', {
      token: 'token_chair',
    });
    assert.equal(crossWsRes.status, 404);

    // A7: Confirm before payment or approval rejected
    const confirmEarly = await httpJson(port, 'POST', '/api/v1/bookings/BK_EMU_1/confirm', {
      token: 'token_chair',
      idempotencyKey: 'idem_confirm_early',
      body: {},
    });
    assert.equal(confirmEarly.status, 409);

    // A2: Approve valid pending booking
    const approveRes = await httpJson(port, 'POST', '/api/v1/bookings/BK_EMU_1/approve', {
      token: 'token_sm_hyd',
      idempotencyKey: 'idem_approve_emu_1',
      body: { sponsorChainIds: ['MEM_AGENT_1', 'MEM_MGR'] },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data.status, 'APPROVED');

    // A8 & E2: Replay completed approval returns stored 200 with X-Idempotency-Replayed: true
    const replayRes = await httpJson(port, 'POST', '/api/v1/bookings/BK_EMU_1/approve', {
      token: 'token_sm_hyd',
      idempotencyKey: 'idem_approve_emu_1',
      body: { sponsorChainIds: ['MEM_AGENT_1', 'MEM_MGR'] },
    });
    assert.equal(replayRes.status, 200);
    assert.equal(replayRes.headers.get('x-idempotency-replayed'), 'true');

    // E3: Different payload with same idempotency key returns 409
    const mismatchRes = await httpJson(port, 'POST', '/api/v1/bookings/BK_EMU_1/approve', {
      token: 'token_sm_hyd',
      idempotencyKey: 'idem_approve_emu_1',
      body: { sponsorChainIds: ['MEM_DIFFERENT'] },
    });
    assert.equal(mismatchRes.status, 409);

    // A7: Confirming APPROVED booking without verified payment fails with 422
    const confirmNoPay = await httpJson(port, 'POST', '/api/v1/bookings/BK_EMU_1/confirm', {
      token: 'token_chair',
      idempotencyKey: 'idem_confirm_nopay',
      body: {},
    });
    assert.equal(confirmNoPay.status, 422);

    // A3 & A7: Reject eligible pending booking, then reject subsequent approval attempt
    const rejectRes = await httpJson(port, 'POST', '/api/v1/bookings/BK_EMU_REJECT/reject', {
      token: 'token_chair',
      idempotencyKey: 'idem_reject_emu_1',
      body: { reason: 'Incomplete KYC documentation' },
    });
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body.data.status, 'REJECTED');

    const approveRejected = await httpJson(port, 'POST', '/api/v1/bookings/BK_EMU_REJECT/approve', {
      token: 'token_chair',
      idempotencyKey: 'idem_approve_rejected',
      body: {},
    });
    assert.equal(approveRejected.status, 409);

    // B1: Submit valid payment claim (40% = 400,000 INR)
    const claimRes = await httpJson(port, 'POST', '/api/v1/payments/claims', {
      token: 'token_agent',
      idempotencyKey: 'idem_claim_1',
      body: {
        paymentId: 'PAY_EMU_1',
        bookingId: 'BK_EMU_1',
        amount: 400_000,
        currency: 'INR',
        method: 'UPI',
        reference: 'UTR_EMU_1001',
      },
    });
    assert.equal(claimRes.status, 201);
    assert.equal(claimRes.body.data.status, 'PENDING');

    // B9: Payment exceeding remaining agreement amount fails (422)
    const overClaim = await httpJson(port, 'POST', '/api/v1/payments/claims', {
      token: 'token_agent',
      idempotencyKey: 'idem_claim_over',
      body: {
        paymentId: 'PAY_EMU_OVER',
        bookingId: 'BK_EMU_1',
        amount: 1_500_000,
        currency: 'INR',
        method: 'BANK_TRANSFER',
        reference: 'UTR_EMU_OVER',
      },
    });
    assert.equal(overClaim.status, 422);

    // B6: Duplicate external reference rejected (409)
    const dupRefClaim = await httpJson(port, 'POST', '/api/v1/payments/claims', {
      token: 'token_agent',
      idempotencyKey: 'idem_claim_dup_ref',
      body: {
        paymentId: 'PAY_EMU_DUPREF',
        bookingId: 'BK_EMU_1',
        amount: 100_000,
        currency: 'INR',
        method: 'UPI',
        reference: 'UTR_EMU_1001',
      },
    });
    assert.equal(dupRefClaim.status, 409);

    // B7: Agent cannot verify own payment claim (403)
    const selfVerify = await httpJson(port, 'POST', '/api/v1/payments/PAY_EMU_1/verify', {
      token: 'token_agent',
      idempotencyKey: 'idem_self_verify',
      body: {},
    });
    assert.equal(selfVerify.status, 403);

    // B2: Senior Management verifies valid payment (40% collection = 4000 bps)
    const verifyRes = await httpJson(port, 'POST', '/api/v1/payments/PAY_EMU_1/verify', {
      token: 'token_sm_hyd',
      idempotencyKey: 'idem_verify_1',
      body: { notes: 'UTR matched in bank statement' },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.status, 'VERIFIED');
    assert.equal(verifyRes.body.data.commissionTriggerBoundary.collectionRatioBps, 4000);

    // B8: Re-verifying or rejecting verified payment fails (409)
    const reVerify = await httpJson(port, 'POST', '/api/v1/payments/PAY_EMU_1/verify', {
      token: 'token_chair',
      idempotencyKey: 'idem_reverify_1',
      body: {},
    });
    assert.equal(reVerify.status, 409);

    // Booking confirmation now succeeds after verified payment
    const confirmOk = await httpJson(port, 'POST', '/api/v1/bookings/BK_EMU_1/confirm', {
      token: 'token_chair',
      idempotencyKey: 'idem_confirm_ok',
      body: {},
    });
    assert.equal(confirmOk.status, 200);
    assert.equal(confirmOk.body.data.status, 'CONFIRMED');

    // B10: Rejected payment cannot be silently verified
    const claimForReject = await httpJson(port, 'POST', '/api/v1/payments/claims', {
      token: 'token_agent',
      idempotencyKey: 'idem_claim_reject_1',
      body: {
        paymentId: 'PAY_EMU_REJ',
        bookingId: 'BK_EMU_1',
        amount: 50_000,
        currency: 'INR',
        method: 'CHEQUE',
        reference: 'CHQ_EMU_999',
      },
    });
    assert.equal(claimForReject.status, 201);

    const payRejectRes = await httpJson(port, 'POST', '/api/v1/payments/PAY_EMU_REJ/reject', {
      token: 'token_chair',
      idempotencyKey: 'idem_pay_reject_1',
      body: { reason: 'Cheque bounced' },
    });
    assert.equal(payRejectRes.status, 200);
    assert.equal(payRejectRes.body.data.status, 'REJECTED');

    const verifyRejectedPay = await httpJson(port, 'POST', '/api/v1/payments/PAY_EMU_REJ/verify', {
      token: 'token_chair',
      idempotencyKey: 'idem_verify_rejected_pay',
      body: {},
    });
    assert.equal(verifyRejectedPay.status, 409);

    // D1–D7: Verify audit logs & idempotency records actually exist in Emulator
    const auditSnaps = await db.collection(`workspaces/${WORKSPACE_ID}/financialAuditLogs`).get();
    assert.ok(auditSnaps.size >= 5, 'Financial audit logs must be persisted in Emulator');
    const idemSnaps = await db.collection(`workspaces/${WORKSPACE_ID}/idempotencyKeys`).get();
    assert.ok(idemSnaps.size >= 5, 'Idempotency records must be persisted in Emulator');

    // D3 & D4: Duplicate deterministic audit write is safe and no update/delete exposed
    const auditSvc = createAuditService(auditStore);
    assert.equal('update' in auditSvc, false);
    assert.equal('delete' in auditSvc, false);
    const dupAudit = await auditSvc.recordAuditEvent({
      eventId: 'evt_fixed_emu_check',
      eventType: 'PAYMENT_VERIFIED',
      category: 'FINANCIAL',
      actorUid: 'uid_sm_hyd',
      actorRole: 'SENIOR_MANAGEMENT',
      workspaceId: WORKSPACE_ID,
      targetType: 'PAYMENT',
      targetId: 'PAY_EMU_1',
      action: 'VERIFY_PAYMENT',
      outcome: 'ALLOWED',
      correlationId: 'corr_emu_1',
    });
    assert.equal(dupAudit.status, 'CREATED');
    const dupAudit2 = await auditSvc.recordAuditEvent({
      eventId: 'evt_fixed_emu_check',
      eventType: 'PAYMENT_VERIFIED',
      category: 'FINANCIAL',
      actorUid: 'uid_sm_hyd',
      actorRole: 'SENIOR_MANAGEMENT',
      workspaceId: WORKSPACE_ID,
      targetType: 'PAYMENT',
      targetId: 'PAY_EMU_1',
      action: 'VERIFY_PAYMENT',
      outcome: 'ALLOWED',
      correlationId: 'corr_emu_1',
    });
    assert.equal(dupAudit2.status, 'ALREADY_EXISTS');

    // Webhook HMAC + replay protection in Emulator
    const whPayload = {
      eventId: 'evt_wh_emu_1',
      paymentId: 'PAY_EMU_1',
      bookingId: 'BK_EMU_1',
      amount: 400_000,
      currency: 'INR',
      externalReference: 'UTR_EMU_1001',
      status: 'CAPTURED',
    };
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = computeWebhookHmacSignature(JSON.stringify(whPayload), ts, WEBHOOK_SECRET);
    const wh1 = await httpJson(port, 'POST', '/api/v1/webhooks/payments/razorpay', {
      body: whPayload,
      headers: { 'x-webhook-signature': sig, 'x-webhook-timestamp': ts },
    });
    assert.equal(wh1.status, 200);
    assert.equal(wh1.body.data.status, 'RECORDED');

    const whReplay = await httpJson(port, 'POST', '/api/v1/webhooks/payments/razorpay', {
      body: whPayload,
      headers: { 'x-webhook-signature': sig, 'x-webhook-timestamp': ts },
    });
    assert.equal(whReplay.status, 409);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Emulator C: Concurrent booking approvals, concurrent payment verifications, and shared Idempotency-Key lock', async () => {
  const { server } = startEmulatorApp();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;

  try {
    await seedBooking({
      bookingId: 'BK_CONC_1',
      workspaceId: WORKSPACE_ID,
      ownerId: 'uid_agent',
      ventureId: 'V_1',
      plotNumber: 'P-301',
      customerName: 'Concurrent Customer',
      agentMemberId: 'MEM_AGENT_1',
      assignedAgentUid: 'uid_agent',
      seniorManagementUid: 'uid_sm_hyd',
      orgUnitId: 'org_hyd',
      areaSqYd: 200,
      rateColumn: 2000,
      agreementAmount: 1_000_000,
      collectedAmount: 0,
      status: 'PENDING_APPROVAL',
    });

    // C1: Two concurrent booking approval attempts with distinct idempotency keys
    const [app1, app2] = await Promise.all([
      httpJson(port, 'POST', '/api/v1/bookings/BK_CONC_1/approve', {
        token: 'token_chair',
        idempotencyKey: 'idem_conc_app_1',
        body: {},
      }),
      httpJson(port, 'POST', '/api/v1/bookings/BK_CONC_1/approve', {
        token: 'token_sm_hyd',
        idempotencyKey: 'idem_conc_app_2',
        body: {},
      }),
    ]);
    const appStatuses = [app1.status, app2.status].sort();
    assert.deepEqual(appStatuses, [200, 409]);

    // C2: Create 1 payment claim and fire two concurrent verification requests
    const claim = await httpJson(port, 'POST', '/api/v1/payments/claims', {
      token: 'token_agent',
      idempotencyKey: 'idem_conc_claim_1',
      body: {
        paymentId: 'PAY_CONC_1',
        bookingId: 'BK_CONC_1',
        amount: 250_000,
        currency: 'INR',
        method: 'BANK_TRANSFER',
        reference: 'UTR_CONC_1',
      },
    });
    assert.equal(claim.status, 201);

    const [ver1, ver2] = await Promise.all([
      httpJson(port, 'POST', '/api/v1/payments/PAY_CONC_1/verify', {
        token: 'token_chair',
        idempotencyKey: 'idem_conc_ver_1',
        body: {},
      }),
      httpJson(port, 'POST', '/api/v1/payments/PAY_CONC_1/verify', {
        token: 'token_sm_hyd',
        idempotencyKey: 'idem_conc_ver_2',
        body: {},
      }),
    ]);
    const verStatuses = [ver1.status, ver2.status].sort();
    assert.deepEqual(verStatuses, [200, 409]);

    // Verify collectedAmount incremented exactly ONCE
    const bSnap = await db.doc(`workspaces/${WORKSPACE_ID}/bookings/BK_CONC_1`).get();
    const bData = bSnap.data() as BookingRecord;
    assert.equal(bData.collectedAmount, 250_000);
    assert.equal(bData.verifiedPaymentCount, 1);

    // C3: Concurrent requests sharing the SAME Idempotency-Key
    const [sameKey1, sameKey2] = await Promise.all([
      httpJson(port, 'POST', '/api/v1/payments/claims', {
        token: 'token_agent',
        idempotencyKey: 'idem_shared_key_race',
        body: {
          paymentId: 'PAY_CONC_2',
          bookingId: 'BK_CONC_1',
          amount: 100_000,
          currency: 'INR',
          method: 'UPI',
          reference: 'UTR_CONC_2',
        },
      }),
      httpJson(port, 'POST', '/api/v1/payments/claims', {
        token: 'token_agent',
        idempotencyKey: 'idem_shared_key_race',
        body: {
          paymentId: 'PAY_CONC_2',
          bookingId: 'BK_CONC_1',
          amount: 100_000,
          currency: 'INR',
          method: 'UPI',
          reference: 'UTR_CONC_2',
        },
      }),
    ]);
    const raceStatuses = [sameKey1.status, sameKey2.status].sort();
    // Either [201, 201] (one executed, one replayed) or [201, 409] (one executed, one in-progress conflict)
    assert.equal(raceStatuses[0], 201);
    assert.ok(raceStatuses[1] === 201 || raceStatuses[1] === 409);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Emulator 15.3 Phase 34C: Concurrent identical webhook replay race returns [200, 409] with single receipt', async () => {
  const { server } = startEmulatorApp();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;

  try {
    await seedBooking({
      bookingId: 'BK_WH_RACE_34C',
      workspaceId: WORKSPACE_ID,
      ownerId: 'uid_agent',
      ventureId: 'V_1',
      plotNumber: 'P-34C',
      customerName: 'Webhook Race Customer',
      agentMemberId: 'MEM_AGENT_1',
      assignedAgentUid: 'uid_agent',
      seniorManagementUid: 'uid_sm_hyd',
      orgUnitId: 'org_hyd',
      areaSqYd: 100,
      rateColumn: 1000,
      agreementAmount: 100_000,
      collectedAmount: 0,
      status: 'APPROVED',
    });
    await db.doc(`workspaces/${WORKSPACE_ID}/payments/PAY_WH_RACE_34C`).set({
      paymentId: 'PAY_WH_RACE_34C',
      workspaceId: WORKSPACE_ID,
      bookingId: 'BK_WH_RACE_34C',
      ownerId: 'uid_agent',
      customerName: 'Webhook Race Customer',
      amount: 50_000,
      currency: 'INR',
      method: 'BANK_TRANSFER',
      reference: 'UTR_WH_RACE_34C',
      status: 'PENDING',
    });

    const payload = {
      eventId: 'evt_wh_race_34c',
      paymentId: 'PAY_WH_RACE_34C',
      bookingId: 'BK_WH_RACE_34C',
      amount: 50_000,
      currency: 'INR',
      externalReference: 'UTR_WH_RACE_34C',
      status: 'CAPTURED',
    };
    const rawBody = JSON.stringify(payload);
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = computeWebhookHmacSignature(rawBody, ts, WEBHOOK_SECRET);
    const headers = { 'x-webhook-signature': sig, 'x-webhook-timestamp': ts };

    const [w1, w2] = await Promise.all([
      httpJson(port, 'POST', '/api/v1/webhooks/payments/razorpay', { headers, body: payload }),
      httpJson(port, 'POST', '/api/v1/webhooks/payments/razorpay', { headers, body: payload }),
    ]);
    assert.deepEqual([w1.status, w2.status].sort(), [200, 409]);

    const receiptsSnap = await db
      .collection(`workspaces/${WORKSPACE_ID}/webhookEvents`)
      .where('eventId', '==', 'evt_wh_race_34c')
      .get();
    assert.equal(receiptsSnap.size, 1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
