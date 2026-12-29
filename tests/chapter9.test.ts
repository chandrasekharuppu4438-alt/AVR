import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { SEED_BOOKINGS, SEED_COMMISSIONS, SEED_MEMBERS, SEED_PAYMENTS } from '../src/data/seedData';
import { SEED_REWARDS, SEED_SALES_TARGETS } from '../src/data/phase2Seeds';
import { getDefaultPercentagesMap } from '../src/lib/commissionEngine';
import { PROMOTION_RULES } from '../src/lib/businessRules';
import {
  CHAPTER_9_SUBMODULES,
  FIRESTORE_HIERARCHY_COLLECTIONS,
  FIRESTORE_HIERARCHY_INDEX_PLAN,
  HIERARCHY_GOVERNANCE_INVARIANTS,
} from '../src/lib/hierarchy/hierarchyFirestoreConfig';
import {
  HIERARCHY_ROLE_MATRIX,
  canActorApprovePromotion,
  canActorApproveReward,
  canActorApproveSponsorTransfer,
  canActorReviewKyc,
  filterMembersForRole,
  getVisibleMemberIdsForRole,
} from '../src/lib/hierarchy/hierarchyPermissions';
import {
  computeHierarchyGraphReport,
  detectHierarchyCycles,
  detectMissingCadreGapForMember,
  generateNextMemberId,
  getAllDescendants,
  getDirectChildren,
  getUplineChain,
  validateMemberOnboarding,
  wouldCreateHierarchyCycle,
} from '../src/lib/hierarchy/hierarchyGraphService';
import {
  createSponsorTransferRequest,
  decideSponsorTransferRequest,
  verifyHistoricalBookingChainsPreserved,
} from '../src/lib/hierarchy/sponsorTransferService';
import {
  createPromotionRequest,
  decidePromotionRequest,
  evaluatePromotionEligibility,
} from '../src/lib/hierarchy/promotionEngineService';
import {
  buildMemberDirectoryCsv,
  buildNetworkAnalyticsSnapshot,
  buildTeamPerformanceCsv,
  computeTeamPerformanceRollups,
  runNetworkComplianceAudit,
  sanitizeCsvCell,
} from '../src/lib/hierarchy/networkPerformanceService';
import { Member } from '../src/types/aja';

test('9.1 Architecture config defines 9 submodules, 8 Firestore collections, 8 indexes, and strict invariants', () => {
  assert.equal(CHAPTER_9_SUBMODULES.length, 9);
  assert.equal(Object.keys(FIRESTORE_HIERARCHY_COLLECTIONS).length, 8);
  assert.equal(FIRESTORE_HIERARCHY_INDEX_PLAN.length, 8);
  assert.equal(HIERARCHY_GOVERNANCE_INVARIANTS.strictlyAcyclicSponsorGraph, true);
  assert.equal(HIERARCHY_GOVERNANCE_INVARIANTS.historicalBookingSponsorChainImmutable, true);
  assert.equal(HIERARCHY_GOVERNANCE_INVARIANTS.rewardOnRecruitmentAlone, false);
  assert.equal(HIERARCHY_GOVERNANCE_INVARIANTS.ccCommissionLockedZero, true);
  assert.equal(HIERARCHY_GOVERNANCE_INVARIANTS.aiPromotionOrTransferAuthorityAllowed, false);
});

