import {
  DueDiligenceChecklistCategory,
  MilestoneCategory,
  ProjectLifecycleStage,
  VendorCategory,
} from '../../types/operations';

/**
 * Chapter 10 — Property Operations, Inventory Intelligence & Project Lifecycle Management
 * Workspace-scoped Firestore collection models, composite index plan, and operational invariants.
 */

export const CHAPTER_10_SUBMODULES = [
  {
    id: '10.1',
    title: 'Real Estate Project Portfolio & Lifecycle Management',
    summary:
      '12-stage project portfolio lifecycle with authoritative state transition validation, ownership, timelines, and risk tracking.',
  },
  {
    id: '10.2',
    title: 'Land Acquisition, Site Onboarding & Due Diligence',
    summary:
      'Controlled site registry, 11-item due-diligence checklist, document access audit logs, and non-legal-certification safeguards.',
  },
  {
    id: '10.3',
    title: 'Layout Planning & Plot Master Management',
    summary:
      'Versioned layout approvals, operational plot masters linked safely to Chapter 5/7 without mutating bookings, and reconciliation checks.',
  },
  {
    id: '10.4',
    title: 'Project Development & Infrastructure Milestone Tracking',
    summary:
      '12 configurable milestone categories, explicit weighted completion math, dependency guards, Gantt view, and evidence-gated sign-off.',
  },
  {
    id: '10.5',
    title: 'Contractor, Vendor & Service Provider Management',
    summary:
      '10 vendor categories, verification/approval/suspension lifecycle, work package assignments, and defect tracking with zero financial triggers.',
  },
  {
    id: '10.6',
    title: 'Procurement, Materials & Asset Management',
    summary:
      'End-to-end procurement requisition workflow, partial/full receipt tracking, and site material & equipment inventory control.',
  },
  {
    id: '10.7',
    title: 'Quality Inspections, Snag Lists & Compliance Sign-Off',
    summary:
      'Site & milestone quality inspections, snag/defect remediation lifecycle, evidence-gated sign-off, and anti-self-approval.',
  },
  {
    id: '10.8',
    title: 'Facility Maintenance, Handover Readiness & Possession Operations',
    summary:
      'Post-development maintenance ticketing and prerequisite-checked handover readiness sign-off isolated from booking/financial mutation.',
  },
  {
    id: '10.9',
    title: 'Inventory Intelligence, Operational Analytics & Executive Reports',
    summary:
      'Role-scoped portfolio completion, inventory reconciliation intelligence, delay/snag roll-ups, and formula-safe CSV/print reports.',
  },
] as const;

export const FIRESTORE_OPERATIONS_COLLECTIONS = {
  projects: 'workspaces/{workspaceId}/projects',
  landSites: 'workspaces/{workspaceId}/landSites',
  siteDocumentAccessLogs: 'workspaces/{workspaceId}/siteDocumentAccessLogs',
  projectLayouts: 'workspaces/{workspaceId}/projectLayouts',
  plotMasters: 'workspaces/{workspaceId}/plotMasters',
  projectMilestones: 'workspaces/{workspaceId}/projectMilestones',
  vendors: 'workspaces/{workspaceId}/vendors',
  contractorAssignments: 'workspaces/{workspaceId}/contractorAssignments',
  procurementRequests: 'workspaces/{workspaceId}/procurementRequests',
  siteMaterialAssets: 'workspaces/{workspaceId}/siteMaterialAssets',
  qualityInspections: 'workspaces/{workspaceId}/qualityInspections',
  maintenanceHandovers: 'workspaces/{workspaceId}/maintenanceHandovers',
} as const;

export interface OperationsIndexSpec {
  collection: keyof typeof FIRESTORE_OPERATIONS_COLLECTIONS;
  fields: { field: string; direction: 'ASC' | 'DESC' }[];
  purpose: string;
}

