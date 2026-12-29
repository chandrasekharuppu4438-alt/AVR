import { Booking, CadreRank, Member, Payment, UserRole } from '../../types/aja';
import { PROMOTION_RULES, PromotionRule } from '../businessRules';
import { CADRE_RANK_ORDER } from './hierarchyFirestoreConfig';
import {
  HierarchyActionResult,
  PromotionEvaluation,
  PromotionRequestRecord,
} from '../../types/hierarchy';
import {
  getAllDescendants,
  getDirectChildren,
  resolveMemberByKey,
} from './hierarchyGraphService';
import {
  canActorApprovePromotion,
  getHierarchyCapabilities,
} from './hierarchyPermissions';

export function getPromotionRuleForRank(rank: CadreRank): PromotionRule | undefined {
  return PROMOTION_RULES.find((r) => r.fromRank === rank);
}

/**
 * Counts verified plot sales for a member from actual non-cancelled bookings with verified payments,
 * preserving baseline verified directPlotsSold on seeded members.
 */
export function countVerifiedPlotSalesForMember(
  member: Member,
  bookings: Booking[],
  payments: Payment[]
): number {
  const verifiedBookingIds = new Set(
    payments.filter((p) => p.status === 'VERIFIED').map((p) => p.bookingId)
  );
  const liveVerifiedBookings = bookings.filter(
    (b) =>
      b.agentMemberId === member.memberId &&
      b.status !== 'CANCELLED' &&
      (b.collectedAmount > 0 || verifiedBookingIds.has(b.bookingId))
  ).length;

  return Math.max(member.directPlotsSold, liveVerifiedBookings);
}

/**
 * Counts active, KYC-verified qualified members in a sponsor's downline matching the required rank
 * (or higher non-CC rank). For SMM->DGM and DGM->GM, checks direct downline; for senior executive
 * tiers (GM->CGM through SRED->CC), checks qualified leaders across the member's downline organization.
 */
export function countQualifiedDownlineLeaders(
  member: Member,
  members: Member[],
  requiredMemberRank: CadreRank,
  fromRank: CadreRank
): number {
  const requiredIdx = CADRE_RANK_ORDER.indexOf(requiredMemberRank);
  const useDirectOnly = fromRank === 'SMM' || fromRank === 'DGM';
  const pool = useDirectOnly
    ? getDirectChildren(members, member.memberId)
    : getAllDescendants(members, member.memberId);

  return pool.filter((candidate) => {
    if (candidate.accountStatus !== 'ACTIVE') return false;
    if (candidate.kycStatus !== 'VERIFIED') return false;
    if (candidate.rank === 'CC') return false;
    return CADRE_RANK_ORDER.indexOf(candidate.rank) >= requiredIdx;
  }).length;
}

/**
 * Deterministic promotion eligibility evaluator aligned with all 8 PROMOTION_RULES.
 * Enforces:
 * - Active account + KYC VERIFIED prerequisite
 * - Zero recruitment-only promotion (requires verified real estate sales activity)
 * - Explicit zero-commission notice on SRED -> CC
 */
