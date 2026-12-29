import { UserRole } from './aja';

export type GovernanceSubView =
  | 'compliance'
  | 'privacy'
  | 'notifications'
  | 'executive-bi'
  | 'audit-explorer';

export type StatutoryFilingStatus =
  | 'VERIFIED'
  | 'IN_REVIEW'
  | 'PENDING_COUNSEL'
  | 'EXPIRED'
  | 'NOT_APPLICABLE';

export interface LegalComplianceRecord {
  id: string;
  recordCode: string;
  ventureId: string | null;
  ventureName: string;
  category:
    | 'RERA_REGISTRATION'
    | 'LAYOUT_APPROVAL'
    | 'LINK_TITLE_DEED'
    | 'DIRECT_SELLING_REVIEW'
    | 'TAX_STATUTORY_POLICY'
    | 'DPDP_PRIVACY_POLICY';
  referenceNumber: string;
  authority: string;
  status: StatutoryFilingStatus;
  expiryDate: string | null;
  /** Strictly false unless backed by verified legal counsel / authority filing */
  statutoryCertificateClaimed: boolean;
  notes: string;
  lastReviewedBy: string;
  lastReviewedRole: UserRole;
  lastReviewedAt: string;
}

export type PrivacyRequestType = 'ACCESS_EXPORT' | 'CORRECTION' | 'ERASURE' | 'CONSENT_WITHDRAWAL';
export type PrivacyRequestStatus = 'SUBMITTED' | 'IN_REVIEW' | 'COMPLETED' | 'RETAINED_BY_LAW';

export interface PrivacyDataRequest {
  id: string;
  requestId: string;
  subjectName: string;
  subjectContact: string;
  subjectRole: UserRole;
  requestType: PrivacyRequestType;
  status: PrivacyRequestStatus;
  reason: string;
  /** Financial, RERA, and tax ledgers cannot be hard-deleted during statutory retention period */
  statutoryRetentionProtected: boolean;
  resolutionNote?: string;
  createdAt: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface NotificationTemplateSpec {
  templateId: string;
  channel: 'IN_APP' | 'EMAIL' | 'SMS' | 'WHATSAPP';
  category: 'BOOKING' | 'PAYMENT' | 'COMMISSION' | 'PAYOUT' | 'KYC' | 'PROMOTION' | 'COMPLIANCE';
  title: string;
  requiresExplicitConsent: boolean;
  bodyPreview: string;
}

export interface OmnichannelProviderStatus {
  channel: 'EMAIL' | 'SMS' | 'WHATSAPP' | 'PUSH';
  status: 'PROVIDER_NOT_CONFIGURED';
  requiredEnvVars: string[];
  detail: string;
}

export interface VentureBiMetricRow {
  ventureId: string;
  ventureCode: string;
  ventureName: string;
  district: string;
  reraNumber: string;
  totalPlots: number;
  availablePlots: number;
  reservedPlots: number;
  soldPlots: number;
  sellThroughPercent: number;
  bookingsCount: number;
  agreementValueInr: number;
  verifiedCollectedInr: number;
  collectionEfficiencyPercent: number;
  commissionLiabilityInr: number;
}

export interface ExecutiveBiSnapshot {
  generatedAt: string;
  scopeLabel: string;
  totalVentures: number;
  totalPlots: number;
  soldPlots: number;
  reservedPlots: number;
  availablePlots: number;
  totalLeads: number;
  convertedLeads: number;
  leadConversionPercent: number;
  totalBookings: number;
  totalAgreementValueInr: number;
  totalVerifiedCollectionsInr: number;
  collectionRatioPercent: number;
  totalCommissionLiabilityInr: number;
  activeVerifiedAgents: number;
  kycVerifiedPercent: number;
  pendingComplianceGates: number;
  ventureRows: VentureBiMetricRow[];
}

export interface GovernanceAuditSummary {
  totalEntries: number;
  uniqueActions: number;
  integrityChecksum: string;
  latestTimestamp: string | null;
}

export interface GovernanceActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}
