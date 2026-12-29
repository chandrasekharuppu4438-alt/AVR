import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createApp } from '../src/app.js';
import { createFirestoreAuditStore } from '../src/audit/auditService.js';
import { createBookingService } from '../src/booking/bookingService.js';
import { BookingRecord } from '../src/booking/bookingTypes.js';
import { createCommissionLedgerService } from '../src/commission/commissionLedgerService.js';
import { createCommissionReversalService } from '../src/commission/commissionReversalService.js';
import { BackendEnvConfig } from '../src/config/env.js';
import { createFirestoreIdempotencyStore } from '../src/idempotency/idempotencyService.js';
import { ServerOrgMembership } from '../src/middleware/orgRoleMiddleware.js';
import { createPaymentService } from '../src/payment/paymentService.js';
import { PaymentRecord } from '../src/payment/paymentTypes.js';
import { createWalletService } from '../src/wallet/walletService.js';

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '';
if (!EMULATOR_HOST || !/^(127\.0\.0\.1|localhost):\d+$/.test(EMULATOR_HOST)) {
  throw new Error(
    `BLOCKED: FIRESTORE_EMULATOR_HOST must point to local emulator (got "${EMULATOR_HOST}").`
  );
}

const EMULATOR_PROJECT_ID = 'demo-aja-stage15-4';
const WORKSPACE_ID = 'ws_aja_org';

const appInstance =
  getApps().length > 0 ? getApps()[0] : initializeApp({ projectId: EMULATOR_PROJECT_ID });
const db = getFirestore(appInstance);

const MEMBERS: Record<string, ServerOrgMembership & { name: string; rank: string; parentMemberId: string | null }> = {
  token_chair: {
    uid: 'uid_chair',
    workspaceId: WORKSPACE_ID,
    role: 'CHAIRMAN',
    status: 'ACTIVE',
    memberId: 'MEM_CC',
    name: 'Chairman Club',
    rank: 'CC',
    parentMemberId: null,
    isAdmin: true,
  },
  token_sm_hyd: {
    uid: 'uid_sm_hyd',
    workspaceId: WORKSPACE_ID,
    role: 'SENIOR_MANAGEMENT',
    status: 'ACTIVE',
    orgUnitId: 'org_hyd',
    memberId: 'MEM_SM_HYD',
    name: 'Hyd SM',
    rank: 'DGM',
    parentMemberId: 'MEM_CC',
    isAdmin: false,
  },
  token_sm_other: {
    uid: 'uid_sm_other',
    workspaceId: WORKSPACE_ID,
    role: 'SENIOR_MANAGEMENT',
    status: 'ACTIVE',
    orgUnitId: 'org_vizag',
    memberId: 'MEM_SM_OTHER',
    name: 'Vizag SM',
    rank: 'DGM',
    parentMemberId: 'MEM_CC',
    isAdmin: false,
  },
  token_mgr: {
    uid: 'uid_mgr',
    workspaceId: WORKSPACE_ID,
    role: 'MANAGER',
    status: 'ACTIVE',
    orgUnitId: 'org_hyd',
    teamId: 'team_alpha',
    seniorManagementUid: 'uid_sm_hyd',
    memberId: 'MEM_MGR',
    name: 'Alpha Manager',
    rank: 'DGM',
    parentMemberId: 'MEM_CC',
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
    memberId: 'MEM_AGENT',
    name: 'Alpha Agent',
    rank: 'MM',
    parentMemberId: 'MEM_MGR',
    isAdmin: false,
  },
  token_agent_other: {
    uid: 'uid_agent_other',
    workspaceId: WORKSPACE_ID,
    role: 'AGENT',
    status: 'ACTIVE',
    orgUnitId: 'org_vizag',
    teamId: 'team_beta',
    managerUid: 'uid_mgr_other',
    seniorManagementUid: 'uid_sm_other',
    memberId: 'MEM_AGENT_OTHER',
    name: 'Beta Agent',
    rank: 'MM',
    parentMemberId: null,
    isAdmin: false,
  },
  token_cust: {
    uid: 'uid_cust',
    workspaceId: WORKSPACE_ID,
    role: 'CUSTOMER',
    status: 'ACTIVE',
    memberId: 'MEM_CUST',
    name: 'Customer',
    rank: 'MM',
    parentMemberId: null,
    isAdmin: false,
  },
};

