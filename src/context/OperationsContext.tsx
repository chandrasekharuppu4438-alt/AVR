import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { UserRole, Venture } from '../types/aja';
import { auth } from '../lib/firebase';
import {
  OrgActorContext,
  mergeCloudAndLocalRecords,
  queryOrgCollection,
  resolveAuthorizedOrgWorkspace,
} from '../lib/orgFirestoreSync';
import { fetchTrustedUserRole } from '../lib/roleAuthorization';
import {
  ContractorAssignment,
  DueDiligenceStatus,
  HandoverReadinessRecord,
  InventoryReconciliationReport,
  LandSiteRecord,
  LayoutApprovalStatus,
  MaintenanceStatus,
  MaintenanceTicket,
  MilestoneCategory,
  MilestoneStatus,
  OperationsActionResult,
  OperationsAnalyticsSnapshot,
  OperationsAuditRecord,
  PlotMasterRecord,
  ProcurementRequest,
  ProcurementStatus,
  ProjectCategory,
  ProjectLayoutRecord,
  ProjectLifecycleStage,
  ProjectMilestone,
  ProjectPriority,
  QualityInspectionRecord,
  RealEstateProject,
  SiteDocumentAccessLog,
  SiteMaterialAssetRecord,
  SnagDefectRecord,
  SnagStatus,
  VendorCategory,
  VendorRecord,
} from '../types/operations';
import { useAjaStore } from './AjaStoreContext';
import {
  getOperationsCapabilities,
  OperationsRoleCapability,
} from '../lib/operations/operationsPermissions';
import {
  buildBaselineProjectsFromVentures,
  createRealEstateProject,
  transitionProjectLifecycleStage,
} from '../lib/operations/projectLifecycleService';
import {
  approveSiteDueDiligence,
  createDocumentAccessLog,
  onboardLandSite,
  sanitizeSiteForRole,
  updateDueDiligenceItem,
} from '../lib/operations/landDueDiligenceService';
import {
  buildBaselineLayoutsAndPlotMasters,
  createPlotMasterRecord,
  registerProjectLayout,
  runInventoryReconciliation,
  transitionLayoutApproval,
} from '../lib/operations/layoutPlotMasterService';
import {
  buildBaselineMilestones,
  createProjectMilestone,
  submitMilestoneEvidence,
  updateMilestoneProgress,
  verifyAndCompleteMilestone,
} from '../lib/operations/milestoneTrackingService';
import {
  applySiteStockReceipt,
  assignContractorWorkPackage,
  createProcurementRequest,
  registerSiteEquipmentAsset,
  registerVendor,
  transitionProcurementStatus,
  transitionVendorApproval,
  updateContractorAssignmentPerformance,
  VendorGovernanceAction,
} from '../lib/operations/vendorProcurementService';
import {
  buildOperationsAnalyticsSnapshot,
  createHandoverReadinessRecord,
  createMaintenanceTicket,
  createQualityInspection,
  logSnagDefect,
  signOffHandoverReadiness,
  signOffQualityInspection,
  transitionMaintenanceTicket,
  transitionSnagStatus,
  updateHandoverChecklist,
} from '../lib/operations/qualityHandoverAnalyticsService';

const OPERATIONS_STORAGE_KEY = 'aja_property_operations_v1';

/**
 * Extended Chapter 10 subcollections modeled in `operationsFirestoreConfig.ts` that do NOT
 * yet have `match` blocks in `firestore.rules` (they hit default-deny `allow read, write: if false`).
 * Explicitly documented as blocked rather than weakening `firestore.rules`.
 */
export const OPERATIONS_BLOCKED_SUBCOLLECTIONS = [
  'projects',
  'landSites',
  'siteDocumentAccessLogs',
  'projectLayouts',
  'plotMasters',
  'projectMilestones',
  'vendors',
  'contractorAssignments',
  'procurementRequests',
  'siteMaterialAssets',
  'qualityInspections',
  'maintenanceHandovers',
] as const;

export type OperationsOrgSyncMode =
  | 'LOCAL_DEMO'
  | 'ORG_FIRESTORE'
  | 'ORG_OFFLINE_FALLBACK'
  | 'RESTRICTED';

export interface OperationsOrgSyncState {
  mode: OperationsOrgSyncMode;
  workspaceId: string | null;
  actorUid: string | null;
  role: UserRole | null;
  syncing: boolean;
  offline: boolean;
  lastSyncedAt: string | null;
  error: string | null;
  conflictIds: string[];
  localOnlyProjectCount: number;
  blockedSubcollections: readonly string[];
}

export const INITIAL_OPERATIONS_ORG_SYNC_STATE: OperationsOrgSyncState = {
  mode: 'LOCAL_DEMO',
  workspaceId: null,
  actorUid: null,
  role: null,
  syncing: false,
  offline: false,
  lastSyncedAt: null,
  error: null,
  conflictIds: [],
  localOnlyProjectCount: 0,
  blockedSubcollections: OPERATIONS_BLOCKED_SUBCOLLECTIONS,
};

export function canAccessInternalProcurementOrVendor(role: UserRole): boolean {
  return role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT' || role === 'MANAGER';
}

export function isDuplicatePlotMaster(
  plots: PlotMasterRecord[],
  ventureId: string,
  plotNumber: string
): boolean {
  const norm = plotNumber.trim().toUpperCase();
  return plots.some(
    (p) => p.ventureId === ventureId && p.plotNumber.trim().toUpperCase() === norm
  );
}

export function isDuplicateProjectName(
  projects: RealEstateProject[],
  ventureId: string,
  name: string
): boolean {
  const norm = name.trim().toLowerCase();
  return projects.some(
    (p) => p.ventureId === ventureId && p.name.trim().toLowerCase() === norm
  );
}

export function applyOrgVenturesToOperationsState(
  localProjects: RealEstateProject[],
  cloudVentures: Venture[]
): {
  conflictIds: string[];
  localOnlyProjectCount: number;
} {
  const cloudVentureIds = cloudVentures.map((v) => ({ id: v.id }));
  const localProjectVentureIds = localProjects.map((p) => ({ id: p.ventureId }));
  const merged = mergeCloudAndLocalRecords(cloudVentureIds, localProjectVentureIds, (x) => x.id);
  return {
    conflictIds: merged.conflictIds,
    localOnlyProjectCount: merged.localOnlyIds.length,
  };
}

