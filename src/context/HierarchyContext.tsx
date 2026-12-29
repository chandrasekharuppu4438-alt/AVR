import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Member, SalesTarget } from '../types/aja';
import {
  HierarchyActionResult,
  HierarchyGraphReport,
  KycReviewRecord,
  MemberOnboardingInput,
  NetworkAnalyticsSnapshot,
  NetworkAuditRecord,
  NetworkComplianceAuditResult,
  PromotionEvaluation,
  PromotionRequestRecord,
  SponsorTransferRequest,
  TeamPerformanceRollup,
} from '../types/hierarchy';
import { useAjaStore } from './AjaStoreContext';
import { useFinancialStore } from './FinancialContext';
import {
  computeHierarchyGraphReport,
  generateNextMemberId,
  resolveMemberByKey,
  validateMemberOnboarding,
} from '../lib/hierarchy/hierarchyGraphService';
import {
  canActorApproveReward,
  canActorReviewKyc,
  filterMembersForRole,
  getHierarchyCapabilities,
  HierarchyRoleCapability,
} from '../lib/hierarchy/hierarchyPermissions';
import {
  createSponsorTransferRequest,
  decideSponsorTransferRequest,
} from '../lib/hierarchy/sponsorTransferService';
import {
  createPromotionRequest,
  decidePromotionRequest,
  evaluateAllPromotionCandidates,
} from '../lib/hierarchy/promotionEngineService';
import {
  buildNetworkAnalyticsSnapshot,
  computeTeamPerformanceRollups,
  runNetworkComplianceAudit,
} from '../lib/hierarchy/networkPerformanceService';
import { paiseToRupees } from '../lib/finance/moneyMath';

const HIERARCHY_STORAGE_KEY = 'aja_agent_network_v1';

interface PersistedHierarchyState {
  kycReviews: KycReviewRecord[];
  transferRequests: SponsorTransferRequest[];
  promotionRequests: PromotionRequestRecord[];
  complianceChecks: NetworkComplianceAuditResult[];
  audits: NetworkAuditRecord[];
}

function loadInitialHierarchyState(): PersistedHierarchyState {
  try {
    const raw = localStorage.getItem(HIERARCHY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedHierarchyState>;
      return {
        kycReviews: parsed.kycReviews ?? [],
        transferRequests: parsed.transferRequests ?? [],
        promotionRequests: parsed.promotionRequests ?? [],
        complianceChecks: parsed.complianceChecks ?? [],
        audits: parsed.audits ?? [],
      };
    }
  } catch {
    // ignore storage read issues
  }
  return {
    kycReviews: [],
    transferRequests: [],
    promotionRequests: [],
    complianceChecks: [],
    audits: [],
  };
}

export interface MemberWalletDerivedRupees {
  availableRupees: number;
  pendingRupees: number;
  reservedRupees: number;
}

export interface HierarchyContextValue {
  capabilities: HierarchyRoleCapability;
  visibleMembers: Member[];
  nextMemberIdPreview: string;
  fullGraphReport: HierarchyGraphReport;
  visibleGraphReport: HierarchyGraphReport;
  promotionEvaluations: PromotionEvaluation[];
  teamPerformanceRollups: TeamPerformanceRollup[];
  analyticsSnapshot: NetworkAnalyticsSnapshot;
  walletRupeesByMemberId: Record<string, MemberWalletDerivedRupees>;
  kycReviews: KycReviewRecord[];
  transferRequests: SponsorTransferRequest[];
  promotionRequests: PromotionRequestRecord[];
  complianceChecks: NetworkComplianceAuditResult[];
  audits: NetworkAuditRecord[];

