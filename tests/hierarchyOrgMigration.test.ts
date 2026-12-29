import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HIERARCHY_BLOCKED_SUBCOLLECTIONS,
  INITIAL_HIERARCHY_ORG_SYNC_STATE,
  applyOrgMembersToHierarchyState,
  canExecuteHierarchyMemberMutation,
  isDuplicateOrgMember,
  mapOrgMemberDocsToMembers,
} from '../src/context/HierarchyContext';
import {
  OrgActorContext,
  buildOrgQueryPlan,
  classifyOrgFirestoreError,
  resolveAuthorizedOrgWorkspace,
} from '../src/lib/orgFirestoreSync';
import { resolveRoleFromSnapshots } from '../src/lib/roleAuthorization';
import { DEFAULT_CADRE_CONFIG } from '../src/lib/commissionEngine';
import { filterMembersForRole } from '../src/lib/hierarchy/hierarchyPermissions';
import {
  createSponsorTransferRequest,
  decideSponsorTransferRequest,
} from '../src/lib/hierarchy/sponsorTransferService';
import { evaluatePromotionEligibility } from '../src/lib/hierarchy/promotionEngineService';
import { SEED_BOOKINGS, SEED_MEMBERS, SEED_PAYMENTS } from '../src/data/seedData';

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
  const uid = overrides.uid ?? 'uid_hier_1';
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

test('Stage 3.4.1: Chairman, SM, Manager, Agent, and Customer visibility & blocked subcollections', () => {
  assert.deepEqual([...HIERARCHY_BLOCKED_SUBCOLLECTIONS], [
    'kycReviews',
    'hierarchyTransfers',
    'promotionRequests',
    'salesTargets',
    'rewardApprovals',
    'networkComplianceChecks',
    'hierarchyAuditLogs',
  ]);
  assert.equal(INITIAL_HIERARCHY_ORG_SYNC_STATE.mode, 'LOCAL_DEMO');

  const chair = makeActor({ uid: 'chair_1', role: 'CHAIRMAN' });
  const chairPlan = buildOrgQueryPlan(chair, 'members');
  assert.equal(chairPlan.allowed, true);
  assert.deepEqual(chairPlan.filters, []);

  const sm = makeActor({ uid: 'sm_1', role: 'SENIOR_MANAGEMENT', orgUnitId: 'org_ap' });
  const smPlan = buildOrgQueryPlan(sm, 'members');
  assert.equal(smPlan.allowed, true);
  assert.deepEqual(smPlan.filters, [
    { field: 'orgUnitId', op: '==', value: 'org_ap' },
    { field: 'seniorManagementUid', op: '==', value: 'sm_1' },
  ]);

  const mgr = makeActor({ uid: 'mgr_1', role: 'MANAGER', teamId: 'team_1' });
  const mgrPlan = buildOrgQueryPlan(mgr, 'members');
  assert.equal(mgrPlan.allowed, true);
  assert.deepEqual(mgrPlan.filters, [
    { field: 'teamId', op: '==', value: 'team_1' },
    { field: 'managerUid', op: '==', value: 'mgr_1' },
  ]);

  // Agent & Customer cannot list /members collection in org workspace
  const agent = makeActor({ uid: 'ag_1', role: 'AGENT', teamId: 'team_1', managerUid: 'mgr_1' });
  assert.equal(buildOrgQueryPlan(agent, 'members').allowed, false);

  const cust = makeActor({ uid: 'cust_1', role: 'CUSTOMER' });
  assert.equal(buildOrgQueryPlan(cust, 'members').allowed, false);
  assert.deepEqual(filterMembersForRole('CUSTOMER', 'AJA000009', SEED_MEMBERS), []);
});

test('Stage 3.4.2: Cadre rates & promotion eligibility rules preserved with CC = 0%', () => {
  assert.equal(DEFAULT_CADRE_CONFIG.MM.cumulativePercent, 50);
  assert.equal(DEFAULT_CADRE_CONFIG.SMM.cumulativePercent, 60);
  assert.equal(DEFAULT_CADRE_CONFIG.DGM.cumulativePercent, 70);
  assert.equal(DEFAULT_CADRE_CONFIG.GM.cumulativePercent, 80);
  assert.equal(DEFAULT_CADRE_CONFIG.CGM.cumulativePercent, 85);
  assert.equal(DEFAULT_CADRE_CONFIG.DED.cumulativePercent, 90);
  assert.equal(DEFAULT_CADRE_CONFIG.ED.cumulativePercent, 95);
  assert.equal(DEFAULT_CADRE_CONFIG.SRED.cumulativePercent, 100);
  assert.equal(DEFAULT_CADRE_CONFIG.CC.cumulativePercent, 0);

  const mm = SEED_MEMBERS.find((m) => m.rank === 'MM')!;
  const evalMm = evaluatePromotionEligibility(mm, SEED_MEMBERS, SEED_BOOKINGS, SEED_PAYMENTS);
  assert.equal(evalMm.rewardOnRecruitmentAlone, false);
  assert.equal(evalMm.nextRank, 'SMM');
  assert.equal(evalMm.requiredCount, 3);
});

