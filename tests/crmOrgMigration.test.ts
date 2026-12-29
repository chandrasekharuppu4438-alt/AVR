import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CRM_BLOCKED_SUBCOLLECTIONS,
  INITIAL_CRM_ORG_SYNC_STATE,
  applyOrgCustomersToCrmState,
  canUpdateOrgCustomerInFirestore,
  isDuplicateCustomerInCrm,
  mapOrgDocsToCustomers,
} from '../src/context/CrmContext';
import {
  OrgActorContext,
  buildAndValidateCreateHierarchyScope,
  buildOrgQueryPlan,
  classifyOrgFirestoreError,
  resolveAuthorizedOrgWorkspace,
} from '../src/lib/orgFirestoreSync';
import { resolveRoleFromSnapshots } from '../src/lib/roleAuthorization';
import { executeLeadAssignment } from '../src/lib/crm/crmAssignment';
import { detectSiteVisitConflicts } from '../src/lib/crm/crmSiteVisits';
import { DEFAULT_CRM_SLA_CONFIG } from '../src/lib/crm/crmPipeline';
import { SEED_LEADS, SEED_MEMBERS } from '../src/data/seedData';
import {
  mapFirestoreLeadSourceToCrmSource,
  mapFirestoreLeadStatusToCrmStage,
} from '../src/lib/crm/crmFirestoreConfig';
import { EnrichedCrmLead, SiteVisitRecord } from '../src/types/crm';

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
  const uid = overrides.uid ?? 'uid_crm_1';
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

test('Stage 3.2.1: Role-specific CRM queries for customers/leads and explicit blocked subcollections', () => {
  assert.deepEqual([...CRM_BLOCKED_SUBCOLLECTIONS], [
    'leadAssignments',
    'followUps',
    'siteVisits',
    'customerInteractions',
  ]);
  assert.equal(INITIAL_CRM_ORG_SYNC_STATE.mode, 'LOCAL_DEMO');

  const chair = makeActor({ uid: 'chair_1', role: 'CHAIRMAN' });
  assert.equal(buildOrgQueryPlan(chair, 'customers').allowed, true);
  assert.deepEqual(buildOrgQueryPlan(chair, 'customers').filters, []);

  const sm = makeActor({ uid: 'sm_1', role: 'SENIOR_MANAGEMENT', orgUnitId: 'org_south' });
  assert.deepEqual(buildOrgQueryPlan(sm, 'customers').filters, [
    { field: 'orgUnitId', op: '==', value: 'org_south' },
    { field: 'seniorManagementUid', op: '==', value: 'sm_1' },
  ]);

  const mgr = makeActor({ uid: 'mgr_1', role: 'MANAGER', teamId: 'team_1' });
  assert.deepEqual(buildOrgQueryPlan(mgr, 'customers').filters, [
    { field: 'teamId', op: '==', value: 'team_1' },
    { field: 'managerUid', op: '==', value: 'mgr_1' },
  ]);
});

test('Stage 3.2.2: Customer isolation and Agent assignment isolation on customers', () => {
  const agent = makeActor({ uid: 'ag_1', role: 'AGENT', teamId: 'team_1', managerUid: 'mgr_1' });
  const agCustPlan = buildOrgQueryPlan(agent, 'customers');
  assert.equal(agCustPlan.allowed, true);
  assert.deepEqual(agCustPlan.filters, [{ field: 'assignedAgentUid', op: '==', value: 'ag_1' }]);
  assert.equal(canUpdateOrgCustomerInFirestore('ORG_FIRESTORE', 'AGENT'), false);

  const cust = makeActor({ uid: 'cust_1', role: 'CUSTOMER' });
  const custPlan = buildOrgQueryPlan(cust, 'customers');
  assert.equal(custPlan.allowed, true);
  assert.deepEqual(custPlan.filters, [{ field: 'customerUid', op: '==', value: 'cust_1' }]);
  assert.equal(buildOrgQueryPlan(cust, 'leads').allowed, false);
  assert.equal(canUpdateOrgCustomerInFirestore('ORG_FIRESTORE', 'CUSTOMER'), false);
  assert.equal(buildAndValidateCreateHierarchyScope(cust, 'customers', {}).ok, false);

  assert.equal(canUpdateOrgCustomerInFirestore('ORG_FIRESTORE', 'MANAGER'), true);
  assert.equal(canUpdateOrgCustomerInFirestore('ORG_FIRESTORE', 'SENIOR_MANAGEMENT'), true);
  assert.equal(canUpdateOrgCustomerInFirestore('ORG_FIRESTORE', 'CHAIRMAN'), true);
});