async function seedMembersInEmulator() {
  for (const m of Object.values(MEMBERS)) {
    await db.doc(`workspaces/${WORKSPACE_ID}/members/${m.uid}`).set({
      uid: m.uid,
      workspaceId: WORKSPACE_ID,
      role: m.role,
      status: 'ACTIVE',
      memberId: m.memberId,
      name: m.name,
      rank: m.rank,
      parentMemberId: m.parentMemberId,
      ...(m.orgUnitId ? { orgUnitId: m.orgUnitId } : {}),
      ...(m.teamId ? { teamId: m.teamId } : {}),
      ...(m.managerUid ? { managerUid: m.managerUid } : {}),
      ...(m.seniorManagementUid ? { seniorManagementUid: m.seniorManagementUid } : {}),
    });
  }
}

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
    idempotencyStore: createFirestoreIdempotencyStore(db, WORKSPACE_ID),
    auditStore: createFirestoreAuditStore(db),
    bookingService: createBookingService(db),
    paymentService: createPaymentService(db),
    commissionLedgerService: createCommissionLedgerService(db),
    commissionReversalService: createCommissionReversalService(db),
    walletService: createWalletService(db),
  });

  return http.createServer(app);
}

async function httpJson(
  port: number,
  method: string,
  path: string,
  opts?: { token?: string; idempotencyKey?: string; body?: unknown }
) {
  const headers: Record<string, string> = {};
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

test('Emulator 15.4 B & C & D & E: Partial collections (20k+30k+50k), derived wallet, and reversal in Firestore Emulator', async () => {
  await seedMembersInEmulator();
  const server = startEmulatorApp();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;

  try {
    const booking: BookingRecord = {
      bookingId: 'BK_PARTIAL_1',
      workspaceId: WORKSPACE_ID,
      ownerId: 'uid_agent',
      ventureId: 'V_1',
      plotNumber: 'P-401',
      customerName: 'Partial Buyer',
      customerUid: 'uid_cust',
      agentMemberId: 'MEM_AGENT',
      assignedAgentUid: 'uid_agent',
      managerUid: 'uid_mgr',
      seniorManagementUid: 'uid_sm_hyd',
      teamId: 'team_alpha',
      orgUnitId: 'org_hyd',
      sponsorChainIds: ['MEM_AGENT', 'MEM_MGR', 'MEM_CC'],
      areaSqYd: 100,
      rateColumn: 1000,
      agreementAmount: 100_000,
      collectedAmount: 100_000,
      verifiedPaymentCount: 3,
      status: 'CONFIRMED',
    };
    await db.doc(`workspaces/${WORKSPACE_ID}/bookings/${booking.bookingId}`).set(booking);

    // Seed 1 PENDING payment (must fail) and 3 VERIFIED partial payments (20k, 30k, 50k)
    const pendingPay: PaymentRecord = {
      paymentId: 'PAY_PEND_1',
      workspaceId: WORKSPACE_ID,
      bookingId: 'BK_PARTIAL_1',
      ownerId: 'uid_agent',
      customerName: 'Partial Buyer',
      amount: 10_000,
      currency: 'INR',
      method: 'UPI',
      reference: 'UTR_PEND_1',
      status: 'PENDING',
    };
    await db.doc(`workspaces/${WORKSPACE_ID}/payments/PAY_PEND_1`).set(pendingPay);

    const pendRes = await httpJson(port, 'POST', '/api/v1/commissions/process-verified-payment', {
      token: 'token_chair',
      idempotencyKey: 'idem_proc_pending',
      body: { paymentId: 'PAY_PEND_1' },
    });
    assert.equal(pendRes.status, 409);

    // Clean out pending payment from bookingPayments sum and test sequential partial collections
    await db.doc(`workspaces/${WORKSPACE_ID}/payments/PAY_PEND_1`).delete();

    // Payment 1: 20,000 INR
    await db.doc(`workspaces/${WORKSPACE_ID}/payments/PAY_P1`).set({
      paymentId: 'PAY_P1',
      workspaceId: WORKSPACE_ID,
      bookingId: 'BK_PARTIAL_1',
      ownerId: 'uid_agent',
      customerName: 'Partial Buyer',
      amount: 20_000,
      currency: 'INR',
      method: 'UPI',
      reference: 'UTR_P1',
      status: 'VERIFIED',
    });
    const r1 = await httpJson(port, 'POST', '/api/v1/commissions/process-verified-payment', {
      token: 'token_sm_hyd',
      idempotencyKey: 'idem_proc_p1',
      body: { paymentId: 'PAY_P1' },
    });
    assert.equal(r1.status, 201);
    assert.equal(r1.body.data.entriesCount, 2); // MM + DGM (CC = 0% skipped)

    // Duplicate processing of PAY_P1 rejected (409)
    const r1Dup = await httpJson(port, 'POST', '/api/v1/commissions/process-verified-payment', {
      token: 'token_chair',
      idempotencyKey: 'idem_proc_p1_dup',
      body: { paymentId: 'PAY_P1' },
    });
    assert.equal(r1Dup.status, 409);

    // Payment 2: +30,000 INR (cumulative 50,000)
    await db.doc(`workspaces/${WORKSPACE_ID}/payments/PAY_P2`).set({
      paymentId: 'PAY_P2',
      workspaceId: WORKSPACE_ID,
      bookingId: 'BK_PARTIAL_1',
      ownerId: 'uid_agent',
      customerName: 'Partial Buyer',
      amount: 30_000,
      currency: 'INR',
      method: 'UPI',
      reference: 'UTR_P2',
      status: 'VERIFIED',
    });
    const r2 = await httpJson(port, 'POST', '/api/v1/commissions/process-verified-payment', {
      token: 'token_sm_hyd',
      idempotencyKey: 'idem_proc_p2',
      body: { paymentId: 'PAY_P2' },
    });
    assert.equal(r2.status, 201);

    // Payment 3: +50,000 INR (cumulative 100,000 = 100%)
    await db.doc(`workspaces/${WORKSPACE_ID}/payments/PAY_P3`).set({
      paymentId: 'PAY_P3',
      workspaceId: WORKSPACE_ID,
      bookingId: 'BK_PARTIAL_1',
      ownerId: 'uid_agent',
      customerName: 'Partial Buyer',
      amount: 50_000,
      currency: 'INR',
      method: 'BANK_TRANSFER',
      reference: 'UTR_P3',
      status: 'VERIFIED',
    });
    const r3 = await httpJson(port, 'POST', '/api/v1/commissions/process-verified-payment', {
      token: 'token_chair',
      idempotencyKey: 'idem_proc_p3',
      body: { paymentId: 'PAY_P3' },
    });
    assert.equal(r3.status, 201);

    // D: Derived Wallet Reconciliation for Agent (MM = 50% of 100k = 50,000 INR = 5,000,000 paise)
    const agentWallet = await httpJson(port, 'GET', '/api/v1/wallets/me/summary', {
      token: 'token_agent',
    });
    assert.equal(agentWallet.status, 200);
    assert.equal(agentWallet.body.data.totalCommissionCreditsPaise, 5_000_000);
    assert.equal(agentWallet.body.data.netEarnedCommissionPaise, 5_000_000);
    assert.equal(agentWallet.body.data.reconciledWithLedger, true);
    assert.equal(agentWallet.body.data.availableAmountPaise, null);

    // Manager DGM = 20% of 100k = 20,000 INR = 2,000,000 paise
    const mgrWallet = await httpJson(port, 'GET', '/api/v1/wallets/me/summary', {
      token: 'token_mgr',
    });
    assert.equal(mgrWallet.status, 200);
    assert.equal(mgrWallet.body.data.totalCommissionCreditsPaise, 2_000_000);
    assert.equal(mgrWallet.body.data.reconciledWithLedger, true);

    // Chairman Club (CC) = 0%
    const ccWallet = await httpJson(port, 'GET', '/api/v1/wallets/me/summary', {
      token: 'token_chair',
    });
    assert.equal(ccWallet.status, 200);
    assert.equal(ccWallet.body.data.totalCommissionCreditsPaise, 0);

    // D6–D10: Role isolation on wallet & commission reads
    const custDenied = await httpJson(port, 'GET', '/api/v1/wallets/me/summary', {
      token: 'token_cust',
    });
    assert.equal(custDenied.status, 403);

    const agentCrossDenied = await httpJson(port, 'GET', '/api/v1/wallets/uid_mgr/summary', {
      token: 'token_agent',
    });
    assert.equal(agentCrossDenied.status, 403);

    const mgrTeamAllowed = await httpJson(port, 'GET', '/api/v1/wallets/uid_agent/summary', {
      token: 'token_mgr',
    });
    assert.equal(mgrTeamAllowed.status, 200);

    const mgrOutOfTeamDenied = await httpJson(
      port,
      'GET',
      '/api/v1/wallets/uid_agent_other/summary',
      { token: 'token_mgr' }
    );
    assert.equal(mgrOutOfTeamDenied.status, 403);

    const smOutOfOrgDenied = await httpJson(
      port,
      'GET',
      '/api/v1/wallets/uid_agent/summary',
      { token: 'token_sm_other' }
    );
    assert.equal(smOutOfOrgDenied.status, 403);

    // E: Reversal of PAY_P1 agent ledger entry
    const targetLedgerId = r1.body.data.ledgerEntryIds[0] as string;
    const revUnauth = await httpJson(port, 'POST', `/api/v1/commissions/${targetLedgerId}/reverse`, {
      token: 'token_agent',
      idempotencyKey: 'idem_rev_unauth',
      body: { reason: 'Attempt self reversal' },
    });
    assert.equal(revUnauth.status, 403);

    const revOk = await httpJson(port, 'POST', `/api/v1/commissions/${targetLedgerId}/reverse`, {
      token: 'token_chair',
      idempotencyKey: 'idem_rev_ok_1',
      body: { reason: 'Customer payment dispute adjustment' },
    });
    assert.equal(revOk.status, 200);
    assert.equal(revOk.body.data.entryType, 'COMMISSION_REVERSAL');

    // Original ledger entry remains untouched
    const origSnap = await db.doc(`workspaces/${WORKSPACE_ID}/commissionLedger/${targetLedgerId}`).get();
    assert.equal(origSnap.exists, true);
    assert.equal((origSnap.data() as { status: string }).status, 'APPROVED');

    // Duplicate reversal rejected (409)
    const revDup = await httpJson(port, 'POST', `/api/v1/commissions/${targetLedgerId}/reverse`, {
      token: 'token_chair',
      idempotencyKey: 'idem_rev_dup_1',
      body: { reason: 'Duplicate reversal' },
    });
    assert.equal(revDup.status, 409);

    // Wallet net balance reflects reversal accurately and reconciles with ledger
    const agentWalletAfterRev = await httpJson(port, 'GET', '/api/v1/wallets/me/summary', {
      token: 'token_agent',
    });
    assert.equal(agentWalletAfterRev.status, 200);
    assert.equal(agentWalletAfterRev.body.data.totalCommissionCreditsPaise, 5_000_000);
    assert.equal(agentWalletAfterRev.body.data.totalReversalsPaise, 1_000_000);
    assert.equal(agentWalletAfterRev.body.data.netEarnedCommissionPaise, 4_000_000);
    assert.equal(agentWalletAfterRev.body.data.reconciledWithLedger, true);

    // Verify settlements & payouts remain locked at 501 POLICY_LOCKED
    const payoutLocked = await httpJson(port, 'POST', '/api/v1/payouts/request', {
      token: 'token_agent',
      body: {},
    });
    assert.equal(payoutLocked.status, 501);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Emulator 15.4 F: Concurrent commission processing and concurrent reversal race safety', async () => {
  await seedMembersInEmulator();
  const server = startEmulatorApp();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;

  try {
    await db.doc(`workspaces/${WORKSPACE_ID}/bookings/BK_CONC_COMM`).set({
      bookingId: 'BK_CONC_COMM',
      workspaceId: WORKSPACE_ID,
      ownerId: 'uid_agent',
      ventureId: 'V_1',
      plotNumber: 'P-501',
      customerName: 'Race Buyer',
      agentMemberId: 'MEM_AGENT',
      assignedAgentUid: 'uid_agent',
      managerUid: 'uid_mgr',
      seniorManagementUid: 'uid_sm_hyd',
      teamId: 'team_alpha',
      orgUnitId: 'org_hyd',
      sponsorChainIds: ['MEM_AGENT', 'MEM_MGR', 'MEM_CC'],
      areaSqYd: 100,
      rateColumn: 1000,
      agreementAmount: 100_000,
      collectedAmount: 100_000,
      verifiedPaymentCount: 1,
      status: 'CONFIRMED',
    });
    await db.doc(`workspaces/${WORKSPACE_ID}/payments/PAY_CONC_COMM`).set({
      paymentId: 'PAY_CONC_COMM',
      workspaceId: WORKSPACE_ID,
      bookingId: 'BK_CONC_COMM',
      ownerId: 'uid_agent',
      customerName: 'Race Buyer',
      amount: 100_000,
      currency: 'INR',
      method: 'BANK_TRANSFER',
      reference: 'UTR_CONC_COMM',
      status: 'VERIFIED',
    });

    const [p1, p2] = await Promise.all([
      httpJson(port, 'POST', '/api/v1/commissions/process-verified-payment', {
        token: 'token_chair',
        idempotencyKey: 'idem_race_proc_1',
        body: { paymentId: 'PAY_CONC_COMM' },
      }),
      httpJson(port, 'POST', '/api/v1/commissions/process-verified-payment', {
        token: 'token_sm_hyd',
        idempotencyKey: 'idem_race_proc_2',
        body: { paymentId: 'PAY_CONC_COMM' },
      }),
    ]);
    assert.deepEqual([p1.status, p2.status].sort(), [201, 409]);

    const winner = p1.status === 201 ? p1 : p2;
    const ledgerId = winner.body.data.ledgerEntryIds[0] as string;

    const [r1, r2] = await Promise.all([
      httpJson(port, 'POST', `/api/v1/commissions/${ledgerId}/reverse`, {
        token: 'token_chair',
        idempotencyKey: 'idem_race_rev_1',
        body: { reason: 'Concurrent reversal test 1' },
      }),
      httpJson(port, 'POST', `/api/v1/commissions/${ledgerId}/reverse`, {
        token: 'token_sm_hyd',
        idempotencyKey: 'idem_race_rev_2',
        body: { reason: 'Concurrent reversal test 2' },
      }),
    ]);
    assert.deepEqual([r1.status, r2.status].sort(), [200, 409]);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
