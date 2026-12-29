import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GOVERNANCE_BLOCKED_SUBCOLLECTIONS,
  INITIAL_GOVERNANCE_ORG_SYNC_STATE,
  applyOrgAuditLogsToGovernance,
  canAccessGovernancePortal,
} from '../src/context/GovernanceContext';
import {
  OrgActorContext,
  assertClientWritableCollection,
  buildOrgQueryPlan,
  classifyOrgFirestoreError,
  resolveAuthorizedOrgWorkspace,
} from '../src/lib/orgFirestoreSync';
import { resolveRoleFromSnapshots } from '../src/lib/roleAuthorization';
import { getGovernanceCapabilities } from '../src/lib/governance/governancePermissions';
import { isAllowedClientAuditAction } from '../src/lib/firestoreSync';

function makeActor(overrides: {
  uid?: string;
  emailVerified?: boolean;
  role?: 'CHAIRMAN' | 'SENIOR_MANAGEMENT' | 'MANAGER' | 'AGENT' | 'CUSTOMER';
  status?: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
  orgUnitId?: string;
  teamId?: string;
} = {}): OrgActorContext {
  const uid = overrides.uid ?? 'uid_gov_1';
  const emailVerified = overrides.emailVerified ?? true;
  const role = overrides.role ?? 'CHAIRMAN';
  const status = overrides.status ?? 'ACTIVE';
  const resolvedRole = resolveRoleFromSnapshots({
    emailVerified,
    hasAdminMarker: role === 'CHAIRMAN',
    roleDoc: {
      uid,
      email: `${uid}@ajarealventures.in`,
      role,
      workspaceId: 'ws_aja_org',
      orgUnitId: overrides.orgUnitId,
      teamId: overrides.teamId,
      status,
      assignedBy: 'FIREBASE_CONSOLE_BOOTSTRAP',
    },
    memberDoc: {
      uid,
      workspaceId: 'ws_aja_org',
      role,
      orgUnitId: overrides.orgUnitId,
      teamId: overrides.teamId,
      status,
      assignedBy: 'FIREBASE_CONSOLE_BOOTSTRAP',
    },
  });
  return { uid, emailVerified, resolvedRole };
}

test('Stage 3.6.1 (Governance): Role-based access, blocked subcollections, and financial/security audit boundaries', () => {
  assert.equal(GOVERNANCE_BLOCKED_SUBCOLLECTIONS.length, 8);
  assert.equal(INITIAL_GOVERNANCE_ORG_SYNC_STATE.mode, 'LOCAL_DEMO');

  assert.equal(canAccessGovernancePortal('CHAIRMAN'), true);
  assert.equal(canAccessGovernancePortal('SENIOR_MANAGEMENT'), true);
  assert.equal(canAccessGovernancePortal('MANAGER'), true);
  assert.equal(canAccessGovernancePortal('AGENT'), false);
  assert.equal(canAccessGovernancePortal('CUSTOMER'), false);

  const chair = makeActor({ uid: 'c1', role: 'CHAIRMAN' });
  assert.equal(buildOrgQueryPlan(chair, 'auditLogs').allowed, true);
  assert.equal(buildOrgQueryPlan(chair, 'financialAuditLogs').allowed, true);
  assert.equal(buildOrgQueryPlan(chair, 'securityAuditLogs').allowed, true);

  const sm = makeActor({ uid: 'sm1', role: 'SENIOR_MANAGEMENT', orgUnitId: 'org_ap' });
  assert.equal(buildOrgQueryPlan(sm, 'financialAuditLogs').allowed, true);
  assert.equal(buildOrgQueryPlan(sm, 'securityAuditLogs').allowed, false);

  const mgr = makeActor({ uid: 'm1', role: 'MANAGER', teamId: 'team_1' });
  assert.equal(buildOrgQueryPlan(mgr, 'auditLogs').allowed, true);
  assert.equal(buildOrgQueryPlan(mgr, 'financialAuditLogs').allowed, false);
  assert.equal(getGovernanceCapabilities('MANAGER').canSignOffLegalCompliance, false);

  const agent = makeActor({ uid: 'a1', role: 'AGENT', teamId: 'team_1' });
  assert.equal(buildOrgQueryPlan(agent, 'auditLogs').allowed, false);
  assert.equal(buildOrgQueryPlan(makeActor({ uid: 'cu1', role: 'CUSTOMER' }), 'auditLogs').allowed, false);

  assert.equal(assertClientWritableCollection('financialAuditLogs').code, 'BACKEND_ONLY_MUTATION');
  assert.equal(assertClientWritableCollection('securityAuditLogs').code, 'BACKEND_ONLY_MUTATION');
  assert.equal(isAllowedClientAuditAction('WORKSPACE_SYNCED'), true);
  assert.equal(isAllowedClientAuditAction('PAYMENT_VERIFIED'), false);
});

test('Stage 3.6.2 (Governance): Conflict-aware audit merge, revocation, and offline handling', () => {
  const merged = applyOrgAuditLogsToGovernance(
    [
      { id: 'A-1', timestamp: 't1', actorName: 'Local', actorRole: 'DEMO', action: 'X', entityRef: '1', details: 'local' },
      { id: 'A-2', timestamp: 't2', actorName: 'Local', actorRole: 'DEMO', action: 'Y', entityRef: '2', details: 'local-only' },
    ],
    [{ id: 'A-1', timestamp: 't1', actorName: 'Cloud', actorRole: 'CHAIRMAN', action: 'WORKSPACE_SYNCED', entityRef: '1', details: 'cloud' }]
  );
  assert.deepEqual(merged.conflictIds, ['A-1']);
  assert.equal(merged.merged.find((x) => x.id === 'A-1')?.actorName, 'Cloud');

  assert.equal(
    resolveAuthorizedOrgWorkspace(makeActor({ uid: 'u_rev', role: 'CHAIRMAN', status: 'REVOKED' })).ok,
    false
  );
  assert.equal(classifyOrgFirestoreError({ code: 'unavailable', message: 'offline' }).code, 'OFFLINE_UNAVAILABLE');
});