interface PersistedOperationsState {
  projects: RealEstateProject[];
  landSites: LandSiteRecord[];
  documentAccessLogs: SiteDocumentAccessLog[];
  layouts: ProjectLayoutRecord[];
  plotMasters: PlotMasterRecord[];
  milestones: ProjectMilestone[];
  vendors: VendorRecord[];
  contractorAssignments: ContractorAssignment[];
  procurementRequests: ProcurementRequest[];
  siteMaterialAssets: SiteMaterialAssetRecord[];
  qualityInspections: QualityInspectionRecord[];
  snagDefects: SnagDefectRecord[];
  maintenanceTickets: MaintenanceTicket[];
  handoverRecords: HandoverReadinessRecord[];
  auditRecords: OperationsAuditRecord[];
}

function loadPersistedOperationsState(): PersistedOperationsState | null {
  try {
    const raw = localStorage.getItem(OPERATIONS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedOperationsState>;
    if (!Array.isArray(parsed.projects) || parsed.projects.length === 0) return null;
    return {
      projects: parsed.projects,
      landSites: parsed.landSites ?? [],
      documentAccessLogs: parsed.documentAccessLogs ?? [],
      layouts: parsed.layouts ?? [],
      plotMasters: parsed.plotMasters ?? [],
      milestones: parsed.milestones ?? [],
      vendors: parsed.vendors ?? [],
      contractorAssignments: parsed.contractorAssignments ?? [],
      procurementRequests: parsed.procurementRequests ?? [],
      siteMaterialAssets: parsed.siteMaterialAssets ?? [],
      qualityInspections: parsed.qualityInspections ?? [],
      snagDefects: parsed.snagDefects ?? [],
      maintenanceTickets: parsed.maintenanceTickets ?? [],
      handoverRecords: parsed.handoverRecords ?? [],
      auditRecords: parsed.auditRecords ?? [],
    };
  } catch {
    return null;
  }
}

export interface OperationsContextValue {
  capabilities: OperationsRoleCapability;
  projects: RealEstateProject[];
  visibleSites: LandSiteRecord[];
  documentAccessLogs: SiteDocumentAccessLog[];
  layouts: ProjectLayoutRecord[];
  plotMasters: PlotMasterRecord[];
  reconciliationReport: InventoryReconciliationReport;
  milestones: ProjectMilestone[];
  vendors: VendorRecord[];
  contractorAssignments: ContractorAssignment[];
  procurementRequests: ProcurementRequest[];
  siteMaterialAssets: SiteMaterialAssetRecord[];
  qualityInspections: QualityInspectionRecord[];
  snagDefects: SnagDefectRecord[];
  maintenanceTickets: MaintenanceTicket[];
  handoverRecords: HandoverReadinessRecord[];
  auditRecords: OperationsAuditRecord[];
  analyticsSnapshot: OperationsAnalyticsSnapshot | null;
  operationsOrgSyncState: OperationsOrgSyncState;
  refreshOperationsOrgWorkspace: () => Promise<void>;

  // 10.1
  createProject: (input: {
    name: string;
    ventureId: string;
    category: ProjectCategory;
    description: string;
    location: string;
    siteAddress: string;
    projectManagerMemberId: string;
    department: string;
    plannedStartDate: string;
    targetCompletionDate: string;
    priority: ProjectPriority;
    objectives: string[];
  }) => OperationsActionResult<RealEstateProject>;
  transitionProjectStage: (input: {
    projectId: string;
    requestedStage: ProjectLifecycleStage;
    reason: string;
    supportingRef: string;
  }) => OperationsActionResult<RealEstateProject>;

  // 10.2
  createLandSite: (input: {
    ventureId: string;
    projectId: string;
    siteName: string;
    location: string;
    surveyNumber: string | null;
    surveyNumberVerified: boolean;
    landExtent: number;
    measurementUnit: LandSiteRecord['measurementUnit'];
    landClassification: LandSiteRecord['landClassification'];
    ownershipSummary: string;
    acquisitionStatus: LandSiteRecord['acquisitionStatus'];
    boundaryReferences: string;
    supportingDocumentRefs: string[];
  }) => OperationsActionResult<LandSiteRecord>;
  updateChecklistItem: (input: {
    siteId: string;
    itemId: string;
    newStatus: DueDiligenceStatus;
    documentRef?: string;
    remarks: string;
    rejectionReason?: string;
  }) => OperationsActionResult<LandSiteRecord>;
  approveDueDiligence: (siteId: string) => OperationsActionResult<LandSiteRecord>;
  logSiteDocumentView: (siteId: string, documentRef: string) => void;

  // 10.3
  registerLayout: (input: {
    ventureId: string;
    projectId: string;
    name: string;
    documentRef: string;
    totalArea: number;
    measurementUnit: 'ACRES' | 'SQ_YARDS';
    summary: string;
  }) => OperationsActionResult<ProjectLayoutRecord>;
  updateLayoutApproval: (input: {
    layoutId: string;
    nextStatus: LayoutApprovalStatus;
    approvedDocumentRef?: string;
  }) => OperationsActionResult<ProjectLayoutRecord>;
  registerPlotMaster: (input: {
    ventureId: string;
    projectId: string;
    layoutId: string;
    plotNumber: string;
    plotCategory: PlotMasterRecord['plotCategory'];
    widthFt: number;
    lengthFt: number;
    areaSqYd: number;
    roadFacingDetails: string;
    isCorner: boolean;
    orientation: PlotMasterRecord['orientation'];
    approvedPricePerSqYd: number;
  }) => OperationsActionResult<PlotMasterRecord>;

  // 10.4
  addMilestone: (input: {
    projectId: string;
    category: MilestoneCategory;
    title: string;
    description: string;
    responsibleMemberId: string;
    assignedVendorId?: string | null;
    plannedStart: string;
    plannedCompletion: string;
    weight: number;
    dependencyMilestoneIds?: string[];
  }) => OperationsActionResult<ProjectMilestone>;
  updateMilestone: (input: {
    milestoneId: string;
    status: Exclude<MilestoneStatus, 'COMPLETED'>;
    progressPercent: number;
    delayReason?: string | null;
    note?: string;
  }) => OperationsActionResult<ProjectMilestone>;
  submitEvidenceForMilestone: (input: {
    milestoneId: string;
    evidenceRef: string;
    note: string;
  }) => OperationsActionResult<ProjectMilestone>;
  verifyMilestone: (input: {
    milestoneId: string;
    verificationNote: string;
  }) => OperationsActionResult<ProjectMilestone>;

  // 10.5
  createVendor: (input: {
    businessName: string;
    contactPerson: string;
    phone: string;
    email: string;
    businessAddress: string;
    category: VendorCategory;
    registrationNumber?: string | null;
    taxIdMasked?: string | null;
    supportingDocumentRefs?: string[];
  }) => OperationsActionResult<VendorRecord>;
  runVendorAction: (input: {
    vendorId: string;
    action: VendorGovernanceAction;
    documentRef?: string;
  }) => OperationsActionResult<VendorRecord>;
  assignWorkPackage: (input: {
    vendorId: string;
    projectId: string;
    workPackage: string;
    scopeOfWork: string;
    assignedMilestoneIds: string[];
    startDate: string;
    expectedCompletion: string;
    contractRef: string;
    contractDocumentRef: string;
  }) => OperationsActionResult<ContractorAssignment>;
  logContractorEvent: (input: {
    assignmentId: string;
    workStatus?: ContractorAssignment['workStatus'];
    addDefects?: number;
    delayDays?: number;
    complianceNotes?: string;
  }) => OperationsActionResult<ContractorAssignment>;

  // 10.6
  createRequisition: (input: {
    projectId: string;
    department: string;
    materialCategory: string;
    itemDescription: string;
    quantityOrdered: number;
    unit: string;
    requiredByDate: string;
    justification: string;
    preferredVendorId?: string | null;
  }) => OperationsActionResult<ProcurementRequest>;
  advanceRequisition: (input: {
    requestId: string;
    targetStatus: ProcurementStatus;
    decisionNote?: string;
    receivedQuantityIncrement?: number;
  }) => OperationsActionResult<ProcurementRequest>;
  addEquipmentAsset: (input: {
    projectId: string;
    name: string;
    quantityOnHand: number;
    unit: string;
    condition: SiteMaterialAssetRecord['condition'];
  }) => OperationsActionResult<SiteMaterialAssetRecord>;

  // 10.7
  scheduleInspection: (input: {
    projectId: string;
    milestoneId?: string | null;
    vendorId?: string | null;
    title: string;
    inspectionArea: string;
    scheduledDate: string;
  }) => OperationsActionResult<QualityInspectionRecord>;
  signOffInspection: (input: {
    inspectionId: string;
    outcome: 'PASSED' | 'FAILED_WITH_SNAGS';
    evidenceRef: string;
    findingsSummary: string;
  }) => OperationsActionResult<QualityInspectionRecord>;
  addSnagDefect: (input: {
    inspectionId: string;
    projectId: string;
    vendorId?: string | null;
    description: string;
    severity: SnagDefectRecord['severity'];
  }) => OperationsActionResult<SnagDefectRecord>;
  advanceSnag: (input: {
    snagId: string;
    targetStatus: SnagStatus;
    remediationEvidenceRef?: string;
  }) => OperationsActionResult<SnagDefectRecord>;

  // 10.8
  logMaintenance: (input: {
    projectId: string;
    plotNumber?: string | null;
    category: MaintenanceTicket['category'];
    priority: MaintenanceTicket['priority'];
    summary: string;
    assignedVendorId?: string | null;
  }) => OperationsActionResult<MaintenanceTicket>;
  advanceMaintenance: (input: {
    ticketId: string;
    targetStatus: MaintenanceStatus;
    assignedVendorId?: string | null;
  }) => OperationsActionResult<MaintenanceTicket>;
  createHandover: (input: {
    projectId: string;
    plotId?: string | null;
    bookingId?: string | null;
    remarks: string;
  }) => OperationsActionResult<HandoverReadinessRecord>;
  saveHandoverChecklist: (input: {
    handoverId: string;
    infrastructureVerified: boolean;
    openCriticalSnagsZero: boolean;
    documentsPackReady: boolean;
    siteBoundaryDemarcated: boolean;
    remarks?: string;
  }) => OperationsActionResult<HandoverReadinessRecord>;
  signOffHandover: (handoverId: string) => OperationsActionResult<HandoverReadinessRecord>;
}

const OperationsContext = createContext<OperationsContextValue | null>(null);

export const OperationsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    ventures,
    plots,
    bookings,
    members,
    activeRole,
    activeMemberId,
    appendExternalAuditLog,
  } = useAjaStore();

  const [state, setState] = useState<PersistedOperationsState>(() => {
    const existing = loadPersistedOperationsState();
    if (existing) return existing;

    const baseProjects = buildBaselineProjectsFromVentures(ventures, members);
    const { layouts, plotMasters } = buildBaselineLayoutsAndPlotMasters(
      ventures,
      baseProjects,
      plots
    );
    const baseMilestones = buildBaselineMilestones(baseProjects, members);

    return {
      projects: baseProjects,
      landSites: [],
      documentAccessLogs: [],
      layouts,
      plotMasters,
      milestones: baseMilestones,
      vendors: [],
      contractorAssignments: [],
      procurementRequests: [],
      siteMaterialAssets: [],
      qualityInspections: [],
      snagDefects: [],
      maintenanceTickets: [],
      handoverRecords: [],
      auditRecords: [],
    };
  });

  const [operationsOrgSyncState, setOperationsOrgSyncState] = useState<OperationsOrgSyncState>(
    INITIAL_OPERATIONS_ORG_SYNC_STATE
  );
  const opsActorRef = useRef<OrgActorContext | null>(null);

  const loadOperationsOrgWorkspace = useCallback(
    async (actor: OrgActorContext) => {
      const wsRes = resolveAuthorizedOrgWorkspace(actor);
      if (!wsRes.ok || !wsRes.data) {
        setOperationsOrgSyncState({
          ...INITIAL_OPERATIONS_ORG_SYNC_STATE,
          mode: 'RESTRICTED',
          actorUid: actor.uid,
          role: actor.resolvedRole.role,
          error: wsRes.message ?? 'Organization operations access restricted.',
        });
        setState({
          projects: [],
          landSites: [],
          documentAccessLogs: [],
          layouts: [],
          plotMasters: [],
          milestones: [],
          vendors: [],
          contractorAssignments: [],
          procurementRequests: [],
          siteMaterialAssets: [],
          qualityInspections: [],
          snagDefects: [],
          maintenanceTickets: [],
          handoverRecords: [],
          auditRecords: [],
        });
        return;
      }

      const orgWsId = wsRes.data;
      const role = actor.resolvedRole.role;
      setOperationsOrgSyncState((prev) => ({
        ...prev,
        mode: 'ORG_FIRESTORE',
        workspaceId: orgWsId,
        actorUid: actor.uid,
        role,
        syncing: true,
        offline: false,
        error: null,
      }));

      const venturesRes = await queryOrgCollection<Record<string, unknown>>(actor, 'ventures');
      if (!venturesRes.ok) {
        const isOffline = venturesRes.code === 'OFFLINE_UNAVAILABLE';
        setOperationsOrgSyncState((prev) => ({
          ...prev,
          mode: isOffline ? 'ORG_OFFLINE_FALLBACK' : 'RESTRICTED',
          syncing: false,
          offline: isOffline,
          error: venturesRes.message ?? 'Unable to load organization ventures.',
        }));
        return;
      }

      const cloudVentures: Venture[] = (venturesRes.data ?? []).map(({ id, data }) => ({
        id,
        ventureCode: String(data.ventureCode ?? id),
        name: String(data.name ?? 'Venture'),
        location: String(data.location ?? ''),
        district: String(data.district ?? ''),
        state: 'Andhra Pradesh',
        reraNumber: String(data.reraNumber ?? ''),
        developer: 'AJA Estates & Infra Pvt. Ltd.',
        totalAcres: Number(data.totalAcres ?? 0),
        totalPlots: Number(data.totalPlots ?? 0),
        defaultRateColumn: (Number(data.defaultRateColumn ?? 2000) as Venture['defaultRateColumn']),
        pricePerSqYd: Number(data.pricePerSqYd ?? 0),
        launchDate: String(data.launchDate ?? ''),
        status: (data.status as Venture['status']) ?? 'ACTIVE',
        tagline: String(data.tagline ?? ''),
        description: String(data.description ?? ''),
        highlights: Array.isArray(data.highlights) ? data.highlights.map(String) : [],
        accentTint: '#C9A45C',
      }));

      setState((prev) => {
        const mergeSummary = applyOrgVenturesToOperationsState(prev.projects, cloudVentures);
        setOperationsOrgSyncState((syncPrev) => ({
          ...syncPrev,
          mode: 'ORG_FIRESTORE',
          syncing: false,
          offline: false,
          lastSyncedAt: new Date().toLocaleTimeString(),
          error: null,
          conflictIds: mergeSummary.conflictIds,
          localOnlyProjectCount: mergeSummary.localOnlyProjectCount,
        }));

        if (role === 'CUSTOMER') {
          return {
            ...prev,
            landSites: [],
            documentAccessLogs: [],
            vendors: [],
            contractorAssignments: [],
            procurementRequests: [],
            siteMaterialAssets: [],
            qualityInspections: [],
            snagDefects: [],
            maintenanceTickets: [],
            handoverRecords: [],
            auditRecords: [],
          };
        }
        if (!canAccessInternalProcurementOrVendor(role)) {
          return {
            ...prev,
            documentAccessLogs: [],
            vendors: [],
            contractorAssignments: [],
            procurementRequests: [],
            siteMaterialAssets: [],
          };
        }
        return prev;
      });
    },
    []
  );

  const refreshOperationsOrgWorkspace = useCallback(async () => {
    if (!opsActorRef.current) return;
    await loadOperationsOrgWorkspace(opsActorRef.current);
  }, [loadOperationsOrgWorkspace]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        opsActorRef.current = null;
        setOperationsOrgSyncState(INITIAL_OPERATIONS_ORG_SYNC_STATE);
        return;
      }
      try {
        const resolvedRole = await fetchTrustedUserRole(nextUser);
        const actor: OrgActorContext = {
          uid: nextUser.uid,
          emailVerified: nextUser.emailVerified,
          resolvedRole,
        };
        opsActorRef.current = actor;
        await loadOperationsOrgWorkspace(actor);
      } catch (err) {
        opsActorRef.current = null;
        setOperationsOrgSyncState({
          ...INITIAL_OPERATIONS_ORG_SYNC_STATE,
          mode: 'RESTRICTED',
          actorUid: nextUser.uid,
          error: err instanceof Error ? err.message : 'Unable to resolve organization operations role.',
        });
      }
    });
    return unsub;
  }, [loadOperationsOrgWorkspace]);

  useEffect(() => {
    if (operationsOrgSyncState.mode !== 'LOCAL_DEMO') return;
    try {
      localStorage.setItem(OPERATIONS_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota issues
    }
  }, [state, operationsOrgSyncState.mode]);

  const capabilities = useMemo(() => getOperationsCapabilities(activeRole), [activeRole]);

  const actorMember = useMemo(
    () => members.find((m) => m.memberId === activeMemberId) ?? members[0],
    [members, activeMemberId]
  );
  const actorName = actorMember?.name ?? activeRole;

  const recordAudit = (action: string, entityRef: string, details: string) => {
    const entry: OperationsAuditRecord = {
      id: `opsa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
      auditRecords: [entry, ...prev.auditRecords].slice(0, 200),
    }));
    appendExternalAuditLog({ action, entityRef, details, actorName });
  };

  // Sync operational plot status read-only with live Chapter 7 plot inventory so we never drift or mutate bookings
  const syncedPlotMasters = useMemo(() => {
    const liveById = new Map(plots.map((p) => [p.id, p]));
    return state.plotMasters.map((pm) => {
      if (!pm.sourcePlotId) return pm;
      const live = liveById.get(pm.sourcePlotId);
      return live ? { ...pm, operationalStatus: live.status } : pm;
    });
  }, [state.plotMasters, plots]);

  const visibleSites = useMemo(
    () => state.landSites.map((s) => sanitizeSiteForRole(s, activeRole)),
    [state.landSites, activeRole]
  );

  const reconciliationReport = useMemo(
    () =>
      runInventoryReconciliation({
        projects: state.projects,
        layouts: state.layouts,
        plotMasters: syncedPlotMasters,
        bookings,
        livePlots: plots,
      }),
    [state.projects, state.layouts, syncedPlotMasters, bookings, plots]
  );

  const analyticsSnapshot = useMemo(() => {
    const res = buildOperationsAnalyticsSnapshot({
      role: activeRole,
      projects: state.projects,
      sites: state.landSites,
      layouts: state.layouts,
      plotMasters: syncedPlotMasters,
      reconciliation: reconciliationReport,
      milestones: state.milestones,
      vendors: state.vendors,
      procurementRequests: state.procurementRequests,
      snags: state.snagDefects,
      maintenanceTickets: state.maintenanceTickets,
      handovers: state.handoverRecords,
    });
    return res.ok && res.data ? res.data : null;
  }, [
    activeRole,
    state.projects,
    state.landSites,
    state.layouts,
    syncedPlotMasters,
    reconciliationReport,
    state.milestones,
    state.vendors,
    state.procurementRequests,
    state.snagDefects,
    state.maintenanceTickets,
    state.handoverRecords,
  ]);

  const value: OperationsContextValue = {
    capabilities,
    projects: state.projects,
    visibleSites,
    documentAccessLogs: state.documentAccessLogs,
    layouts: state.layouts,
    plotMasters: syncedPlotMasters,
    reconciliationReport,
    milestones: state.milestones,
    vendors: state.vendors,
    contractorAssignments: state.contractorAssignments,
    procurementRequests: state.procurementRequests,
    siteMaterialAssets: state.siteMaterialAssets,
    qualityInspections: state.qualityInspections,
    snagDefects: state.snagDefects,
    maintenanceTickets: state.maintenanceTickets,
    handoverRecords: state.handoverRecords,
    auditRecords: state.auditRecords,
    analyticsSnapshot,
    operationsOrgSyncState,
    refreshOperationsOrgWorkspace,

    // 10.1
    createProject: (input) => {
      const res = createRealEstateProject({
        ...input,
        actorMemberId: activeMemberId,
        actorRole: activeRole,
        ventures,
        members,
        existingProjects: state.projects,
      });
      if (res.ok && res.data) {
        const created = res.data;
        setState((prev) => ({ ...prev, projects: [created, ...prev.projects] }));
        recordAudit('OPS_PROJECT_CREATED', created.projectId, `Created project "${created.name}" (${created.category}).`);
      }
      return res;
    },

    transitionProjectStage: ({ projectId, requestedStage, reason, supportingRef }) => {
      const project = state.projects.find((p) => p.id === projectId);
      if (!project) return { ok: false, error: 'Project not found.' };

      const projectSites = state.landSites.filter((s) => s.projectId === project.id);
      const dueDiligenceApproved =
        projectSites.length === 0 ? true : projectSites.some((s) => s.dueDiligenceApproved);
      const hasApprovedLayout = state.layouts.some(
        (l) => l.projectId === project.id && l.approvalStatus === 'APPROVED'
      );
      const openCriticalSnagsCount = state.snagDefects.filter(
        (s) => s.projectId === project.id && s.severity === 'CRITICAL' && s.status !== 'CLOSED'
      ).length;

      const res = transitionProjectLifecycleStage({
        project,
        requestedStage,
        reason,
        supportingRef,
        actorMemberId: activeMemberId,
        actorName,
        actorRole: activeRole,
        dueDiligenceApproved,
        hasApprovedLayout,
        openCriticalSnagsCount,
      });
      if (res.ok && res.data) {
        const updated = res.data;
        setState((prev) => ({
          ...prev,
          projects: prev.projects.map((p) => (p.id === updated.id ? updated : p)),
        }));
        recordAudit(
          'OPS_PROJECT_STAGE_TRANSITION',
          updated.projectId,
          `${project.status} → ${updated.status} (Ref: ${supportingRef})`
        );
      }
      return res;
    },

    // 10.2
    createLandSite: (input) => {
      const res = onboardLandSite({
        ...input,
        actorRole: activeRole,
        existingSites: state.landSites,
      });
      if (res.ok && res.data) {
        const created = res.data;
        setState((prev) => ({ ...prev, landSites: [created, ...prev.landSites] }));
        recordAudit('OPS_SITE_ONBOARDED', created.siteRef, `Onboarded site "${created.siteName}" (${created.landExtent} ${created.measurementUnit}).`);
      }
      return res;
    },

    updateChecklistItem: ({ siteId, itemId, newStatus, documentRef, remarks, rejectionReason }) => {
      const site = state.landSites.find((s) => s.id === siteId);
      if (!site) return { ok: false, error: 'Land site record not found.' };
      const res = updateDueDiligenceItem({
        site,
        itemId,
        newStatus,
        documentRef,
        remarks,
        rejectionReason,
        actorMemberId: activeMemberId,
        actorName,
        actorRole: activeRole,
      });
      if (res.ok && res.data) {
        const updated = res.data;
        setState((prev) => ({
          ...prev,
          landSites: prev.landSites.map((s) => (s.id === updated.id ? updated : s)),
        }));
        recordAudit('OPS_DUE_DILIGENCE_UPDATED', updated.siteRef, `Checklist item ${itemId} set to ${newStatus}.`);
      }
      return res;
    },

    approveDueDiligence: (siteId) => {
      const site = state.landSites.find((s) => s.id === siteId);
      if (!site) return { ok: false, error: 'Land site record not found.' };
      const res = approveSiteDueDiligence({
        site,
        actorMemberId: activeMemberId,
        actorName,
        actorRole: activeRole,
      });
      if (res.ok && res.data) {
        const updated = res.data;
        setState((prev) => ({
          ...prev,
          landSites: prev.landSites.map((s) => (s.id === updated.id ? updated : s)),
        }));
        recordAudit(
          'OPS_DUE_DILIGENCE_REVIEWED',
          updated.siteRef,
          'Internal due-diligence checklist completion authorized (not legal title certification).'
        );
      }
      return res;
    },

    logSiteDocumentView: (siteId, documentRef) => {
      const log = createDocumentAccessLog({
        siteId,
        documentRef,
        actorMemberId: activeMemberId,
        actorName,
        actorRole: activeRole,
      });
      setState((prev) => ({
        ...prev,
        documentAccessLogs: [log, ...prev.documentAccessLogs].slice(0, 200),
      }));
      recordAudit('OPS_SITE_DOC_ACCESSED', siteId, `Accessed document reference: ${documentRef}`);
    },

    // 10.3
    registerLayout: (input) => {
      const res = registerProjectLayout({
        ...input,
        actorMemberId: activeMemberId,
        actorName,
        actorRole: activeRole,
        existingLayouts: state.layouts,
      });
      if (res.ok && res.data) {
        const created = res.data;
        setState((prev) => ({ ...prev, layouts: [created, ...prev.layouts] }));
        recordAudit('OPS_LAYOUT_REGISTERED', created.layoutRef, `Registered layout draft v${created.version}: "${created.name}".`);
      }
      return res;
    },

    updateLayoutApproval: ({ layoutId, nextStatus, approvedDocumentRef }) => {
      const layout = state.layouts.find((l) => l.id === layoutId);
      if (!layout) return { ok: false, error: 'Layout record not found.' };
      const res = transitionLayoutApproval({
        layout,
        nextStatus,
        approvedDocumentRef,
        actorMemberId: activeMemberId,
        actorName,
        actorRole: activeRole,
      });
      if (res.ok && res.data) {
        const updated = res.data;
        setState((prev) => ({
          ...prev,
          layouts: prev.layouts.map((l) => (l.id === updated.id ? updated : l)),
        }));
        recordAudit('OPS_LAYOUT_STATUS_CHANGED', updated.layoutRef, `Layout status changed to ${updated.approvalStatus}.`);
      }
      return res;
    },

    registerPlotMaster: (input) => {
      const res = createPlotMasterRecord({
        ...input,
        actorRole: activeRole,
        existingPlots: syncedPlotMasters,
        layouts: state.layouts,
      });
      if (res.ok && res.data) {
        const created = res.data;
        setState((prev) => ({ ...prev, plotMasters: [created, ...prev.plotMasters] }));
        recordAudit('OPS_PLOT_MASTER_CREATED', created.plotRef, `Added operational plot ${created.plotNumber} (${created.areaSqYd} sq yd).`);
      }
      return res;
    },

    // 10.4
    addMilestone: (input) => {
      const res = createProjectMilestone({
        ...input,
        actorRole: activeRole,
        members,
        existingMilestones: state.milestones,
      });
      if (res.ok && res.data) {
        const created = res.data;
        setState((prev) => ({ ...prev, milestones: [...prev.milestones, created] }));
        recordAudit('OPS_MILESTONE_CREATED', created.milestoneId, `Added milestone "${created.title}" (weight ${created.weight}).`);
      }
      return res;
    },

    updateMilestone: ({ milestoneId, status, progressPercent, delayReason, note }) => {
      const milestone = state.milestones.find((m) => m.id === milestoneId);
      if (!milestone) return { ok: false, error: 'Milestone not found.' };
      const res = updateMilestoneProgress({
        milestone,
        status,
        progressPercent,
        delayReason,
        note,
        actorMemberId: activeMemberId,
        actorName,
        actorRole: activeRole,
      });
      if (res.ok && res.data) {
        const updated = res.data;
        setState((prev) => ({
          ...prev,
          milestones: prev.milestones.map((m) => (m.id === updated.id ? updated : m)),
        }));
        recordAudit('OPS_MILESTONE_UPDATED', updated.milestoneId, `Updated to ${updated.status} (${updated.progressPercent}%).`);
      }
      return res;
    },

    submitEvidenceForMilestone: ({ milestoneId, evidenceRef, note }) => {
      const milestone = state.milestones.find((m) => m.id === milestoneId);
      if (!milestone) return { ok: false, error: 'Milestone not found.' };
      const res = submitMilestoneEvidence({
        milestone,
        evidenceRef,
        note,
        actorMemberId: activeMemberId,
        actorName,
        actorRole: activeRole,
      });
      if (res.ok && res.data) {
        const updated = res.data;
        setState((prev) => ({
          ...prev,
          milestones: prev.milestones.map((m) => (m.id === updated.id ? updated : m)),
        }));
        recordAudit('OPS_MILESTONE_EVIDENCE_SUBMITTED', updated.milestoneId, `Submitted evidence ref: ${evidenceRef}`);
      }
      return res;
    },

    verifyMilestone: ({ milestoneId, verificationNote }) => {
      const milestone = state.milestones.find((m) => m.id === milestoneId);
      if (!milestone) return { ok: false, error: 'Milestone not found.' };
      const res = verifyAndCompleteMilestone({
        milestone,
        allProjectMilestones: state.milestones.filter((m) => m.projectId === milestone.projectId),
        actorMemberId: activeMemberId,
        actorName,
        actorRole: activeRole,
        verificationNote,
      });
      if (res.ok && res.data) {
        const updated = res.data;
        setState((prev) => ({
          ...prev,
          milestones: prev.milestones.map((m) => (m.id === updated.id ? updated : m)),
        }));
        recordAudit('OPS_MILESTONE_VERIFIED', updated.milestoneId, `Verified COMPLETED (${updated.title}).`);
      }
      return res;
    },

    // 10.5
    createVendor: (input) => {
      const res = registerVendor({
        ...input,
        actorMemberId: activeMemberId,
        actorRole: activeRole,
        existingVendors: state.vendors,
      });
      if (res.ok && res.data) {
        const created = res.data;
        setState((prev) => ({ ...prev, vendors: [created, ...prev.vendors] }));
        recordAudit('OPS_VENDOR_REGISTERED', created.vendorId, `Registered vendor "${created.businessName}" (${created.category}).`);
      }
      return res;
    },

    runVendorAction: ({ vendorId, action, documentRef }) => {
      const vendor = state.vendors.find((v) => v.id === vendorId);
      if (!vendor) return { ok: false, error: 'Vendor record not found.' };
      const res = transitionVendorApproval({
        vendor,
        action,
        documentRef,
        actorMemberId: activeMemberId,
        actorRole: activeRole,
      });
      if (res.ok && res.data) {
        const updated = res.data;
        setState((prev) => ({
          ...prev,
          vendors: prev.vendors.map((v) => (v.id === updated.id ? updated : v)),
        }));
        recordAudit('OPS_VENDOR_GOVERNANCE', updated.vendorId, `Action ${action} → ${updated.approvalStatus} / ${updated.verificationStatus}`);
      }
      return res;
    },

    assignWorkPackage: (input) => {
      const vendor = state.vendors.find((v) => v.id === input.vendorId);
      const project = state.projects.find((p) => p.id === input.projectId);
      if (!vendor || !project) return { ok: false, error: 'Vendor or project not found.' };

      const res = assignContractorWorkPackage({
        vendor,
        project,
        workPackage: input.workPackage,
        scopeOfWork: input.scopeOfWork,
        assignedMilestoneIds: input.assignedMilestoneIds,
        startDate: input.startDate,
        expectedCompletion: input.expectedCompletion,
        contractRef: input.contractRef,
        contractDocumentRef: input.contractDocumentRef,
        actorRole: activeRole,
        projectMilestones: state.milestones,
        existingAssignments: state.contractorAssignments,
      });
      if (res.ok && res.data) {
        const created = res.data;
        setState((prev) => ({
          ...prev,
          contractorAssignments: [created, ...prev.contractorAssignments],
          milestones: prev.milestones.map((m) =>
            created.assignedMilestoneIds.includes(m.id)
              ? { ...m, assignedVendorId: vendor.id }
              : m
          ),
        }));
        recordAudit('OPS_CONTRACTOR_ASSIGNED', created.assignmentId, `Assigned ${vendor.vendorId} to "${created.workPackage}" (no financial ledger entry).`);
      }
      return res;
    },

    logContractorEvent: (input) => {
      const assignment = state.contractorAssignments.find((a) => a.id === input.assignmentId);
      if (!assignment) return { ok: false, error: 'Contractor assignment not found.' };
      const res = updateContractorAssignmentPerformance({
        assignment,
        workStatus: input.workStatus,
        addDefects: input.addDefects,
        delayDays: input.delayDays,
        complianceNotes: input.complianceNotes,
        actorRole: activeRole,
      });
      if (res.ok && res.data) {
        const updated = res.data;
        setState((prev) => ({
          ...prev,
          contractorAssignments: prev.contractorAssignments.map((a) =>
            a.id === updated.id ? updated : a
          ),
        }));
        recordAudit('OPS_CONTRACTOR_UPDATED', updated.assignmentId, `Status ${updated.workStatus}, defects ${updated.defectCount}, delay ${updated.delayDays}d.`);
      }
      return res;
    },

    // 10.6
    createRequisition: (input) => {
      const res = createProcurementRequest({
        ...input,
        actorMemberId: activeMemberId,
        actorName,
        actorRole: activeRole,
        existingRequests: state.procurementRequests,
      });
      if (res.ok && res.data) {
        const created = res.data;
        setState((prev) => ({
          ...prev,
          procurementRequests: [created, ...prev.procurementRequests],
        }));
        recordAudit('OPS_PROCUREMENT_DRAFTED', created.requestRef, `Drafted ${created.quantityOrdered} ${created.unit} of ${created.itemDescription}.`);
      }
      return res;
    },

    advanceRequisition: ({ requestId, targetStatus, decisionNote, receivedQuantityIncrement }) => {
      const request = state.procurementRequests.find((r) => r.id === requestId);
      if (!request) return { ok: false, error: 'Procurement request not found.' };
      const res = transitionProcurementStatus({
        request,
        targetStatus,
        decisionNote,
        receivedQuantityIncrement,
        actorMemberId: activeMemberId,
        actorRole: activeRole,
      });
      if (res.ok && res.data) {
        const { request: updated, stockReceipt } = res.data;
        setState((prev) => ({
          ...prev,
          procurementRequests: prev.procurementRequests.map((r) =>
            r.id === updated.id ? updated : r
          ),
          siteMaterialAssets: stockReceipt
            ? applySiteStockReceipt(prev.siteMaterialAssets, stockReceipt)
            : prev.siteMaterialAssets,
        }));
        recordAudit(
          'OPS_PROCUREMENT_TRANSITION',
          updated.requestRef,
          `${request.status} → ${updated.status} (received ${updated.quantityReceived}/${updated.quantityOrdered} ${updated.unit}).`
        );
        return { ok: true, data: updated };
      }
      return { ok: false, error: res.error };
    },

    addEquipmentAsset: (input) => {
      const res = registerSiteEquipmentAsset({
        ...input,
        actorRole: activeRole,
        existingAssets: state.siteMaterialAssets,
      });
      if (res.ok && res.data) {
        const created = res.data;
        setState((prev) => ({
          ...prev,
          siteMaterialAssets: [created, ...prev.siteMaterialAssets],
        }));
        recordAudit('OPS_EQUIPMENT_REGISTERED', created.assetRef, `Logged site equipment "${created.name}" (${created.quantityOnHand} ${created.unit}).`);
      }
      return res;
    },

    // 10.7
    scheduleInspection: (input) => {
      const res = createQualityInspection({
        ...input,
        inspectorMemberId: activeMemberId,
        inspectorName: actorName,
        actorRole: activeRole,
        existingInspections: state.qualityInspections,
      });
      if (res.ok && res.data) {
        const created = res.data;
        setState((prev) => ({
          ...prev,
          qualityInspections: [created, ...prev.qualityInspections],
        }));
        recordAudit('OPS_QA_INSPECTION_SCHEDULED', created.inspectionRef, `Scheduled QA inspection "${created.title}".`);
      }
      return res;
    },

    signOffInspection: ({ inspectionId, outcome, evidenceRef, findingsSummary }) => {
      const inspection = state.qualityInspections.find((i) => i.id === inspectionId);
      if (!inspection) return { ok: false, error: 'Quality inspection not found.' };
      const res = signOffQualityInspection({
        inspection,
        outcome,
        evidenceRef,
        findingsSummary,
        actorMemberId: activeMemberId,
        actorRole: activeRole,
      });
      if (res.ok && res.data) {
        const updated = res.data;
        setState((prev) => ({
          ...prev,
          qualityInspections: prev.qualityInspections.map((i) =>
            i.id === updated.id ? updated : i
          ),
        }));
        recordAudit('OPS_QA_INSPECTION_SIGNED_OFF', updated.inspectionRef, `Outcome: ${updated.status} (internal QA, not statutory certificate).`);
      }
      return res;
    },

    addSnagDefect: (input) => {
      const res = logSnagDefect({
        ...input,
        actorRole: activeRole,
        existingSnags: state.snagDefects,
      });
      if (res.ok && res.data) {
        const created = res.data;
        setState((prev) => ({ ...prev, snagDefects: [created, ...prev.snagDefects] }));
        recordAudit('OPS_SNAG_LOGGED', created.snagRef, `Logged ${created.severity} snag: ${created.description}`);
      }
      return res;
    },

    advanceSnag: ({ snagId, targetStatus, remediationEvidenceRef }) => {
      const snag = state.snagDefects.find((s) => s.id === snagId);
      if (!snag) return { ok: false, error: 'Snag defect not found.' };
      const res = transitionSnagStatus({
        snag,
        targetStatus,
        remediationEvidenceRef,
        actorRole: activeRole,
      });
      if (res.ok && res.data) {
        const updated = res.data;
        setState((prev) => ({
          ...prev,
          snagDefects: prev.snagDefects.map((s) => (s.id === updated.id ? updated : s)),
        }));
        recordAudit('OPS_SNAG_TRANSITION', updated.snagRef, `${snag.status} → ${updated.status}`);
      }
      return res;
    },

    // 10.8
    logMaintenance: (input) => {
      const res = createMaintenanceTicket({
        ...input,
        actorMemberId: activeMemberId,
        actorRole: activeRole,
        existingTickets: state.maintenanceTickets,
      });
      if (res.ok && res.data) {
        const created = res.data;
        setState((prev) => ({
          ...prev,
          maintenanceTickets: [created, ...prev.maintenanceTickets],
        }));
        recordAudit('OPS_MAINTENANCE_LOGGED', created.ticketRef, `Logged ${created.priority} ${created.category} ticket.`);
      }
      return res;
    },

    advanceMaintenance: ({ ticketId, targetStatus, assignedVendorId }) => {
      const ticket = state.maintenanceTickets.find((t) => t.id === ticketId);
      if (!ticket) return { ok: false, error: 'Maintenance ticket not found.' };
      const res = transitionMaintenanceTicket({
        ticket,
        targetStatus,
        assignedVendorId,
        actorRole: activeRole,
      });
      if (res.ok && res.data) {
        const updated = res.data;
        setState((prev) => ({
          ...prev,
          maintenanceTickets: prev.maintenanceTickets.map((t) =>
            t.id === updated.id ? updated : t
          ),
        }));
        recordAudit('OPS_MAINTENANCE_UPDATED', updated.ticketRef, `${ticket.status} → ${updated.status}`);
      }
      return res;
    },

    createHandover: ({ projectId, plotId, bookingId, remarks }) => {
      const plot = plotId ? plots.find((p) => p.id === plotId) ?? null : null;
      const booking = bookingId ? bookings.find((b) => b.id === bookingId) ?? null : null;
      const res = createHandoverReadinessRecord({
        projectId,
        plot,
        booking,
        remarks,
        actorMemberId: activeMemberId,
        actorRole: activeRole,
        existingHandovers: state.handoverRecords,
      });
      if (res.ok && res.data) {
        const created = res.data;
        setState((prev) => ({
          ...prev,
          handoverRecords: [created, ...prev.handoverRecords],
        }));
        recordAudit('OPS_HANDOVER_CREATED', created.handoverRef, `Created operational handover readiness record.`);
      }
      return res;
    },

    saveHandoverChecklist: ({
      handoverId,
      infrastructureVerified,
      openCriticalSnagsZero,
      documentsPackReady,
      siteBoundaryDemarcated,
      remarks,
    }) => {
      const record = state.handoverRecords.find((h) => h.id === handoverId);
      if (!record) return { ok: false, error: 'Handover readiness record not found.' };
      const res = updateHandoverChecklist({
        record,
        infrastructureVerified,
        openCriticalSnagsZero,
        documentsPackReady,
        siteBoundaryDemarcated,
        remarks,
        actorRole: activeRole,
      });
      if (res.ok && res.data) {
        const updated = res.data;
        setState((prev) => ({
          ...prev,
          handoverRecords: prev.handoverRecords.map((h) => (h.id === updated.id ? updated : h)),
        }));
        recordAudit('OPS_HANDOVER_CHECKLIST_UPDATED', updated.handoverRef, `Status: ${updated.status}`);
      }
      return res;
    },

    signOffHandover: (handoverId) => {
      const record = state.handoverRecords.find((h) => h.id === handoverId);
      if (!record) return { ok: false, error: 'Handover readiness record not found.' };
      const res = signOffHandoverReadiness({
        record,
        projectSnags: state.snagDefects,
        actorMemberId: activeMemberId,
        actorRole: activeRole,
      });
      if (res.ok && res.data) {
        const updated = res.data;
        setState((prev) => ({
          ...prev,
          handoverRecords: prev.handoverRecords.map((h) => (h.id === updated.id ? updated : h)),
        }));
        recordAudit('OPS_HANDOVER_SIGNED_OFF', updated.handoverRef, 'Handover readiness signed off (zero booking/financial mutation).');
      }
      return res;
    },
  };

  return <OperationsContext.Provider value={value}>{children}</OperationsContext.Provider>;
};

export function useOperationsStore(): OperationsContextValue {
  const ctx = useContext(OperationsContext);
  if (!ctx) {
    throw new Error('useOperationsStore must be used inside OperationsProvider');
  }
  return ctx;
}