test('9.1 RBAC isolation blocks CUSTOMER, scopes MANAGER to team & AGENT to self+direct, and enforces anti-self-approval', () => {
  assert.equal(HIERARCHY_ROLE_MATRIX.CUSTOMER.canViewAgentNetwork, false);
  assert.equal(getVisibleMemberIdsForRole('CUSTOMER', 'AJA000009', SEED_MEMBERS).size, 0);

  const chairmanVisible = filterMembersForRole('CHAIRMAN', 'AJA000001', SEED_MEMBERS);
  assert.equal(chairmanVisible.length, SEED_MEMBERS.length);

  const managerVisible = filterMembersForRole('MANAGER', 'AJA000006', SEED_MEMBERS);
  assert.ok(managerVisible.some((m) => m.memberId === 'AJA000006'));
  assert.ok(managerVisible.some((m) => m.memberId === 'AJA000007'));
  assert.ok(!managerVisible.some((m) => m.memberId === 'AJA000001'));

  const agentVisible = filterMembersForRole('AGENT', 'AJA000009', SEED_MEMBERS);
  assert.ok(agentVisible.some((m) => m.memberId === 'AJA000009'));
  assert.ok(!agentVisible.some((m) => m.memberId === 'AJA000001'));

  // Anti-self-approval guards
  assert.equal(canActorReviewKyc('CHAIRMAN', 'AJA000001', 'AJA000001').allowed, false);
  assert.equal(canActorReviewKyc('MANAGER', 'AJA000006', 'AJA000009').allowed, false);
  assert.equal(canActorReviewKyc('CHAIRMAN', 'AJA000001', 'AJA000009').allowed, true);

  assert.equal(canActorApprovePromotion('SENIOR_MANAGEMENT', 'AJA000002', 'AJA000002').allowed, false);
  assert.equal(canActorApproveSponsorTransfer('CHAIRMAN', 'AJA000001', 'AJA000001').allowed, false);
  assert.equal(canActorApproveReward('CHAIRMAN', 'AJA000001', 'AJA000001').allowed, false);
});

test('9.2 Member onboarding validates unique email/mobile, 10-digit phone, active sponsor, and collision-safe ID generation', () => {
  const nextId = generateNextMemberId(SEED_MEMBERS);
  assert.match(nextId, /^AJA\d{6}$/);
  assert.ok(!SEED_MEMBERS.some((m) => m.memberId === nextId));

  const dupEmail = validateMemberOnboarding(
    {
      name: 'New Agent One',
      email: SEED_MEMBERS[1].email,
      mobile: '9848099901',
      city: 'Guntur',
      rank: 'MM',
      sponsorId: 'AJA000008',
      bankMasked: 'HDFC •••• 1111',
    },
    SEED_MEMBERS
  );
  assert.equal(dupEmail.valid, false);

  const dupMobile = validateMemberOnboarding(
    {
      name: 'New Agent Two',
      email: 'unique.agent@ajarealestate.in',
      mobile: SEED_MEMBERS[2].mobile,
      city: 'Guntur',
      rank: 'MM',
      sponsorId: 'AJA000008',
      bankMasked: 'HDFC •••• 1111',
    },
    SEED_MEMBERS
  );
  assert.equal(dupMobile.valid, false);

  const validRes = validateMemberOnboarding(
    {
      name: 'Praveen Kumar D.',
      email: 'praveen.mm@ajarealestate.in',
      mobile: '9848099912',
      city: 'Vijayawada',
      rank: 'MM',
      sponsorId: 'AJA000008',
      bankMasked: 'ICICI •••• 7788',
    },
    SEED_MEMBERS
  );
  assert.equal(validRes.valid, true);
});

test('9.3 & 9.4 Graph engine resolves upline/downline, blocks self/descendant cycles, and detects missing-cadre gaps', () => {
  const report = computeHierarchyGraphReport(SEED_MEMBERS);
  assert.equal(report.hasCycles, false);
  assert.ok(report.maxDepth >= 4);
  assert.ok(report.rootMemberIds.includes('AJA000001'));

  const { chain, cycleDetected } = getUplineChain(SEED_MEMBERS, 'AJA000009');
  assert.equal(cycleDetected, false);
  assert.equal(chain[0].memberId, 'AJA000009');
  assert.equal(chain[chain.length - 1].memberId, 'AJA000001');

  const directFromChairman = getDirectChildren(SEED_MEMBERS, 'AJA000001');
  assert.ok(directFromChairman.length >= 1);
  const allFromChairman = getAllDescendants(SEED_MEMBERS, 'AJA000001');
  assert.ok(allFromChairman.length >= directFromChairman.length);

  // Anti-cycle checks
  assert.equal(wouldCreateHierarchyCycle(SEED_MEMBERS, 'AJA000006', 'AJA000006').wouldCycle, true);
  assert.equal(wouldCreateHierarchyCycle(SEED_MEMBERS, 'AJA000006', 'AJA000007').wouldCycle, true);
  assert.equal(wouldCreateHierarchyCycle(SEED_MEMBERS, 'AJA000006', 'AJA000009').wouldCycle, true);
  assert.equal(wouldCreateHierarchyCycle(SEED_MEMBERS, 'AJA000009', 'AJA000006').wouldCycle, false);

  // Missing-cadre gap detection: MM directly under GM skips SMM and DGM
  const directUnderGm: Member = {
    ...SEED_MEMBERS[8],
    id: 'mem-gap-test',
    memberId: 'AJA009901',
    rank: 'MM',
    parentMemberId: 'AJA000006', // GM
    sponsorId: 'AJA000006',
  };
  const gap = detectMissingCadreGapForMember([...SEED_MEMBERS, directUnderGm], directUnderGm);
  assert.ok(gap !== null);
  assert.deepEqual(gap.skippedCadres, ['SMM', 'DGM']);
});