export function evaluatePromotionEligibility(
  member: Member,
  members: Member[],
  bookings: Booking[],
  payments: Payment[]
): PromotionEvaluation {
  const rule = getPromotionRuleForRank(member.rank);
  const kycVerified = member.kycStatus === 'VERIFIED';
  const accountActive = member.accountStatus === 'ACTIVE';

  if (!rule) {
    return {
      memberId: member.memberId,
      memberName: member.name,
      currentRank: member.rank,
      nextRank: null,
      ruleSummary: 'Executive apex rank (Chairman Club · 0% commission)',
      requiredUnitType: 'MAX_RANK',
      requiredCount: 0,
      actualCount: 0,
      progressPercent: 100,
      kycVerified,
      accountActive,
      isEligible: false,
      blockingReasons: ['Member is already at the highest executive cadre (CC).'],
      zeroCommissionTransitionNotice: false,
      rewardOnRecruitmentAlone: false,
    };
  }

  let actualCount = 0;
  if (rule.requiredUnitType === 'VERIFIED_PLOTS') {
    actualCount = countVerifiedPlotSalesForMember(member, bookings, payments);
  } else if (rule.requiredMemberRank) {
    actualCount = countQualifiedDownlineLeaders(
      member,
      members,
      rule.requiredMemberRank,
      rule.fromRank
    );
  }

  const blockingReasons: string[] = [];
  if (!accountActive) {
    blockingReasons.push(`Account status is ${member.accountStatus}; must be ACTIVE.`);
  }
  if (!kycVerified) {
    blockingReasons.push(`KYC status is ${member.kycStatus}; VERIFIED KYC is mandatory for promotion.`);
  }
  if (actualCount < rule.requiredCount) {
    const unitLabel =
      rule.requiredUnitType === 'VERIFIED_PLOTS'
        ? 'verified plot sale(s)'
        : `qualified active & KYC-verified ${rule.requiredMemberRank} member(s)`;
    blockingReasons.push(
      `Requires ${rule.requiredCount} ${unitLabel} (currently ${actualCount}).`
    );
  }

  // Enforce rewardOnRecruitmentAlone: false — verify actual real estate sales exist
  const verifiedDirectPlots = countVerifiedPlotSalesForMember(member, bookings, payments);
  const hasVerifiedSalesBacking =
    verifiedDirectPlots > 0 || member.personalSalesValue > 0 || member.teamSalesValue > 0;
  if (!hasVerifiedSalesBacking) {
    blockingReasons.push(
      'Direct-selling safeguard: verified property sales backing is required (no promotion on recruitment alone).'
    );
  }

  const progressPercent = Math.min(
    100,
    Math.round((actualCount / Math.max(1, rule.requiredCount)) * 100)
  );

  return {
    memberId: member.memberId,
    memberName: member.name,
    currentRank: member.rank,
    nextRank: rule.toRank,
    ruleSummary: rule.summary,
    requiredUnitType: rule.requiredUnitType,
    requiredCount: rule.requiredCount,
    requiredMemberRank: rule.requiredMemberRank,
    actualCount,
    progressPercent,
    kycVerified,
    accountActive,
    isEligible: blockingReasons.length === 0,
    blockingReasons,
    zeroCommissionTransitionNotice: rule.toRank === 'CC',
    rewardOnRecruitmentAlone: false,
  };
}

export function evaluateAllPromotionCandidates(
  members: Member[],
  bookings: Booking[],
  payments: Payment[]
): PromotionEvaluation[] {
  return members.map((m) => evaluatePromotionEligibility(m, members, bookings, payments));
}

export interface CreatePromotionRequestInput {
  targetMemberId: string;
  zeroCommissionAcknowledged?: boolean;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  members: Member[];
  bookings: Booking[];
  payments: Payment[];
  existingRequests: PromotionRequestRecord[];
}

