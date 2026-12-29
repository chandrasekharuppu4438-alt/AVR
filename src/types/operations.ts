import { PlotStatus, UserRole } from './aja';

export type OperationsSubView =
  | 'portfolio'
  | 'due-diligence'
  | 'layouts'
  | 'milestones'
  | 'vendors'
  | 'procurement'
  | 'quality'
  | 'handover'
  | 'analytics';

export type ProjectLifecycleStage =
  | 'INITIATION'
  | 'LAND_DUE_DILIGENCE'
  | 'PLANNING'
  | 'APPROVAL_PENDING'
  | 'APPROVED'
  | 'DEVELOPMENT'
  | 'INFRASTRUCTURE_EXECUTION'
  | 'QUALITY_INSPECTION'
  | 'READY_FOR_HANDOVER'
  | 'COMPLETED'
  | 'ON_HOLD'
  | 'CANCELLED';

export type ProjectCategory =
  | 'PLOTTED_DEVELOPMENT'
  | 'VILLA_COMMUNITY'
  | 'MIXED_USE_LAYOUT'
  | 'INFRASTRUCTURE_UPGRADE';

export type ProjectPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type ProjectApprovalStatus =
  | 'NOT_SUBMITTED'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED';

export interface ProjectSupportingDocument {
  id: string;
  title: string;
  category: string;
  storageRef: string;
  restrictedToLeadership: boolean;
  uploadedBy: string;
  uploadedAt: string;
}

export interface ProjectStageTransitionLog {
  id: string;
  fromStage: ProjectLifecycleStage;
  toStage: ProjectLifecycleStage;
  reason: string;
  supportingRef: string;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  timestamp: string;
}

export interface ProjectRiskIndicator {
  id: string;
  title: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  mitigation: string;
  status: 'OPEN' | 'MITIGATED';
}

export interface RealEstateProject {
  id: string;
  projectId: string;
  name: string;
  ventureId: string;
  category: ProjectCategory;
  description: string;
  location: string;
  siteAddress: string;
  projectManagerMemberId: string;
  projectManagerName: string;
  department: string;
  assignedTeamMemberIds: string[];
  plannedStartDate: string;
  targetCompletionDate: string;
  actualCompletionDate: string | null;
  status: ProjectLifecycleStage;
  priority: ProjectPriority;
  objectives: string[];
  documents: ProjectSupportingDocument[];
  approvalStatus: ProjectApprovalStatus;
  approvedByMemberId?: string;
  approvedAt?: string;
  risks: ProjectRiskIndicator[];
  stageHistory: ProjectStageTransitionLog[];
  createdByMemberId: string;
  createdAt: string;
  updatedAt: string;
}

// 10.2 Land Acquisition, Site Onboarding & Due Diligence
export type AcquisitionStatus =
  | 'IDENTIFIED'
  | 'UNDER_NEGOTIATION'
  | 'AGREEMENT_SIGNED'
  | 'ACQUIRED'
  | 'ON_HOLD';

export type DueDiligenceChecklistCategory =
  | 'OWNERSHIP_DOCUMENTATION'
  | 'TITLE_VERIFICATION'
  | 'ENCUMBRANCE_VERIFICATION'
  | 'SURVEY_BOUNDARY_VERIFICATION'
  | 'LAND_USE_VERIFICATION'
  | 'ACCESS_ROAD_VERIFICATION'
  | 'LOCAL_AUTHORITY_APPROVALS'
  | 'ENVIRONMENTAL_REQUIREMENTS'
  | 'RERA_VERIFICATION'
  | 'LEGAL_REVIEW'
  | 'OUTSTANDING_DOCUMENTATION';

export type DueDiligenceStatus =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'DOCUMENTS_PENDING'
  | 'UNDER_REVIEW'
  | 'VERIFIED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'NOT_APPLICABLE';

export interface DueDiligenceItem {
  id: string;
  category: DueDiligenceChecklistCategory;
  label: string;
  status: DueDiligenceStatus;
  reviewerMemberId?: string;
  reviewerName?: string;
  reviewDate?: string;
  documentRef?: string;
  remarks: string;
  rejectionReason?: string;
  followUpRequired: boolean;
  restrictedOwnershipDoc: boolean;
}

