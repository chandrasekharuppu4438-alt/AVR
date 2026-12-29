import { CadreRank, Member, UserRole } from './aja';

export type HierarchySubView =
  | 'members'
  | 'hierarchy'
  | 'transfers'
  | 'promotions'
  | 'targets'
  | 'analytics';

export type GovernanceApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface MissingCadreGap {
  memberId: string;
  memberName: string;
  memberRank: CadreRank;
  sponsorMemberId: string;
  sponsorName: string;
  sponsorRank: CadreRank;
  skippedCadres: CadreRank[];
  rollupExplanation: string;
}

export interface HierarchyNodeMetrics {
  memberId: string;
  name: string;
  rank: CadreRank;
  role: UserRole;
  parentMemberId: string | null;
  depth: number;
  directDownlineCount: number;
  indirectDownlineCount: number;
  totalDownlineCount: number;
  uplineChainIds: string[];
  kycStatus: Member['kycStatus'];
  accountStatus: Member['accountStatus'];
  city: string;
  missingCadreGap: MissingCadreGap | null;
}

export interface HierarchyGraphReport {
  totalMembers: number;
  rootMemberIds: string[];
  orphanMemberIds: string[];
  maxDepth: number;
  hasCycles: boolean;
  cycleMemberIds: string[];
  missingCadreGaps: MissingCadreGap[];
  nodesByMemberId: Record<string, HierarchyNodeMetrics>;
}

export interface MemberOnboardingInput {
  name: string;
  email: string;
  mobile: string;
  city: string;
  rank: CadreRank;
  sponsorId: string;
  bankMasked: string;
}

export interface MemberValidationResult {
  valid: boolean;
  errors: string[];
}

export interface KycReviewRecord {
  id: string;
  reviewId: string;
  memberId: string;
  memberName: string;
  previousStatus: Member['kycStatus'];
  newStatus: Member['kycStatus'];
  reviewerMemberId: string;
  reviewerName: string;
  reviewerRole: UserRole;
  remarks: string;
  reviewedAt: string;
}

export interface SponsorTransferRequest {
  id: string;
  transferId: string;
  targetMemberId: string;
  targetMemberName: string;
  targetRank: CadreRank;
  previousSponsorId: string | null;
  previousSponsorName: string;
  proposedSponsorId: string;
  proposedSponsorName: string;
  reason: string;
  status: GovernanceApprovalStatus;
  requestedByMemberId: string;
  requestedByName: string;
  requestedByRole: UserRole;
  requestedAt: string;
  decidedByMemberId?: string;
  decidedByName?: string;
  decidedByRole?: UserRole;
  decisionNote?: string;
  decidedAt?: string;
  /** Strictly true: past bookings keep their locked sponsorChainIds snapshot. */
  historicalBookingsPreserved: true;
}

export interface PromotionEvaluation {
  memberId: string;
  memberName: string;
  currentRank: CadreRank;
  nextRank: CadreRank | null;
  ruleSummary: string;
  requiredUnitType: 'VERIFIED_PLOTS' | 'DIRECT_MEMBERS' | 'MAX_RANK';
  requiredCount: number;
  requiredMemberRank?: CadreRank;
  actualCount: number;
  progressPercent: number;
  kycVerified: boolean;
  accountActive: boolean;
  isEligible: boolean;
  blockingReasons: string[];
  /** True when promoting SRED -> CC, reminding approver that CC is permanently locked to 0% commission. */
  zeroCommissionTransitionNotice: boolean;
  rewardOnRecruitmentAlone: false;
}

export interface PromotionRequestRecord {
  id: string;
  requestId: string;
  memberId: string;
  memberName: string;
  fromRank: CadreRank;
  toRank: CadreRank;
  ruleSummary: string;
  verifiedMetricCount: number;
  requiredMetricCount: number;
  status: GovernanceApprovalStatus;
  zeroCommissionAcknowledged: boolean;
  requestedByMemberId: string;
  requestedByName: string;
  requestedByRole: UserRole;
  requestedAt: string;
  decidedByMemberId?: string;
  decidedByName?: string;
  decidedByRole?: UserRole;
  decisionNote?: string;
  decidedAt?: string;
}

export interface TeamPerformanceRollup {
  memberId: string;
  memberName: string;
  rank: CadreRank;
  city: string;
  kycStatus: Member['kycStatus'];
  accountStatus: Member['accountStatus'];
  directTeamCount: number;
  indirectTeamCount: number;
  totalTeamCount: number;
  personalVerifiedPlots: number;
  personalVerifiedSales: number;
  directTeamVerifiedSales: number;
  indirectTeamVerifiedSales: number;
  combinedVerifiedTeamSales: number;
  activeTargetPlots: number;
  activeTargetValue: number;
  targetAchievementPercent: number;
}

export interface ComplianceCheckItem {
  code:
    | 'NO_RECRUITMENT_ONLY_REWARDS'
    | 'CC_COMMISSION_LOCKED_ZERO'
    | 'ACYCLIC_SPONSOR_GRAPH'
    | 'ACTIVE_VERIFIED_SPONSORS'
    | 'KYC_GATED_REWARDS';
  title: string;
  passed: boolean;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  detail: string;
}

export interface NetworkComplianceAuditResult {
  auditId: string;
  executedAt: string;
  executedBy: string;
  overallPassed: boolean;
  passCount: number;
  totalChecks: number;
  checks: ComplianceCheckItem[];
}

export interface CadreDistributionMetric {
  rank: CadreRank;
  title: string;
  count: number;
  activeCount: number;
  kycVerifiedCount: number;
  commissionEligible: boolean;
  cumulativePercent: number;
}

export interface NetworkAnalyticsSnapshot {
  scopeLabel: string;
  visibleMemberCount: number;
  activeMemberCount: number;
  kycVerifiedCount: number;
  kycPendingCount: number;
  kycRejectedCount: number;
  kycVerificationRatePercent: number;
  activeRatioPercent: number;
  maxTreeDepth: number;
  averageSpanOfControl: number;
  missingCadreGapCount: number;
  totalVerifiedSales: number;
  pendingTransfersCount: number;
  pendingPromotionsCount: number;
  cadreDistribution: CadreDistributionMetric[];
  topVerifiedPerformers: TeamPerformanceRollup[];
}

export interface NetworkAuditRecord {
  id: string;
  timestamp: string;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  action:
    | 'MEMBER_ONBOARDED'
    | 'KYC_REVIEWED'
    | 'ACCOUNT_STATUS_CHANGED'
    | 'SPONSOR_TRANSFER_REQUESTED'
    | 'SPONSOR_TRANSFER_APPROVED'
    | 'SPONSOR_TRANSFER_REJECTED'
    | 'PROMOTION_REQUESTED'
    | 'PROMOTION_APPROVED'
    | 'PROMOTION_REJECTED'
    | 'TARGET_ASSIGNED'
    | 'REWARD_PROGRESSED'
    | 'COMPLIANCE_AUDIT_RUN';
  entityRef: string;
  details: string;
}

export interface HierarchyActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}
