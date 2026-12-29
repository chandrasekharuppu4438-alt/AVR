import { Lead, UserRole } from './aja';

// ============================================================================
// Chapter 6: Customer Management & Advanced CRM Domain Types
// Reuses workspace-scoped Firebase-first architecture and existing Lead/Member/Venture/Plot models.
// ============================================================================

export type CustomerClassification =
  | 'NEW'
  | 'ACTIVE'
  | 'QUALIFIED'
  | 'HIGH_PRIORITY'
  | 'REPEAT'
  | 'CONVERTED'
  | 'INACTIVE';

export type CommunicationPreference =
  | 'PHONE'
  | 'WHATSAPP'
  | 'SMS'
  | 'EMAIL'
  | 'IN_PERSON';

export type PaymentPreference =
  | 'FULL_PAYMENT'
  | 'INSTALLMENTS'
  | 'HOME_LOAN'
  | 'FLEXIBLE';

export type PurchasePurpose =
  | 'SELF_USE'
  | 'INVESTMENT'
  | 'RETIREMENT'
  | 'COMMERCIAL'
  | 'FAMILY_GIFT';

export type PurchaseTimeframe =
  | 'IMMEDIATE_0_30_DAYS'
  | 'SHORT_1_3_MONTHS'
  | 'MEDIUM_3_6_MONTHS'
  | 'LONG_6_PLUS_MONTHS'
  | 'EXPLORING';

export interface CustomerPropertyRequirements {
  interestedVentureId?: string;
  interestedPlotId?: string;
  interestedPlotNumber?: string;
  propertyCategory: string;
  preferredLocation: string;
  plotSizeSqYdMin?: number;
  plotSizeSqYdMax?: number;
  budgetMin: number;
  budgetMax: number;
  paymentPreference: PaymentPreference;
  purchasePurpose: PurchasePurpose;
  purchaseTimeframe: PurchaseTimeframe;
}

export interface CustomerDocumentRef {
  id: string;
  label: string;
  fileName: string;
  mimeType: string;
  accessScope: 'PRIVATE_CRM_STAFF' | 'AUTHORIZED_CUSTOMER_SELF';
  uploadedByMemberId: string;
  uploadedAt: string;
  storageStatus: 'METADATA_ONLY_PENDING_STORAGE';
}

