import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOrgSnapshotToStoreState,
  canExecuteClientFinancialMutationInOrgMode,
  mapOrgDocsToStoreCollections,
  resolveOrgSyncEligibility,
} from '../src/context/AjaStoreContext';
import {
  isDuplicateCustomerInCrm,
  mapOrgDocsToCustomers,
} from '../src/context/CrmContext';
import {
  applyOrgBookingsAndPaymentsToState,
  canExecuteClientBookingApprovalOrFinancialMutation,
  isDuplicatePaymentRef,
} from '../src/context/BookingContext';
import {
  canExecuteHierarchyMemberMutation,
} from '../src/context/HierarchyContext';
import {
  applyOrgVenturesToOperationsState,
  canAccessInternalProcurementOrVendor,
} from '../src/context/OperationsContext';
import {
  applyOrgAuditLogsToGovernance,
  canAccessGovernancePortal,
} from '../src/context/GovernanceContext';
import { canApproveReadinessProductionGate } from '../src/context/ReadinessContext';
import { assertNoSecretsInDevOpsPayload } from '../src/context/DevOpsContext';
import {
  OrgActorContext,
  assertClientWritableCollection,
  buildAndValidateCreateHierarchyScope,
  buildOrgQueryPlan,
} from '../src/lib/orgFirestoreSync';
import { resolveRoleFromSnapshots } from '../src/lib/roleAuthorization';
import { isAllowedClientAuditAction } from '../src/lib/firestoreSync';
import {
  DEFAULT_CADRE_CONFIG,
  calculateDifferentialCommission,
  getDefaultPercentagesMap,
} from '../src/lib/commissionEngine';
import { SEED_VENTURES } from '../src/data/seedData';

function makeActor(
  uid: string,
  role: 'CHAIRMAN' | 'SENIOR_MANAGEMENT' | 'MANAGER' | 'AGENT' | 'CUSTOMER',
  opts: { orgUnitId?: string; teamId?: string; managerUid?: string; seniorManagementUid?: string } = {}
): OrgActorContext {
  const resolvedRole = resolveRoleFromSnapshots({
    emailVerified: true,
    hasAdminMarker: role === 'CHAIRMAN',
    roleDoc: {
      uid,
      email: `${uid}@ajarealventures.in`,
      role,
      workspaceId: 'ws_aja_org',
      ...opts,
      status: 'ACTIVE',
      assignedBy: 'FIREBASE_CONSOLE_BOOTSTRAP',
    },
    memberDoc: {
      uid,
      workspaceId: 'ws_aja_org',
      role,
      ...opts,
      status: 'ACTIVE',
      assignedBy: 'FIREBASE_CONSOLE_BOOTSTRAP',
    },
  });
  return { uid, emailVerified: true, resolvedRole };
}

