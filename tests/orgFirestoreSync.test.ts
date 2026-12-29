import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ORG_PAGE_SIZE,
  MAX_ORG_PAGE_SIZE,
  OrgActorContext,
  assertClientWritableCollection,
  buildAndValidateCreateHierarchyScope,
  buildOrgQueryPlan,
  classifyOrgFirestoreError,
  mergeCloudAndLocalRecords,
  resolveAuthorizedOrgWorkspace,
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
  const uid = overrides.uid ?? 'uid_test_1';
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

test('Stage 2.1: Workspace resolution accepts active verified ws_aja_org and rejects personal/invalid workspace', () => {
  const valid = makeActor({ uid: 'chair_1', role: 'CHAIRMAN' });
  const okRes = resolveAuthorizedOrgWorkspace(valid);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.data, 'ws_aja_org');

  const personalRes = resolveAuthorizedOrgWorkspace(
    makeActor({ uid: 'u1', role: 'AGENT', workspaceId: 'ws_u1', teamId: 't1', managerUid: 'm1' })
  );
  assert.equal(personalRes.ok, false);
  assert.equal(personalRes.code, 'INVALID_WORKSPACE_ID');

  const emptyUidRes = resolveAuthorizedOrgWorkspace({ ...valid, uid: '' });
  assert.equal(emptyUidRes.ok, false);
  assert.equal(emptyUidRes.code, 'UNAUTHENTICATED');
});

test('Stage 2.2: Unverified email, missing membership, and suspended/revoked memberships are strictly denied', () => {
  const unverified = resolveAuthorizedOrgWorkspace(
    makeActor({ uid: 'u_unv', emailVerified: false, role: 'CHAIRMAN' })
  );
  assert.equal(unverified.ok, false);
  assert.equal(unverified.code, 'UNVERIFIED_EMAIL');

  const missingMember = resolveAuthorizedOrgWorkspace(
    makeActor({ uid: 'u_nomem', role: 'MANAGER', teamId: 't1', memberMissing: true })
  );
  assert.equal(missingMember.ok, false);
  assert.equal(missingMember.code, 'MEMBERSHIP_INACTIVE');

  const suspended = resolveAuthorizedOrgWorkspace(
    makeActor({ uid: 'u_susp', role: 'MANAGER', teamId: 't1', status: 'SUSPENDED' })
  );
  assert.equal(suspended.ok, false);
  assert.equal(suspended.code, 'MEMBERSHIP_INACTIVE');

  const revoked = resolveAuthorizedOrgWorkspace(
    makeActor({ uid: 'u_rev', role: 'AGENT', teamId: 't1', managerUid: 'm1', status: 'REVOKED' })
  );
  assert.equal(revoked.ok, false);
  assert.equal(revoked.code, 'MEMBERSHIP_INACTIVE');
});

test('Stage 2.3: Chairman query plan allows bounded enterprise reads including securityAuditLogs', () => {
  const chair = makeActor({ uid: 'chair_1', role: 'CHAIRMAN' });
  const leadsPlan = buildOrgQueryPlan(chair, 'leads');
  assert.equal(leadsPlan.allowed, true);
  assert.equal(leadsPlan.workspaceId, 'ws_aja_org');
  assert.deepEqual(leadsPlan.filters, []);
  assert.equal(leadsPlan.pageSize, DEFAULT_ORG_PAGE_SIZE);

  const secPlan = buildOrgQueryPlan(chair, 'securityAuditLogs', 500);
  assert.equal(secPlan.allowed, true);
  assert.equal(secPlan.pageSize, MAX_ORG_PAGE_SIZE);
});

test('Stage 2.4: Senior Management and Manager enforce strict conjunctive AND filters and reject missing scope metadata', () => {
  const sm = makeActor({ uid: 'sm_1', role: 'SENIOR_MANAGEMENT', orgUnitId: 'org_south' });
  const smLeads = buildOrgQueryPlan(sm, 'leads');
  assert.equal(smLeads.allowed, true);
  assert.deepEqual(smLeads.filters, [
    { field: 'orgUnitId', op: '==', value: 'org_south' },
    { field: 'seniorManagementUid', op: '==', value: 'sm_1' },
  ]);
  assert.equal(buildOrgQueryPlan(sm, 'securityAuditLogs').allowed, false);
  assert.equal(buildOrgQueryPlan(sm, 'financialAuditLogs').allowed, true);

  const smMissingOrg = makeActor({ uid: 'sm_2', role: 'SENIOR_MANAGEMENT' });
  assert.equal(buildOrgQueryPlan(smMissingOrg, 'leads').allowed, false);

  const mgr = makeActor({ uid: 'mgr_1', role: 'MANAGER', teamId: 'team_alpha' });
  const mgrBookings = buildOrgQueryPlan(mgr, 'bookings');
  assert.equal(mgrBookings.allowed, true);
  assert.deepEqual(mgrBookings.filters, [
    { field: 'teamId', op: '==', value: 'team_alpha' },
    { field: 'managerUid', op: '==', value: 'mgr_1' },
  ]);
  assert.equal(buildOrgQueryPlan(mgr, 'financialAuditLogs').allowed, false);
  assert.equal(buildOrgQueryPlan(mgr, 'securityAuditLogs').allowed, false);

  const mgrMissingTeam = makeActor({ uid: 'mgr_2', role: 'MANAGER' });
  assert.equal(buildOrgQueryPlan(mgrMissingTeam, 'bookings').allowed, false);
});

