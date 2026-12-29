import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertBookingManagementAuthority,
  assertNoSelfApproval,
  canReadBooking,
} from '../src/booking/bookingService.js';
import {
  validateApproveBookingPayload,
  validateBookingId,
  validateRejectBookingPayload,
} from '../src/booking/bookingSchemas.js';
import { BookingRecord } from '../src/booking/bookingTypes.js';
import {
  computeCollectionRatioBps,
  paiseToRupees,
  rupeesToPaise,
} from '../src/finance/moneyMathAdapter.js';
import { ServerOrgMembership } from '../src/middleware/orgRoleMiddleware.js';
import {
  validateCreatePaymentClaimPayload,
  validatePaymentId,
  validateRejectPaymentPayload,
} from '../src/payment/paymentSchemas.js';
import { validateWebhookPayload, validateWebhookProvider } from '../src/payment/webhookSchemas.js';
import {
  computeWebhookHmacSignature,
  verifyWebhookSignatureAndTimestamp,
} from '../src/payment/webhookVerification.js';

const SAMPLE_BOOKING: BookingRecord = {
  bookingId: 'BK_001',
  workspaceId: 'ws_aja_org',
  ownerId: 'agent_uid_1',
  ventureId: 'V_001',
  plotNumber: 'A-101',
  customerName: 'Ramesh Kumar',
  customerUid: 'cust_uid_1',
  agentMemberId: 'MEM_AGENT_1',
  assignedAgentUid: 'agent_uid_1',
  managerUid: 'mgr_uid_1',
  seniorManagementUid: 'sm_uid_1',
  teamId: 'team_alpha',
  orgUnitId: 'org_hyd',
  areaSqYd: 200,
  rateColumn: 2000,
  agreementAmount: 2_000_000,
  collectedAmount: 0,
  status: 'PENDING_APPROVAL',
};

const CHAIRMAN: ServerOrgMembership = {
  uid: 'chair_uid_1',
  workspaceId: 'ws_aja_org',
  role: 'CHAIRMAN',
  status: 'ACTIVE',
  memberId: 'MEM_CHAIR_1',
  isAdmin: true,
};

const SM_MATCH: ServerOrgMembership = {
  uid: 'sm_uid_1',
  workspaceId: 'ws_aja_org',
  role: 'SENIOR_MANAGEMENT',
  status: 'ACTIVE',
  orgUnitId: 'org_hyd',
  memberId: 'MEM_SM_1',
  isAdmin: false,
};

const SM_OTHER_ORG: ServerOrgMembership = {
  uid: 'sm_uid_2',
  workspaceId: 'ws_aja_org',
  role: 'SENIOR_MANAGEMENT',
  status: 'ACTIVE',
  orgUnitId: 'org_vizag',
  memberId: 'MEM_SM_2',
  isAdmin: false,
};

const AGENT: ServerOrgMembership = {
  uid: 'agent_uid_1',
  workspaceId: 'ws_aja_org',
  role: 'AGENT',
  status: 'ACTIVE',
  memberId: 'MEM_AGENT_1',
  isAdmin: false,
};

const CUSTOMER: ServerOrgMembership = {
  uid: 'cust_uid_1',
  workspaceId: 'ws_aja_org',
  role: 'CUSTOMER',
  status: 'ACTIVE',
  isAdmin: false,
};

test('Stage 15.3 Unit 1: Integer paise math adapter matches deterministic floor & ratio rules', () => {
  assert.equal(rupeesToPaise(250000), 25000000);
  assert.equal(paiseToRupees(25000000), 250000);
  // 40% partial collection = 4000 bps
  assert.equal(computeCollectionRatioBps(80000000, 200000000), 4000);
  // Capped at 10000 bps
  assert.equal(computeCollectionRatioBps(250000000, 200000000), 10000);
});