test('Stage 3.4.3: Anti-cycle hierarchy validation and sponsor transfer authorization', () => {
  const chair = SEED_MEMBERS.find((m) => m.rank === 'CC')!;
  const sm = SEED_MEMBERS.find((m) => m.role === 'SENIOR_MANAGEMENT')!;
  const agent = SEED_MEMBERS.find((m) => m.role === 'AGENT')!;

  // Cycle: assigning SM under one of their own downline agents must fail
  const cycleRes = createSponsorTransferRequest({
    targetMemberId: sm.memberId,
    proposedSponsorId: agent.memberId,
    reason: 'Invalid cycle test',
    actorMemberId: chair.memberId,
    actorName: chair.name,
    actorRole: 'CHAIRMAN',
    members: SEED_MEMBERS,
    existingRequests: [],
  });
  assert.equal(cycleRes.ok, false);

  // Valid request by Chairman, but Manager cannot approve sponsor transfer
  const validReq = createSponsorTransferRequest({
    targetMemberId: agent.memberId,
    proposedSponsorId: sm.memberId,
    reason: 'Realignment',
    actorMemberId: chair.memberId,
    actorName: chair.name,
    actorRole: 'CHAIRMAN',
    members: SEED_MEMBERS,
    existingRequests: [],
  });
  assert.equal(validReq.ok, true);

  const mgr = SEED_MEMBERS.find((m) => m.role === 'MANAGER')!;
  const mgrApprove = decideSponsorTransferRequest({
    request: validReq.data!,
    approve: true,
    decisionNote: 'Manager attempt',
    actorMemberId: mgr.memberId,
    actorName: mgr.name,
    actorRole: 'MANAGER',
    members: SEED_MEMBERS,
  });
  assert.equal(mgrApprove.ok, false);
});

test('Stage 3.4.4: Duplicate member prevention, unauthorized mutation denial, conflict merge, revocation, and offline fallback', () => {
  assert.equal(
    isDuplicateOrgMember(SEED_MEMBERS, {
      email: SEED_MEMBERS[0].email.toUpperCase(),
      mobile: '9999999999',
    }),
    true
  );
  assert.equal(
    isDuplicateOrgMember(SEED_MEMBERS, {
      email: 'brand.new@ajarealventures.in',
      mobile: '9000000001',
    }),
    false
  );

  // Non-admin & self-targeted member mutations denied in ORG_FIRESTORE mode
  assert.equal(
    canExecuteHierarchyMemberMutation({
      mode: 'ORG_FIRESTORE',
      isVerifiedAdmin: false,
      actorUid: 'u1',
      targetUid: 'u2',
    }),
    false
  );
  assert.equal(
    canExecuteHierarchyMemberMutation({
      mode: 'ORG_FIRESTORE',
      isVerifiedAdmin: true,
      actorUid: 'u1',
      targetUid: 'u1',
    }),
    false
  );
  assert.equal(
    canExecuteHierarchyMemberMutation({
      mode: 'ORG_FIRESTORE',
      isVerifiedAdmin: true,
      actorUid: 'u1',
      targetUid: 'u2',
    }),
    true
  );

  const cloudMembers = mapOrgMemberDocsToMembers([
    {
      id: 'uid_m1',
      data: {
        memberId: SEED_MEMBERS[0].memberId,
        name: 'Cloud Chairman',
        email: 'chair@ajarealventures.in',
        role: 'CHAIRMAN',
        cadreRank: 'CC',
        status: 'ACTIVE',
      },
    },
  ]);
  const mergeRes = applyOrgMembersToHierarchyState(SEED_MEMBERS, cloudMembers);
  assert.deepEqual(mergeRes.conflictIds, [SEED_MEMBERS[0].memberId]);
  assert.equal(mergeRes.localOnlyMemberCount, SEED_MEMBERS.length - 1);

  const revoked = resolveAuthorizedOrgWorkspace(
    makeActor({ uid: 'u_rev', role: 'MANAGER', teamId: 't1', status: 'REVOKED' })
  );
  assert.equal(revoked.ok, false);
  assert.equal(revoked.code, 'MEMBERSHIP_INACTIVE');

  const offline = classifyOrgFirestoreError({ code: 'unavailable', message: 'offline' });
  assert.equal(offline.code, 'OFFLINE_UNAVAILABLE');
});
