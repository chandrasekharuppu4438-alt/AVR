import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createApp } from '../src/app.js';
import { createFirestoreAuditStore } from '../src/audit/auditService.js';
import { createBookingService } from '../src/booking/bookingService.js';
import { createCommissionLedgerService } from '../src/commission/commissionLedgerService.js';
import { createCommissionReversalService } from '../src/commission/commissionReversalService.js';
import { CommissionLedgerEntry } from '../src/commission/commissionTypes.js';
import { BackendEnvConfig } from '../src/config/env.js';
import { createFirestoreIdempotencyStore } from '../src/idempotency/idempotencyService.js';
import { ServerOrgMembership } from '../src/middleware/orgRoleMiddleware.js';
import { createPaymentService } from '../src/payment/paymentService.js';
import { createPayoutService } from '../src/payout/payoutService.js';
import { createSettlementService } from '../src/settlement/settlementService.js';
import { createWalletService } from '../src/wallet/walletService.js';
import { WalletTransactionRecord } from '../src/wallet/walletTypes.js';

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '';
if (!EMULATOR_HOST || !/^(127\.0\.0\.1|localhost):\d+$/.test(EMULATOR_HOST)) {
  throw new Error(
    `BLOCKED: FIRESTORE_EMULATOR_HOST must point to local emulator (got "${EMULATOR_HOST}").`
  );
}

const EMULATOR_PROJECT_ID = 'demo-aja-stage15-5';
const WORKSPACE_ID = 'ws_aja_org';

const appInstance =
  getApps().length > 0 ? getApps()[0] : initializeApp({ projectId: EMULATOR_PROJECT_ID });
const db = getFirestore(appInstance);

const MEMBERS: Record<string, ServerOrgMembership & { rank: string; name: string }> = {
  token_chair: {
    uid: 'uid_chair',
    workspaceId: WORKSPACE_ID,
    role: 'CHAIRMAN',
    status: 'ACTIVE',
    memberId: 'MEM_CC',
    name: 'Chairman',
    rank: 'CC',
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
    name: 'Alpha Mgr',
    rank: 'DGM',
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
    isAdmin: false,
  },
};

