import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { CadreRank, Member, SalesTarget, UserRole } from '../types/aja';
import { auth } from '../lib/firebase';
import {
  OrgActorContext,
  getOwnOrgMemberProfile,
  mergeCloudAndLocalRecords,
  queryOrgCollection,
  resolveAuthorizedOrgWorkspace,
} from '../lib/orgFirestoreSync';
import { fetchTrustedUserRole } from '../lib/roleAuthorization';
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

/**
 * Extended Chapter 9 collections modeled in `hierarchyFirestoreConfig.ts` that do NOT
 * yet have `match` blocks in `firestore.rules` (they hit default-deny `allow read, write: if false`).
 * Explicitly documented as blocked rather than weakening `firestore.rules`.
 */
export const HIERARCHY_BLOCKED_SUBCOLLECTIONS = [
  'kycReviews',
  'hierarchyTransfers',
  'promotionRequests',
  'salesTargets',
  'rewardApprovals',
  'networkComplianceChecks',
  'hierarchyAuditLogs',
] as const;

export type HierarchyOrgSyncMode =
  | 'LOCAL_DEMO'
  | 'ORG_FIRESTORE'
  | 'ORG_OFFLINE_FALLBACK'
  | 'RESTRICTED';

export interface HierarchyOrgSyncState {
  mode: HierarchyOrgSyncMode;
  workspaceId: string | null;
  actorUid: string | null;
  role: UserRole | null;
  syncing: boolean;
  offline: boolean;
  lastSyncedAt: string | null;
  error: string | null;
  conflictIds: string[];
  localOnlyMemberCount: number;
  blockedSubcollections: readonly string[];
}

export const INITIAL_HIERARCHY_ORG_SYNC_STATE: HierarchyOrgSyncState = {
  mode: 'LOCAL_DEMO',
  workspaceId: null,
  actorUid: null,
  role: null,
  syncing: false,
  offline: false,
  lastSyncedAt: null,
  error: null,
  conflictIds: [],
  localOnlyMemberCount: 0,
  blockedSubcollections: HIERARCHY_BLOCKED_SUBCOLLECTIONS,
};

/**
 * In organization mode (`ws_aja_org`), `/workspaces/{wsId}/members/{uid}` writes require
 * `isAdmin() && userId != request.auth.uid`, and all extended hierarchy approval/ledger
 * subcollections are backend-only. Non-admin or self-targeted membership mutations are blocked.
 */
export function canExecuteHierarchyMemberMutation(params: {
  mode: HierarchyOrgSyncMode;
  isVerifiedAdmin: boolean;
  actorUid?: string | null;
  targetUid?: string | null;
}): boolean {
  if (params.mode === 'LOCAL_DEMO') return true;
  if (params.mode !== 'ORG_FIRESTORE') return false;
  if (!params.isVerifiedAdmin) return false;
  if (params.actorUid && params.targetUid && params.actorUid === params.targetUid) return false;
  return true;
}

export function isDuplicateOrgMember(
  members: Member[],
  candidate: { memberId?: string; email: string; mobile: string }
): boolean {
  const normEmail = candidate.email.trim().toLowerCase();
  const normMobile = candidate.mobile.replace(/\D/g, '').slice(-10);
  return members.some(
    (m) =>
      (candidate.memberId && m.memberId === candidate.memberId) ||
      (normEmail.length > 0 && m.email.trim().toLowerCase() === normEmail) ||
      (normMobile.length === 10 && m.mobile.replace(/\D/g, '').slice(-10) === normMobile)
  );
}