  onboardMember: (input: MemberOnboardingInput) => HierarchyActionResult<Member>;
  reviewMemberKyc: (
    targetMemberId: string,
    newStatus: Member['kycStatus'],
    remarks: string
  ) => HierarchyActionResult<KycReviewRecord>;
  changeMemberAccountStatus: (
    targetMemberId: string,
    newStatus: Member['accountStatus'],
    reason: string
  ) => HierarchyActionResult;
  requestSponsorTransfer: (
    targetMemberId: string,
    proposedSponsorId: string,
    reason: string
  ) => HierarchyActionResult<SponsorTransferRequest>;
  decideSponsorTransfer: (
    transferId: string,
    approve: boolean,
    decisionNote: string
  ) => HierarchyActionResult<SponsorTransferRequest>;
  submitPromotionRequest: (
    targetMemberId: string,
    zeroCommissionAcknowledged?: boolean
  ) => HierarchyActionResult<PromotionRequestRecord>;
  decidePromotion: (
    requestId: string,
    approve: boolean,
    decisionNote: string,
    zeroCommissionConfirmed?: boolean
  ) => HierarchyActionResult<PromotionRequestRecord>;
  assignSalesTarget: (input: {
    memberId: string;
    period: SalesTarget['period'];
    label: string;
    targetPlots: number;
    targetValue: number;
  }) => HierarchyActionResult;
  progressRewardWithGovernance: (rewardId: string) => HierarchyActionResult;
  executeComplianceAudit: () => HierarchyActionResult<NetworkComplianceAuditResult>;
}

const HierarchyContext = createContext<HierarchyContextValue | null>(null);