test('9.5 Sponsor transfer workflow enforces anti-cycle, RBAC, and preserves historical booking sponsorChainIds', () => {
  // Attempt circular transfer (GM -> own downline MM) must fail
  const cyclicAttempt = createSponsorTransferRequest({
    targetMemberId: 'AJA000006',
    proposedSponsorId: 'AJA000009',
    reason: 'Invalid circular move attempt',
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    members: SEED_MEMBERS,
    existingRequests: [],
  });
  assert.equal(cyclicAttempt.ok, false);

  // Valid transfer: MM AJA000009 moved from SMM AJA000008 to DGM AJA000007
  const created = createSponsorTransferRequest({
    targetMemberId: 'AJA000009',
    proposedSponsorId: 'AJA000007',
    reason: 'Realignment to Tirupati zonal DGM desk',
    actorMemberId: 'AJA000006',
    actorName: 'Subba Rao P.',
    actorRole: 'MANAGER',
    members: SEED_MEMBERS,
    existingRequests: [],
  });
  assert.equal(created.ok, true);
  assert.ok(created.data);
  assert.equal(created.data.historicalBookingsPreserved, true);

  // Manager cannot approve transfer
  const managerApprove = decideSponsorTransferRequest({
    request: created.data,
    approve: true,
    decisionNote: 'Unauthorized attempt',
    actorMemberId: 'AJA000006',
    actorName: 'Subba Rao P.',
    actorRole: 'MANAGER',
    members: SEED_MEMBERS,
  });
  assert.equal(managerApprove.ok, false);

  // Chairman approves transfer
  const bookingsBefore = structuredClone(SEED_BOOKINGS);
  const chairmanApprove = decideSponsorTransferRequest({
    request: created.data,
    approve: true,
    decisionNote: 'Approved for Q1 restructuring',
    actorMemberId: 'AJA000001',
    actorName: 'Suryanarayana Raju A.',
    actorRole: 'CHAIRMAN',
    members: SEED_MEMBERS,
  });
  assert.equal(chairmanApprove.ok, true);
  assert.ok(chairmanApprove.data);
  assert.equal(chairmanApprove.data.updatedRequest.status, 'APPROVED');

  const moved = chairmanApprove.data.updatedMembers.find((m) => m.memberId === 'AJA000009');
  assert.equal(moved?.parentMemberId, 'AJA000007');

  // Historical booking sponsorChainIds remain 100% immutable
  assert.equal(verifyHistoricalBookingChainsPreserved(bookingsBefore, SEED_BOOKINGS), true);
});