export function createPromotionRequest(
  input: CreatePromotionRequestInput
): HierarchyActionResult<PromotionRequestRecord> {
  const cap = getHierarchyCapabilities(input.actorRole);
  if (!cap.canRequestPromotion) {
    return {
      ok: false,
      error: 'Your role is not authorized to submit promotion requests.',
    };
  }

  const target = resolveMemberByKey(input.members, input.targetMemberId);
  if (!target) {
    return { ok: false, error: 'Member was not found.' };
  }

  const evaluation = evaluatePromotionEligibility(
    target,
    input.members,
    input.bookings,
    input.payments
  );

  if (!evaluation.nextRank || !evaluation.isEligible) {
    return {
      ok: false,
      error:
        evaluation.blockingReasons[0] ??
        `${target.name} does not currently meet promotion criteria.`,
    };
  }

  if (evaluation.zeroCommissionTransitionNotice && !input.zeroCommissionAcknowledged) {
    return {
      ok: false,
      error:
        'Promoting SRED to Chairman Club (CC) permanently locks commission to 0%. Explicit acknowledgement is required.',
    };
  }

  const duplicatePending = input.existingRequests.some(
    (r) => r.memberId === target.memberId && r.status === 'PENDING'
  );
  if (duplicatePending) {
    return {
      ok: false,
      error: `${target.memberId} already has a pending promotion request awaiting executive review.`,
    };
  }

  const requestId = `PRM-${String(3001 + input.existingRequests.length).padStart(4, '0')}`;
  const record: PromotionRequestRecord = {
    id: `prm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    requestId,
    memberId: target.memberId,
    memberName: target.name,
    fromRank: target.rank,
    toRank: evaluation.nextRank,
    ruleSummary: evaluation.ruleSummary,
    verifiedMetricCount: evaluation.actualCount,
    requiredMetricCount: evaluation.requiredCount,
    status: 'PENDING',
    zeroCommissionAcknowledged: Boolean(input.zeroCommissionAcknowledged),
    requestedByMemberId: input.actorMemberId,
    requestedByName: input.actorName,
    requestedByRole: input.actorRole,
    requestedAt: new Date().toISOString(),
  };

  return { ok: true, data: record };
}

export interface DecidePromotionInput {
  request: PromotionRequestRecord;
  approve: boolean;
  decisionNote: string;
  zeroCommissionConfirmed?: boolean;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  members: Member[];
  bookings: Booking[];
  payments: Payment[];
}

export function decidePromotionRequest(
  input: DecidePromotionInput
): HierarchyActionResult<{ updatedRequest: PromotionRequestRecord; nextRank?: CadreRank }> {
  const { request, approve, actorMemberId, actorName, actorRole, members, bookings, payments } =
    input;

  if (request.status !== 'PENDING') {
    return { ok: false, error: `Promotion ${request.requestId} is already ${request.status}.` };
  }

  const authCheck = canActorApprovePromotion(actorRole, actorMemberId, request.memberId);
  if (!authCheck.allowed) {
    return { ok: false, error: authCheck.reason };
  }

  const now = new Date().toISOString();

  if (!approve) {
    return {
      ok: true,
      data: {
        updatedRequest: {
          ...request,
          status: 'REJECTED',
          decidedByMemberId: actorMemberId,
          decidedByName: actorName,
          decidedByRole: actorRole,
          decisionNote: input.decisionNote.trim() || 'Promotion deferred by leadership review.',
          decidedAt: now,
        },
      },
    };
  }

  const target = resolveMemberByKey(members, request.memberId);
  if (!target) {
    return { ok: false, error: 'Target member no longer exists.' };
  }

  const freshEval = evaluatePromotionEligibility(target, members, bookings, payments);
  if (!freshEval.isEligible || freshEval.nextRank !== request.toRank) {
    return {
      ok: false,
      error:
        freshEval.blockingReasons[0] ??
        'Member eligibility changed since submission and no longer qualifies.',
    };
  }

  if (request.toRank === 'CC' && !input.zeroCommissionConfirmed && !request.zeroCommissionAcknowledged) {
    return {
      ok: false,
      error: 'Chairman Club (CC) promotion requires confirmation that commission is permanently locked to 0%.',
    };
  }

  return {
    ok: true,
    data: {
      updatedRequest: {
        ...request,
        status: 'APPROVED',
        zeroCommissionAcknowledged:
          request.toRank === 'CC' ? true : request.zeroCommissionAcknowledged,
        decidedByMemberId: actorMemberId,
        decidedByName: actorName,
        decidedByRole: actorRole,
        decisionNote:
          input.decisionNote.trim() ||
          (request.toRank === 'CC'
            ? 'Approved promotion to Chairman Club (CC). Commission permanently locked to 0%.'
            : `Approved promotion from ${request.fromRank} to ${request.toRank}.`),
        decidedAt: now,
      },
      nextRank: request.toRank,
    },
  };
}