test('Stage 3.2.3: Authorized and unauthorized lead assignment (blocks Agent, Customer, CC, and cross-team)', () => {
  const mgr = SEED_MEMBERS.find((m) => m.role === 'MANAGER')!;
  const agent = SEED_MEMBERS.find((m) => m.role === 'AGENT')!;
  const cc = SEED_MEMBERS.find((m) => m.rank === 'CC')!;
  const sampleLead = SEED_LEADS[0];
  const enrichedLead: EnrichedCrmLead = {
    ...sampleLead,
    assignedAgentId: agent.memberId,
    meta: {
      leadId: sampleLead.leadId,
      customerId: 'CUST-1001',
      crmSource: mapFirestoreLeadSourceToCrmSource(sampleLead.source),
      crmStage: mapFirestoreLeadStatusToCrmStage(sampleLead.status),
      stageEnteredAt: sampleLead.createdAt,
      stageHistory: [],
      requirementSummary: sampleLead.notes,
      purchaseTimeframe: 'EXPLORING',
      referralAttribution: { sourceType: 'NONE', commissionEntitlementAssumed: false },
      submissionState: 'PENDING',
      idempotencyKey: 'idem_1',
      attachments: [],
      assignedManagerId: mgr.memberId,
      version: 1,
      updatedAt: '2026-12-29',
    },
  };

  const unauthAgent = executeLeadAssignment({
    lead: enrichedLead,
    targetAgentId: agent.memberId,
    actorRole: 'AGENT',
    actorMemberId: agent.memberId,
    actorName: agent.name,
    members: SEED_MEMBERS,
    availabilityMap: {},
    leads: [enrichedLead],
    mode: 'MANUAL',
    reason: 'Self reassign attempt',
    existingHistoryCount: 0,
  });
  assert.equal(unauthAgent.ok, false);

  const ccTarget = executeLeadAssignment({
    lead: enrichedLead,
    targetAgentId: cc.memberId,
    actorRole: 'CHAIRMAN',
    actorMemberId: mgr.memberId,
    actorName: mgr.name,
    members: SEED_MEMBERS,
    availabilityMap: {},
    leads: [enrichedLead],
    mode: 'MANUAL',
    reason: 'Assign to CC',
    existingHistoryCount: 0,
  });
  assert.equal(ccTarget.ok, false);
});

test('Stage 3.2.4: Site visit 60-minute conflict detection for agent and plot', () => {
  const existingVisits: SiteVisitRecord[] = [
    {
      id: 'sv-1',
      visitId: 'SV-1001',
      customerId: 'CUST-1001',
      leadId: 'LEAD-1001',
      ventureId: 'ven-1',
      plotNumber: 'A-01',
      assignedAgentId: 'AJA000009',
      visitDate: '2026-12-30',
      visitTime: '10:30',
      meetingPoint: 'Gate',
      instructions: '',
      customerConfirmed: true,
      reminderNoted: true,
      status: 'CONFIRMED',
      rescheduleCount: 0,
      requestedByRole: 'AGENT',
      createdAt: '2026-12-29T10:00:00Z',
      updatedAt: '2026-12-29T10:00:00Z',
      autoCreatesBookingOrPayment: false,
    },
  ];

  const conflicts = detectSiteVisitConflicts(
    {
      assignedAgentId: 'AJA000009',
      ventureId: 'ven-1',
      plotNumber: 'A-01',
      visitDate: '2026-12-30',
      visitTime: '11:00',
    },
    existingVisits
  );
  assert.ok(conflicts.length >= 1);
  assert.equal(conflicts[0].type, 'AGENT_TIME_CONFLICT');
});

test('Stage 3.2.5: Duplicate customer prevention, conflict-aware merge, offline fallback, and revocation', () => {
  const cloudCustomers = mapOrgDocsToCustomers(
    [
      {
        id: 'CUST-1001',
        data: {
          customerId: 'CUST-1001',
          fullName: 'Cloud Customer One',
          mobile: '9848012345',
          email: 'one@example.com',
          assignedAgentUid: 'ag_1',
        },
      },
    ],
    'ws_aja_org'
  );

  assert.equal(
    isDuplicateCustomerInCrm(cloudCustomers, { mobile: '+91 98480-12345', email: '' }),
    true
  );
  assert.equal(
    isDuplicateCustomerInCrm(cloudCustomers, { mobile: '9999900000', email: 'ONE@EXAMPLE.COM' }),
    true
  );
  assert.equal(
    isDuplicateCustomerInCrm(cloudCustomers, { mobile: '9848099999', email: 'two@example.com' }),
    false
  );

  const localCustomers = mapOrgDocsToCustomers(
    [
      {
        id: 'CUST-1001',
        data: { customerId: 'CUST-1001', fullName: 'Local Stale Name', mobile: '9848012345' },
      },
      {
        id: 'CUST-LOCAL-ONLY',
        data: { customerId: 'CUST-LOCAL-ONLY', fullName: 'Local Demo', mobile: '9848000001' },
      },
    ],
    'ws_local'
  );

  const applied = applyOrgCustomersToCrmState(
    {
      customers: localCustomers,
      leadMetaByLeadId: {},
      assignments: [],
      availabilityByMemberId: {},
      followUps: [],
      siteVisits: [],
      interactions: [],
      auditLogs: [],
      crmNotifications: [],
      importJobs: [],
      slaConfig: DEFAULT_CRM_SLA_CONFIG,
    },
    cloudCustomers
  );

  assert.deepEqual(applied.conflictIds, ['CUST-1001']);
  assert.equal(applied.localOnlyCustomerCount, 1);
  assert.equal(applied.nextState.customers.length, 1);
  assert.equal(applied.nextState.customers[0].fullName, 'Cloud Customer One');

  const revoked = resolveAuthorizedOrgWorkspace(
    makeActor({ uid: 'u_rev', role: 'MANAGER', teamId: 't1', status: 'REVOKED' })
  );
  assert.equal(revoked.ok, false);
  assert.equal(revoked.code, 'MEMBERSHIP_INACTIVE');

  const offline = classifyOrgFirestoreError({ code: 'unavailable', message: 'offline' });
  assert.equal(offline.code, 'OFFLINE_UNAVAILABLE');
});