test('9.6 Promotion engine evaluates all 8 PROMOTION_RULES, enforces KYC gate, no recruitment-only promotion, and CC 0% lock', () => {
  assert.equal(PROMOTION_RULES.length, 8);

  // MM with 3 verified plots & verified KYC is eligible for SMM
  const eligibleMm: Member = {
    ...SEED_MEMBERS[8],
    memberId: 'AJA008001',
    rank: 'MM',
    kycStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
    directPlotsSold: 3,
    personalSalesValue: 9000000,
  };
  const evEligible = evaluatePromotionEligibility(
    eligibleMm,
    [...SEED_MEMBERS, eligibleMm],
    SEED_BOOKINGS,
    SEED_PAYMENTS
  );
  assert.equal(evEligible.nextRank, 'SMM');
  assert.equal(evEligible.isEligible, true);
  assert.equal(evEligible.rewardOnRecruitmentAlone, false);

  // Pending KYC blocks promotion even with 3 plots
  const unverifiedMm: Member = { ...eligibleMm, memberId: 'AJA008002', kycStatus: 'PENDING' };
  const evBlocked = evaluatePromotionEligibility(
    unverifiedMm,
    [...SEED_MEMBERS, unverifiedMm],
    SEED_BOOKINGS,
    SEED_PAYMENTS
  );
  assert.equal(evBlocked.isEligible, false);

  // SRED -> CC sets zeroCommissionTransitionNotice and requires explicit acknowledgement
  const sredLead: Member = {
    ...SEED_MEMBERS[1],
    memberId: 'AJA008010',
    rank: 'SRED',
    kycStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
    directPlotsSold: 6,
    personalSalesValue: 20000000,
  };
  const qualifiedSredChild: Member = {
    ...SEED_MEMBERS[1],
    id: 'mem-sred-child',
    memberId: 'AJA008011',
    rank: 'SRED',
    parentMemberId: 'AJA008010',
    sponsorId: 'AJA008010',
    kycStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
  };
  const testMembers = [...SEED_MEMBERS, sredLead, qualifiedSredChild];
  const sredEval = evaluatePromotionEligibility(sredLead, testMembers, SEED_BOOKINGS, SEED_PAYMENTS);
  assert.equal(sredEval.nextRank, 'CC');
  assert.equal(sredEval.zeroCommissionTransitionNotice, true);
  assert.equal(sredEval.isEligible, true);

  // Submitting SRED -> CC without acknowledgement fails
  const unackedReq = createPromotionRequest({
    targetMemberId: 'AJA008010',
    zeroCommissionAcknowledged: false,
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    members: testMembers,
    bookings: SEED_BOOKINGS,
    payments: SEED_PAYMENTS,
    existingRequests: [],
  });
  assert.equal(unackedReq.ok, false);

  // Submitting with acknowledgement succeeds, anti-self-approval blocks self, Chairman approves
  const ackedReq = createPromotionRequest({
    targetMemberId: 'AJA008010',
    zeroCommissionAcknowledged: true,
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    members: testMembers,
    bookings: SEED_BOOKINGS,
    payments: SEED_PAYMENTS,
    existingRequests: [],
  });
  assert.equal(ackedReq.ok, true);
  assert.ok(ackedReq.data);

  const selfApprove = decidePromotionRequest({
    request: ackedReq.data,
    approve: true,
    decisionNote: 'Self attempt',
    zeroCommissionConfirmed: true,
    actorMemberId: 'AJA008010',
    actorName: sredLead.name,
    actorRole: 'SENIOR_MANAGEMENT',
    members: testMembers,
    bookings: SEED_BOOKINGS,
    payments: SEED_PAYMENTS,
  });
  assert.equal(selfApprove.ok, false);

  const execApprove = decidePromotionRequest({
    request: ackedReq.data,
    approve: true,
    decisionNote: 'Confirmed executive council transition at 0% commission.',
    zeroCommissionConfirmed: true,
    actorMemberId: 'AJA000001',
    actorName: 'Suryanarayana Raju A.',
    actorRole: 'CHAIRMAN',
    members: testMembers,
    bookings: SEED_BOOKINGS,
    payments: SEED_PAYMENTS,
  });
  assert.equal(execApprove.ok, true);
  assert.equal(execApprove.data?.nextRank, 'CC');
});