export interface SiteDocumentAccessLog {
  id: string;
  siteId: string;
  documentRef: string;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  accessedAt: string;
}

export interface LandSiteRecord {
  id: string;
  siteRef: string;
  ventureId: string;
  projectId: string;
  siteName: string;
  location: string;
  surveyNumber: string | null;
  surveyNumberVerified: boolean;
  landExtent: number;
  measurementUnit: 'ACRES' | 'SQ_YARDS' | 'HECTARES';
  landClassification: 'RESIDENTIAL' | 'AGRICULTURAL_CONVERTED' | 'MIXED_USE' | 'COMMERCIAL';
  ownershipSummary: string;
  acquisitionStatus: AcquisitionStatus;
  boundaryReferences: string;
  supportingDocumentRefs: string[];
  checklist: DueDiligenceItem[];
  dueDiligenceApproved: boolean;
  dueDiligenceApprovedBy?: string;
  dueDiligenceApprovedAt?: string;
  /** Always true: internal checklist is operational tracking only, never legal title certification. */
  internalChecklistNotLegalCertification: true;
  createdAt: string;
}

// 10.3 Layout Planning & Plot Master Management
export type LayoutApprovalStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REVISION_REQUIRED'
  | 'SUPERSEDED';

export interface LayoutRevisionEntry {
  version: number;
  changedAt: string;
  changedBy: string;
  summary: string;
  documentRef: string;
}

export interface ProjectLayoutRecord {
  id: string;
  layoutRef: string;
  ventureId: string;
  projectId: string;
  name: string;
  approvedDocumentRef: string | null;
  version: number;
  totalArea: number;
  measurementUnit: 'ACRES' | 'SQ_YARDS';
  approvalStatus: LayoutApprovalStatus;
  publishableToDiscovery: boolean;
  revisions: LayoutRevisionEntry[];
  createdByMemberId: string;
  approvedByMemberId?: string;
  approvedAt?: string;
  createdAt: string;
}

export interface PlotMasterRecord {
  id: string;
  plotRef: string;
  sourcePlotId?: string;
  ventureId: string;
  projectId: string;
  layoutId: string;
  plotNumber: string;
  plotCategory: 'STANDARD' | 'CORNER' | 'PREMIUM_AVENUE' | 'COMMERCIAL_FRONT';
  areaSqYd: number;
  widthFt: number;
  lengthFt: number;
  roadFacingDetails: string;
  isCorner: boolean;
  orientation: 'East' | 'West' | 'North' | 'South' | 'North-East' | 'Corner';
  approvedPricePerSqYd: number;
  operationalStatus: PlotStatus;
  supportingDocumentRefs: string[];
  /** Verified GPS coordinates only — never invented. */
  verifiedCoordinates: { lat: number; lng: number } | null;
}

export type InventoryReconciliationIssueType =
  | 'DUPLICATE_PLOT_NUMBER'
  | 'INVALID_DIMENSIONS'
  | 'MISSING_LAYOUT_REF'
  | 'INCONSISTENT_PROJECT_REF'
  | 'CONFLICTING_BOOKING_STATUS'
  | 'UNAPPROVED_LAYOUT_PUBLISHED';

export interface InventoryReconciliationFinding {
  id: string;
  issueType: InventoryReconciliationIssueType;
  severity: 'WARNING' | 'CRITICAL';
  entityRef: string;
  detail: string;
}

export interface InventoryReconciliationReport {
  runAt: string;
  totalPlotsChecked: number;
  totalLayoutsChecked: number;
  issueCount: number;
  healthy: boolean;
  findings: InventoryReconciliationFinding[];
}

// 10.4 Project Development & Infrastructure Milestone Tracking
export type MilestoneCategory =
  | 'SITE_PREPARATION'
  | 'BOUNDARY_DEVELOPMENT'
  | 'INTERNAL_ROADS'
  | 'DRAINAGE'
  | 'WATER_INFRASTRUCTURE'
  | 'ELECTRICITY_INFRASTRUCTURE'
  | 'STREET_LIGHTING'
  | 'SEWAGE_INFRASTRUCTURE'
  | 'LANDSCAPING'
  | 'COMMUNITY_FACILITIES'
  | 'SECURITY_INFRASTRUCTURE'
  | 'FINAL_DEVELOPMENT_INSPECTION';

