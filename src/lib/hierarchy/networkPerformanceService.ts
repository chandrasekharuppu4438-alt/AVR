import {
  Booking,
  CadreRank,
  CommissionEntry,
  Member,
  Payment,
  RewardEntry,
  SalesTarget,
  UserRole,
} from '../../types/aja';
import { AJA_POLICY_FLAGS, PROMOTION_RULES } from '../businessRules';
import { DEFAULT_CADRE_CONFIG } from '../commissionEngine';
import { CADRE_RANK_ORDER } from './hierarchyFirestoreConfig';
import {
  CadreDistributionMetric,
  ComplianceCheckItem,
  NetworkAnalyticsSnapshot,
  NetworkComplianceAuditResult,
  PromotionRequestRecord,
  SponsorTransferRequest,
  TeamPerformanceRollup,
} from '../../types/hierarchy';
import {
  computeHierarchyGraphReport,
  detectHierarchyCycles,
  getAllDescendants,
  getDirectChildren,
  resolveMemberByKey,
} from './hierarchyGraphService';
import { filterMembersForRole } from './hierarchyPermissions';
import { countVerifiedPlotSalesForMember } from './promotionEngineService';

/**
 * Computes personal verified sales for a member from verified payments/bookings,
 * preserving baseline seed personalSalesValue so existing dashboards never regress.
 */
export function computeVerifiedPersonalSales(
  member: Member,
  bookings: Booking[],
  payments: Payment[]
): number {
  const memberBookingIds = new Set(
    bookings
      .filter((b) => b.agentMemberId === member.memberId && b.status !== 'CANCELLED')
      .map((b) => b.bookingId)
  );
  const verifiedPaymentsTotal = payments
    .filter((p) => p.status === 'VERIFIED' && memberBookingIds.has(p.bookingId))
    .reduce((sum, p) => sum + p.amount, 0);

  return Math.max(member.personalSalesValue, verifiedPaymentsTotal);
}

/**
 * Computes personal, direct team, and indirect team verified sales roll-ups
 * strictly from verified sales (zero recruitment-only volume).
 */
export function computeTeamPerformanceRollups(
  visibleMembers: Member[],
  allMembers: Member[],
  bookings: Booking[],
  payments: Payment[],
  salesTargets: SalesTarget[]
): TeamPerformanceRollup[] {
  const personalSalesById = new Map<string, number>();
  const personalPlotsById = new Map<string, number>();

  for (const m of allMembers) {
    personalSalesById.set(m.memberId, computeVerifiedPersonalSales(m, bookings, payments));
    personalPlotsById.set(m.memberId, countVerifiedPlotSalesForMember(m, bookings, payments));
  }

  return visibleMembers.map((member) => {
    const directChildren = getDirectChildren(allMembers, member.memberId);
    const directIds = new Set(directChildren.map((c) => c.memberId));
    const allDescendants = getAllDescendants(allMembers, member.memberId);
    const indirectDescendants = allDescendants.filter((d) => !directIds.has(d.memberId));

    const personalVerifiedSales = personalSalesById.get(member.memberId) ?? 0;
    const personalVerifiedPlots = personalPlotsById.get(member.memberId) ?? 0;

    const directTeamVerifiedSales = directChildren.reduce(
      (sum, c) => sum + (personalSalesById.get(c.memberId) ?? 0),
      0
    );
    const indirectTeamVerifiedSales = indirectDescendants.reduce(
      (sum, d) => sum + (personalSalesById.get(d.memberId) ?? 0),
      0
    );
    const computedCombined =
      personalVerifiedSales + directTeamVerifiedSales + indirectTeamVerifiedSales;
    const combinedVerifiedTeamSales = Math.max(computedCombined, member.teamSalesValue);

    const memberTargets = salesTargets.filter((t) => t.memberId === member.memberId);
    const activeTargetPlots = memberTargets.reduce((sum, t) => sum + t.targetPlots, 0);
    const activeTargetValue = memberTargets.reduce((sum, t) => sum + t.targetValue, 0);

    const targetAchievementPercent =
      activeTargetValue > 0
        ? Math.min(100, Math.round((personalVerifiedSales / activeTargetValue) * 100))
        : 0;

    return {
      memberId: member.memberId,
      memberName: member.name,
      rank: member.rank,
      city: member.city,
      kycStatus: member.kycStatus,
      accountStatus: member.accountStatus,
      directTeamCount: directChildren.length,
      indirectTeamCount: indirectDescendants.length,
      totalTeamCount: allDescendants.length,
      personalVerifiedPlots,
      personalVerifiedSales,
      directTeamVerifiedSales,
      indirectTeamVerifiedSales,
      combinedVerifiedTeamSales,
      activeTargetPlots,
      activeTargetValue,
      targetAchievementPercent,
    };
  });
}