export function HierarchyProvider({ children }: { children: React.ReactNode }) {
  const {
    members,
    bookings,
    payments,
    commissions,
    salesTargets,
    rewards,
    cadrePercentages,
    activeRole,
    activeMemberId,
    registerMember,
    updateMemberKyc,
    promoteMember,
    reassignMemberSponsor,
    updateMemberAccountStatus,
    addSalesTarget,
    advanceRewardStatus,
    appendExternalAuditLog,
  } = useAjaStore();

  const { allWalletAccounts } = useFinancialStore();

  const [state, setState] = useState<PersistedHierarchyState>(loadInitialHierarchyState);

  useEffect(() => {
    try {
      localStorage.setItem(HIERARCHY_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota failures
    }
  }, [state]);

  const capabilities = useMemo(() => getHierarchyCapabilities(activeRole), [activeRole]);

  const actorMember = useMemo(
    () => resolveMemberByKey(members, activeMemberId),
    [members, activeMemberId]
  );
  const actorName = actorMember?.name ?? activeRole;

  const visibleMembers = useMemo(
    () => filterMembersForRole(activeRole, activeMemberId, members),
    [activeRole, activeMemberId, members]
  );

  const nextMemberIdPreview = useMemo(() => generateNextMemberId(members), [members]);

  const fullGraphReport = useMemo(() => computeHierarchyGraphReport(members), [members]);
  const visibleGraphReport = useMemo(
    () => computeHierarchyGraphReport(visibleMembers),
    [visibleMembers]
  );

  const promotionEvaluations = useMemo(() => {
    const allEvals = evaluateAllPromotionCandidates(members, bookings, payments);
    const visibleIds = new Set(visibleMembers.map((m) => m.memberId));
    return allEvals.filter((e) => visibleIds.has(e.memberId));
  }, [members, bookings, payments, visibleMembers]);

  const teamPerformanceRollups = useMemo(
    () =>
      computeTeamPerformanceRollups(visibleMembers, members, bookings, payments, salesTargets),
    [visibleMembers, members, bookings, payments, salesTargets]
  );

  const analyticsSnapshot = useMemo(
    () =>
      buildNetworkAnalyticsSnapshot({
        role: activeRole,
        activeMemberId,
        members,
        bookings,
        payments,
        salesTargets,
        cadrePercentages,
        transferRequests: state.transferRequests,
        promotionRequests: state.promotionRequests,
      }),
    [
      activeRole,
      activeMemberId,
      members,
      bookings,
      payments,
      salesTargets,
      cadrePercentages,
      state.transferRequests,
      state.promotionRequests,
    ]
  );

  const walletRupeesByMemberId = useMemo(() => {
    const map: Record<string, MemberWalletDerivedRupees> = {};
    for (const acct of allWalletAccounts) {
      map[acct.memberId] = {
        availableRupees: paiseToRupees(acct.availableForSettlementPaise),
        pendingRupees: paiseToRupees(acct.pendingPaise),
        reservedRupees: paiseToRupees(acct.reservedForPayoutPaise),
      };
    }
    return map;
  }, [allWalletAccounts]);

  const recordAudit = (
    action: NetworkAuditRecord['action'],
    entityRef: string,
    details: string
  ) => {
    const entry: NetworkAuditRecord = {
      id: `naud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      actorMemberId: activeMemberId,
      actorName,
      actorRole: activeRole,
      action,
      entityRef,
      details,
    };
    setState((prev) => ({
      ...prev,
      audits: [entry, ...prev.audits],
    }));
    appendExternalAuditLog({
      action,
      entityRef,
      details,
      actorName,
    });
  };

  const onboardMember: HierarchyContextValue['onboardMember'] = (input) => {
    if (!capabilities.canOnboardMember) {
      return {
        ok: false,
        error: 'Your role does not have permission to onboard new members.',
      };
    }

    const validation = validateMemberOnboarding(input, members);
    if (!validation.valid) {
      return { ok: false, error: validation.errors[0] };
    }

    // Manager role may only onboard under themselves or someone in their visible downline
    if (activeRole === 'MANAGER') {
      const visibleIds = new Set(visibleMembers.map((m) => m.memberId));
      if (!visibleIds.has(input.sponsorId)) {
        return {
          ok: false,
          error: 'Managers can only assign sponsors within their own organizational downline.',
        };
      }
    }

    const created = registerMember(input);
    recordAudit(
      'MEMBER_ONBOARDED',
      created.memberId,
      `Validated onboarding of ${created.name} (${created.rank}) under sponsor ${created.parentMemberId ?? 'ROOT'}. KYC set to PENDING.`
    );
    return { ok: true, data: created };
  };

  const reviewMemberKyc: HierarchyContextValue['reviewMemberKyc'] = (
    targetMemberId,
    newStatus,
    remarks
  ) => {
    const auth = canActorReviewKyc(activeRole, activeMemberId, targetMemberId);
    if (!auth.allowed) {
      return { ok: false, error: auth.reason };
    }

    const target = resolveMemberByKey(members, targetMemberId);
    if (!target) {
      return { ok: false, error: 'Target member not found.' };
    }

    if (newStatus === 'REJECTED' && remarks.trim().length < 5) {
      return { ok: false, error: 'Provide a clear rejection reason (at least 5 characters).' };
    }

    const review: KycReviewRecord = {
      id: `kyc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      reviewId: `KYC-${String(4001 + state.kycReviews.length).padStart(4, '0')}`,
      memberId: target.memberId,
      memberName: target.name,
      previousStatus: target.kycStatus,
      newStatus,
      reviewerMemberId: activeMemberId,
      reviewerName: actorName,
      reviewerRole: activeRole,
      remarks: remarks.trim() || `KYC transitioned from ${target.kycStatus} to ${newStatus}.`,
      reviewedAt: new Date().toISOString(),
    };

    updateMemberKyc(target.memberId, newStatus);
    setState((prev) => ({
      ...prev,
      kycReviews: [review, ...prev.kycReviews],
    }));
    recordAudit(
      'KYC_REVIEWED',
      target.memberId,
      `${review.reviewId}: KYC updated ${review.previousStatus} → ${review.newStatus}. ${review.remarks}`
    );

    return { ok: true, data: review };
  };

  const changeMemberAccountStatus: HierarchyContextValue['changeMemberAccountStatus'] = (
    targetMemberId,
    newStatus,
    reason
  ) => {
    if (!capabilities.canToggleAccountStatus) {
      return {
        ok: false,
        error: 'Only Chairman and Senior Management may change member account status.',
      };
    }
    if (targetMemberId === activeMemberId) {
      return {
        ok: false,
        error: 'Anti-self-lockout rule: you cannot deactivate or suspend your own account.',
      };
    }
    const target = resolveMemberByKey(members, targetMemberId);
    if (!target) return { ok: false, error: 'Target member not found.' };
    if (target.rank === 'CC' && newStatus !== 'ACTIVE') {
      return { ok: false, error: 'Chairman Club (CC) root account cannot be suspended.' };
    }

    updateMemberAccountStatus(target.memberId, newStatus);
    recordAudit(
      'ACCOUNT_STATUS_CHANGED',
      target.memberId,
      `Account status updated ${target.accountStatus} → ${newStatus}. ${reason.trim() || 'Executive governance update.'}`
    );
    return { ok: true };
  };

  const requestSponsorTransfer: HierarchyContextValue['requestSponsorTransfer'] = (
    targetMemberId,
    proposedSponsorId,
    reason
  ) => {
    if (activeRole === 'MANAGER') {
      const visibleIds = new Set(visibleMembers.map((m) => m.memberId));
      if (!visibleIds.has(targetMemberId)) {
        return {
          ok: false,
          error: 'Managers can only request sponsor transfers for members within their own team.',
        };
      }
    }

    const res = createSponsorTransferRequest({
      targetMemberId,
      proposedSponsorId,
      reason,
      actorMemberId: activeMemberId,
      actorName,
      actorRole: activeRole,
      members,
      existingRequests: state.transferRequests,
    });
    if (!res.ok || !res.data) return res;

    setState((prev) => ({
      ...prev,
      transferRequests: [res.data!, ...prev.transferRequests],
    }));
    recordAudit(
      'SPONSOR_TRANSFER_REQUESTED',
      res.data.transferId,
      `Requested reassignment of ${res.data.targetMemberId} from ${res.data.previousSponsorId ?? 'ROOT'} to ${res.data.proposedSponsorId}. Historical booking sponsor chains locked.`
    );
    return res;
  };

  const decideSponsorTransfer: HierarchyContextValue['decideSponsorTransfer'] = (
    transferId,
    approve,
    decisionNote
  ) => {
    const req = state.transferRequests.find((t) => t.transferId === transferId);
    if (!req) return { ok: false, error: 'Sponsor transfer request not found.' };

    const res = decideSponsorTransferRequest({
      request: req,
      approve,
      decisionNote,
      actorMemberId: activeMemberId,
      actorName,
      actorRole: activeRole,
      members,
    });
    if (!res.ok || !res.data) return { ok: false, error: res.error };

    const { updatedRequest } = res.data;
    if (approve) {
      reassignMemberSponsor(updatedRequest.targetMemberId, updatedRequest.proposedSponsorId);
    }

    setState((prev) => ({
      ...prev,
      transferRequests: prev.transferRequests.map((t) =>
        t.transferId === transferId ? updatedRequest : t
      ),
    }));
    recordAudit(
      approve ? 'SPONSOR_TRANSFER_APPROVED' : 'SPONSOR_TRANSFER_REJECTED',
      updatedRequest.transferId,
      approve
        ? `Approved reassignment of ${updatedRequest.targetMemberId} to sponsor ${updatedRequest.proposedSponsorId}. Past booking sponsor chains preserved.`
        : `Rejected reassignment of ${updatedRequest.targetMemberId}: ${updatedRequest.decisionNote}`
    );

    return { ok: true, data: updatedRequest };
  };

  const submitPromotionRequest: HierarchyContextValue['submitPromotionRequest'] = (
    targetMemberId,
    zeroCommissionAcknowledged
  ) => {
    if (activeRole === 'AGENT' && targetMemberId !== activeMemberId) {
      return { ok: false, error: 'Agents can only submit promotion requests for themselves.' };
    }
    if (activeRole === 'MANAGER') {
      const visibleIds = new Set(visibleMembers.map((m) => m.memberId));
      if (!visibleIds.has(targetMemberId)) {
        return {
          ok: false,
          error: 'Managers can only nominate members inside their own downline.',
        };
      }
    }

    const res = createPromotionRequest({
      targetMemberId,
      zeroCommissionAcknowledged,
      actorMemberId: activeMemberId,
      actorName,
      actorRole: activeRole,
      members,
      bookings,
      payments,
      existingRequests: state.promotionRequests,
    });
    if (!res.ok || !res.data) return res;

    setState((prev) => ({
      ...prev,
      promotionRequests: [res.data!, ...prev.promotionRequests],
    }));
    recordAudit(
      'PROMOTION_REQUESTED',
      res.data.requestId,
      `Submitted promotion ${res.data.memberId} (${res.data.fromRank} → ${res.data.toRank}) with ${res.data.verifiedMetricCount}/${res.data.requiredMetricCount} verified requirement.`
    );
    return res;
  };

  const decidePromotion: HierarchyContextValue['decidePromotion'] = (
    requestId,
    approve,
    decisionNote,
    zeroCommissionConfirmed
  ) => {
    const req = state.promotionRequests.find((p) => p.requestId === requestId);
    if (!req) return { ok: false, error: 'Promotion request not found.' };

    const res = decidePromotionRequest({
      request: req,
      approve,
      decisionNote,
      zeroCommissionConfirmed,
      actorMemberId: activeMemberId,
      actorName,
      actorRole: activeRole,
      members,
      bookings,
      payments,
    });
    if (!res.ok || !res.data) return { ok: false, error: res.error };

    const { updatedRequest, nextRank } = res.data;
    if (approve && nextRank) {
      promoteMember(updatedRequest.memberId, nextRank);
    }

    setState((prev) => ({
      ...prev,
      promotionRequests: prev.promotionRequests.map((p) =>
        p.requestId === requestId ? updatedRequest : p
      ),
    }));
    recordAudit(
      approve ? 'PROMOTION_APPROVED' : 'PROMOTION_REJECTED',
      updatedRequest.requestId,
      approve
        ? `Approved ${updatedRequest.memberId} upgrade ${updatedRequest.fromRank} → ${updatedRequest.toRank}.${updatedRequest.toRank === 'CC' ? ' Commission permanently locked to 0%.' : ''}`
        : `Rejected ${updatedRequest.memberId} promotion: ${updatedRequest.decisionNote}`
    );

    return { ok: true, data: updatedRequest };
  };

  const assignSalesTarget: HierarchyContextValue['assignSalesTarget'] = (input) => {
    if (!capabilities.canManageTargets) {
      return { ok: false, error: 'Your role cannot assign or edit sales targets.' };
    }
    const visibleIds = new Set(visibleMembers.map((m) => m.memberId));
    if (!visibleIds.has(input.memberId)) {
      return { ok: false, error: 'Selected member is outside your role visibility scope.' };
    }
    if (input.targetPlots < 1 || input.targetValue < 100000) {
      return { ok: false, error: 'Target plots must be >= 1 and value >= ₹1,00,000.' };
    }

    addSalesTarget(input);
    recordAudit(
      'TARGET_ASSIGNED',
      input.memberId,
      `Assigned ${input.period} target (${input.label}): ${input.targetPlots} plots / ₹${input.targetValue.toLocaleString('en-IN')}.`
    );
    return { ok: true };
  };

  const progressRewardWithGovernance: HierarchyContextValue['progressRewardWithGovernance'] = (
    rewardId
  ) => {
    const reward = rewards.find((r) => r.rewardId === rewardId);
    if (!reward) return { ok: false, error: 'Reward record not found.' };
    if (reward.status === 'AWARDED') return { ok: false, error: 'Reward is already awarded.' };

    const auth = canActorApproveReward(activeRole, activeMemberId, reward.memberId);
    if (!auth.allowed) return { ok: false, error: auth.reason };

    const recipient = resolveMemberByKey(members, reward.memberId);
    if (!recipient || recipient.kycStatus !== 'VERIFIED' || recipient.accountStatus !== 'ACTIVE') {
      return {
        ok: false,
        error: 'Compliance gate: recipient must be ACTIVE and KYC VERIFIED before reward approval.',
      };
    }

    if (recipient.rank === 'CC' && reward.bonusAmount > 0) {
      return {
        ok: false,
        error: 'Chairman Club (CC) accounts cannot receive commission-linked monetary bonuses.',
      };
    }

    advanceRewardStatus(rewardId);
    recordAudit(
      'REWARD_PROGRESSED',
      rewardId,
      `Progressed ${reward.title} for ${reward.memberName} (${reward.memberId}) after KYC & anti-self-approval verification.`
    );
    return { ok: true };
  };

  const executeComplianceAudit: HierarchyContextValue['executeComplianceAudit'] = () => {
    if (!capabilities.canRunComplianceAudit) {
      return {
        ok: false,
        error: 'Only Chairman and Senior Management may run network compliance audits.',
      };
    }

    const result = runNetworkComplianceAudit({
      members,
      commissions,
      rewards,
      cadrePercentages,
      executedBy: `${actorName} (${activeRole})`,
    });

    setState((prev) => ({
      ...prev,
      complianceChecks: [result, ...prev.complianceChecks].slice(0, 20),
    }));
    recordAudit(
      'COMPLIANCE_AUDIT_RUN',
      result.auditId,
      `Network compliance audit ${result.overallPassed ? 'PASSED' : 'FLAGGED'} (${result.passCount}/${result.totalChecks} checks).`
    );
    return { ok: true, data: result };
  };

  const scopedTransferRequests = useMemo(() => {
    const ids = new Set(visibleMembers.map((m) => m.memberId));
    return state.transferRequests.filter(
      (t) => ids.has(t.targetMemberId) || ids.has(t.proposedSponsorId)
    );
  }, [state.transferRequests, visibleMembers]);

  const scopedPromotionRequests = useMemo(() => {
    const ids = new Set(visibleMembers.map((m) => m.memberId));
    return state.promotionRequests.filter((p) => ids.has(p.memberId));
  }, [state.promotionRequests, visibleMembers]);

  const scopedKycReviews = useMemo(() => {
    const ids = new Set(visibleMembers.map((m) => m.memberId));
    return state.kycReviews.filter((k) => ids.has(k.memberId));
  }, [state.kycReviews, visibleMembers]);

  const scopedAudits = useMemo(() => {
    if (activeRole === 'CHAIRMAN' || activeRole === 'SENIOR_MANAGEMENT') {
      return state.audits;
    }
    const ids = new Set(visibleMembers.map((m) => m.memberId));
    return state.audits.filter(
      (a) => ids.has(a.actorMemberId) || ids.has(a.entityRef)
    );
  }, [state.audits, activeRole, visibleMembers]);

  return (
    <HierarchyContext.Provider
      value={{
        capabilities,
        visibleMembers,
        nextMemberIdPreview,
        fullGraphReport,
        visibleGraphReport,
        promotionEvaluations,
        teamPerformanceRollups,
        analyticsSnapshot,
        walletRupeesByMemberId,
        kycReviews: scopedKycReviews,
        transferRequests: scopedTransferRequests,
        promotionRequests: scopedPromotionRequests,
        complianceChecks: state.complianceChecks,
        audits: scopedAudits,
        onboardMember,
        reviewMemberKyc,
        changeMemberAccountStatus,
        requestSponsorTransfer,
        decideSponsorTransfer,
        submitPromotionRequest,
        decidePromotion,
        assignSalesTarget,
        progressRewardWithGovernance,
        executeComplianceAudit,
      }}
    >
      {children}
    </HierarchyContext.Provider>
  );
}

export function useHierarchyStore(): HierarchyContextValue {
  const ctx = useContext(HierarchyContext);
  if (!ctx) {
    throw new Error('useHierarchyStore must be used inside HierarchyProvider');
  }
  return ctx;
}