export function mapOrgMemberDocsToMembers(
  rawDocs: Array<{ id: string; data: Record<string, unknown> }>
): Member[] {
  return rawDocs.map(({ id, data }) => ({
    id,
    memberId: String(data.memberId ?? id),
    name: String(data.name ?? data.displayName ?? `Member ${String(data.memberId ?? id)}`),
    email: String(data.email ?? ''),
    mobile: String(data.mobile ?? ''),
    role: (data.role as UserRole) ?? 'AGENT',
    rank: (data.cadreRank as CadreRank) ?? (data.rank as CadreRank) ?? 'MM',
    parentMemberId: data.managerUid ? String(data.managerUid) : data.parentMemberId ? String(data.parentMemberId) : null,
    sponsorId: data.managerUid ? String(data.managerUid) : data.sponsorId ? String(data.sponsorId) : null,
    kycStatus: (data.kycStatus as Member['kycStatus']) ?? 'PENDING',
    accountStatus:
      data.status === 'SUSPENDED'
        ? 'SUSPENDED'
        : data.status === 'REVOKED'
        ? 'INACTIVE'
        : 'ACTIVE',
    joiningDate: String(data.createdAt ?? '').slice(0, 10) || new Date().toISOString().slice(0, 10),
    city: String(data.city ?? 'Amaravati'),
    directPlotsSold: Number(data.directPlotsSold ?? 0),
    teamSalesValue: Number(data.teamSalesValue ?? 0),
    personalSalesValue: Number(data.personalSalesValue ?? 0),
    bankMasked: String(data.bankMasked ?? 'XXXX-0000'),
    walletAvailable: Number(data.walletAvailable ?? 0),
    walletPending: Number(data.walletPending ?? 0),
    walletReserved: Number(data.walletReserved ?? 0),
  }));
}

