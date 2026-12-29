import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVOPS_BLOCKED_SUBCOLLECTIONS,
  INITIAL_DEVOPS_ORG_SYNC_STATE,
  assertNoSecretsInDevOpsPayload,
  canAccessDevOpsCommandCentre,
} from '../src/context/DevOpsContext';
import {
  OrgActorContext,
  classifyOrgFirestoreError,
  resolveAuthorizedOrgWorkspace,
} from '../src/lib/orgFirestoreSync';
import { resolveRoleFromSnapshots } from '../src/lib/roleAuthorization';
import { getDevOpsCapabilities } from '../src/lib/devops/devopsFirestoreConfig';

function makeActor(overrides: {
  uid?: string;
  emailVerified?: boolean;
  role?: 'CHAIRMAN' | 'SENIOR_MANAGEMENT' | 'MANAGER' | 'AGENT' | 'CUSTOMER';
  status?: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
} = {}): OrgActorContext {
  const uid = overrides.uid ?? 'uid_ops_cmd_1';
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

test('Stage 3.6.4 (DevOps): Role access, secret exclusion, blocked subcollections, revocation, and offline handling', () => {
  assert.equal(DEVOPS_BLOCKED_SUBCOLLECTIONS.length, 8);
  assert.equal(INITIAL_DEVOPS_ORG_SYNC_STATE.mode, 'LOCAL_DEMO');

  assert.equal(canAccessDevOpsCommandCentre('CHAIRMAN'), true);
  assert.equal(canAccessDevOpsCommandCentre('SENIOR_MANAGEMENT'), true);
  assert.equal(canAccessDevOpsCommandCentre('MANAGER'), true);
  assert.equal(canAccessDevOpsCommandCentre('AGENT'), false);
  assert.equal(canAccessDevOpsCommandCentre('CUSTOMER'), false);

  assert.equal(getDevOpsCapabilities('AGENT').canAccessCommandCentre, false);
  assert.equal(getDevOpsCapabilities('CUSTOMER').canAccessCommandCentre, false);
  assert.equal(getDevOpsCapabilities('MANAGER').canApproveReleases, false);

  assert.equal(assertNoSecretsInDevOpsPayload({ env: 'DEVELOPMENT', status: 'NOT_CONFIGURED' }), true);
  assert.equal(assertNoSecretsInDevOpsPayload({ token: 'sk_live_1234567890abcdef' }), false);
  assert.equal(assertNoSecretsInDevOpsPayload('-----BEGIN PRIVATE KEY-----'), false);

  assert.equal(
    resolveAuthorizedOrgWorkspace(makeActor({ uid: 'u_rev', role: 'CHAIRMAN', status: 'REVOKED' })).ok,
    false
  );
  assert.equal(classifyOrgFirestoreError({ code: 'unavailable', message: 'offline' }).code, 'OFFLINE_UNAVAILABLE');
});
