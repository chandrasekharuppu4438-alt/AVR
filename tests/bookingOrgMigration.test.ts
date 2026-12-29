import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOKING_BLOCKED_SUBCOLLECTIONS,
  INITIAL_BOOKING_ORG_SYNC_STATE,
  applyOrgBookingsAndPaymentsToState,
  canExecuteClientBookingApprovalOrFinancialMutation,
  isDuplicateBookingRef,
  isDuplicatePaymentRef,
} from '../src/context/BookingContext';
import {
  OrgActorContext,
  assertClientWritableCollection,
  buildAndValidateCreateHierarchyScope,
  buildOrgQueryPlan,
  classifyOrgFirestoreError,
  resolveAuthorizedOrgWorkspace,
} from '../src/lib/orgFirestoreSync';
import { resolveRoleFromSnapshots } from '../src/lib/roleAuthorization';
import { createValidatedPlotReservation } from '../src/lib/booking/propertyReservationService';
import { SEED_BOOKINGS, SEED_PAYMENTS, SEED_PLOTS } from '../src/data/seedData';
import { PropertyReservation } from '../src/types/booking';

function makeActor(overrides: {
  uid?: string;
  emailVerified?: boolean;
  role?: 'CHAIRMAN' | 'SENIOR_MANAGEMENT' | 'MANAGER' | 'AGENT' | 'CUSTOMER';
  status?: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
  workspaceId?: string;
  orgUnitId?: string;
  teamId?: string;
  managerUid?: string;
  seniorManagementUid?: string;
} = {}): OrgActorContext {
  const uid = overrides.uid ?? 'uid_bkg_1';
  const emailVerified = overrides.emailVerified ?? true;
  const role = overrides.role ?? 'AGENT';
  const workspaceId = overrides.workspaceId ?? 'ws_aja_org';
  const status = overrides.status ?? 'ACTIVE';

  const resolvedRole = resolveRoleFromSnapshots({
    emailVerified,
    hasAdminMarker: role === 'CHAIRMAN',
    roleDoc: {
      uid,
      email: `${uid}@ajarealventures.in`,
      role,
      workspaceId,
      orgUnitId: overrides.orgUnitId,
      teamId: overrides.teamId,
      managerUid: overrides.managerUid,
      seniorManagementUid: overrides.seniorManagementUid,
      status,
      assignedBy: 'FIREBASE_CONSOLE_BOOTSTRAP',
    },
    memberDoc: {
      uid,
      workspaceId,
      role,
      orgUnitId: overrides.orgUnitId,
      teamId: overrides.teamId,
      managerUid: overrides.managerUid,
      seniorManagementUid: overrides.seniorManagementUid,
      status,
      assignedBy: 'FIREBASE_CONSOLE_BOOTSTRAP',
    },
  });

  return { uid, emailVerified, resolvedRole };
}

test('Stage 3.3.1: Chairman, SM, Manager, Agent, and Customer query plans & blocked subcollections', () => {
  assert.deepEqual([...BOOKING_BLOCKED_SUBCOLLECTIONS], [
    'propertyReservations',
    'bookingApprovals',
    'paymentReceipts',
    'refundRequests',
    'bookingDocuments',
  ]);
  assert.equal(INITIAL_BOOKING_ORG_SYNC_STATE.mode, 'LOCAL_DEMO');

  const chair = makeActor({ uid: 'chair_1', role: 'CHAIRMAN' });
  assert.deepEqual(buildOrgQueryPlan(chair, 'bookings').filters, []);
  assert.deepEqual(buildOrgQueryPlan(chair, 'payments').filters, []);

  const sm = makeActor({ uid: 'sm_1', role: 'SENIOR_MANAGEMENT', orgUnitId: 'org_ap' });
  assert.deepEqual(buildOrgQueryPlan(sm, 'bookings').filters, [
    { field: 'orgUnitId', op: '==', value: 'org_ap' },
    { field: 'seniorManagementUid', op: '==', value: 'sm_1' },
  ]);

  const mgr = makeActor({ uid: 'mgr_1', role: 'MANAGER', teamId: 'team_1' });
  assert.deepEqual(buildOrgQueryPlan(mgr, 'payments').filters, [
    { field: 'teamId', op: '==', value: 'team_1' },
    { field: 'managerUid', op: '==', value: 'mgr_1' },
  ]);

  const agent = makeActor({ uid: 'ag_1', role: 'AGENT', teamId: 'team_1', managerUid: 'mgr_1' });
  assert.deepEqual(buildOrgQueryPlan(agent, 'bookings').filters, [
    { field: 'assignedAgentUid', op: '==', value: 'ag_1' },
  ]);

  const cust = makeActor({ uid: 'cust_1', role: 'CUSTOMER' });
  assert.deepEqual(buildOrgQueryPlan(cust, 'bookings').filters, [
    { field: 'customerUid', op: '==', value: 'cust_1' },
  ]);
  assert.deepEqual(buildOrgQueryPlan(cust, 'payments').filters, [
    { field: 'customerUid', op: '==', value: 'cust_1' },
  ]);
});