export function applyOrgMembersToHierarchyState(
  localMembers: Member[],
  cloudMembers: Member[]
): {
  cloudMembers: Member[];
  conflictIds: string[];
  localOnlyMemberCount: number;
} {
  const merged = mergeCloudAndLocalRecords(cloudMembers, localMembers, (m) => m.memberId);
  return {
    cloudMembers,
    conflictIds: merged.conflictIds,
    localOnlyMemberCount: merged.localOnlyIds.length,
  };
}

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
  hierarchyOrgSyncState: HierarchyOrgSyncState;
  refreshHierarchyOrgWorkspace: () => Promise<void>;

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
  const [hierarchyOrgSyncState, setHierarchyOrgSyncState] = useState<HierarchyOrgSyncState>(
    INITIAL_HIERARCHY_ORG_SYNC_STATE
  );
  const [cloudMembers, setCloudMembers] = useState<Member[] | null>(null);
  const hierarchyActorRef = useRef<OrgActorContext | null>(null);

  const loadHierarchyOrgWorkspace = useCallback(
    async (actor: OrgActorContext) => {
      const wsRes = resolveAuthorizedOrgWorkspace(actor);
      if (!wsRes.ok || !wsRes.data) {
        setHierarchyOrgSyncState({
          ...INITIAL_HIERARCHY_ORG_SYNC_STATE,
          mode: 'RESTRICTED',
          actorUid: actor.uid,
          role: actor.resolvedRole.role,
          error: wsRes.message ?? 'Organization hierarchy access restricted.',
        });
        setCloudMembers([]);
        setState({
          kycReviews: [],
          transferRequests: [],
          promotionRequests: [],
          complianceChecks: [],
          audits: [],
        });
        return;
      }

      const orgWsId = wsRes.data;
      const role = actor.resolvedRole.role;

      // CUSTOMER has zero internal organization directory access
      if (role === 'CUSTOMER') {
        setHierarchyOrgSyncState({
          ...INITIAL_HIERARCHY_ORG_SYNC_STATE,
          mode: 'ORG_FIRESTORE',
          workspaceId: orgWsId,
          actorUid: actor.uid,
          role,
          lastSyncedAt: new Date().toLocaleTimeString(),
        });
        setCloudMembers([]);
        setState({
          kycReviews: [],
          transferRequests: [],
          promotionRequests: [],
          complianceChecks: [],
          audits: [],
        });
        return;
      }

      setHierarchyOrgSyncState((prev) => ({
        ...prev,
        mode: 'ORG_FIRESTORE',
        workspaceId: orgWsId,
        actorUid: actor.uid,
        role,
        syncing: true,
        offline: false,
        error: null,
      }));

      let rawDocs: Array<{ id: string; data: Record<string, unknown> }> = [];
      if (role === 'AGENT') {
        const ownRes = await getOwnOrgMemberProfile<Record<string, unknown>>(actor);
        if (!ownRes.ok) {
          const isOffline = ownRes.code === 'OFFLINE_UNAVAILABLE';
          setHierarchyOrgSyncState((prev) => ({
            ...prev,
            mode: isOffline ? 'ORG_OFFLINE_FALLBACK' : 'RESTRICTED',
            syncing: false,
            offline: isOffline,
            error: ownRes.message ?? 'Unable to load own organization member profile.',
          }));
          return;
        }
        rawDocs = ownRes.data ? [ownRes.data] : [];
      } else {
        const listRes = await queryOrgCollection<Record<string, unknown>>(actor, 'members');
        if (!listRes.ok) {
          const isOffline = listRes.code === 'OFFLINE_UNAVAILABLE';
          setHierarchyOrgSyncState((prev) => ({
            ...prev,
            mode: isOffline ? 'ORG_OFFLINE_FALLBACK' : 'RESTRICTED',
            syncing: false,
            offline: isOffline,
            error: listRes.message ?? 'Unable to load organization member directory.',
          }));
          return;
        }
        rawDocs = listRes.data ?? [];
      }

      const mappedMembers = mapOrgMemberDocsToMembers(rawDocs);
      const mergeSummary = applyOrgMembersToHierarchyState(members, mappedMembers);
      setCloudMembers(mergeSummary.cloudMembers);
      setHierarchyOrgSyncState((prev) => ({
        ...prev,
        mode: 'ORG_FIRESTORE',
        syncing: false,
        offline: false,
        lastSyncedAt: new Date().toLocaleTimeString(),
        error: null,
        conflictIds: mergeSummary.conflictIds,
        localOnlyMemberCount: mergeSummary.localOnlyMemberCount,
      }));
    },
    [members]
  );

  const refreshHierarchyOrgWorkspace = useCallback(async () => {
    if (!hierarchyActorRef.current) return;
    await loadHierarchyOrgWorkspace(hierarchyActorRef.current);
  }, [loadHierarchyOrgWorkspace]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        hierarchyActorRef.current = null;
        setHierarchyOrgSyncState(INITIAL_HIERARCHY_ORG_SYNC_STATE);
        setCloudMembers(null);
        setState(loadInitialHierarchyState());
        return;
      }
      try {
        const resolvedRole = await fetchTrustedUserRole(nextUser);
        const actor: OrgActorContext = {
          uid: nextUser.uid,
          emailVerified: nextUser.emailVerified,
          resolvedRole,
        };
        hierarchyActorRef.current = actor;
        await loadHierarchyOrgWorkspace(actor);
      } catch (err) {
        hierarchyActorRef.current = null;
        setHierarchyOrgSyncState({
          ...INITIAL_HIERARCHY_ORG_SYNC_STATE,
          mode: 'RESTRICTED',
          actorUid: nextUser.uid,
          error: err instanceof Error ? err.message : 'Unable to resolve organization hierarchy role.',
        });
      }
    });
    return unsub;
  }, [loadHierarchyOrgWorkspace]);

  useEffect(() => {
    if (hierarchyOrgSyncState.mode !== 'LOCAL_DEMO') return;
    try {
      localStorage.setItem(HIERARCHY_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota failures
    }
  }, [state, hierarchyOrgSyncState.mode]);

  const effectiveMembers = useMemo(
    () => (hierarchyOrgSyncState.mode === 'LOCAL_DEMO' || cloudMembers === null ? members : cloudMembers),
    [hierarchyOrgSyncState.mode, cloudMembers, members]
  );

  const capabilities = useMemo(() => getHierarchyCapabilities(activeRole), [activeRole]);

  const actorMember = useMemo(
    () => resolveMemberByKey(effectiveMembers, activeMemberId),
    [effectiveMembers, activeMemberId]
  );
  const actorName = actorMember?.name ?? activeRole;

  const visibleMembers = useMemo(
    () => filterMembersForRole(activeRole, activeMemberId, effectiveMembers),
    [activeRole, activeMemberId, effectiveMembers]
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

    if (
      !canExecuteHierarchyMemberMutation({
        mode: hierarchyOrgSyncState.mode,
        isVerifiedAdmin: Boolean(hierarchyActorRef.current?.resolvedRole.isAdmin),
      })
    ) {
      return {
        ok: false,
        error: 'Organization member provisioning requires a verified administrator or trusted backend.',
      };
    }

    if (isDuplicateOrgMember(effectiveMembers, { email: input.email, mobile: input.mobile })) {
      return {
        ok: false,
        error: 'Duplicate member detected: email or mobile already exists in the directory.',
      };
    }

    const validation = validateMemberOnboarding(input, effectiveMembers);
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
        hierarchyOrgSyncState,
        refreshHierarchyOrgWorkspace,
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
