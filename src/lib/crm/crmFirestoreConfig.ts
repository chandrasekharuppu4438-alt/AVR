import { Lead } from '../../types/aja';
import { CrmLeadSource, CrmPipelineStage } from '../../types/crm';

export interface Chapter6SubmoduleSpec {
  code: string;
  title: string;
  deliverable: string;
  status: 'COMPLETE';
  keyPoints: string[];
}

export const CHAPTER_6_SUBMODULES: Chapter6SubmoduleSpec[] = [
  {
    code: '6.1',
    title: 'Customer Management Architecture',
    deliverable: 'docs/CRM_ARCHITECTURE.md',
    status: 'COMPLETE',
    keyPoints: [
      'Workspace-scoped Firebase-first CRM repository reusing existing Auth & Firestore conventions',
      'Role-scoped service layer, record versioning, consent management, and immutable audit trail',
      'Composite index plan and strict tenant isolation without weakening firestore.rules',
    ],
  },
  {
    code: '6.2',
    title: 'Customer Registration and Profile Management',
    deliverable: 'docs/CUSTOMER_PROFILE_MANAGEMENT.md',
    status: 'COMPLETE',
    keyPoints: [
      'Complete Personal, Property Requirement, Classification, Consent, and Document metadata profile',
      'Phone & email normalization with manual staff-reviewed duplicate detection (zero auto-merge)',
      'Create, edit, search, filter, segment, archive, and restore customer workflows',
    ],
  },
  {
    code: '6.3',
    title: 'Lead Capture and Enquiry Management',
    deliverable: 'docs/LEAD_CAPTURE_AND_ENQUIRY_MANAGEMENT.md',
    status: 'COMPLETE',
    keyPoints: [
      '12 acquisition channels with automatic Lead ID, validation, and customer/venture/plot linking',
      'Referral source capture explicitly decoupling referrals from commission entitlement',
      'Submission states, idempotency keys, duplicate enquiry detection, and authorized CSV import/export',
    ],
  },
  {
    code: '6.4',
    title: 'Lead Assignment and Agent Allocation',
    deliverable: 'docs/LEAD_ASSIGNMENT_AND_AGENT_ALLOCATION.md',
    status: 'COMPLETE',
    keyPoints: [
      'Implements Chairman -> Senior Management -> Managers -> Agents hierarchy allocation controls',
      'Manual, Workload-balanced, and Round-Robin modes with agent availability & capacity limits',
      'Blocks inactive agents, cross-team breaches, and dual owners; immutable assignment history',
    ],
  },
  {
    code: '6.5',
    title: 'Lead Status and Advanced Sales Pipeline',
    deliverable: 'docs/CRM_SALES_PIPELINE.md',
    status: 'COMPLETE',
    keyPoints: [
      '12-stage Kanban pipeline from New through Booking In Progress, Converted, On Hold, and Lost',
      'Drag-and-drop invokes the exact same validated transition & permission service as stage controls',
      'Lead ageing, configurable SLA thresholds, explainable priority scoring, and lost-reason tracking',
    ],
  },
  {
    code: '6.6',
    title: 'Customer Follow-ups and Communication Management',
    deliverable: 'docs/CUSTOMER_FOLLOW_UP_AND_COMMUNICATION.md',
    status: 'COMPLETE',
    keyPoints: [
      '9 follow-up categories with Overdue, Today, Upcoming, Calendar, and History views',
      '7 configurable approved communication templates honoring customer consent preferences',
      'Honest WhatsApp, SMS, and Email provider adapter interfaces with zero simulated delivery',
    ],
  },
  {
    code: '6.7',
    title: 'Site Visit Scheduling and Management',
    deliverable: 'docs/SITE_VISIT_MANAGEMENT.md',
    status: 'COMPLETE',
    keyPoints: [
      'Daily, weekly, calendar, agent-wise, and venture-wise visit schedules with conflict detection',
      '6 statuses, 6 visit outcomes, interest rating, feedback, and 1-click next follow-up creation',
      'Strict safeguard ensuring site visits never auto-create bookings or financial transactions',
    ],
  },
  {
    code: '6.8',
    title: 'Customer Interaction History and Activity Tracking',
    deliverable: 'docs/CUSTOMER_INTERACTION_HISTORY.md',
    status: 'COMPLETE',
    keyPoints: [
      'Chronological customer & lead journey timeline covering all 16 lifecycle activity events',
      'Date & category filters, internal vs explicitly authorized customer-visible notes',
      'Immutable, non-editable CRM audit log recording actor, action, target, before/after, and reason',
    ],
  },
  {
    code: '6.9',
    title: 'CRM Analytics and Performance Dashboard',
    deliverable: 'docs/CRM_ANALYTICS.md',
    status: 'COMPLETE',
    keyPoints: [
      'Role-scoped Customer, Lead, Pipeline, Agent, Site Visit, and Source analytics from real records',
      '8 dedicated CRM operational reports separated cleanly from commission/financial reconciliation',
      'Date, manager, agent, venture, and source filters with CSV export, print view, and empty states',
    ],
  },
];