export type MilestoneStatus =
  | 'NOT_STARTED'
  | 'PLANNED'
  | 'IN_PROGRESS'
  | 'BLOCKED'
  | 'UNDER_REVIEW'
  | 'COMPLETED'
  | 'CANCELLED';

export interface MilestoneApprovalEntry {
  id: string;
  action: 'SUBMITTED_EVIDENCE' | 'VERIFIED_COMPLETED' | 'RETURNED' | 'STATUS_UPDATED';
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  note: string;
  timestamp: string;
}

export interface ProjectMilestone {
  id: string;
  milestoneId: string;
  projectId: string;
  category: MilestoneCategory;
  title: string;
  description: string;
  responsibleMemberId: string;
  responsibleName: string;
  assignedVendorId: string | null;
  plannedStart: string;
  plannedCompletion: string;
  actualStart: string | null;
  actualCompletion: string | null;
  /** Explicit numeric weight used for weighted project completion (must be > 0). */
  weight: number;
  progressPercent: number;
  status: MilestoneStatus;
  dependencyMilestoneIds: string[];
  evidenceRefs: string[];
  approvalHistory: MilestoneApprovalEntry[];
  delayReason: string | null;
}

// 10.5 Contractor, Vendor & Service Provider Management
export type VendorCategory =
  | 'CIVIL_CONTRACTOR'
  | 'ROAD_CONTRACTOR'
  | 'ELECTRICAL_CONTRACTOR'
  | 'PLUMBING_CONTRACTOR'
  | 'LANDSCAPING_CONTRACTOR'
  | 'SECURITY_SERVICE'
  | 'MATERIAL_SUPPLIER'
  | 'EQUIPMENT_SUPPLIER'
  | 'MAINTENANCE_SERVICE'
  | 'OTHER';

export type VendorVerificationStatus = 'UNVERIFIED' | 'DOCUMENTS_SUBMITTED' | 'VERIFIED' | 'REJECTED';
export type VendorApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export interface VendorRecord {
  id: string;
  vendorId: string;
  businessName: string;
  contactPerson: string;
  phone: string;
  email: string;
  businessAddress: string;
  category: VendorCategory;
  registrationNumber: string | null;
  registrationVerified: boolean;
  taxIdMasked: string | null;
  supportingDocumentRefs: string[];
  verificationStatus: VendorVerificationStatus;
  approvalStatus: VendorApprovalStatus;
  registeredByMemberId: string;
  approvedByMemberId?: string;
  approvedAt?: string;
  createdAt: string;
}

export interface ContractorAssignment {
  id: string;
  assignmentId: string;
  vendorId: string;
  projectId: string;
  workPackage: string;
  scopeOfWork: string;
  assignedMilestoneIds: string[];
  startDate: string;
  expectedCompletion: string;
  contractRef: string;
  contractDocumentRef: string;
  workStatus: 'ASSIGNED' | 'IN_PROGRESS' | 'DELAYED' | 'COMPLETED' | 'TERMINATED';
  defectCount: number;
  delayDays: number;
  complianceNotes: string;
  /** Strictly false: contractor management never creates commission or financial ledger entries. */
  createsFinancialLedgerEntry: false;
}

// 10.6 Procurement, Materials & Asset Management
export type ProcurementStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'ORDERED'
  | 'PARTIALLY_RECEIVED'
  | 'RECEIVED'
  | 'CLOSED';

export interface ProcurementRequest {
  id: string;
  requestRef: string;
  projectId: string;
  department: string;
  requestedByMemberId: string;
  requestedByName: string;
  materialCategory: string;
  itemDescription: string;
  quantityOrdered: number;
  quantityReceived: number;
  unit: string;
  requiredByDate: string;
  justification: string;
  preferredVendorId: string | null;
  supportingDocumentRefs: string[];
  status: ProcurementStatus;
  reviewedByMemberId?: string;
  decisionNote?: string;
  createdAt: string;
  updatedAt: string;
  /** Strictly false: procurement tracking does not disburse funds or mutate Chapter 8 financial ledgers. */
  triggersFinancialPayout: false;
}

