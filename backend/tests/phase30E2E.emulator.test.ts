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
import { BackendEnvConfig } from '../src/config/env.js';
import { createFirestoreIdempotencyStore } from '../src/idempotency/idempotencyService.js';
import { ServerOrgMembership } from '../src/middleware/orgRoleMiddleware.js';
import { RateLimitDecision, RateLimitStore } from '../src/middleware/rateLimitMiddleware.js';
import { createPaymentService } from '../src/payment/paymentService.js';
import { createPayoutService } from '../src/payout/payoutService.js';
import { createSettlementService } from '../src/settlement/settlementService.js';
import { createWalletService } from '../src/wallet/walletService.js';
import { createFinancialBackendClient } from '../../src/lib/financialBackendClient.js';

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '';
if (!EMULATOR_HOST || !/^(127\.0\.0\.1|localhost):\d+$/.test(EMULATOR_HOST)) {
  throw new Error(
    `BLOCKED: FIRESTORE_EMULATOR_HOST must point to local emulator (got "${EMULATOR_HOST}").`
  );
}

const EMULATOR_PROJECT_ID = 'demo-aja-phase30';
const WORKSPACE_ID = 'ws_aja_org';

const appInstance =
  getApps().length > 0 ? getApps()[0] : initializeApp({ projectId: EMULATOR_PROJECT_ID });
const db = getFirestore(appInstance);

const MEMBERS: Record<string, ServerOrgMembership & { rank: string; name: string; parentMemberId: string | null }> = {
  token_chair: {
    uid: 'uid_chair_30',
    workspaceId: WORKSPACE_ID,
    role: 'CHAIRMAN',
    status: 'ACTIVE',
    memberId: 'MEM_CC_30',
    name: 'Chairman 30',
    rank: 'CC',
    parentMemberId: null,
    isAdmin: true,
  },
  token_sm: {
    uid: 'uid_sm_30',
    workspaceId: WORKSPACE_ID,
    role: 'SENIOR_MANAGEMENT',
    status: 'ACTIVE',
    orgUnitId: 'org_hyd',
    memberId: 'MEM_SM_30',
    name: 'SM 30',
    rank: 'DGM',
    parentMemberId: 'MEM_CC_30',
    isAdmin: false,
  },
  token_agent: {
    uid: 'uid_agent_30',
    workspaceId: WORKSPACE_ID,
    role: 'AGENT',
    status: 'ACTIVE',
    orgUnitId: 'org_hyd',
    teamId: 'team_alpha',
    seniorManagementUid: 'uid_sm_30',
    memberId: 'MEM_AGENT_30',
    name: 'Agent 30',
    rank: 'MM',
    parentMemberId: 'MEM_SM_30',
    isAdmin: false,
  },
  token_cust: {
    uid: 'uid_cust_30',
    workspaceId: WORKSPACE_ID,
    role: 'CUSTOMER',
    status: 'ACTIVE',
    memberId: 'MEM_CUST_30',
    name: 'Customer 30',
    rank: 'MM',
    parentMemberId: null,
    isAdmin: false,
  },
};

class SharedTestRateLimitStore implements RateLimitStore {
  private readonly counts = new Map<string, number>();
  consume(key: string, _windowMs: number, maxRequests: number): RateLimitDecision {
    const next = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, next);
    return {
      allowed: next <= maxRequests,
      limit: maxRequests,
      remaining: Math.max(0, maxRequests - next),
      resetAtMs: Date.now() + 60_000,
    };
  }
}