export interface FirestoreCrmCollectionSpec {
  entity: string;
  path: string;
  liveRuleStatus: 'ACTIVE_DEPLOYED' | 'PLANNED_WORKSPACE_SUBCOLLECTION';
  ownershipKey: 'ownerId';
  publicAccess: 'NONE';
  anonymousWrite: 'DENIED';
  trustedServerOps: string;
}

export const FIRESTORE_CRM_COLLECTIONS: FirestoreCrmCollectionSpec[] = [
  {
    entity: 'Lead',
    path: '/workspaces/{workspaceId}/leads/{leadId}',
    liveRuleStatus: 'ACTIVE_DEPLOYED',
    ownershipKey: 'ownerId',
    publicAccess: 'NONE',
    anonymousWrite: 'DENIED',
    trustedServerOps: 'Public enquiry ingestion via rate-limited /api/v1/leads with idempotency key',
  },
  {
    entity: 'AuditLog',
    path: '/workspaces/{workspaceId}/auditLogs/{auditId}',
    liveRuleStatus: 'ACTIVE_DEPLOYED',
    ownershipKey: 'ownerId',
    publicAccess: 'NONE',
    anonymousWrite: 'DENIED',
    trustedServerOps: 'Append-only immutable audit trail (update & delete denied in live rules)',
  },
  {
    entity: 'Customer',
    path: '/workspaces/{workspaceId}/customers/{customerId}',
    liveRuleStatus: 'PLANNED_WORKSPACE_SUBCOLLECTION',
    ownershipKey: 'ownerId',
    publicAccess: 'NONE',
    anonymousWrite: 'DENIED',
    trustedServerOps: 'Transactional duplicate-checked creation, archival, and customer-portal self projection',
  },
  {
    entity: 'LeadAssignment',
    path: '/workspaces/{workspaceId}/leadAssignments/{assignmentId}',
    liveRuleStatus: 'PLANNED_WORKSPACE_SUBCOLLECTION',
    ownershipKey: 'ownerId',
    publicAccess: 'NONE',
    anonymousWrite: 'DENIED',
    trustedServerOps: 'Atomic owner transfer & immutable assignment ledger via Firestore transaction',
  },
  {
    entity: 'FollowUp',
    path: '/workspaces/{workspaceId}/followUps/{followUpId}',
    liveRuleStatus: 'PLANNED_WORKSPACE_SUBCOLLECTION',
    ownershipKey: 'ownerId',
    publicAccess: 'NONE',
    anonymousWrite: 'DENIED',
    trustedServerOps: 'Scoped agent/team follow-up scheduling & reminder dispatch via configured providers',
  },
  {
    entity: 'SiteVisit',
    path: '/workspaces/{workspaceId}/siteVisits/{visitId}',
    liveRuleStatus: 'PLANNED_WORKSPACE_SUBCOLLECTION',
    ownershipKey: 'ownerId',
    publicAccess: 'NONE',
    anonymousWrite: 'DENIED',
    trustedServerOps: 'Conflict-checked visit booking & customer self-request intake (never creates booking/payment)',
  },
  {
    entity: 'CustomerInteraction',
    path: '/workspaces/{workspaceId}/customerInteractions/{interactionId}',
    liveRuleStatus: 'PLANNED_WORKSPACE_SUBCOLLECTION',
    ownershipKey: 'ownerId',
    publicAccess: 'NONE',
    anonymousWrite: 'DENIED',
    trustedServerOps: 'Append-only chronological customer journey events with internal-note isolation',
  },
  {
    entity: 'CRMNotification',
    path: '/workspaces/{workspaceId}/crmNotifications/{notificationId}',
    liveRuleStatus: 'PLANNED_WORKSPACE_SUBCOLLECTION',
    ownershipKey: 'ownerId',
    publicAccess: 'NONE',
    anonymousWrite: 'DENIED',
    trustedServerOps: 'Recipient-scoped in-app alerts separated from external SMS/Email/WhatsApp',
  },
  {
    entity: 'CRMImportJob',
    path: '/workspaces/{workspaceId}/crmImportJobs/{importJobId}',
    liveRuleStatus: 'PLANNED_WORKSPACE_SUBCOLLECTION',
    ownershipKey: 'ownerId',
    publicAccess: 'NONE',
    anonymousWrite: 'DENIED',
    trustedServerOps: 'Server-validated batch CSV import with duplicate preview & audit record',
  },
  {
    entity: 'CRMConsent',
    path: '/workspaces/{workspaceId}/crmConsents/{customerId}',
    liveRuleStatus: 'PLANNED_WORKSPACE_SUBCOLLECTION',
    ownershipKey: 'ownerId',
    publicAccess: 'NONE',
    anonymousWrite: 'DENIED',
    trustedServerOps: 'Consent version history enforced before any external communication adapter call',
  },
];