test('Stage 15.3 Unit 2: Role-scoped booking visibility and management authority', () => {
  assert.equal(canReadBooking(CHAIRMAN, SAMPLE_BOOKING), true);
  assert.equal(canReadBooking(SM_MATCH, SAMPLE_BOOKING), true);
  assert.equal(canReadBooking(SM_OTHER_ORG, SAMPLE_BOOKING), false);
  assert.equal(canReadBooking(AGENT, SAMPLE_BOOKING), true);
  assert.equal(canReadBooking(CUSTOMER, SAMPLE_BOOKING), true);

  assert.doesNotThrow(() => assertBookingManagementAuthority(CHAIRMAN, SAMPLE_BOOKING));
  assert.doesNotThrow(() => assertBookingManagementAuthority(SM_MATCH, SAMPLE_BOOKING));
  assert.throws(() => assertBookingManagementAuthority(SM_OTHER_ORG, SAMPLE_BOOKING));
  assert.throws(() => assertBookingManagementAuthority(AGENT, SAMPLE_BOOKING));
  assert.throws(() => assertBookingManagementAuthority(CUSTOMER, SAMPLE_BOOKING));
});

test('Stage 15.3 Unit 3: Anti-self-approval rejects owner, assignedAgentUid, and agentMemberId', () => {
  assert.throws(() => assertNoSelfApproval(AGENT, SAMPLE_BOOKING));
  assert.doesNotThrow(() => assertNoSelfApproval(CHAIRMAN, SAMPLE_BOOKING));
});

test('Stage 15.3 Unit 4: Schema validators reject invalid IDs, negative amounts, and empty reasons', () => {
  assert.equal(validateBookingId('BK_001'), 'BK_001');
  assert.throws(() => validateBookingId('../bad'));
  assert.throws(() => validateRejectBookingPayload({ reason: 'no' }));
  assert.deepEqual(validateApproveBookingPayload({ sponsorChainIds: ['MEM_1', 'MEM_2'] }), {
    sponsorChainIds: ['MEM_1', 'MEM_2'],
  });

  assert.equal(validatePaymentId('PAY_001'), 'PAY_001');
  assert.throws(() =>
    validateCreatePaymentClaimPayload({
      bookingId: 'BK_001',
      amount: -100,
      method: 'UPI',
      reference: 'UTR12345',
    })
  );
  assert.throws(() => validateRejectPaymentPayload({ reason: '' }));
});

test('Stage 15.3 Unit 5: Webhook HMAC verification, timestamp tolerance, and disabled secret', () => {
  const secret = 'whsec_test_secret_1234567890abcdef';
  const rawBody = JSON.stringify({
    eventId: 'evt_wh_1',
    paymentId: 'PAY_001',
    bookingId: 'BK_001',
    amount: 50000,
    currency: 'INR',
    externalReference: 'UTR_998877',
    status: 'CAPTURED',
  });
  const nowMs = 1_750_000_000_000;
  const ts = String(Math.floor(nowMs / 1000));
  const sig = computeWebhookHmacSignature(rawBody, ts, secret);

  assert.equal(validateWebhookProvider('Razorpay'), 'razorpay');
  assert.equal(validateWebhookPayload(JSON.parse(rawBody)).eventId, 'evt_wh_1');

  // Valid signature & timestamp
  assert.doesNotThrow(() =>
    verifyWebhookSignatureAndTimestamp({
      rawBody,
      signatureHeader: `sha256=${sig}`,
      timestampHeader: ts,
      secret,
      nowMs,
    })
  );

  // Tampered signature rejected (401)
  assert.throws(
    () =>
      verifyWebhookSignatureAndTimestamp({
        rawBody,
        signatureHeader: '0'.repeat(64),
        timestampHeader: ts,
        secret,
        nowMs,
      }),
    /Invalid webhook HMAC signature/
  );

  // Expired timestamp rejected (401)
  assert.throws(
    () =>
      verifyWebhookSignatureAndTimestamp({
        rawBody,
        signatureHeader: sig,
        timestampHeader: String(Number(ts) - 600),
        secret,
        nowMs,
      }),
    /outside allowed tolerance window/
  );

  // Missing secret returns 501 NOT_CONFIGURED
  assert.throws(
    () =>
      verifyWebhookSignatureAndTimestamp({
        rawBody,
        signatureHeader: sig,
        timestampHeader: ts,
        secret: undefined,
        nowMs,
      }),
    /disabled or not configured/
  );
});