test('Stage 3.3.2: Booking draft creation & payment claim restrictions by role', () => {
  const cust = makeActor({ uid: 'cust_1', role: 'CUSTOMER' });
  assert.equal(buildAndValidateCreateHierarchyScope(cust, 'bookings', {}).ok, false);
  assert.equal(buildAndValidateCreateHierarchyScope(cust, 'payments', {}).ok, true);
  assert.equal(
    buildAndValidateCreateHierarchyScope(cust, 'payments', { customerUid: 'cust_other' }).ok,
    false
  );

  const agent = makeActor({ uid: 'ag_1', role: 'AGENT', teamId: 'team_1', managerUid: 'mgr_1' });
  const bkgScope = buildAndValidateCreateHierarchyScope(agent, 'bookings', {});
  assert.equal(bkgScope.ok, true);
  assert.equal(bkgScope.data?.assignedAgentUid, 'ag_1');
});

test('Stage 3.3.3: Payment verification, booking approval, refund approval, and commission/wallet mutation denial in org mode', () => {
  assert.equal(canExecuteClientBookingApprovalOrFinancialMutation('LOCAL_DEMO'), true);
  assert.equal(canExecuteClientBookingApprovalOrFinancialMutation('ORG_FIRESTORE'), false);
  assert.equal(canExecuteClientBookingApprovalOrFinancialMutation('ORG_OFFLINE_FALLBACK'), false);
  assert.equal(canExecuteClientBookingApprovalOrFinancialMutation('RESTRICTED'), false);

  assert.equal(assertClientWritableCollection('commissions').code, 'BACKEND_ONLY_MUTATION');
  assert.equal(assertClientWritableCollection('commissionLedger').code, 'BACKEND_ONLY_MUTATION');
  assert.equal(assertClientWritableCollection('walletTransactions').code, 'BACKEND_ONLY_MUTATION');
  assert.equal(assertClientWritableCollection('payouts').code, 'BACKEND_ONLY_MUTATION');
});

test('Stage 3.3.4: Reservation conflict prevention and duplicate booking/payment prevention', () => {
  const plot = SEED_PLOTS.find((p) => p.status === 'AVAILABLE')!;
  const activeRes: PropertyReservation = {
    id: 'res-1',
    reservationRef: 'RES-1001',
    workspaceId: 'ws_aja_org',
    ventureId: plot.ventureId,
    plotId: plot.id,
    plotNumber: plot.plotNumber,
    customerName: 'First Buyer',
    customerMobile: '9848011111',
    assignedAgentId: 'AJA000009',
    status: 'ACTIVE',
    reservedByActorId: 'AJA000009',
    reservedByActorName: 'Agent',
    reservedByRole: 'AGENT',
    reservedAt: '2026-12-29T10:00:00Z',
    expiresAt: '2099-12-30T10:00:00Z',
    holdDurationHours: 24,
    plotVersionAtLock: 1,
    updatedAt: '2026-12-29T10:00:00Z',
  };

  const collision = createValidatedPlotReservation({
    workspaceId: 'ws_aja_org',
    plot,
    expectedPlotVersion: 1,
    currentPlotVersion: 1,
    customerName: 'Second Buyer',
    customerMobile: '9848022222',
    reservedByActorId: 'AJA000009',
    reservedByActorName: 'Agent',
    reservedByRole: 'AGENT',
    assignedAgentId: 'AJA000009',
    existingReservations: [activeRes],
    existingBookings: [],
  });
  assert.equal(collision.success, false);

  assert.equal(isDuplicateBookingRef(SEED_BOOKINGS, SEED_BOOKINGS[0].bookingId), true);
  assert.equal(isDuplicateBookingRef(SEED_BOOKINGS, 'AJA-BKG-NONEXISTENT'), false);

  assert.equal(isDuplicatePaymentRef(SEED_PAYMENTS, SEED_PAYMENTS[0].reference), true);
  assert.equal(isDuplicatePaymentRef(SEED_PAYMENTS, 'UNIQUE-UTR-999999'), false);
});

test('Stage 3.3.5: Conflict-aware merge, offline fallback, and suspended/revoked membership', () => {
  const mergeRes = applyOrgBookingsAndPaymentsToState({
    localBookingIds: ['BKG-1', 'BKG-LOCAL'],
    localPaymentIds: ['PAY-1', 'PAY-LOCAL'],
    cloudBookingIds: ['BKG-1', 'BKG-2'],
    cloudPaymentIds: ['PAY-1'],
  });
  assert.deepEqual(mergeRes.conflictIds.sort(), ['BKG-1', 'PAY-1']);
  assert.equal(mergeRes.localOnlyBookingCount, 1);
  assert.equal(mergeRes.localOnlyPaymentCount, 1);

  const suspended = resolveAuthorizedOrgWorkspace(
    makeActor({ uid: 'u_susp', role: 'MANAGER', teamId: 't1', status: 'SUSPENDED' })
  );
  assert.equal(suspended.ok, false);
  assert.equal(suspended.code, 'MEMBERSHIP_INACTIVE');

  const offline = classifyOrgFirestoreError({ code: 'unavailable', message: 'offline' });
  assert.equal(offline.code, 'OFFLINE_UNAVAILABLE');
});