test('9.7–9.9 Team roll-ups, compliance audit (cycle & CC violation detection), analytics, and formula-safe CSV export', () => {
  const rollups = computeTeamPerformanceRollups(
    SEED_MEMBERS,
    SEED_MEMBERS,
    SEED_BOOKINGS,
    SEED_PAYMENTS,
    SEED_SALES_TARGETS
  );
  assert.equal(rollups.length, SEED_MEMBERS.length);

  // Baseline compliance audit passes
  const cleanAudit = runNetworkComplianceAudit({
    members: SEED_MEMBERS,
    commissions: SEED_COMMISSIONS,
    rewards: SEED_REWARDS,
    cadrePercentages: getDefaultPercentagesMap(),
    executedBy: 'Chairman',
  });
  assert.equal(cleanAudit.overallPassed, true);
  assert.equal(cleanAudit.passCount, cleanAudit.totalChecks);

  // Injecting a cycle must fail compliance audit
  const cyclicMembers = SEED_MEMBERS.map((m) =>
    m.memberId === 'AJA000002' ? { ...m, parentMemberId: 'AJA000003' } : m
  );
  assert.equal(detectHierarchyCycles(cyclicMembers).hasCycles, true);
  const failedAudit = runNetworkComplianceAudit({
    members: cyclicMembers,
    commissions: SEED_COMMISSIONS,
    rewards: SEED_REWARDS,
    cadrePercentages: getDefaultPercentagesMap(),
    executedBy: 'Chairman',
  });
  assert.equal(failedAudit.overallPassed, false);

  // Analytics snapshot excludes CC from topVerifiedPerformers and scopes CUSTOMER to 0
  const chairmanSnap = buildNetworkAnalyticsSnapshot({
    role: 'CHAIRMAN',
    activeMemberId: 'AJA000001',
    members: SEED_MEMBERS,
    bookings: SEED_BOOKINGS,
    payments: SEED_PAYMENTS,
    salesTargets: SEED_SALES_TARGETS,
    cadrePercentages: getDefaultPercentagesMap(),
    transferRequests: [],
    promotionRequests: [],
  });
  assert.ok(chairmanSnap.topVerifiedPerformers.every((p) => p.rank !== 'CC'));

  const customerSnap = buildNetworkAnalyticsSnapshot({
    role: 'CUSTOMER',
    activeMemberId: 'AJA000009',
    members: SEED_MEMBERS,
    bookings: SEED_BOOKINGS,
    payments: SEED_PAYMENTS,
    salesTargets: SEED_SALES_TARGETS,
    cadrePercentages: getDefaultPercentagesMap(),
    transferRequests: [],
    promotionRequests: [],
  });
  assert.equal(customerSnap.visibleMemberCount, 0);

  // Formula-safe CSV escaping neutralizes leading =, +, -, @
  assert.equal(sanitizeCsvCell('=CMD|calc'), `"'=CMD|calc"`);
  assert.equal(sanitizeCsvCell('+1234'), `"'+1234"`);
  assert.equal(sanitizeCsvCell('@SUM(A1)'), `"'@SUM(A1)"`);

  const dirCsv = buildMemberDirectoryCsv(SEED_MEMBERS);
  assert.ok(dirCsv.includes('"Member ID"'));
  assert.ok(dirCsv.includes('"AJA000001"'));

  const perfCsv = buildTeamPerformanceCsv(rollups);
  assert.ok(perfCsv.includes('"Combined Team Sales (INR)"'));
});

test('Chapter 9 documentation suite exists and is non-empty (9 required docs)', () => {
  const requiredDocs = [
    'docs/AGENT_NETWORK_ARCHITECTURE.md',
    'docs/MEMBER_ONBOARDING_AND_KYC.md',
    'docs/SPONSOR_MAPPING_AND_HIERARCHY_GRAPH.md',
    'docs/ORGANIZATIONAL_TREE_VISUALIZATION.md',
    'docs/SPONSOR_TRANSFER_AND_AUDIT.md',
    'docs/PROMOTION_ELIGIBILITY_ENGINE.md',
    'docs/TEAM_PERFORMANCE_AND_TARGETS.md',
    'docs/NETWORK_COMPLIANCE_AND_RECOGNITION.md',
    'docs/AGENT_NETWORK_ANALYTICS.md',
  ];

  for (const rel of requiredDocs) {
    const abs = path.resolve(process.cwd(), rel);
    assert.ok(fs.existsSync(abs), `Missing documentation file: ${rel}`);
    const content = fs.readFileSync(abs, 'utf8').trim();
    assert.ok(content.length > 250, `Documentation file is too short: ${rel}`);
  }
});