export const FIRESTORE_OPERATIONS_INDEX_PLAN: OperationsIndexSpec[] = [
  {
    collection: 'projects',
    fields: [
      { field: 'ventureId', direction: 'ASC' },
      { field: 'status', direction: 'ASC' },
      { field: 'updatedAt', direction: 'DESC' },
    ],
    purpose: 'Filter projects by parent venture and lifecycle stage ordered by latest update.',
  },
  {
    collection: 'landSites',
    fields: [
      { field: 'projectId', direction: 'ASC' },
      { field: 'acquisitionStatus', direction: 'ASC' },
    ],
    purpose: 'Site due-diligence lookups per project and acquisition status.',
  },
  {
    collection: 'projectLayouts',
    fields: [
      { field: 'ventureId', direction: 'ASC' },
      { field: 'approvalStatus', direction: 'ASC' },
      { field: 'version', direction: 'DESC' },
    ],
    purpose: 'Locate latest approved layout version per venture without exposing unapproved drafts.',
  },
  {
    collection: 'plotMasters',
    fields: [
      { field: 'layoutId', direction: 'ASC' },
      { field: 'plotNumber', direction: 'ASC' },
    ],
    purpose: 'Duplicate plot number detection and reconciliation within a layout.',
  },
  {
    collection: 'projectMilestones',
    fields: [
      { field: 'projectId', direction: 'ASC' },
      { field: 'status', direction: 'ASC' },
      { field: 'plannedCompletion', direction: 'ASC' },
    ],
    purpose: 'Upcoming and delayed milestone reports ordered by planned completion date.',
  },
  {
    collection: 'vendors',
    fields: [
      { field: 'category', direction: 'ASC' },
      { field: 'approvalStatus', direction: 'ASC' },
    ],
    purpose: 'Approved contractor lookup by service discipline.',
  },
  {
    collection: 'contractorAssignments',
    fields: [
      { field: 'projectId', direction: 'ASC' },
      { field: 'workStatus', direction: 'ASC' },
    ],
    purpose: 'Active contractor work packages per development project.',
  },
  {
    collection: 'procurementRequests',
    fields: [
      { field: 'projectId', direction: 'ASC' },
      { field: 'status', direction: 'ASC' },
      { field: 'requiredByDate', direction: 'ASC' },
    ],
    purpose: 'Procurement approval and delivery queue ordered by site need date.',
  },
  {
    collection: 'qualityInspections',
    fields: [
      { field: 'projectId', direction: 'ASC' },
      { field: 'status', direction: 'ASC' },
      { field: 'scheduledDate', direction: 'DESC' },
    ],
    purpose: 'Project QA inspection history and open snag tracking.',
  },
  {
    collection: 'maintenanceHandovers',
    fields: [
      { field: 'projectId', direction: 'ASC' },
      { field: 'status', direction: 'ASC' },
    ],
    purpose: 'Maintenance tickets and handover readiness status per project.',
  },
];

export const PROJECT_LIFECYCLE_STAGES: ProjectLifecycleStage[] = [
  'INITIATION',
  'LAND_DUE_DILIGENCE',
  'PLANNING',
  'APPROVAL_PENDING',
  'APPROVED',
  'DEVELOPMENT',
  'INFRASTRUCTURE_EXECUTION',
  'QUALITY_INSPECTION',
  'READY_FOR_HANDOVER',
  'COMPLETED',
  'ON_HOLD',
  'CANCELLED',
];