test('Stage 2.5: Agent assignment filtering separates assignedAgentUid from recipientUid and blocks management/audit collections', () => {
  const agent = makeActor({
    uid: 'agent_1',
    role: 'AGENT',
    teamId: 'team_alpha',
    managerUid: 'mgr_1',
  });

  const leadsPlan = buildOrgQueryPlan(agent, 'leads');
  assert.equal(leadsPlan.allowed, true);
  assert.deepEqual(leadsPlan.filters, [{ field: 'assignedAgentUid', op: '==', value: 'agent_1' }]);

  const commPlan = buildOrgQueryPlan(agent, 'commissionLedger');
  assert.equal(commPlan.allowed, true);
  assert.deepEqual(commPlan.filters, [{ field: 'recipientUid', op: '==', value: 'agent_1' }]);

  assert.equal(buildOrgQueryPlan(agent, 'settlements').allowed, false);
  assert.equal(buildOrgQueryPlan(agent, 'auditLogs').allowed, false);
  assert.equal(buildOrgQueryPlan(agent, 'financialAuditLogs').allowed, false);
  assert.equal(buildOrgQueryPlan(agent, 'securityAuditLogs').allowed, false);
});

test('Stage 2.6: Customer isolation restricts reads to customerUid on customers/bookings/payments and denies leads/commissions/audits', () => {
  const customer = makeActor({ uid: 'cust_1', role: 'CUSTOMER' });

  for (const col of ['customers', 'bookings', 'payments'] as const) {
    const plan = buildOrgQueryPlan(customer, col);
    assert.equal(plan.allowed, true, `Expected ${col} to be readable by customer`);
    assert.deepEqual(plan.filters, [{ field: 'customerUid', op: '==', value: 'cust_1' }]);
  }

  for (const deniedCol of [
    'leads',
    'commissions',
    'commissionLedger',
    'walletTransactions',
    'payouts',
    'settlements',
    'auditLogs',
    'financialAuditLogs',
    'securityAuditLogs',
    'members',
  ] as const) {
    const plan = buildOrgQueryPlan(customer, deniedCol);
    assert.equal(plan.allowed, false, `Expected ${deniedCol} to be denied for customer`);
    assert.equal(plan.errorCode, 'SCOPE_DENIED');
  }
});

test('Stage 2.7: Hierarchy payload validation rejects spoofing and enforces backend-only mutation guard', () => {
  const agent = makeActor({
    uid: 'agent_1',
    role: 'AGENT',
    teamId: 'team_alpha',
    managerUid: 'mgr_1',
    orgUnitId: 'org_south',
    seniorManagementUid: 'sm_1',
  });

  const validScope = buildAndValidateCreateHierarchyScope(agent, 'leads', {});
  assert.equal(validScope.ok, true);
  assert.deepEqual(validScope.data, {
    assignedAgentUid: 'agent_1',
    teamId: 'team_alpha',
    managerUid: 'mgr_1',
    orgUnitId: 'org_south',
    seniorManagementUid: 'sm_1',
  });

  const spoofTeam = buildAndValidateCreateHierarchyScope(agent, 'leads', { teamId: 'team_beta' });
  assert.equal(spoofTeam.ok, false);
  assert.equal(spoofTeam.code, 'VALIDATION_ERROR');

  const spoofAgent = buildAndValidateCreateHierarchyScope(agent, 'leads', {
    assignedAgentUid: 'agent_2',
  });
  assert.equal(spoofAgent.ok, false);

  const custLeadCreate = buildAndValidateCreateHierarchyScope(
    makeActor({ uid: 'cust_1', role: 'CUSTOMER' }),
    'leads',
    {}
  );
  assert.equal(custLeadCreate.ok, false);
  assert.equal(custLeadCreate.code, 'SCOPE_DENIED');

  for (const col of [
    'commissions',
    'commissionLedger',
    'walletTransactions',
    'payouts',
    'settlements',
    'financialAuditLogs',
    'securityAuditLogs',
  ] as const) {
    const guard = assertClientWritableCollection(col);
    assert.equal(guard.ok, false);
    assert.equal(guard.code, 'BACKEND_ONLY_MUTATION');
  }
});

test('Stage 2.8: Permission-denied/offline error classification and conflict-aware merge never overwrite cloud data silently', () => {
  const permErr = classifyOrgFirestoreError({ code: 'permission-denied', message: 'Denied' });
  assert.equal(permErr.code, 'PERMISSION_DENIED');

  const offlineErr = classifyOrgFirestoreError({ code: 'unavailable', message: 'Client is offline' });
  assert.equal(offlineErr.code, 'OFFLINE_UNAVAILABLE');

  const cloud = [
    { id: 'L-1', status: 'CONVERTED' },
    { id: 'L-2', status: 'CONTACTED' },
  ];
  const local = [
    { id: 'L-1', status: 'NEW' },
    { id: 'L-3', status: 'NEW' },
  ];
  const merged = mergeCloudAndLocalRecords(cloud, local, (x) => x.id);
  assert.deepEqual(merged.conflictIds, ['L-1']);
  assert.deepEqual(merged.localOnlyIds, ['L-3']);
  assert.equal(merged.merged.find((x) => x.id === 'L-1')?.status, 'CONVERTED');
  assert.equal(merged.merged.length, 3);
});
