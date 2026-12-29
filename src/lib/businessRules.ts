import { CadreRank } from '../types/aja';

export interface PromotionRule {
  fromRank: CadreRank;
  toRank: CadreRank;
  requiredUnitType: 'VERIFIED_PLOTS' | 'DIRECT_MEMBERS';
  requiredCount: number;
  requiredMemberRank?: CadreRank;
  summary: string;
  requiresAdminApproval: boolean;
  rewardOnRecruitmentAlone: false;
}

/**
 * Governance & policy invariants for AJA Real Estate.
 * Pending business-owner confirmation flags are intentionally locked to safe defaults.
 */
export const AJA_POLICY_FLAGS = {
  sameRankUplineCommissionEnabled: false,
  ccCommissionLockedZero: true,
  maxPoolDistributionPercent: 100,
  partialPaymentProportional: true,
  aiFinancialApprovalAllowed: false,
  deterministicCalculationsOnly: true,
  legalComplianceReviewRequired: true,
} as const;

export const PROMOTION_RULES: PromotionRule[] = [
  {
    fromRank: 'MM',
    toRank: 'SMM',
    requiredUnitType: 'VERIFIED_PLOTS',
    requiredCount: 3,
    summary: '3 verified plot sales',
    requiresAdminApproval: true,
    rewardOnRecruitmentAlone: false,
  },
  {
    fromRank: 'SMM',
    toRank: 'DGM',
    requiredUnitType: 'DIRECT_MEMBERS',
    requiredCount: 3,
    requiredMemberRank: 'MM',
    summary: '3 qualified MMs',
    requiresAdminApproval: true,
    rewardOnRecruitmentAlone: false,
  },
  {
    fromRank: 'DGM',
    toRank: 'GM',
    requiredUnitType: 'DIRECT_MEMBERS',
    requiredCount: 3,
    requiredMemberRank: 'SMM',
    summary: '3 qualified SMMs',
    requiresAdminApproval: true,
    rewardOnRecruitmentAlone: false,
  },
  {
    fromRank: 'GM',
    toRank: 'CGM',
    requiredUnitType: 'DIRECT_MEMBERS',
    requiredCount: 2,
    requiredMemberRank: 'GM',
    summary: '2 qualified GMs',
    requiresAdminApproval: true,
    rewardOnRecruitmentAlone: false,
  },
  {
    fromRank: 'CGM',
    toRank: 'DED',
    requiredUnitType: 'DIRECT_MEMBERS',
    requiredCount: 2,
    requiredMemberRank: 'CGM',
    summary: '2 qualified CGMs',
    requiresAdminApproval: true,
    rewardOnRecruitmentAlone: false,
  },
  {
    fromRank: 'DED',
    toRank: 'ED',
    requiredUnitType: 'DIRECT_MEMBERS',
    requiredCount: 2,
    requiredMemberRank: 'DED',
    summary: '2 qualified DEDs',
    requiresAdminApproval: true,
    rewardOnRecruitmentAlone: false,
  },
  {
    fromRank: 'ED',
    toRank: 'SRED',
    requiredUnitType: 'DIRECT_MEMBERS',
    requiredCount: 1,
    requiredMemberRank: 'ED',
    summary: '1 qualified ED',
    requiresAdminApproval: true,
    rewardOnRecruitmentAlone: false,
  },
  {
    fromRank: 'SRED',
    toRank: 'CC',
    requiredUnitType: 'DIRECT_MEMBERS',
    requiredCount: 1,
    requiredMemberRank: 'SRED',
    summary: '1 qualified Sr ED (0% Commission Executive Council)',
    requiresAdminApproval: true,
    rewardOnRecruitmentAlone: false,
  },
];

export const PENDING_BUSINESS_DECISIONS = [
  {
    id: 'DEC-01',
    topic: 'Same-Rank Upline Commission Policy',
    currentDefault: 'Disabled (0% duplicate payout)',
    ownerAction: 'Confirm whether same-rank uplines remain excluded or receive an override from retained company margin.',
    status: 'PENDING_CONFIRMATION' as const,
  },
  {
    id: 'DEC-02',
    topic: 'Indian Legal, RERA & Direct-Selling Review',
    currentDefault: 'Mandatory gate prior to live disbursement',
    ownerAction: 'Obtain written Indian legal counsel review covering AP RERA project/agent filings and direct-selling regulations.',
    status: 'PENDING_CONFIRMATION' as const,
  },
  {
    id: 'DEC-03',
    topic: 'TDS & GST Settlement Rates',
    currentDefault: '5% illustrative TDS withholding',
    ownerAction: 'Confirm applicable PAN/non-PAN TDS section, GST invoicing rules, and CA-approved payout cycle.',
    status: 'PENDING_CONFIRMATION' as const,
  },
  {
    id: 'DEC-04',
    topic: 'Production Backend Database Consolidation',
    currentDefault: 'Firebase Firestore (single authoritative cloud database)',
    ownerAction: 'Resolved (Ch. 2 Architecture): Standardized on Firebase-first Firestore without introducing MongoDB Atlas as a duplicate store. Trusted Admin SDK financial backend requires upgrading from Starter Tier or running on a user-owned GCP project.',
    status: 'RESOLVED' as const,
  },
];