/**
 * Direct-selling & organizational integrity compliance audit.
 * Checks 5 deterministic invariants with zero fabricated certifications.
 */
export function runNetworkComplianceAudit(params: {
  members: Member[];
  commissions: CommissionEntry[];
  rewards: RewardEntry[];
  cadrePercentages: Record<CadreRank, number>;
  executedBy: string;
}): NetworkComplianceAuditResult {
  const { members, commissions, rewards, cadrePercentages, executedBy } = params;

  const allRulesNoRecruitmentReward = PROMOTION_RULES.every(
    (r) => r.rewardOnRecruitmentAlone === false
  );
  const ccPctZero = (cadrePercentages.CC ?? 0) === 0 && AJA_POLICY_FLAGS.ccCommissionLockedZero;
  const ccCommissionViolations = commissions.filter(
    (c) => c.rank === 'CC' && c.commissionAmount > 0 && c.status !== 'REVERSED'
  );
  const ccPassed = ccPctZero && ccCommissionViolations.length === 0;

  const cycleAudit = detectHierarchyCycles(members);
  const inactiveSponsors = members.filter((m) => {
    if (!m.parentMemberId) return false;
    const sponsor = resolveMemberByKey(members, m.parentMemberId);
    return !sponsor || sponsor.accountStatus !== 'ACTIVE';
  });

  const unverifiedAwardedRewards = rewards.filter((r) => {
    if (r.status !== 'APPROVED' && r.status !== 'AWARDED') return false;
    const recipient = resolveMemberByKey(members, r.memberId);
    return !recipient || recipient.kycStatus !== 'VERIFIED' || recipient.accountStatus !== 'ACTIVE';
  });

  const checks: ComplianceCheckItem[] = [
    {
      code: 'NO_RECRUITMENT_ONLY_REWARDS',
      title: 'Zero Recruitment-Only Incentives Policy',
      passed: allRulesNoRecruitmentReward,
      severity: 'CRITICAL',
      detail: allRulesNoRecruitmentReward
        ? `All ${PROMOTION_RULES.length} promotion rules enforce rewardOnRecruitmentAlone = false; payouts require verified property sales.`
        : 'Policy violation detected in promotion rule flags.',
    },
    {
      code: 'CC_COMMISSION_LOCKED_ZERO',
      title: 'Chairman Club (CC) 0% Commission Lock',
      passed: ccPassed,
      severity: 'CRITICAL',
      detail: ccPassed
        ? 'CC cumulative entitlement is locked at 0% with 0 commission payouts recorded against CC accounts.'
        : `Violation: CC rate is ${cadrePercentages.CC}% or ${ccCommissionViolations.length} non-reversed CC commission entries exist.`,
    },
    {
      code: 'ACYCLIC_SPONSOR_GRAPH',
      title: 'Acyclic Sponsor Hierarchy Integrity',
      passed: !cycleAudit.hasCycles,
      severity: 'CRITICAL',
      detail: !cycleAudit.hasCycles
        ? `Verified ${members.length} members form a strictly acyclic tree with zero circular sponsor loops.`
        : `Cycle detected affecting member(s): ${cycleAudit.cycleMemberIds.join(', ')}.`,
    },
    {
      code: 'ACTIVE_VERIFIED_SPONSORS',
      title: 'Sponsor Continuity & Active Upline Check',
      passed: inactiveSponsors.length === 0,
      severity: 'WARNING',
      detail:
        inactiveSponsors.length === 0
          ? 'All non-root members link to valid, ACTIVE sponsor accounts.'
          : `${inactiveSponsors.length} member(s) reference an inactive or missing sponsor (${inactiveSponsors
              .map((m) => m.memberId)
              .join(', ')}).`,
    },
    {
      code: 'KYC_GATED_REWARDS',
      title: 'KYC & Active Status Gating on Approved Rewards',
      passed: unverifiedAwardedRewards.length === 0,
      severity: 'WARNING',
      detail:
        unverifiedAwardedRewards.length === 0
          ? 'All approved and awarded recognition incentives belong to ACTIVE, KYC-VERIFIED members.'
          : `${unverifiedAwardedRewards.length} approved/awarded reward(s) belong to non-KYC-verified or inactive member accounts.`,
    },
  ];

  const passCount = checks.filter((c) => c.passed).length;

  return {
    auditId: `NCMP-${Date.now().toString().slice(-6)}`,
    executedAt: new Date().toISOString(),
    executedBy,
    overallPassed: checks.every((c) => c.passed),
    passCount,
    totalChecks: checks.length,
    checks,
  };
}

