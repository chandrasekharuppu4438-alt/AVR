import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_OPERATIONS_ORG_SYNC_STATE,
  OPERATIONS_BLOCKED_SUBCOLLECTIONS,
  applyOrgVenturesToOperationsState,
  canAccessInternalProcurementOrVendor,
  isDuplicatePlotMaster,
  isDuplicateProjectName,
} from '../src/context/OperationsContext';
import {
  OrgActorContext,
  buildOrgQueryPlan,
  classifyOrgFirestoreError,
  resolveAuthorizedOrgWorkspace,
} from '../src/lib/orgFirestoreSync';
import { resolveRoleFromSnapshots } from '../src/lib/roleAuthorization';
import { getOperationsCapabilities } from '../src/lib/operations/operationsPermissions';
import { sanitizeSiteForRole } from '../src/lib/operations/landDueDiligenceService';
import {
  buildBaselineProjectsFromVentures,
  transitionProjectLifecycleStage,
} from '../src/lib/operations/projectLifecycleService';
import { buildBaselineLayoutsAndPlotMasters } from '../src/lib/operations/layoutPlotMasterService';
import { SEED_MEMBERS, SEED_PLOTS, SEED_VENTURES } from '../src/data/seedData';
import { LandSiteRecord } from '../src/types/operations';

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
  const uid = overrides.uid ?? 'uid_ops_1';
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

test('Stage 3.5.1: Role-scoped ventures reads & explicit blocked Chapter 10 subcollections', () => {
  assert.equal(OPERATIONS_BLOCKED_SUBCOLLECTIONS.length, 12);
  assert.equal(INITIAL_OPERATIONS_ORG_SYNC_STATE.mode, 'LOCAL_DEMO');

  for (const actor of [
    makeActor({ uid: 'c1', role: 'CHAIRMAN' }),
    makeActor({ uid: 'sm1', role: 'SENIOR_MANAGEMENT', orgUnitId: 'org_ap' }),
    makeActor({ uid: 'm1', role: 'MANAGER', teamId: 'team_1' }),
    makeActor({ uid: 'a1', role: 'AGENT', teamId: 'team_1', managerUid: 'm1' }),
    makeActor({ uid: 'cu1', role: 'CUSTOMER' }),
  ]) {
    const plan = buildOrgQueryPlan(actor, 'ventures');
    assert.equal(plan.allowed, true);
    assert.equal(plan.workspaceId, 'ws_aja_org');
  }
});

test('Stage 3.5.2: Procurement, vendor, and due-diligence privacy isolation by role', () => {
  assert.equal(canAccessInternalProcurementOrVendor('CHAIRMAN'), true);
  assert.equal(canAccessInternalProcurementOrVendor('SENIOR_MANAGEMENT'), true);
  assert.equal(canAccessInternalProcurementOrVendor('MANAGER'), true);
  assert.equal(canAccessInternalProcurementOrVendor('AGENT'), false);
  assert.equal(canAccessInternalProcurementOrVendor('CUSTOMER'), false);

  assert.equal(getOperationsCapabilities('CUSTOMER').canAccessOperationsHub, false);
  assert.equal(getOperationsCapabilities('AGENT').canRegisterVendor, false);
  assert.equal(getOperationsCapabilities('AGENT').canSubmitProcurement, false);
  assert.equal(getOperationsCapabilities('MANAGER').canApproveProcurement, false);
  assert.equal(getOperationsCapabilities('MANAGER').canViewRestrictedOwnershipDocs, false);

  const sensitiveSite: LandSiteRecord = {
    id: 'site-1',
    siteRef: 'SITE-1001',
    ventureId: 'ven-1',
    projectId: 'proj-1',
    siteName: 'North Block',
    location: 'Guntur',
    surveyNumber: 'SY-104/A',
    surveyNumberVerified: true,
    landExtent: 12,
    measurementUnit: 'ACRES',
    landClassification: 'RESIDENTIAL',
    ownershipSummary: 'CONFIDENTIAL_DEED_XYZ',
    acquisitionStatus: 'UNDER_NEGOTIATION',
    boundaryReferences: 'North 60ft road',
    supportingDocumentRefs: ['DEED-001.pdf'],
    checklist: [],
    dueDiligenceApproved: false,
    internalChecklistNotLegalCertification: true,
    createdAt: '2026-12-29',
  };

  const maskedForMgr = sanitizeSiteForRole(sensitiveSite, 'MANAGER');
  assert.notEqual(maskedForMgr.ownershipSummary, 'CONFIDENTIAL_DEED_XYZ');
  assert.deepEqual(maskedForMgr.supportingDocumentRefs, ['[RESTRICTED_OWNERSHIP_DOC]']);

  const visibleForChair = sanitizeSiteForRole(sensitiveSite, 'CHAIRMAN');
  assert.equal(visibleForChair.ownershipSummary, 'CONFIDENTIAL_DEED_XYZ');
});

test('Stage 3.5.3: Duplicate project/plot prevention & lifecycle validation', () => {
  const baseProjects = buildBaselineProjectsFromVentures(SEED_VENTURES, SEED_MEMBERS);
  const { plotMasters } = buildBaselineLayoutsAndPlotMasters(SEED_VENTURES, baseProjects, SEED_PLOTS);

  assert.equal(
    isDuplicateProjectName(baseProjects, baseProjects[0].ventureId, baseProjects[0].name),
    true
  );
  assert.equal(
    isDuplicateProjectName(baseProjects, baseProjects[0].ventureId, 'Unique New Project Name'),
    false
  );

  assert.equal(
    isDuplicatePlotMaster(plotMasters, plotMasters[0].ventureId, plotMasters[0].plotNumber),
    true
  );
  assert.equal(
    isDuplicatePlotMaster(plotMasters, plotMasters[0].ventureId, 'ZZ-999'),
    false
  );

  // Lifecycle validation: non-Chairman/SM cannot transition to READY_FOR_HANDOVER or skip stages
  const invalidTransition = transitionProjectLifecycleStage({
    project: baseProjects[0],
    requestedStage: 'READY_FOR_HANDOVER',
    reason: 'Skip test',
    supportingRef: 'REF-1',
    actorMemberId: 'AJA000009',
    actorName: 'Agent',
    actorRole: 'AGENT',
    dueDiligenceApproved: false,
    hasApprovedLayout: false,
    openCriticalSnagsCount: 2,
  });
  assert.equal(invalidTransition.ok, false);
});

test('Stage 3.5.4: Conflict-aware venture merge, membership revocation, and offline fallback', () => {
  const baseProjects = buildBaselineProjectsFromVentures(SEED_VENTURES, SEED_MEMBERS);
  const mergeRes = applyOrgVenturesToOperationsState(baseProjects, [SEED_VENTURES[0]]);
  assert.deepEqual(mergeRes.conflictIds, [SEED_VENTURES[0].id]);
  assert.equal(mergeRes.localOnlyProjectCount, baseProjects.length - 1);

  const revoked = resolveAuthorizedOrgWorkspace(
    makeActor({ uid: 'u_rev', role: 'MANAGER', teamId: 't1', status: 'REVOKED' })
  );
  assert.equal(revoked.ok, false);
  assert.equal(revoked.code, 'MEMBERSHIP_INACTIVE');

  const offline = classifyOrgFirestoreError({ code: 'unavailable', message: 'offline' });
  assert.equal(offline.code, 'OFFLINE_UNAVAILABLE');
});