export interface FirestoreCompositeIndexSpec {
  collectionGroup: string;
  fields: { fieldPath: string; order: 'ASCENDING' | 'DESCENDING' }[];
  purpose: string;
}

export const FIRESTORE_CRM_INDEX_PLAN: FirestoreCompositeIndexSpec[] = [
  {
    collectionGroup: 'customers',
    fields: [
      { fieldPath: 'ownerId', order: 'ASCENDING' },
      { fieldPath: 'archived', order: 'ASCENDING' },
      { fieldPath: 'classification', order: 'ASCENDING' },
      { fieldPath: 'updatedAt', order: 'DESCENDING' },
    ],
    purpose: 'Active customer directory filtered by classification with deterministic pagination',
  },
  {
    collectionGroup: 'customers',
    fields: [
      { fieldPath: 'ownerId', order: 'ASCENDING' },
      { fieldPath: 'normalizedMobile', order: 'ASCENDING' },
    ],
    purpose: 'Fast duplicate phone lookup prior to customer registration or CSV import',
  },
  {
    collectionGroup: 'leads',
    fields: [
      { fieldPath: 'ownerId', order: 'ASCENDING' },
      { fieldPath: 'assignedAgentId', order: 'ASCENDING' },
      { fieldPath: 'status', order: 'ASCENDING' },
      { fieldPath: 'updatedAt', order: 'DESCENDING' },
    ],
    purpose: 'Agent-wise and team-wise pipeline queries and workload counts',
  },
  {
    collectionGroup: 'leads',
    fields: [
      { fieldPath: 'ownerId', order: 'ASCENDING' },
      { fieldPath: 'ventureId', order: 'ASCENDING' },
      { fieldPath: 'source', order: 'ASCENDING' },
      { fieldPath: 'createdAt', order: 'DESCENDING' },
    ],
    purpose: 'Venture and lead source analytics with date-range filtering',
  },
  {
    collectionGroup: 'followUps',
    fields: [
      { fieldPath: 'ownerId', order: 'ASCENDING' },
      { fieldPath: 'ownerAgentId', order: 'ASCENDING' },
      { fieldPath: 'status', order: 'ASCENDING' },
      { fieldPath: 'scheduledDate', order: 'ASCENDING' },
    ],
    purpose: 'Overdue, Today, and Upcoming follow-up queues per agent',
  },
  {
    collectionGroup: 'siteVisits',
    fields: [
      { fieldPath: 'ownerId', order: 'ASCENDING' },
      { fieldPath: 'assignedAgentId', order: 'ASCENDING' },
      { fieldPath: 'visitDate', order: 'ASCENDING' },
      { fieldPath: 'visitTime', order: 'ASCENDING' },
    ],
    purpose: 'Agent daily/weekly site visit calendar and conflict detection',
  },
  {
    collectionGroup: 'siteVisits',
    fields: [
      { fieldPath: 'ownerId', order: 'ASCENDING' },
      { fieldPath: 'ventureId', order: 'ASCENDING' },
      { fieldPath: 'status', order: 'ASCENDING' },
      { fieldPath: 'visitDate', order: 'ASCENDING' },
    ],
    purpose: 'Venture-wise site visit schedule and completion reporting',
  },
  {
    collectionGroup: 'customerInteractions',
    fields: [
      { fieldPath: 'ownerId', order: 'ASCENDING' },
      { fieldPath: 'customerId', order: 'ASCENDING' },
      { fieldPath: 'timestamp', order: 'DESCENDING' },
    ],
    purpose: 'Chronological customer journey timeline',
  },
];