test('Stage 4.1: Cross-context workflow — Auth -> AjaStore -> CRM -> Booking -> Payment -> Operations -> Governance -> Readiness', () => {
  const agent = makeActor('ag_1', 'AGENT', {
    teamId: 'team_1',
    managerUid: 'mgr_1',
    orgUnitId: 'org_ap',
    seniorManagementUid: 'sm_1',
  });
  const mgr = makeActor('mgr_1', 'MANAGER', {
    teamId: 'team_1',
    orgUnitId: 'org_ap',
    seniorManagementUid: 'sm_1',
  });
  const chair = makeActor('chair_1', 'CHAIRMAN');
  const cust = makeActor('cust_1', 'CUSTOMER');

  // 1. Auth -> AjaStore eligibility
  assert.equal(resolveOrgSyncEligibility(agent).mode, 'ORG_FIRESTORE');
  assert.equal(resolveOrgSyncEligibility(cust).mode, 'ORG_FIRESTORE');

  // 2. Lead creation -> CRM customer association (Agent scoped)
  const leadScope = buildAndValidateCreateHierarchyScope(agent, 'leads', {});
  assert.equal(leadScope.ok, true);
  assert.equal(leadScope.data?.assignedAgentUid, 'ag_1');
  assert.equal(leadScope.data?.teamId, 'team_1');

  const cloudCusts = mapOrgDocsToCustomers(
    [{ id: 'CUST-1', data: { customerId: 'CUST-1', fullName: 'Buyer A', mobile: '9848012345' } }],
    'ws_aja_org'
  );
  assert.equal(isDuplicateCustomerInCrm(cloudCusts, { mobile: '9848012345' }), true);

  // 3. Booking draft -> Customer & Agent association; client approvals locked
  assert.equal(buildAndValidateCreateHierarchyScope(agent, 'bookings', {}).ok, true);
  assert.equal(buildAndValidateCreateHierarchyScope(cust, 'bookings', {}).ok, false);
  assert.equal(canExecuteClientBookingApprovalOrFinancialMutation('ORG_FIRESTORE'), false);

  // 4. Payment claim -> Booking association; verification locked
  assert.equal(buildAndValidateCreateHierarchyScope(cust, 'payments', {}).ok, true);
  assert.equal(isDuplicatePaymentRef([], 'UTR-1'), false);
  assert.equal(canExecuteClientFinancialMutationInOrgMode('ORG_FIRESTORE'), false);

  // 5. Member hierarchy -> Manager team scope & anti-self-mutation
  assert.deepEqual(buildOrgQueryPlan(mgr, 'members').filters, [
    { field: 'teamId', op: '==', value: 'team_1' },
    { field: 'managerUid', op: '==', value: 'mgr_1' },
  ]);
  assert.equal(
    canExecuteHierarchyMemberMutation({
      mode: 'ORG_FIRESTORE',
      isVerifiedAdmin: false,
      actorUid: 'mgr_1',
      targetUid: 'ag_1',
    }),
    false
  );

  // 6. Venture visibility -> Operations & AjaStore + procurement isolation
  assert.equal(buildOrgQueryPlan(agent, 'ventures').allowed, true);
  assert.equal(canAccessInternalProcurementOrVendor('AGENT'), false);
  assert.equal(applyOrgVenturesToOperationsState([], [SEED_VENTURES[0]]).conflictIds.length, 0);

  // 7. Audit events -> Governance view + 8-action allowlist
  assert.equal(canAccessGovernancePortal('MANAGER'), true);
  assert.equal(canAccessGovernancePortal('AGENT'), false);
  assert.equal(isAllowedClientAuditAction('BOOKING_DRAFT_SUBMITTED'), true);
  assert.equal(isAllowedClientAuditAction('COMMISSION_APPROVED'), false);
  const govMerge = applyOrgAuditLogsToGovernance(
    [],
    [{ id: 'aud-1', timestamp: 't', actorName: 'Chair', actorRole: 'CHAIRMAN', action: 'WORKSPACE_SYNCED', entityRef: 'ws', details: 'ok' }]
  );
  assert.equal(govMerge.merged.length, 1);

  // 8. Security readiness -> Chairman-only securityAuditLogs + DevOps secret exclusion
  assert.equal(buildOrgQueryPlan(chair, 'securityAuditLogs').allowed, true);
  assert.equal(buildOrgQueryPlan(mgr, 'securityAuditLogs').allowed, false);
  assert.equal(canApproveReadinessProductionGate('CHAIRMAN'), true);
  assert.equal(canApproveReadinessProductionGate('MANAGER'), false);
  assert.equal(assertNoSecretsInDevOpsPayload({ mode: 'ORG_FIRESTORE' }), true);
});

test('Stage 4.2: Financial security & deterministic commission invariants preserved', () => {
  for (const col of [
    'commissions',
    'commissionLedger',
    'walletTransactions',
    'payouts',
    'settlements',
    'financialAuditLogs',
    'securityAuditLogs',
  ] as const) {
    assert.equal(assertClientWritableCollection(col).code, 'BACKEND_ONLY_MUTATION');
  }

  assert.equal(DEFAULT_CADRE_CONFIG.CC.cumulativePercent, 0);
  const calc = calculateDifferentialCommission(
    [
      { memberId: 'A1', name: 'Agent', rank: 'MM' },
      { memberId: 'C1', name: 'Chair', rank: 'CC' },
    ],
    2000,
    183,
    1,
    getDefaultPercentagesMap()
  );
  assert.equal(calc.items.find((i) => i.rank === 'CC')?.amount, 0);
  assert.equal(calc.allocatedAmount + calc.retainedByCompanyAmount, calc.eligiblePool);

  const cloud = mapOrgDocsToStoreCollections({ ventures: [], leads: [], bookings: [], payments: [], commissions: [], auditLogs: [] });
  assert.equal(cloud.ventures.length, 0);
  const bkgMerge = applyOrgBookingsAndPaymentsToState({
    localBookingIds: ['B-LOCAL'],
    localPaymentIds: [],
    cloudBookingIds: ['B-CLOUD'],
    cloudPaymentIds: [],
  });
  assert.equal(bkgMerge.localOnlyBookingCount, 1);
});