export const DUE_DILIGENCE_CATEGORIES: {
  category: DueDiligenceChecklistCategory;
  label: string;
  restrictedOwnershipDoc: boolean;
}[] = [
  { category: 'OWNERSHIP_DOCUMENTATION', label: 'Ownership Documentation & Link Deeds', restrictedOwnershipDoc: true },
  { category: 'TITLE_VERIFICATION', label: 'Title Verification Opinion', restrictedOwnershipDoc: true },
  { category: 'ENCUMBRANCE_VERIFICATION', label: 'Encumbrance Certificate (EC) Check', restrictedOwnershipDoc: true },
  { category: 'SURVEY_BOUNDARY_VERIFICATION', label: 'Survey & Boundary Demarcation', restrictedOwnershipDoc: false },
  { category: 'LAND_USE_VERIFICATION', label: 'Land-Use / Conversion Verification', restrictedOwnershipDoc: false },
  { category: 'ACCESS_ROAD_VERIFICATION', label: 'Approach & Access Road Verification', restrictedOwnershipDoc: false },
  { category: 'LOCAL_AUTHORITY_APPROVALS', label: 'Local Authority Layout Approvals', restrictedOwnershipDoc: false },
  { category: 'ENVIRONMENTAL_REQUIREMENTS', label: 'Environmental & Drainage Clearance', restrictedOwnershipDoc: false },
  { category: 'RERA_VERIFICATION', label: 'Applicable AP RERA Filing Verification', restrictedOwnershipDoc: false },
  { category: 'LEGAL_REVIEW', label: 'External Legal Counsel Review', restrictedOwnershipDoc: true },
  { category: 'OUTSTANDING_DOCUMENTATION', label: 'Outstanding Documentation Closure', restrictedOwnershipDoc: false },
];

export const MILESTONE_CATEGORIES: { category: MilestoneCategory; label: string }[] = [
  { category: 'SITE_PREPARATION', label: 'Site Preparation & Clearing' },
  { category: 'BOUNDARY_DEVELOPMENT', label: 'Compound Wall & Boundary' },
  { category: 'INTERNAL_ROADS', label: 'Internal BT / CC Roads' },
  { category: 'DRAINAGE', label: 'Stormwater Drainage' },
  { category: 'WATER_INFRASTRUCTURE', label: 'Overhead Tank & Water Lines' },
  { category: 'ELECTRICITY_INFRASTRUCTURE', label: 'Underground Power & Transformers' },
  { category: 'STREET_LIGHTING', label: 'LED Avenue Street Lighting' },
  { category: 'SEWAGE_INFRASTRUCTURE', label: 'Sewage & STP Network' },
  { category: 'LANDSCAPING', label: 'Avenue Plantation & Parks' },
  { category: 'COMMUNITY_FACILITIES', label: 'Clubhouse & Community Amenities' },
  { category: 'SECURITY_INFRASTRUCTURE', label: 'Entrance Arch & Security Gatehouse' },
  { category: 'FINAL_DEVELOPMENT_INSPECTION', label: 'Final Development Inspection' },
];

export const VENDOR_CATEGORIES: { category: VendorCategory; label: string }[] = [
  { category: 'CIVIL_CONTRACTOR', label: 'Civil Contractor' },
  { category: 'ROAD_CONTRACTOR', label: 'Road Contractor' },
  { category: 'ELECTRICAL_CONTRACTOR', label: 'Electrical Contractor' },
  { category: 'PLUMBING_CONTRACTOR', label: 'Plumbing Contractor' },
  { category: 'LANDSCAPING_CONTRACTOR', label: 'Landscaping Contractor' },
  { category: 'SECURITY_SERVICE', label: 'Security Service' },
  { category: 'MATERIAL_SUPPLIER', label: 'Material Supplier' },
  { category: 'EQUIPMENT_SUPPLIER', label: 'Equipment Supplier' },
  { category: 'MAINTENANCE_SERVICE', label: 'Maintenance Service' },
  { category: 'OTHER', label: 'Other Service Provider' },
];

export const OPERATIONS_GOVERNANCE_INVARIANTS = {
  separateVentureProjectPlotBookingStates: true,
  projectCompletionDoesNotMutatePlotBooking: true,
  checklistNeverLegalCertification: true,
  unapprovedLayoutNeverPublished: true,
  neverInventGpsCoordinates: true,
  milestoneRequiresEvidenceAndVerification: true,
  vendorModuleNeverCreatesFinancialLedger: true,
  procurementNeverTriggersDirectPayout: true,
  antiSelfApprovalEnforced: true,
} as const;