async function seedEmulatorFixtures() {
  for (const m of Object.values(MEMBERS)) {
    await db.doc(`workspaces/${WORKSPACE_ID}/members/${m.uid}`).set({
      uid: m.uid,
      workspaceId: WORKSPACE_ID,
      role: m.role,
      status: 'ACTIVE',
      memberId: m.memberId,
      name: m.name,
      rank: m.rank,
      ...(m.orgUnitId ? { orgUnitId: m.orgUnitId } : {}),
      ...(m.teamId ? { teamId: m.teamId } : {}),
      ...(m.managerUid ? { managerUid: m.managerUid } : {}),
      ...(m.seniorManagementUid ? { seniorManagementUid: m.seniorManagementUid } : {}),
    });
  }

  const seedCredit = async (id: string, uid: string, memberId: string, amountPaise: number, wsId = WORKSPACE_ID) => {
    const entry: CommissionLedgerEntry = {
      ledgerEntryId: id,
      workspaceId: wsId,
      bookingId: 'BK_S1',
      paymentId: `PAY_${id}`,
      sourceCollectionEventId: `PAY_${id}`,
      beneficiaryUid: uid,
      beneficiaryMemberId: memberId,
      beneficiaryRole: 'AGENT',
      beneficiaryCadre: 'MM',
      commissionRateColumn: 1000,
      commissionRatePerSqYd: 1000,
      plotAreaSqYd: 100,
      applicableBaseAmountPaise: 10_000_000,
      cumulativeEntitlement: 50,
      previousEligibleEntitlement: 0,
      differentialPercentage: 50,
      commissionAmountPaise: amountPaise,
      entryType: 'COMMISSION_CREDIT',
      status: 'APPROVED',
      calculationVersion: 'AJA-DIFF-PAISE-v8.2-BACKEND',
      calculationReference: `CALC-${id}`,
      orgUnitId: 'org_hyd',
      teamId: 'team_alpha',
      managerUid: 'uid_mgr',
      createdAt: 1,
      createdBy: 'uid_chair',
      correlationId: 'corr_seed',
      schemaVersion: '1.0.0',
    };
    const wtx: WalletTransactionRecord = {
      walletTransactionId: `wtx_${id}`,
      workspaceId: wsId,
      beneficiaryUid: uid,
      beneficiaryMemberId: memberId,
      ledgerEntryId: id,
      transactionType: 'COMMISSION_CREDIT',
      amountPaise,
      direction: 'CREDIT',
      status: 'POSTED',
      orgUnitId: 'org_hyd',
      teamId: 'team_alpha',
      managerUid: 'uid_mgr',
      createdAt: 1,
      correlationId: 'corr_seed',
      schemaVersion: '1.0.0',
    };
    await db.doc(`workspaces/${wsId}/commissionLedger/${id}`).set(entry);
    await db.doc(`workspaces/${wsId}/walletTransactions/wtx_${id}`).set(wtx);
  };

  await seedCredit('led_valid_1', 'uid_agent', 'MEM_AGENT', 2_000_000);
  await seedCredit('led_valid_2', 'uid_agent', 'MEM_AGENT', 3_000_000);
  await seedCredit('led_rev_1', 'uid_agent', 'MEM_AGENT', 1_000_000);
  await db.doc(`workspaces/${WORKSPACE_ID}/commissionReversals/led_rev_1`).set({
    originalLedgerEntryId: 'led_rev_1',
    reversalEntryId: 'rev_led_rev_1',
  });
  await db.doc(`workspaces/${WORKSPACE_ID}/walletTransactions/wtx_rev_led_rev_1`).set({
    walletTransactionId: 'wtx_rev_led_rev_1',
    workspaceId: WORKSPACE_ID,
    beneficiaryUid: 'uid_agent',
    beneficiaryMemberId: 'MEM_AGENT',
    ledgerEntryId: 'rev_led_rev_1',
    originalLedgerEntryId: 'led_rev_1',
    transactionType: 'COMMISSION_REVERSAL',
    amountPaise: -1_000_000,
    direction: 'DEBIT',
    status: 'POSTED',
    createdAt: 2,
    correlationId: 'corr_seed',
    schemaVersion: '1.0.0',
  });
  // Cross-workspace ledger entry
  await seedCredit('led_cross_ws', 'uid_agent', 'MEM_AGENT', 500_000, 'ws_other');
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
    settlementService: createSettlementService(db),
    payoutService: createPayoutService(db),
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

test('Emulator 15.5 Settlement & Payout Workflows, Reconciliation, DEC-02/DEC-03 Block, and Audit', async () => {
  await seedEmulatorFixtures();
  const server = startEmulatorApp();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;

  try {
    // Settlement 2–5: Reject duplicate, reversed, and cross-workspace entries
    const dupLedger = await httpJson(port, 'POST', '/api/v1/settlements/batches', {
      token: 'token_chair',
      idempotencyKey: 'idem_stl_dup_in',
      body: { ledgerEntryIds: ['led_valid_1', 'led_valid_1'] },
    });
    assert.equal(dupLedger.status, 409);

    const revLedger = await httpJson(port, 'POST', '/api/v1/settlements/batches', {
      token: 'token_chair',
      idempotencyKey: 'idem_stl_rev_in',
      body: { ledgerEntryIds: ['led_rev_1'] },
    });
    assert.equal(revLedger.status, 409);

    const crossWs = await httpJson(port, 'POST', '/api/v1/settlements/batches', {
      token: 'token_chair',
      idempotencyKey: 'idem_stl_cross_ws',
      body: { ledgerEntryIds: ['led_cross_ws'] },
    });
    assert.equal(crossWs.status, 404);

    // Settlement 1: Create valid batch (created by SM)
    const createBatch = await httpJson(port, 'POST', '/api/v1/settlements/batches', {
      token: 'token_sm_hyd',
      idempotencyKey: 'idem_stl_create_1',
      body: { batchId: 'STL_EMU_1', ledgerEntryIds: ['led_valid_1'] },
    });
    assert.equal(createBatch.status, 201);
    assert.equal(createBatch.body.data.status, 'DRAFT');
    assert.equal(createBatch.body.data.totalGrossAmountPaise, 2_000_000);

    // Settlement 4: Reject double settlement of led_valid_1
    const doubleSettle = await httpJson(port, 'POST', '/api/v1/settlements/batches', {
      token: 'token_chair',
      idempotencyKey: 'idem_stl_double_1',
      body: { batchId: 'STL_EMU_DOUBLE', ledgerEntryIds: ['led_valid_1'] },
    });
    assert.equal(doubleSettle.status, 409);

    // Settlement 6: Reconcile valid batch
    const recOk = await httpJson(port, 'POST', '/api/v1/settlements/batches/STL_EMU_1/reconcile', {
      token: 'token_sm_hyd',
      idempotencyKey: 'idem_stl_rec_1',
      body: {},
    });
    assert.equal(recOk.status, 200);
    assert.equal(recOk.body.data.passed, true);

    // Submit batch
    const subOk = await httpJson(port, 'POST', '/api/v1/settlements/batches/STL_EMU_1/submit', {
      token: 'token_sm_hyd',
      idempotencyKey: 'idem_stl_sub_1',
      body: {},
    });
    assert.equal(subOk.status, 200);
    assert.equal(subOk.body.data.status, 'PENDING_APPROVAL');

    // Settlement 9 & 10: Unauthorized (AGENT) & self-approval (SM who created it) rejected
    const unauthApp = await httpJson(port, 'POST', '/api/v1/settlements/batches/STL_EMU_1/approve', {
      token: 'token_agent',
      idempotencyKey: 'idem_stl_unauth_app',
      body: {},
    });
    assert.equal(unauthApp.status, 403);

    const selfApp = await httpJson(port, 'POST', '/api/v1/settlements/batches/STL_EMU_1/approve', {
      token: 'token_sm_hyd',
      idempotencyKey: 'idem_stl_self_app',
      body: {},
    });
    assert.equal(selfApp.status, 403);

    // Approve by Chairman
    const appOk = await httpJson(port, 'POST', '/api/v1/settlements/batches/STL_EMU_1/approve', {
      token: 'token_chair',
      idempotencyKey: 'idem_stl_app_ok',
      body: {},
    });
    assert.equal(appOk.status, 200);
    assert.equal(appOk.body.data.status, 'APPROVED');

    // Settlement 11: Invalid transition (submit after APPROVED -> 409)
    const invalidSub = await httpJson(port, 'POST', '/api/v1/settlements/batches/STL_EMU_1/submit', {
      token: 'token_chair',
      idempotencyKey: 'idem_stl_inv_sub',
      body: {},
    });
    assert.equal(invalidSub.status, 409);

    // Settlement 7 & 8: Detect mismatch & block approval when discrepancy exists
    const mismatchBatch = await httpJson(port, 'POST', '/api/v1/settlements/batches', {
      token: 'token_sm_hyd',
      idempotencyKey: 'idem_stl_mismatch_create',
      body: { batchId: 'STL_MISMATCH', ledgerEntryIds: ['led_valid_2'] },
    });
    assert.equal(mismatchBatch.status, 201);
    // Simulate reversal recorded after draft creation -> reconciliation must flag RECONCILIATION_REQUIRED
    await db.doc(`workspaces/${WORKSPACE_ID}/commissionReversals/led_valid_2`).set({
      originalLedgerEntryId: 'led_valid_2',
      reversalEntryId: 'rev_led_valid_2',
    });
    const recFail = await httpJson(port, 'POST', '/api/v1/settlements/batches/STL_MISMATCH/reconcile', {
      token: 'token_chair',
      idempotencyKey: 'idem_stl_rec_fail',
      body: {},
    });
    assert.equal(recFail.status, 200);
    assert.equal(recFail.body.data.passed, false);
    const submitBlocked = await httpJson(port, 'POST', '/api/v1/settlements/batches/STL_MISMATCH/submit', {
      token: 'token_chair',
      idempotencyKey: 'idem_stl_sub_blocked',
      body: {},
    });
    assert.equal(submitBlocked.status, 422);

    // Payout 2–4: Reject CUSTOMER, CC, and excess amount
    const custPay = await httpJson(port, 'POST', '/api/v1/payouts/requests', {
      token: 'token_cust',
      idempotencyKey: 'idem_pay_cust',
      body: { amountPaise: 100_000 },
    });
    assert.equal(custPay.status, 403);

    const ccPay = await httpJson(port, 'POST', '/api/v1/payouts/requests', {
      token: 'token_chair',
      idempotencyKey: 'idem_pay_cc',
      body: { amountPaise: 100_000 },
    });
    assert.equal(ccPay.status, 422);

    const excessPay = await httpJson(port, 'POST', '/api/v1/payouts/requests', {
      token: 'token_agent',
      idempotencyKey: 'idem_pay_excess',
      body: { amountPaise: 99_000_000 },
    });
    assert.equal(excessPay.status, 422);

    // Payout 1: Create valid test payout request for Agent (2,000,000 paise)
    const payCreate = await httpJson(port, 'POST', '/api/v1/payouts/requests', {
      token: 'token_agent',
      idempotencyKey: 'idem_pay_create_1',
      body: { payoutId: 'PO_EMU_1', amountPaise: 2_000_000 },
    });
    assert.equal(payCreate.status, 201);
    assert.equal(payCreate.body.data.status, 'PENDING_APPROVAL');
    assert.equal(payCreate.body.data.utrVerified, false);

    // Payout 6: Approve payout (Agent rejected 403, Chairman succeeds 200)
    const payUnauthApp = await httpJson(port, 'POST', '/api/v1/payouts/PO_EMU_1/approve', {
      token: 'token_agent',
      idempotencyKey: 'idem_pay_unauth_app',
      body: {},
    });
    assert.equal(payUnauthApp.status, 403);

    const payApp = await httpJson(port, 'POST', '/api/v1/payouts/PO_EMU_1/approve', {
      token: 'token_chair',
      idempotencyKey: 'idem_pay_app_1',
      body: {},
    });
    assert.equal(payApp.status, 200);
    assert.equal(payApp.body.data.status, 'APPROVED');

    // Payout 7 & 8: Record UTR reference -> stays CONFIRMATION_PENDING (utrVerified: false)
    const refOk = await httpJson(port, 'POST', '/api/v1/payouts/PO_EMU_1/reference', {
      token: 'token_sm_hyd',
      idempotencyKey: 'idem_pay_ref_1',
      body: { utrReference: 'UTR_EMU_999888' },
    });
    assert.equal(refOk.status, 200);
    assert.equal(refOk.body.data.status, 'CONFIRMATION_PENDING');
    assert.equal(refOk.body.data.utrVerified, false);

    // Payout 9: Reject fabricated payout confirmation (DEC-02/DEC-03 & no independent verification)
    const confirmBlocked = await httpJson(port, 'POST', '/api/v1/payouts/PO_EMU_1/confirm', {
      token: 'token_chair',
      idempotencyKey: 'idem_pay_confirm_blocked',
      body: {},
    });
    assert.equal(confirmBlocked.status, 422);

    // Payout 10: Cancellation rules (cannot cancel CONFIRMATION_PENDING; can cancel PENDING_APPROVAL)
    const cancelDenied = await httpJson(port, 'POST', '/api/v1/payouts/PO_EMU_1/cancel', {
      token: 'token_agent',
      idempotencyKey: 'idem_pay_cancel_denied',
      body: { reason: 'Too late to cancel' },
    });
    assert.equal(cancelDenied.status, 409);

    const payCreate2 = await httpJson(port, 'POST', '/api/v1/payouts/requests', {
      token: 'token_agent',
      idempotencyKey: 'idem_pay_create_2',
      body: { payoutId: 'PO_EMU_CANCEL', amountPaise: 500_000 },
    });
    assert.equal(payCreate2.status, 201);
    const cancelOk = await httpJson(port, 'POST', '/api/v1/payouts/PO_EMU_CANCEL/cancel', {
      token: 'token_agent',
      idempotencyKey: 'idem_pay_cancel_ok',
      body: { reason: 'Agent requested cancellation' },
    });
    assert.equal(cancelOk.status, 200);
    assert.equal(cancelOk.body.data.status, 'CANCELLED');

    // Verify immutable settlementEvents, payoutEvents, and financialAuditLogs in Emulator
    const stlEvts = await db.collection(`workspaces/${WORKSPACE_ID}/settlementEvents`).get();
    assert.ok(stlEvts.size >= 4);
    const payEvts = await db.collection(`workspaces/${WORKSPACE_ID}/payoutEvents`).get();
    assert.ok(payEvts.size >= 4);
    const auditLogs = await db.collection(`workspaces/${WORKSPACE_ID}/financialAuditLogs`).get();
    assert.ok(auditLogs.size >= 6);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Emulator 15.5 Concurrency: Concurrent settlement creation/approval and payout approval/reference races', async () => {
  await seedEmulatorFixtures();
  // Seed a fresh unsettled entry for concurrency test
  await db.doc(`workspaces/${WORKSPACE_ID}/commissionLedger/led_conc_1`).set({
    ledgerEntryId: 'led_conc_1',
    workspaceId: WORKSPACE_ID,
    bookingId: 'BK_C1',
    paymentId: 'PAY_C1',
    sourceCollectionEventId: 'PAY_C1',
    beneficiaryUid: 'uid_agent',
    beneficiaryMemberId: 'MEM_AGENT',
    beneficiaryRole: 'AGENT',
    beneficiaryCadre: 'MM',
    commissionRateColumn: 1000,
    commissionRatePerSqYd: 1000,
    plotAreaSqYd: 100,
    applicableBaseAmountPaise: 10_000_000,
    cumulativeEntitlement: 50,
    previousEligibleEntitlement: 0,
    differentialPercentage: 50,
    commissionAmountPaise: 1_500_000,
    entryType: 'COMMISSION_CREDIT',
    status: 'APPROVED',
    calculationVersion: 'AJA-DIFF-PAISE-v8.2-BACKEND',
    calculationReference: 'CALC-C1',
    orgUnitId: 'org_hyd',
    teamId: 'team_alpha',
    createdAt: 1,
    createdBy: 'uid_chair',
    correlationId: 'corr_seed',
    schemaVersion: '1.0.0',
  });

  const server = startEmulatorApp();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;

  try {
    // Concurrent settlement creation targeting same ledger entry
    const [s1, s2] = await Promise.all([
      httpJson(port, 'POST', '/api/v1/settlements/batches', {
        token: 'token_chair',
        idempotencyKey: 'idem_conc_stl_1',
        body: { batchId: 'STL_CONC_A', ledgerEntryIds: ['led_conc_1'] },
      }),
      httpJson(port, 'POST', '/api/v1/settlements/batches', {
        token: 'token_sm_hyd',
        idempotencyKey: 'idem_conc_stl_2',
        body: { batchId: 'STL_CONC_B', ledgerEntryIds: ['led_conc_1'] },
      }),
    ]);
    assert.deepEqual([s1.status, s2.status].sort(), [201, 409]);

    // Concurrent payout approval & reference recording
    const pCreate = await httpJson(port, 'POST', '/api/v1/payouts/requests', {
      token: 'token_agent',
      idempotencyKey: 'idem_conc_pay_req',
      body: { payoutId: 'PO_CONC_1', amountPaise: 500_000 },
    });
    assert.equal(pCreate.status, 201);

    const [pa1, pa2] = await Promise.all([
      httpJson(port, 'POST', '/api/v1/payouts/PO_CONC_1/approve', {
        token: 'token_chair',
        idempotencyKey: 'idem_conc_pa_1',
        body: {},
      }),
      httpJson(port, 'POST', '/api/v1/payouts/PO_CONC_1/approve', {
        token: 'token_sm_hyd',
        idempotencyKey: 'idem_conc_pa_2',
        body: {},
      }),
    ]);
    assert.deepEqual([pa1.status, pa2.status].sort(), [200, 409]);

    const [pr1, pr2] = await Promise.all([
      httpJson(port, 'POST', '/api/v1/payouts/PO_CONC_1/reference', {
        token: 'token_chair',
        idempotencyKey: 'idem_conc_pr_1',
        body: { utrReference: 'UTR_CONC_RACE_1' },
      }),
      httpJson(port, 'POST', '/api/v1/payouts/PO_CONC_1/reference', {
        token: 'token_sm_hyd',
        idempotencyKey: 'idem_conc_pr_2',
        body: { utrReference: 'UTR_CONC_RACE_2' },
      }),
    ]);
    assert.deepEqual([pr1.status, pr2.status].sort(), [200, 409]);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Emulator 15.5 Phase 34C: Multi-entry concurrent settlement creation, idempotency replay & payload mismatch', async () => {
  await seedEmulatorFixtures();
  const multiLedgerIds = ['led_34c_1', 'led_34c_2', 'led_34c_3', 'led_34c_4'];
  for (const id of [...multiLedgerIds, 'led_34c_idem']) {
    await db.doc(`workspaces/${WORKSPACE_ID}/commissionLedger/${id}`).set({
      ledgerEntryId: id,
      workspaceId: WORKSPACE_ID,
      bookingId: 'BK_34C',
      paymentId: 'PAY_34C',
      sourceCollectionEventId: 'PAY_34C',
      beneficiaryUid: 'uid_agent',
      beneficiaryMemberId: 'MEM_AGENT',
      beneficiaryRole: 'AGENT',
      beneficiaryCadre: 'MM',
      commissionRateColumn: 1000,
      commissionRatePerSqYd: 1000,
      plotAreaSqYd: 100,
      applicableBaseAmountPaise: 10_000_000,
      cumulativeEntitlement: 50,
      previousEligibleEntitlement: 0,
      differentialPercentage: 50,
      commissionAmountPaise: 250_000,
      entryType: 'COMMISSION_CREDIT',
      status: 'APPROVED',
      calculationVersion: 'AJA-DIFF-PAISE-v8.2-BACKEND',
      calculationReference: `CALC-${id}`,
      orgUnitId: 'org_hyd',
      teamId: 'team_alpha',
      createdAt: 1,
      createdBy: 'uid_chair',
      correlationId: 'corr_seed_34c',
      schemaVersion: '1.0.0',
    });
  }

  const server = startEmulatorApp();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;

  try {
    // 1. Two concurrent multi-entry (N=4) settlement batch creations over identical ledger entries
    const [m1, m2] = await Promise.all([
      httpJson(port, 'POST', '/api/v1/settlements/batches', {
        token: 'token_chair',
        idempotencyKey: 'idem_34c_multi_1',
        body: { batchId: 'STL_34C_A', ledgerEntryIds: multiLedgerIds },
      }),
      httpJson(port, 'POST', '/api/v1/settlements/batches', {
        token: 'token_sm_hyd',
        idempotencyKey: 'idem_34c_multi_2',
        body: { batchId: 'STL_34C_B', ledgerEntryIds: multiLedgerIds },
      }),
    ]);
    assert.deepEqual([m1.status, m2.status].sort(), [201, 409]);

    const batchASnap = await db.doc(`workspaces/${WORKSPACE_ID}/settlementBatches/STL_34C_A`).get();
    const batchBSnap = await db.doc(`workspaces/${WORKSPACE_ID}/settlementBatches/STL_34C_B`).get();
    assert.equal(Number(batchASnap.exists) + Number(batchBSnap.exists), 1);
    const winningBatchId = batchASnap.exists ? 'STL_34C_A' : 'STL_34C_B';

    for (const id of multiLedgerIds) {
      const lockSnap = await db.doc(`workspaces/${WORKSPACE_ID}/settlementLedgerLocks/${id}`).get();
      assert.equal(lockSnap.exists, true);
      assert.equal((lockSnap.data() as { batchId: string }).batchId, winningBatchId);
    }

    // 2. Duplicate Idempotency-Key sequential replay & payload mismatch conflict
    const first = await httpJson(port, 'POST', '/api/v1/settlements/batches', {
      token: 'token_chair',
      idempotencyKey: 'idem_34c_replay_key',
      body: { batchId: 'STL_34C_IDEM', ledgerEntryIds: ['led_34c_idem'] },
    });
    assert.equal(first.status, 201);

    const replay = await httpJson(port, 'POST', '/api/v1/settlements/batches', {
      token: 'token_chair',
      idempotencyKey: 'idem_34c_replay_key',
      body: { batchId: 'STL_34C_IDEM', ledgerEntryIds: ['led_34c_idem'] },
    });
    assert.equal(replay.status, 201);
    assert.equal(replay.headers.get('x-idempotency-replayed'), 'true');
    assert.equal(replay.body.data.batchId, 'STL_34C_IDEM');

    const mismatch = await httpJson(port, 'POST', '/api/v1/settlements/batches', {
      token: 'token_chair',
      idempotencyKey: 'idem_34c_replay_key',
      body: { batchId: 'STL_34C_IDEM_OTHER', ledgerEntryIds: ['led_34c_idem'] },
    });
    assert.equal(mismatch.status, 409);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
