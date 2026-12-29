import { CadreRank } from '../../types/aja';

export const CADRE_RANK_ORDER: CadreRank[] = [
  'MM',
  'SMM',
  'DGM',
  'GM',
  'CGM',
  'DED',
  'ED',
  'SRED',
  'CC',
];

/**
 * Chapter 9 — Agent Network, Organizational Hierarchy & Promotion Management
 * Workspace-scoped Firestore collection architecture, composite index plan,
 * and immutable governance invariants.
 */

export const CHAPTER_9_SUBMODULES = [
  {
    id: '9.1',
    title: 'Agent Network & Hierarchy Architecture',
    summary:
      'Workspace-scoped Firestore models, 5-role RBAC isolation, composite index plan, and immutable sponsor invariants.',
  },
  {
    id: '9.2',
    title: 'Member Onboarding, Unique IDs & KYC Governance',
    summary:
      'Validated member onboarding with collision-safe AJA###### IDs, KYC review queue, anti-self-approval, and account lifecycle controls.',
  },
  {
    id: '9.3',
    title: 'Sponsor Mapping & Anti-Cycle Hierarchy Graph Engine',
    summary:
      'Deterministic BFS/DFS upline/downline traversal, strict anti-cycle validation, and missing-cadre differential roll-up gap detection.',
  },
  {
    id: '9.4',
    title: 'Interactive Organizational Tree & Span-of-Control',
    summary:
      'Collapsible multi-level org chart from CC to MM with role-scoped visibility, cadre/city/KYC filters, and upline inspector.',
  },
  {
    id: '9.5',
    title: 'Governed Sponsor Transfer & Reassignment Workflow',
    summary:
      'Maker-checker transfer approval restricted to Chairman/Senior Management while keeping historical booking sponsor chains immutable.',
  },
  {
    id: '9.6',
    title: 'Promotion & Rank Upgrade Eligibility Engine',
    summary:
      'Deterministic evaluation of all 8 AJA progression rules, KYC gating, anti-self-promotion, and explicit CC 0% commission confirmation.',
  },
  {
    id: '9.7',
    title: 'Team Performance, Verified Sales Roll-Ups & Targets',
    summary:
      'Personal, direct, and indirect verified sales roll-ups derived strictly from verified bookings and payments alongside period targets.',
  },
  {
    id: '9.8',
    title: 'Incentives, Recognition & Compliance Safeguards',
    summary:
      'Direct-selling compliance verification enforcing zero recruitment-only rewards, CC 0% lock, KYC gating, and anti-self-approval.',
  },
  {
    id: '9.9',
    title: 'Agent Network Analytics & Executive Directory Exports',
    summary:
      'Role-scoped cadre mix, KYC/active ratios, span-of-control depth analytics, formula-safe CSV exports, and printable statements.',
  },
] as const;

export const FIRESTORE_HIERARCHY_COLLECTIONS = {
  members: 'workspaces/{workspaceId}/members',
  kycReviews: 'workspaces/{workspaceId}/kycReviews',
  hierarchyTransfers: 'workspaces/{workspaceId}/hierarchyTransfers',
  promotionRequests: 'workspaces/{workspaceId}/promotionRequests',
  salesTargets: 'workspaces/{workspaceId}/salesTargets',
  rewardApprovals: 'workspaces/{workspaceId}/rewardApprovals',
  networkComplianceChecks: 'workspaces/{workspaceId}/networkComplianceChecks',
  hierarchyAuditLogs: 'workspaces/{workspaceId}/hierarchyAuditLogs',
} as const;

export interface HierarchyIndexSpec {
  collection: keyof typeof FIRESTORE_HIERARCHY_COLLECTIONS;
  fields: { field: string; direction: 'ASC' | 'DESC' }[];
  purpose: string;
}

export const FIRESTORE_HIERARCHY_INDEX_PLAN: HierarchyIndexSpec[] = [
  {
    collection: 'members',
    fields: [
      { field: 'parentMemberId', direction: 'ASC' },
      { field: 'rank', direction: 'ASC' },
      { field: 'accountStatus', direction: 'ASC' },
    ],
    purpose: 'Fast direct downline lookup by sponsor, cadre rank, and active account status.',
  },
  {
    collection: 'members',
    fields: [
      { field: 'kycStatus', direction: 'ASC' },
      { field: 'joiningDate', direction: 'DESC' },
    ],
    purpose: 'Compliance desk KYC review queue ordered by newest registration.',
  },
  {
    collection: 'kycReviews',
    fields: [
      { field: 'memberId', direction: 'ASC' },
      { field: 'reviewedAt', direction: 'DESC' },
    ],
    purpose: 'Chronological KYC verification history per member.',
  },
  {
    collection: 'hierarchyTransfers',
    fields: [
      { field: 'status', direction: 'ASC' },
      { field: 'requestedAt', direction: 'DESC' },
    ],
    purpose: 'Pending sponsor reassignment approval queue for Chairman and Senior Management.',
  },
  {
    collection: 'promotionRequests',
    fields: [
      { field: 'status', direction: 'ASC' },
      { field: 'toRank', direction: 'ASC' },
      { field: 'requestedAt', direction: 'DESC' },
    ],
    purpose: 'Governed rank upgrade queue grouped by target cadre.',
  },
  {
    collection: 'salesTargets',
    fields: [
      { field: 'memberId', direction: 'ASC' },
      { field: 'period', direction: 'ASC' },
    ],
    purpose: 'Member monthly, quarterly, and annual sales target lookup.',
  },
  {
    collection: 'rewardApprovals',
    fields: [
      { field: 'status', direction: 'ASC' },
      { field: 'memberId', direction: 'ASC' },
    ],
    purpose: 'Incentive eligibility and award settlement tracking.',
  },
  {
    collection: 'hierarchyAuditLogs',
    fields: [
      { field: 'action', direction: 'ASC' },
      { field: 'timestamp', direction: 'DESC' },
    ],
    purpose: 'Immutable network governance and promotion audit trail queries.',
  },
];

export const HIERARCHY_GOVERNANCE_INVARIANTS = {
  strictlyAcyclicSponsorGraph: true,
  historicalBookingSponsorChainImmutable: true,
  rewardOnRecruitmentAlone: false,
  ccCommissionLockedZero: true,
  antiSelfApprovalEnforced: true,
  kycRequiredForPromotion: true,
  aiPromotionOrTransferAuthorityAllowed: false,
} as const;