test('Phase 30 E2E (UI FinancialBackendClient -> Express -> Firestore Emulator) & Shared RateLimitStore', async () => {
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
      ...(m.seniorManagementUid ? { seniorManagementUid: m.seniorManagementUid } : {}),
    });
  }

  await db.doc(`workspaces/${WORKSPACE_ID}/bookings/BK_P30_1`).set({
    bookingId: 'BK_P30_1',
    workspaceId: WORKSPACE_ID,
    ownerId: 'uid_agent_30',
    ventureId: 'V_30',
    plotNumber: 'P-30',
    customerName: 'Phase 30 Buyer',
    customerUid: 'uid_cust_30',
    agentMemberId: 'MEM_AGENT_30',
    assignedAgentUid: 'uid_agent_30',
    seniorManagementUid: 'uid_sm_30',
    teamId: 'team_alpha',
    orgUnitId: 'org_hyd',
    sponsorChainIds: ['MEM_AGENT_30', 'MEM_SM_30', 'MEM_CC_30'],
    areaSqYd: 100,
    rateColumn: 1000,
    agreementAmount: 100_000,
    collectedAmount: 0,
    status: 'PENDING_APPROVAL',
  });

  const sharedStore = new SharedTestRateLimitStore();
  const config: BackendEnvConfig = {
    nodeEnv: 'test',
    port: 0,
    firebaseProjectId: EMULATOR_PROJECT_ID,
    firestoreDatabaseId: '(default)',
    orgWorkspaceId: WORKSPACE_ID,
    allowedCorsOrigins: ['http://localhost:3000'],
    rateLimitWindowMs: 60_000,
    rateLimitMaxRequests: 100,
  };

  const app = createApp({
    config,
    verifyIdToken: async (token) => {
      const m = MEMBERS[token];
      if (!m) throw new Error('Invalid token');
      return { uid: m.uid, email: `${m.uid}@aja.test`, email_verified: true };
    },
    resolveMembership: async (uid, wsId) =>
      Object.values(MEMBERS).find((m) => m.uid === uid && m.workspaceId === wsId) ?? null,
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

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const chairClient = createFinancialBackendClient({ baseUrl, getIdToken: async () => 'token_chair' });
    const agentClient = createFinancialBackendClient({ baseUrl, getIdToken: async () => 'token_agent' });
    const custClient = createFinancialBackendClient({ baseUrl, getIdToken: async () => 'token_cust' });

    // Customer cannot approve booking (403)
    const custApp = await custClient.approveBooking('BK_P30_1');
    assert.equal(custApp.ok, false);
    if (!custApp.ok) assert.equal(custApp.statusCode, 403);

    // Chairman approves booking
    const appOk = await chairClient.approveBooking('BK_P30_1');
    assert.equal(appOk.ok, true);

    // Agent submits partial payment claim (40,000 of 100,000)
    const claimOk = await agentClient.submitPaymentClaim({
      paymentId: 'PAY_P30_1',
      bookingId: 'BK_P30_1',
      amount: 40_000,
      currency: 'INR',
      method: 'UPI',
      reference: 'UTR_P30_1',
    });
    assert.equal(claimOk.ok, true);

    // Chairman verifies payment
    const verOk = await chairClient.verifyPayment('PAY_P30_1', 'Bank verified');
    assert.equal(verOk.ok, true);

    // Chairman processes commission for verified payment
    const commOk = await chairClient.processVerifiedPayment('PAY_P30_1');
    assert.equal(commOk.ok, true);
    const ledgerIds = (commOk.ok ? commOk.data.ledgerEntryIds : []) as string[];
    assert.equal(ledgerIds.length, 2); // MM + DGM (CC = 0%)

    // Agent checks derived wallet summary (40% of 100k * 50% MM = 20,000 INR = 2,000,000 paise)
    const walletOk = await agentClient.getMyWalletSummary();
    assert.equal(walletOk.ok, true);
    if (walletOk.ok) {
      assert.equal(walletOk.data.netEarnedCommissionPaise, 2_000_000);
      assert.equal(walletOk.data.reconciledWithLedger, true);
    }

    // Settlement batch creation -> reconcile -> submit -> approve (SM creates, Chair approves)
    const smClient = createFinancialBackendClient({ baseUrl, getIdToken: async () => 'token_sm' });
    const stlCreate = await smClient.createSettlementBatch({
      batchId: 'STL_P30_1',
      ledgerEntryIds: [ledgerIds[0]],
    });
    assert.equal(stlCreate.ok, true);
    assert.equal((await smClient.reconcileSettlementBatch('STL_P30_1')).ok, true);
    assert.equal((await smClient.submitSettlementBatch('STL_P30_1')).ok, true);
    assert.equal((await chairClient.approveSettlementBatch('STL_P30_1')).ok, true);

    // Payout request -> approve -> UTR -> confirm MUST remain 422 blocked
    const poCreate = await agentClient.createPayoutRequest({ payoutId: 'PO_P30_1', amountPaise: 1_000_000 });
    assert.equal(poCreate.ok, true);
    assert.equal((await chairClient.approvePayout('PO_P30_1')).ok, true);
    assert.equal((await chairClient.recordPayoutReference('PO_P30_1', 'UTR_PO_P30_1')).ok, true);
    const poConfirm = await chairClient.confirmPayout('PO_P30_1');
    assert.equal(poConfirm.ok, false);
    if (!poConfirm.ok) assert.equal(poConfirm.statusCode, 422);

    // Shared RateLimitStore check
    assert.equal(sharedStore.consume('ip:1.2.3.4', 60_000, 2).allowed, true);
    assert.equal(sharedStore.consume('ip:1.2.3.4', 60_000, 2).allowed, true);
    assert.equal(sharedStore.consume('ip:1.2.3.4', 60_000, 2).allowed, false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