export interface SiteMaterialAssetRecord {
  id: string;
  assetRef: string;
  projectId: string;
  name: string;
  assetType: 'MATERIAL_STOCK' | 'SITE_EQUIPMENT';
  quantityOnHand: number;
  unit: string;
  condition: 'GOOD' | 'MAINTENANCE_DUE' | 'DAMAGED';
  lastUpdatedAt: string;
}

// 10.7 Quality Inspections, Snag Lists & Compliance Sign-Off
export type InspectionStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'PASSED' | 'FAILED_WITH_SNAGS';
export type SnagStatus = 'OPEN' | 'IN_REMEDIATION' | 'RE_INSPECTION' | 'CLOSED';

export interface SnagDefectRecord {
  id: string;
  snagRef: string;
  inspectionId: string;
  projectId: string;
  vendorId: string | null;
  description: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: SnagStatus;
  remediationEvidenceRef: string | null;
  loggedAt: string;
  closedAt: string | null;
}

export interface QualityInspectionRecord {
  id: string;
  inspectionRef: string;
  projectId: string;
  milestoneId: string | null;
  vendorId: string | null;
  title: string;
  inspectionArea: string;
  scheduledDate: string;
  completedDate: string | null;
  inspectorMemberId: string;
  inspectorName: string;
  status: InspectionStatus;
  evidenceRefs: string[];
  findingsSummary: string;
  signedOffByMemberId?: string;
  signedOffAt?: string;
  /** Always true: internal QA inspection is not a statutory/government occupancy certificate. */
  internalQaNotStatutoryCertification: true;
}

// 10.8 Facility Maintenance, Handover Readiness & Possession Operations
export type MaintenanceStatus = 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

export interface MaintenanceTicket {
  id: string;
  ticketRef: string;
  projectId: string;
  plotNumber: string | null;
  category: 'ROADS' | 'WATER' | 'ELECTRICAL' | 'LANDSCAPING' | 'SECURITY' | 'GENERAL';
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  summary: string;
  assignedVendorId: string | null;
  status: MaintenanceStatus;
  loggedByMemberId: string;
  loggedAt: string;
  resolvedAt: string | null;
}

export type HandoverStatus = 'NOT_READY' | 'CHECKLIST_IN_PROGRESS' | 'READY_FOR_SIGN_OFF' | 'HANDED_OVER';

export interface HandoverReadinessRecord {
  id: string;
  handoverRef: string;
  projectId: string;
  plotId: string | null;
  plotNumber: string | null;
  bookingId: string | null;
  customerName: string | null;
  infrastructureVerified: boolean;
  openCriticalSnagsZero: boolean;
  documentsPackReady: boolean;
  siteBoundaryDemarcated: boolean;
  status: HandoverStatus;
  preparedByMemberId: string;
  signedOffByMemberId?: string;
  signedOffAt?: string;
  remarks: string;
  /** Strictly false: handover readiness never mutates Chapter 7 booking or Chapter 8 financial state. */
  mutatesBookingOrFinancialState: false;
}

// 10.9 Inventory Intelligence & Operational Analytics
export interface ProjectProgressSummary {
  projectId: string;
  projectName: string;
  ventureId: string;
  status: ProjectLifecycleStage;
  weightedCompletionPercent: number;
  completedMilestones: number;
  totalMilestones: number;
  delayedMilestones: number;
  dueDiligenceVerifiedCount: number;
  dueDiligenceTotalCount: number;
  openSnagCount: number;
  openMaintenanceCount: number;
}

export interface OperationsAnalyticsSnapshot {
  scopeLabel: string;
  totalProjects: number;
  activeProjects: number;
  completedProjects: number;
  averageWeightedCompletionPercent: number;
  totalSitesOnboarded: number;
  totalLayoutsRegistered: number;
  approvedLayoutsCount: number;
  totalPlotMasters: number;
  availablePlotCount: number;
  reservedPlotCount: number;
  soldPlotCount: number;
  blockedPlotCount: number;
  reconciliationIssueCount: number;
  delayedMilestonesCount: number;
  approvedVendorsCount: number;
  openProcurementCount: number;
  openSnagsCount: number;
  openMaintenanceCount: number;
  handoverCompletedCount: number;
  projectSummaries: ProjectProgressSummary[];
}

export interface OperationsAuditRecord {
  id: string;
  timestamp: string;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityRef: string;
  details: string;
}

export interface OperationsActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}