export interface CRMConsent {
  customerId: string;
  marketingOptIn: boolean;
  phoneAllowed: boolean;
  whatsappAllowed: boolean;
  smsAllowed: boolean;
  emailAllowed: boolean;
  preferredChannel: CommunicationPreference;
  consentCapturedAt: string;
  consentSource: string;
  updatedBy: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  customerId: string;
  workspaceId: string;
  fullName: string;
  mobile: string;
  normalizedMobile: string;
  alternateMobile?: string;
  email: string;
  normalizedEmail: string;
  preferredLanguage: string;
  city: string;
  district: string;
  communicationPreference: CommunicationPreference;
  requirements: CustomerPropertyRequirements;
  classification: CustomerClassification;
  assignedAgentId: string | null;
  assignedManagerId: string | null;
  linkedLeadIds: string[];
  linkedBookingIds: string[];
  documents: CustomerDocumentRef[];
  consent: CRMConsent;
  tags: string[];
  version: number;
  archived: boolean;
  archivedAt?: string;
  archivedBy?: string;
  archiveReason?: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// 6.3 Lead Capture & Enquiry Management
// ============================================================================

export type CrmLeadSource =
  | 'COMPANY_WEBSITE'
  | 'VENTURE_ENQUIRY'
  | 'PROPERTY_ENQUIRY'
  | 'RECOMMENDATION_ENQUIRY'
  | 'EMI_PLANNER_ENQUIRY'
  | 'AGENT_REFERRAL'
  | 'CUSTOMER_REFERRAL'
  | 'WALK_IN'
  | 'TELEPHONE'
  | 'CAMPAIGN'
  | 'SOCIAL_MEDIA'
  | 'OTHER';

export type LeadSubmissionState =
  | 'LOCAL_QUEUE_ONLY'
  | 'PENDING'
  | 'ACCEPTED'
  | 'FAILED'
  | 'RETRYABLE';

export type CrmPipelineStage =
  | 'NEW'
  | 'CONTACT_PENDING'
  | 'CONTACTED'
  | 'QUALIFIED'
  | 'REQUIREMENT_COLLECTED'
  | 'SITE_VISIT_SCHEDULED'
  | 'SITE_VISIT_COMPLETED'
  | 'NEGOTIATION'
  | 'BOOKING_IN_PROGRESS'
  | 'CONVERTED'
  | 'ON_HOLD'
  | 'LOST';

export type LeadPriorityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface StageHistoryEntry {
  fromStage: CrmPipelineStage | null;
  toStage: CrmPipelineStage;
  changedByMemberId: string;
  changedByName: string;
  changedByRole: UserRole;
  changedAt: string;
  reason?: string;
  via: 'STAGE_ACTION' | 'DRAG_AND_DROP' | 'SYSTEM_INIT';
}

export interface LeadReferralAttribution {
  sourceType: 'AGENT_REFERRAL' | 'CUSTOMER_REFERRAL' | 'NONE';
  referrerId?: string;
  referrerName?: string;
  /** Strictly false: referrals never assume commission entitlement until verified plot sale & payment */
  commissionEntitlementAssumed: false;
}

export interface LeadAttachmentRef {
  id: string;
  fileName: string;
  label: string;
  accessScope: 'PRIVATE_CRM_STAFF';
  addedBy: string;
  addedAt: string;
}

export interface CrmLeadMeta {
  leadId: string;
  customerId: string;
  crmSource: CrmLeadSource;
  crmStage: CrmPipelineStage;
  stageEnteredAt: string;
  firstContactedAt?: string;
  stageHistory: StageHistoryEntry[];
  requirementSummary: string;
  budgetMin?: number;
  budgetMax?: number;
  purchaseTimeframe: PurchaseTimeframe;
  priorityOverride?: LeadPriorityLevel;
  lostReason?: string;
  convertedBookingId?: string;
  referralAttribution: LeadReferralAttribution;
  submissionState: LeadSubmissionState;
  idempotencyKey: string;
  attachments: LeadAttachmentRef[];
  assignedManagerId: string | null;
  version: number;
  updatedAt: string;
}

export interface EnrichedCrmLead extends Lead {
  meta: CrmLeadMeta;
  customer?: Customer;
}

// ============================================================================
// 6.4 Lead Assignment & Agent Allocation
// ============================================================================

export type AllocationMode = 'MANUAL' | 'WORKLOAD' | 'ROUND_ROBIN';

export interface LeadAssignmentRecord {
  id: string;
  assignmentId: string;
  leadId: string;
  customerId: string;
  previousAgentId: string | null;
  newAgentId: string;
  assignedByMemberId: string;
  assignedByName: string;
  assignedByRole: UserRole;
  allocationMode: AllocationMode;
  reason: string;
  notes: string;
  requiresApproval: boolean;
  approvalStatus: 'AUTO_APPROVED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  approvedByMemberId?: string;
  timestamp: string;
  /** Enforces business rule: assignment never triggers commission */
  commissionAwarded: false;
}

export interface AgentAvailabilityConfig {
  memberId: string;
  availableForLeads: boolean;
  maxActiveLeads: number;
  lastAssignedAt?: string;
}

// ============================================================================
// 6.5 Priority, SLA & Segmentation
// ============================================================================

export interface PriorityReasonFactor {
  rule: string;
  points: number;
  explanation: string;
}

export interface LeadPriorityAssessment {
  score: number;
  level: LeadPriorityLevel;
  reasons: PriorityReasonFactor[];
  protectedAttributesExcluded: true;
}

export interface CrmSlaConfig {
  firstContactHours: number;
  unassignedHours: number;
  stageStaleDays: number;
  overdueFollowUpGraceHours: number;
  configuredByLabel: string;
  isOfficialBusinessSla: false;
  updatedAt: string;
}

export interface LeadAgeingMetrics {
  hoursSinceEnquiry: number;
  daysSinceEnquiry: number;
  hoursToFirstContact: number | null;
  daysInCurrentStage: number;
  hoursUnassigned: number;
  overdueFollowUpHours: number;
  isFirstContactBreach: boolean;
  isUnassignedBreach: boolean;
  isStageStale: boolean;
  isFollowUpOverdue: boolean;
}

export type SegmentDimension =
  | 'BUDGET'
  | 'LOCATION'
  | 'PROPERTY_CATEGORY'
  | 'PURCHASE_TIMELINE'
  | 'LEAD_STATUS'
  | 'ENGAGEMENT'
  | 'SITE_VISIT_HISTORY';

export interface CustomerSegmentDefinition {
  id: string;
  name: string;
  dimension: SegmentDimension;
  description: string;
}

// ============================================================================
// 6.6 Follow-ups & Communication Management
// ============================================================================

export type FollowUpCategory =
  | 'PHONE_CALL'
  | 'WHATSAPP'
  | 'SMS'
  | 'EMAIL'
  | 'PERSONAL_MEETING'
  | 'VIDEO_MEETING'
  | 'SITE_VISIT_FOLLOW_UP'
  | 'PAYMENT_FOLLOW_UP'
  | 'OTHER';

export type FollowUpStatus = 'SCHEDULED' | 'COMPLETED' | 'RESCHEDULED' | 'CANCELLED';

export interface FollowUpRecord {
  id: string;
  followUpId: string;
  customerId: string;
  leadId: string;
  ownerAgentId: string;
  category: FollowUpCategory;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  priority: LeadPriorityLevel;
  status: FollowUpStatus;
  notes: string;
  outcome?: string;
  nextActionRecommendation?: string;
  rescheduleCount: number;
  cancellationReason?: string;
  completedAt?: string;
  createdByMemberId: string;
  createdAt: string;
  updatedAt: string;
}

export type CommunicationTemplateType =
  | 'NEW_ENQUIRY_ACK'
  | 'PROPERTY_DETAILS_SHARE'
  | 'SITE_VISIT_CONFIRMATION'
  | 'SITE_VISIT_REMINDER'
  | 'POST_VISIT_FEEDBACK'
  | 'FOLLOW_UP_REMINDER'
  | 'BOOKING_PROCESS_INFO';

export interface CommunicationTemplate {
  id: string;
  type: CommunicationTemplateType;
  name: string;
  channel: 'WHATSAPP' | 'SMS' | 'EMAIL';
  subject?: string;
  body: string;
  approvedWording: boolean;
  placeholders: string[];
}

export type ProviderDeliveryStatus =
  | 'PROVIDER_NOT_CONFIGURED'
  | 'QUEUED_FOR_PROVIDER'
  | 'PROVIDER_CONFIRMED_SENT'
  | 'PROVIDER_CONFIRMED_DELIVERED'
  | 'PROVIDER_FAILED';

export interface CommunicationDispatchResult {
  channel: 'WHATSAPP' | 'SMS' | 'EMAIL';
  providerName: string;
  configured: boolean;
  status: ProviderDeliveryStatus;
  message: string;
  timestamp: string;
}

// ============================================================================
// 6.7 Site Visit Scheduling & Management
// ============================================================================

export type SiteVisitStatus =
  | 'REQUESTED'
  | 'CONFIRMED'
  | 'RESCHEDULED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

export type SiteVisitOutcome =
  | 'INTERESTED'
  | 'HIGHLY_INTERESTED'
  | 'NEEDS_ANOTHER_VISIT'
  | 'PRICE_NEGOTIATION_REQUIRED'
  | 'NOT_INTERESTED'
  | 'DECISION_PENDING';

export interface SiteVisitRecord {
  id: string;
  visitId: string;
  customerId: string;
  leadId?: string;
  ventureId: string;
  plotId?: string;
  plotNumber?: string;
  assignedAgentId: string;
  visitDate: string; // YYYY-MM-DD
  visitTime: string; // HH:mm
  meetingPoint: string;
  instructions: string;
  customerConfirmed: boolean;
  customerConfirmedAt?: string;
  reminderNoted: boolean;
  status: SiteVisitStatus;
  rescheduleCount: number;
  cancellationReason?: string;
  feedback?: string;
  interestRating?: 1 | 2 | 3 | 4 | 5;
  outcome?: SiteVisitOutcome;
  generatedFollowUpId?: string;
  requestedByRole: UserRole;
  createdAt: string;
  updatedAt: string;
  /** Strictly false: site visits never auto-create bookings or payments */
  autoCreatesBookingOrPayment: false;
}

// ============================================================================
// 6.8 Customer Interaction History & Immutable Audit
// ============================================================================

export type CustomerInteractionType =
  | 'CUSTOMER_REGISTERED'
  | 'ENQUIRY_RECEIVED'
  | 'LEAD_CREATED'
  | 'LEAD_ASSIGNED'
  | 'LEAD_REASSIGNED'
  | 'AGENT_CONTACT'
  | 'REQUIREMENT_UPDATED'
  | 'PROPERTY_VIEWED_CRM'
  | 'FOLLOW_UP_SCHEDULED'
  | 'FOLLOW_UP_COMPLETED'
  | 'SITE_VISIT_SCHEDULED'
  | 'SITE_VISIT_COMPLETED'
  | 'NEGOTIATION_STARTED'
  | 'BOOKING_INITIATED'
  | 'BOOKING_VERIFIED'
  | 'LEAD_LOST'
  | 'PROFILE_ARCHIVED'
  | 'PROFILE_RESTORED';

export interface CustomerInteractionRecord {
  id: string;
  interactionId: string;
  customerId: string;
  leadId?: string;
  relatedEntityType?: 'CUSTOMER' | 'LEAD' | 'FOLLOW_UP' | 'SITE_VISIT' | 'BOOKING' | 'PLOT';
  relatedEntityRef?: string;
  type: CustomerInteractionType;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  summary: string;
  internalNotes?: string;
  customerVisibleNote?: string;
  customerVisibleAuthorized?: boolean;
  attachmentRefs?: string[];
  previousValue?: string;
  newValue?: string;
  reason?: string;
  timestamp: string;
  immutable: true;
}

export interface CrmAuditRecord {
  id: string;
  auditId: string;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetType: 'CUSTOMER' | 'LEAD' | 'ASSIGNMENT' | 'FOLLOW_UP' | 'SITE_VISIT' | 'IMPORT' | 'SLA' | 'CONSENT';
  targetId: string;
  previousValue?: string;
  newValue?: string;
  reason?: string;
  timestamp: string;
  immutable: true;
}

// ============================================================================
// Notifications & Import Jobs
// ============================================================================

export type CrmNotificationType =
  | 'LEAD_ASSIGNED'
  | 'LEAD_REASSIGNED'
  | 'FOLLOW_UP_DUE'
  | 'FOLLOW_UP_OVERDUE'
  | 'SITE_VISIT_CONFIRMED'
  | 'SITE_VISIT_CHANGED'
  | 'LEAD_STATUS_CHANGED'
  | 'MANAGEMENT_ALERT';

export interface CRMNotification {
  id: string;
  notificationId: string;
  type: CrmNotificationType;
  channel: 'IN_APP';
  externalDeliverySent: false;
  recipientMemberId: string;
  title: string;
  message: string;
  relatedRef?: string;
  read: boolean;
  createdAt: string;
}

export interface CRMImportJob {
  id: string;
  importJobId: string;
  entityType: 'CUSTOMER' | 'LEAD';
  fileName: string;
  totalRows: number;
  importedRows: number;
  skippedDuplicateRows: number;
  errorRows: number;
  fieldMapping: Record<string, string>;
  executedByMemberId: string;
  executedByName: string;
  executedAt: string;
  status: 'COMPLETED' | 'COMPLETED_WITH_WARNINGS' | 'FAILED';
}

export interface DuplicateCandidate {
  entityType: 'CUSTOMER' | 'LEAD';
  recordId: string;
  displayName: string;
  mobile: string;
  email: string;
  matchedFields: ('PHONE' | 'EMAIL' | 'NAME')[];
  confidence: 'HIGH' | 'MEDIUM';
}
