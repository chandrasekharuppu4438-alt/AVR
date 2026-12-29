import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_READINESS_ORG_SYNC_STATE,
  READINESS_BLOCKED_SUBCOLLECTIONS,
  canApproveReadinessProductionGate,
} from '../src/context/ReadinessContext';
import {
  OrgActorContext,
  buildOrgQueryPlan,
  classifyOrgFirestoreError,
  resolveAuthorizedOrgWorkspace,
} from '../src/lib/orgFirestoreSync';
import { resolveRoleFromSnapshots } from '../src/lib/roleAuthorization';
import { getReadinessCapabilities } from '../src/lib/readiness/securityVerificationService';

function makeActor(overrides: {
  uid?: string;
  emailVerified?: boolean;
  role?: 'CHAIRMAN' | 'SENIOR_MANAGEMENT' | 'MANAGER' | 'AGENT' | 'CUSTOMER';
  status?: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
} = {}): OrgActorContext {
  const uid = overrides.uid ?? 'uid_rdy_1';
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
      status,
      assignedBy: 'FIREBASE_CONSOLE_BOOTSTRAP',
    },
    memberDoc: {
      uid,
      workspaceId: 'ws_aja_org',
      role,
      status,
      assignedBy: 'FIREBASE_CONSOLE_BOOTSTRAP',
    },
  });
  return { uid, emailVerified, resolvedRole };
}

test('Stage 3.6.3 (Readiness): Gate approval restrictions, securityAuditLogs access, and blocked subcollections', () => {
  assert.equal(READINESS_BLOCKED_SUBCOLLECTIONS.length, 6);
  assert.equal(INITIAL_READINESS_ORG_SYNC_STATE.mode, 'LOCAL_DEMO');

  assert.equal(canApproveReadinessProductionGate('CHAIRMAN'), true);
  assert.equal(canApproveReadinessProductionGate('SENIOR_MANAGEMENT'), true);
  assert.equal(canApproveReadinessProductionGate('MANAGER'), false);
  assert.equal(canApproveReadinessProductionGate('AGENT'), false);
  assert.equal(canApproveReadinessProductionGate('CUSTOMER'), false);

  assert.equal(getReadinessCapabilities('MANAGER').canRunSecurityAudit, false);
  assert.equal(getReadinessCapabilities('AGENT').canRecordSignOffNote, false);
  assert.equal(getReadinessCapabilities('CUSTOMER').canAccessHub, false);

  const chair = makeActor({ uid: 'c1', role: 'CHAIRMAN' });
  assert.equal(buildOrgQueryPlan(chair, 'securityAuditLogs').allowed, true);
  assert.equal(buildOrgQueryPlan(makeActor({ uid: 'sm1', role: 'SENIOR_MANAGEMENT' }), 'securityAuditLogs').allowed, false);

  assert.equal(
    resolveAuthorizedOrgWorkspace(makeActor({ uid: 'u_susp', role: 'CHAIRMAN', status: 'SUSPENDED' })).ok,
    false
  );
  assert.equal(classifyOrgFirestoreError({ code: 'unavailable', message: 'offline' }).code, 'OFFLINE_UNAVAILABLE');
});
