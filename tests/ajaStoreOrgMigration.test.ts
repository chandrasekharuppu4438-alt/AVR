import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_ORG_SYNC_STATE,
  applyOrgSnapshotToStoreState,
  canCreateVentureInOrgMode,
  canExecuteClientFinancialMutationInOrgMode,
  canWriteAuditActionInOrgMode,
  mapOrgDocsToStoreCollections,
  resolveOrgSyncEligibility,
} from '../src/context/AjaStoreContext';
import { getDefaultPercentagesMap } from '../src/lib/commissionEngine';
import { BLUEPRINT_CHAPTERS } from '../src/data/blueprintChapters';
import {
  DEFAULT_CHANNEL_PREFS,
  SEED_NOTIFICATIONS,
  SEED_REWARDS,
  SEED_SALES_TARGETS,
} from '../src/data/phase2Seeds';
import {
  SEED_AUDIT_LOGS,
  SEED_BOOKINGS,
  SEED_COMMISSIONS,
  SEED_LEADS,
  SEED_MEMBERS,
  SEED_PAYMENTS,
  SEED_PAYOUTS,
  SEED_PLOTS,
  SEED_TRANSACTIONS,
  SEED_VENTURES,
} from '../src/data/seedData';
import {
  OrgActorContext,
  assertClientWritableCollection,
  buildOrgQueryPlan,
  classifyOrgFirestoreError,
} from '../src/lib/orgFirestoreSync';
import { resolveRoleFromSnapshots } from '../src/lib/roleAuthorization';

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
  memberMissing?: boolean;
} = {}): OrgActorContext {
  const uid = overrides.uid ?? 'uid_aja_1';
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
    memberDoc: overrides.memberMissing
      ? null
      : {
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

function makeLocalState() {
  return {
    ventures: SEED_VENTURES,
    plots: SEED_PLOTS,
    members: SEED_MEMBERS,
    leads: SEED_LEADS,
    bookings: SEED_BOOKINGS,
    payments: SEED_PAYMENTS,
    commissions: SEED_COMMISSIONS,
    transactions: SEED_TRANSACTIONS,
    payouts: SEED_PAYOUTS,
    auditLogs: SEED_AUDIT_LOGS,
    cadrePercentages: getDefaultPercentagesMap(),
    blueprintChapters: BLUEPRINT_CHAPTERS,
    salesTargets: SEED_SALES_TARGETS,
    rewards: SEED_REWARDS,
    notifications: SEED_NOTIFICATIONS,
    channelPrefs: DEFAULT_CHANNEL_PREFS,
  };
}

test('Stage 3.1.1: Chairman organization access & all 6 AjaStore collections', () => {
  const chair = makeActor({ uid: 'chair_1', role: 'CHAIRMAN' });
  const elig = resolveOrgSyncEligibility(chair);
  assert.equal(elig.eligible, true);
  assert.equal(elig.mode, 'ORG_FIRESTORE');
  assert.equal(elig.workspaceId, 'ws_aja_org');

  for (const col of ['ventures', 'leads', 'bookings', 'payments', 'commissions', 'auditLogs'] as const) {
    const plan = buildOrgQueryPlan(chair, col);
    assert.equal(plan.allowed, true);
    assert.deepEqual(plan.filters, []);
  }
});

test('Stage 3.1.2: Manager and Senior Management conjunctive scope across AjaStore collections', () => {
  const sm = makeActor({ uid: 'sm_1', role: 'SENIOR_MANAGEMENT', orgUnitId: 'org_ap' });
  const smPlan = buildOrgQueryPlan(sm, 'leads');
  assert.equal(smPlan.allowed, true);
  assert.deepEqual(smPlan.filters, [
    { field: 'orgUnitId', op: '==', value: 'org_ap' },
    { field: 'seniorManagementUid', op: '==', value: 'sm_1' },
  ]);

  const mgr = makeActor({ uid: 'mgr_1', role: 'MANAGER', teamId: 'team_1' });
  const mgrPlan = buildOrgQueryPlan(mgr, 'bookings');
  assert.equal(mgrPlan.allowed, true);
  assert.deepEqual(mgrPlan.filters, [
    { field: 'teamId', op: '==', value: 'team_1' },
    { field: 'managerUid', op: '==', value: 'mgr_1' },
  ]);
});

test('Stage 3.1.3: Agent assignment isolation & Customer isolation', () => {
  const agent = makeActor({ uid: 'ag_1', role: 'AGENT', teamId: 'team_1', managerUid: 'mgr_1' });
  assert.deepEqual(buildOrgQueryPlan(agent, 'leads').filters, [
    { field: 'assignedAgentUid', op: '==', value: 'ag_1' },
  ]);
  assert.deepEqual(buildOrgQueryPlan(agent, 'commissions').filters, [
    { field: 'recipientUid', op: '==', value: 'ag_1' },
  ]);
  assert.equal(buildOrgQueryPlan(agent, 'auditLogs').allowed, false);

  const cust = makeActor({ uid: 'cust_1', role: 'CUSTOMER' });
  assert.equal(buildOrgQueryPlan(cust, 'leads').allowed, false);
  assert.equal(buildOrgQueryPlan(cust, 'commissions').allowed, false);
  assert.equal(buildOrgQueryPlan(cust, 'auditLogs').allowed, false);
  assert.deepEqual(buildOrgQueryPlan(cust, 'bookings').filters, [
    { field: 'customerUid', op: '==', value: 'cust_1' },
  ]);
});

test('Stage 3.1.4: Commission read-only & financial mutation locks in org mode', () => {
  assert.equal(canExecuteClientFinancialMutationInOrgMode('LOCAL_DEMO'), true);
  assert.equal(canExecuteClientFinancialMutationInOrgMode('ORG_FIRESTORE'), false);
  assert.equal(canExecuteClientFinancialMutationInOrgMode('ORG_OFFLINE_FALLBACK'), false);
  assert.equal(canExecuteClientFinancialMutationInOrgMode('RESTRICTED'), false);

  assert.equal(assertClientWritableCollection('commissions').ok, false);
});

test('Stage 3.1.5: Audit allowlist and venture creation restrictions in org mode', () => {
  assert.equal(canWriteAuditActionInOrgMode('ORG_FIRESTORE', 'AGENT', 'LEAD_CAPTURED'), true);
  assert.equal(canWriteAuditActionInOrgMode('ORG_FIRESTORE', 'AGENT', 'PAYMENT_VERIFIED'), false);
  assert.equal(canWriteAuditActionInOrgMode('ORG_FIRESTORE', 'AGENT', 'COMMISSION_APPROVED'), false);
  assert.equal(canWriteAuditActionInOrgMode('ORG_FIRESTORE', 'CUSTOMER', 'LEAD_CAPTURED'), false);

  assert.equal(canCreateVentureInOrgMode('ORG_FIRESTORE', 'CHAIRMAN'), true);
  assert.equal(canCreateVentureInOrgMode('ORG_FIRESTORE', 'MANAGER'), false);
  assert.equal(canCreateVentureInOrgMode('ORG_FIRESTORE', 'AGENT'), false);
});

test('Stage 3.1.6: Conflict-aware cloud/local merge never leaks local demo records into org state', () => {
  const localState = makeLocalState();
  const existingLeadId = localState.leads[0].leadId;

  const cloud = mapOrgDocsToStoreCollections({
    ventures: [],
    leads: [
      {
        id: existingLeadId,
        data: {
          leadId: existingLeadId,
          customerName: 'Cloud Authoritative Lead',
          mobile: '9848011111',
          ventureId: 'V-1',
          budget: 2500000,
          source: 'WEBSITE',
          status: 'CONVERTED',
          assignedAgentUid: 'ag_1',
        },
      },
    ],
    bookings: [],
    payments: [],
    commissions: [],
    auditLogs: [],
  });

  const applied = applyOrgSnapshotToStoreState(localState, cloud);
  assert.ok(applied.conflictIds.includes(existingLeadId));
  assert.equal(applied.nextState.leads.length, 1);
  assert.equal(applied.nextState.leads[0].customerName, 'Cloud Authoritative Lead');
  assert.equal(applied.nextState.bookings.length, 0);
  assert.equal(applied.nextState.commissions.length, 0);
  assert.ok(applied.localOnlyCounts.bookings > 0);
});

test('Stage 3.1.7: Sign-out, suspended/revoked membership, unverified email, and offline fallback', () => {
  const signedOut = resolveOrgSyncEligibility(null);
  assert.equal(signedOut.mode, 'LOCAL_DEMO');
  assert.equal(signedOut.workspaceId, null);
  assert.equal(INITIAL_ORG_SYNC_STATE.mode, 'LOCAL_DEMO');

  const unverified = resolveOrgSyncEligibility(
    makeActor({ uid: 'u1', emailVerified: false, role: 'CHAIRMAN' })
  );
  assert.equal(unverified.eligible, false);
  assert.equal(unverified.mode, 'RESTRICTED');

  const suspended = resolveOrgSyncEligibility(
    makeActor({ uid: 'u2', role: 'MANAGER', teamId: 't1', status: 'SUSPENDED' })
  );
  assert.equal(suspended.eligible, false);
  assert.equal(suspended.mode, 'RESTRICTED');

  const offline = classifyOrgFirestoreError({ code: 'unavailable', message: 'offline' });
  assert.equal(offline.code, 'OFFLINE_UNAVAILABLE');
});