/**
 * Maps 12-stage CRM pipeline states back to the 5-value enum currently enforced in live firestore.rules
 * so existing two-way Firestore cloud sync remains 100% compatible without weakening rules.
 */
export function mapCrmStageToFirestoreLeadStatus(stage: CrmPipelineStage): Lead['status'] {
  switch (stage) {
    case 'NEW':
    case 'CONTACT_PENDING':
      return 'NEW';
    case 'CONTACTED':
    case 'QUALIFIED':
    case 'REQUIREMENT_COLLECTED':
    case 'ON_HOLD':
      return 'CONTACTED';
    case 'SITE_VISIT_SCHEDULED':
    case 'SITE_VISIT_COMPLETED':
    case 'NEGOTIATION':
    case 'BOOKING_IN_PROGRESS':
      return 'SITE_VISIT';
    case 'CONVERTED':
      return 'CONVERTED';
    case 'LOST':
      return 'LOST';
  }
}

export function mapFirestoreLeadStatusToCrmStage(status: Lead['status']): CrmPipelineStage {
  switch (status) {
    case 'NEW':
      return 'NEW';
    case 'CONTACTED':
      return 'CONTACTED';
    case 'SITE_VISIT':
      return 'SITE_VISIT_SCHEDULED';
    case 'CONVERTED':
      return 'CONVERTED';
    case 'LOST':
      return 'LOST';
  }
}

export function mapCrmSourceToFirestoreLeadSource(source: CrmLeadSource): Lead['source'] {
  switch (source) {
    case 'AGENT_REFERRAL':
    case 'CUSTOMER_REFERRAL':
      return 'REFERRAL';
    case 'PROPERTY_ENQUIRY':
      return '3D_MASTERPLAN';
    case 'COMPANY_WEBSITE':
    case 'VENTURE_ENQUIRY':
    case 'RECOMMENDATION_ENQUIRY':
    case 'EMI_PLANNER_ENQUIRY':
    case 'WALK_IN':
    case 'TELEPHONE':
    case 'CAMPAIGN':
    case 'SOCIAL_MEDIA':
    case 'OTHER':
    default:
      return 'WEBSITE';
  }
}

export function mapFirestoreLeadSourceToCrmSource(source: Lead['source']): CrmLeadSource {
  switch (source) {
    case 'WEBSITE':
      return 'COMPANY_WEBSITE';
    case '3D_MASTERPLAN':
      return 'PROPERTY_ENQUIRY';
    case 'REFERRAL':
      return 'CUSTOMER_REFERRAL';
    case 'AGENT_APPLICATION':
      return 'OTHER';
  }
}