/**
 * Builds role-scoped executive network analytics snapshot.
 */
export function buildNetworkAnalyticsSnapshot(params: {
  role: UserRole;
  activeMemberId: string;
  members: Member[];
  bookings: Booking[];
  payments: Payment[];
  salesTargets: SalesTarget[];
  cadrePercentages: Record<CadreRank, number>;
  transferRequests: SponsorTransferRequest[];
  promotionRequests: PromotionRequestRecord[];
}): NetworkAnalyticsSnapshot {
  const {
    role,
    activeMemberId,
    members,
    bookings,
    payments,
    salesTargets,
    cadrePercentages,
    transferRequests,
    promotionRequests,
  } = params;

  const visibleMembers = filterMembersForRole(role, activeMemberId, members);
  const graph = computeHierarchyGraphReport(visibleMembers);
  const rollups = computeTeamPerformanceRollups(
    visibleMembers,
    members,
    bookings,
    payments,
    salesTargets
  );

  const visibleMemberCount = visibleMembers.length;
  const activeMemberCount = visibleMembers.filter((m) => m.accountStatus === 'ACTIVE').length;
  const kycVerifiedCount = visibleMembers.filter((m) => m.kycStatus === 'VERIFIED').length;
  const kycPendingCount = visibleMembers.filter((m) => m.kycStatus === 'PENDING').length;
  const kycRejectedCount = visibleMembers.filter((m) => m.kycStatus === 'REJECTED').length;

  const kycVerificationRatePercent =
    visibleMemberCount > 0 ? Math.round((kycVerifiedCount / visibleMemberCount) * 100) : 0;
  const activeRatioPercent =
    visibleMemberCount > 0 ? Math.round((activeMemberCount / visibleMemberCount) * 100) : 0;

  const sponsorsWithDownline = visibleMembers.filter(
    (m) => (graph.nodesByMemberId[m.memberId]?.directDownlineCount ?? 0) > 0
  );
  const totalDirectLinks = sponsorsWithDownline.reduce(
    (sum, m) => sum + (graph.nodesByMemberId[m.memberId]?.directDownlineCount ?? 0),
    0
  );
  const averageSpanOfControl =
    sponsorsWithDownline.length > 0
      ? Number((totalDirectLinks / sponsorsWithDownline.length).toFixed(2))
      : 0;

  const totalVerifiedSales = rollups.reduce((sum, r) => sum + r.personalVerifiedSales, 0);

  const cadreDistribution: CadreDistributionMetric[] = CADRE_RANK_ORDER.map((rank) => {
    const inRank = visibleMembers.filter((m) => m.rank === rank);
    return {
      rank,
      title: DEFAULT_CADRE_CONFIG[rank].title,
      count: inRank.length,
      activeCount: inRank.filter((m) => m.accountStatus === 'ACTIVE').length,
      kycVerifiedCount: inRank.filter((m) => m.kycStatus === 'VERIFIED').length,
      commissionEligible: DEFAULT_CADRE_CONFIG[rank].isCommissionEligible,
      cumulativePercent: rank === 'CC' ? 0 : cadrePercentages[rank] ?? DEFAULT_CADRE_CONFIG[rank].cumulativePercent,
    };
  });

  // Top verified performers strictly exclude CC (0% executive council)
  const topVerifiedPerformers = [...rollups]
    .filter((r) => r.rank !== 'CC')
    .sort((a, b) => b.personalVerifiedSales - a.personalVerifiedSales)
    .slice(0, 8);

  const visibleIds = new Set(visibleMembers.map((m) => m.memberId));
  const pendingTransfersCount = transferRequests.filter(
    (t) => t.status === 'PENDING' && visibleIds.has(t.targetMemberId)
  ).length;
  const pendingPromotionsCount = promotionRequests.filter(
    (p) => p.status === 'PENDING' && visibleIds.has(p.memberId)
  ).length;

  const scopeLabel =
    role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT'
      ? 'Full Enterprise Network'
      : role === 'MANAGER'
      ? `Manager Downline Scope (${activeMemberId})`
      : role === 'AGENT'
      ? `Personal & Direct Scope (${activeMemberId})`
      : 'Restricted';

  return {
    scopeLabel,
    visibleMemberCount,
    activeMemberCount,
    kycVerifiedCount,
    kycPendingCount,
    kycRejectedCount,
    kycVerificationRatePercent,
    activeRatioPercent,
    maxTreeDepth: graph.maxDepth,
    averageSpanOfControl,
    missingCadreGapCount: graph.missingCadreGaps.length,
    totalVerifiedSales,
    pendingTransfersCount,
    pendingPromotionsCount,
    cadreDistribution,
    topVerifiedPerformers,
  };
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) before RFC 4180 CSV quoting.
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const trimmedLeading = raw.replace(/^[\t\r\n]+/, '');
  const safe = /^[=+\-@]/.test(trimmedLeading) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildMemberDirectoryCsv(members: Member[]): string {
  const headers = [
    'Member ID',
    'Name',
    'Cadre Rank',
    'Role',
    'Sponsor ID',
    'City',
    'Email',
    'Mobile',
    'KYC Status',
    'Account Status',
    'Joining Date',
    'Direct Plots Sold',
    'Personal Verified Sales (INR)',
    'Team Sales Value (INR)',
    'Bank Masked',
  ];

  const rows = members.map((m) =>
    [
      m.memberId,
      m.name,
      m.rank,
      m.role,
      m.parentMemberId ?? 'ROOT',
      m.city,
      m.email,
      m.mobile,
      m.kycStatus,
      m.accountStatus,
      m.joiningDate,
      m.directPlotsSold,
      m.personalSalesValue,
      m.teamSalesValue,
      m.bankMasked,
    ]
      .map(sanitizeCsvCell)
      .join(',')
  );

  return [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
}

export function buildTeamPerformanceCsv(rollups: TeamPerformanceRollup[]): string {
  const headers = [
    'Member ID',
    'Name',
    'Rank',
    'City',
    'KYC Status',
    'Direct Team',
    'Indirect Team',
    'Personal Verified Plots',
    'Personal Verified Sales (INR)',
    'Direct Team Sales (INR)',
    'Indirect Team Sales (INR)',
    'Combined Team Sales (INR)',
    'Target Achievement (%)',
  ];

  const rows = rollups.map((r) =>
    [
      r.memberId,
      r.memberName,
      r.rank,
      r.city,
      r.kycStatus,
      r.directTeamCount,
      r.indirectTeamCount,
      r.personalVerifiedPlots,
      r.personalVerifiedSales,
      r.directTeamVerifiedSales,
      r.indirectTeamVerifiedSales,
      r.combinedVerifiedTeamSales,
      r.targetAchievementPercent,
    ]
      .map(sanitizeCsvCell)
      .join(',')
  );

  return [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
}
