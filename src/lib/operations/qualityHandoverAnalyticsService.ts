import { Booking, Plot, UserRole } from '../../types/aja';
import {
  HandoverReadinessRecord,
  InventoryReconciliationReport,
  LandSiteRecord,
  MaintenanceStatus,
  MaintenanceTicket,
  OperationsActionResult,
  OperationsAnalyticsSnapshot,
  PlotMasterRecord,
  ProcurementRequest,
  ProjectLayoutRecord,
  ProjectMilestone,
  ProjectProgressSummary,
  QualityInspectionRecord,
  RealEstateProject,
  SnagDefectRecord,
  SnagStatus,
  VendorRecord,
} from '../../types/operations';
import {
  calculateWeightedProjectCompletion,
  getDelayedAndUpcomingMilestones,
} from './milestoneTrackingService';
import {
  checkExecutiveApprovalGuard,
  getOperationsCapabilities,
} from './operationsPermissions';

// ============================================================================
// 10.7 Quality Inspections, Snag Lists & Compliance Sign-Off
// ============================================================================

export interface CreateQualityInspectionInput {
  projectId: string;
  milestoneId?: string | null;
  vendorId?: string | null;
  title: string;
  inspectionArea: string;
  scheduledDate: string;
  inspectorMemberId: string;
  inspectorName: string;
  actorRole: UserRole;
  existingInspections: QualityInspectionRecord[];
}

export function createQualityInspection(
  input: CreateQualityInspectionInput
): OperationsActionResult<QualityInspectionRecord> {
  const cap = getOperationsCapabilities(input.actorRole);
  if (!cap.canManageQualityInspections) {
    return { ok: false, error: 'Your role is not authorized to schedule quality inspections.' };
  }
  if (!input.title || input.title.trim().length < 4) {
    return { ok: false, error: 'Inspection title must be at least 4 characters.' };
  }
  if (!input.scheduledDate) {
    return { ok: false, error: 'Scheduled inspection date is required.' };
  }

  const record: QualityInspectionRecord = {
    id: `qai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    inspectionRef: `QAI-${String(101 + input.existingInspections.length).padStart(4, '0')}`,
    projectId: input.projectId,
    milestoneId: input.milestoneId ?? null,
    vendorId: input.vendorId ?? null,
    title: input.title.trim(),
    inspectionArea: input.inspectionArea.trim() || 'Site Infrastructure',
    scheduledDate: input.scheduledDate,
    completedDate: null,
    inspectorMemberId: input.inspectorMemberId,
    inspectorName: input.inspectorName,
    status: 'SCHEDULED',
    evidenceRefs: [],
    findingsSummary: '',
    internalQaNotStatutoryCertification: true,
  };

  return { ok: true, data: record };
}

export interface SignOffQualityInspectionInput {
  inspection: QualityInspectionRecord;
  outcome: 'PASSED' | 'FAILED_WITH_SNAGS';
  evidenceRef: string;
  findingsSummary: string;
  actorMemberId: string;
  actorRole: UserRole;
}

export function signOffQualityInspection(
  input: SignOffQualityInspectionInput
): OperationsActionResult<QualityInspectionRecord> {
  const cap = getOperationsCapabilities(input.actorRole);
  const auth = checkExecutiveApprovalGuard({
    role: input.actorRole,
    actorMemberId: input.actorMemberId,
    submitterMemberId: input.inspection.inspectorMemberId,
    actionLabel: `sign off QA inspection ${input.inspection.inspectionRef}`,
    allowedFlag: cap.canSignOffQualityAndHandover,
  });
  if (!auth.allowed) {
    return { ok: false, error: auth.reason };
  }

  const combinedEvidence = input.evidenceRef?.trim()
    ? Array.from(new Set([...input.inspection.evidenceRefs, input.evidenceRef.trim()]))
    : input.inspection.evidenceRefs;

  if (combinedEvidence.length === 0) {
    return {
      ok: false,
      error: 'Evidence reference is required before signing off a quality inspection.',
    };
  }
  if (!input.findingsSummary || input.findingsSummary.trim().length < 6) {
    return { ok: false, error: 'Findings summary (min 6 characters) is required for sign-off.' };
  }

  const now = new Date().toISOString();
  return {
    ok: true,
    data: {
      ...input.inspection,
      status: input.outcome,
      evidenceRefs: combinedEvidence,
      findingsSummary: input.findingsSummary.trim(),
      completedDate: now.slice(0, 10),
      signedOffByMemberId: input.actorMemberId,
      signedOffAt: now,
      internalQaNotStatutoryCertification: true,
    },
  };
}

export const ALLOWED_SNAG_TRANSITIONS: Record<SnagStatus, SnagStatus[]> = {
  OPEN: ['IN_REMEDIATION'],
  IN_REMEDIATION: ['RE_INSPECTION'],
  RE_INSPECTION: ['CLOSED', 'IN_REMEDIATION'],
  CLOSED: [],
};

export function logSnagDefect(params: {
  inspectionId: string;
  projectId: string;
  vendorId?: string | null;
  description: string;
  severity: SnagDefectRecord['severity'];
  actorRole: UserRole;
  existingSnags: SnagDefectRecord[];
}): OperationsActionResult<SnagDefectRecord> {
  const cap = getOperationsCapabilities(params.actorRole);
  if (!cap.canManageQualityInspections) {
    return { ok: false, error: 'Your role cannot log quality snag defects.' };
  }
  if (!params.description || params.description.trim().length < 6) {
    return { ok: false, error: 'Snag description must be at least 6 characters.' };
  }

  return {
    ok: true,
    data: {
      id: `sng-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      snagRef: `SNG-${String(101 + params.existingSnags.length).padStart(4, '0')}`,
      inspectionId: params.inspectionId,
      projectId: params.projectId,
      vendorId: params.vendorId ?? null,
      description: params.description.trim(),
      severity: params.severity,
      status: 'OPEN',
      remediationEvidenceRef: null,
      loggedAt: new Date().toISOString(),
      closedAt: null,
    },
  };
}

export function transitionSnagStatus(params: {
  snag: SnagDefectRecord;
  targetStatus: SnagStatus;
  remediationEvidenceRef?: string;
  actorRole: UserRole;
}): OperationsActionResult<SnagDefectRecord> {
  const cap = getOperationsCapabilities(params.actorRole);
  if (!cap.canManageQualityInspections) {
    return { ok: false, error: 'Your role cannot update snag remediation status.' };
  }

  const allowed = ALLOWED_SNAG_TRANSITIONS[params.snag.status] ?? [];
  if (!allowed.includes(params.targetStatus)) {
    return {
      ok: false,
      error: `Invalid snag transition: ${params.snag.status} → ${params.targetStatus} is not permitted.`,
    };
  }

  const evidenceRef =
    params.remediationEvidenceRef?.trim() || params.snag.remediationEvidenceRef;

  if (params.targetStatus === 'CLOSED') {
    if (!cap.canSignOffQualityAndHandover) {
      return {
        ok: false,
        error: 'Only Chairman or Senior Management can formally close a verified snag after re-inspection.',
      };
    }
    if (!evidenceRef || evidenceRef.length < 4) {
      return {
        ok: false,
        error: 'Remediation evidence reference is mandatory before closing a snag defect.',
      };
    }
  }

  return {
    ok: true,
    data: {
      ...params.snag,
      status: params.targetStatus,
      remediationEvidenceRef: evidenceRef ?? null,
      closedAt: params.targetStatus === 'CLOSED' ? new Date().toISOString() : params.snag.closedAt,
    },
  };
}

// ============================================================================
// 10.8 Facility Maintenance, Handover Readiness & Possession Operations
// ============================================================================

export const ALLOWED_MAINTENANCE_TRANSITIONS: Record<MaintenanceStatus, MaintenanceStatus[]> = {
  OPEN: ['ASSIGNED', 'IN_PROGRESS'],
  ASSIGNED: ['IN_PROGRESS', 'RESOLVED'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'],
  CLOSED: [],
};

export function createMaintenanceTicket(params: {
  projectId: string;
  plotNumber?: string | null;
  category: MaintenanceTicket['category'];
  priority: MaintenanceTicket['priority'];
  summary: string;
  assignedVendorId?: string | null;
  actorMemberId: string;
  actorRole: UserRole;
  existingTickets: MaintenanceTicket[];
}): OperationsActionResult<MaintenanceTicket> {
  const cap = getOperationsCapabilities(params.actorRole);
  if (!cap.canLogMaintenance) {
    return { ok: false, error: 'Your role cannot log facility maintenance tickets.' };
  }
  if (!params.summary || params.summary.trim().length < 6) {
    return { ok: false, error: 'Maintenance issue summary must be at least 6 characters.' };
  }

  return {
    ok: true,
    data: {
      id: `mnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ticketRef: `MNT-${String(101 + params.existingTickets.length).padStart(4, '0')}`,
      projectId: params.projectId,
      plotNumber: params.plotNumber?.trim() || null,
      category: params.category,
      priority: params.priority,
      summary: params.summary.trim(),
      assignedVendorId: params.assignedVendorId ?? null,
      status: params.assignedVendorId ? 'ASSIGNED' : 'OPEN',
      loggedByMemberId: params.actorMemberId,
      loggedAt: new Date().toISOString(),
      resolvedAt: null,
    },
  };
}

export function transitionMaintenanceTicket(params: {
  ticket: MaintenanceTicket;
  targetStatus: MaintenanceStatus;
  assignedVendorId?: string | null;
  actorRole: UserRole;
}): OperationsActionResult<MaintenanceTicket> {
  const cap = getOperationsCapabilities(params.actorRole);
  if (!cap.canManageMilestones) {
    return { ok: false, error: 'Only operations managers or executives can progress maintenance tickets.' };
  }
  const allowed = ALLOWED_MAINTENANCE_TRANSITIONS[params.ticket.status] ?? [];
  if (!allowed.includes(params.targetStatus)) {
    return {
      ok: false,
      error: `Invalid maintenance transition: ${params.ticket.status} → ${params.targetStatus}.`,
    };
  }

  return {
    ok: true,
    data: {
      ...params.ticket,
      status: params.targetStatus,
      assignedVendorId:
        params.assignedVendorId !== undefined
          ? params.assignedVendorId
          : params.ticket.assignedVendorId,
      resolvedAt:
        params.targetStatus === 'RESOLVED' || params.targetStatus === 'CLOSED'
          ? params.ticket.resolvedAt ?? new Date().toISOString()
          : params.ticket.resolvedAt,
    },
  };
}

export function createHandoverReadinessRecord(params: {
  projectId: string;
  plot?: Plot | null;
  booking?: Booking | null;
  remarks: string;
  actorMemberId: string;
  actorRole: UserRole;
  existingHandovers: HandoverReadinessRecord[];
}): OperationsActionResult<HandoverReadinessRecord> {
  const cap = getOperationsCapabilities(params.actorRole);
  if (!cap.canManageQualityInspections) {
    return { ok: false, error: 'Your role cannot initiate handover readiness checklists.' };
  }

  return {
    ok: true,
    data: {
      id: `hnd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      handoverRef: `HND-${String(101 + params.existingHandovers.length).padStart(4, '0')}`,
      projectId: params.projectId,
      plotId: params.plot?.id ?? null,
      plotNumber: params.plot?.plotNumber ?? null,
      bookingId: params.booking?.id ?? null,
      customerName: params.booking?.customerName ?? null,
      infrastructureVerified: false,
      openCriticalSnagsZero: false,
      documentsPackReady: false,
      siteBoundaryDemarcated: false,
      status: 'CHECKLIST_IN_PROGRESS',
      preparedByMemberId: params.actorMemberId,
      remarks:
        params.remarks.trim() ||
        'Operational handover readiness tracking (read-only link to booking; never mutates Chapter 7/8 state).',
      mutatesBookingOrFinancialState: false,
    },
  };
}

export function updateHandoverChecklist(params: {
  record: HandoverReadinessRecord;
  infrastructureVerified: boolean;
  openCriticalSnagsZero: boolean;
  documentsPackReady: boolean;
  siteBoundaryDemarcated: boolean;
  remarks?: string;
  actorRole: UserRole;
}): OperationsActionResult<HandoverReadinessRecord> {
  const cap = getOperationsCapabilities(params.actorRole);
  if (!cap.canManageQualityInspections) {
    return { ok: false, error: 'Your role cannot update handover readiness checklists.' };
  }
  if (params.record.status === 'HANDED_OVER') {
    return { ok: false, error: 'Completed handover readiness records are locked.' };
  }

  const allReady =
    params.infrastructureVerified &&
    params.openCriticalSnagsZero &&
    params.documentsPackReady &&
    params.siteBoundaryDemarcated;

  return {
    ok: true,
    data: {
      ...params.record,
      infrastructureVerified: params.infrastructureVerified,
      openCriticalSnagsZero: params.openCriticalSnagsZero,
      documentsPackReady: params.documentsPackReady,
      siteBoundaryDemarcated: params.siteBoundaryDemarcated,
      status: allReady ? 'READY_FOR_SIGN_OFF' : 'CHECKLIST_IN_PROGRESS',
      remarks: params.remarks?.trim() || params.record.remarks,
      mutatesBookingOrFinancialState: false,
    },
  };
}

/**
 * Prerequisite-gated handover readiness sign-off.
 * Strictly isolated from Chapter 7 bookings and Chapter 8 financial ledgers.
 */
export function signOffHandoverReadiness(params: {
  record: HandoverReadinessRecord;
  projectSnags: SnagDefectRecord[];
  actorMemberId: string;
  actorRole: UserRole;
}): OperationsActionResult<HandoverReadinessRecord> {
  const cap = getOperationsCapabilities(params.actorRole);
  const auth = checkExecutiveApprovalGuard({
    role: params.actorRole,
    actorMemberId: params.actorMemberId,
    submitterMemberId: params.record.preparedByMemberId,
    actionLabel: `sign off handover readiness ${params.record.handoverRef}`,
    allowedFlag: cap.canSignOffQualityAndHandover,
  });
  if (!auth.allowed) {
    return { ok: false, error: auth.reason };
  }

  const allChecklistChecked =
    params.record.infrastructureVerified &&
    params.record.openCriticalSnagsZero &&
    params.record.documentsPackReady &&
    params.record.siteBoundaryDemarcated;

  if (!allChecklistChecked) {
    return {
      ok: false,
      error:
        'Cannot sign off handover readiness: all four prerequisite checklist items must be verified first.',
    };
  }

  const liveOpenCriticalSnags = params.projectSnags.filter(
    (s) => s.projectId === params.record.projectId && s.severity === 'CRITICAL' && s.status !== 'CLOSED'
  );
  if (liveOpenCriticalSnags.length > 0) {
    return {
      ok: false,
      error: `Handover sign-off blocked: ${liveOpenCriticalSnags.length} live open CRITICAL snag(s) remain on this project.`,
    };
  }

  return {
    ok: true,
    data: {
      ...params.record,
      status: 'HANDED_OVER',
      signedOffByMemberId: params.actorMemberId,
      signedOffAt: new Date().toISOString(),
      mutatesBookingOrFinancialState: false,
    },
  };
}

// ============================================================================
// 10.9 Inventory Intelligence, Operational Analytics & Formula-Safe Exports
// ============================================================================

export function buildOperationsAnalyticsSnapshot(params: {
  role: UserRole;
  projects: RealEstateProject[];
  sites: LandSiteRecord[];
  layouts: ProjectLayoutRecord[];
  plotMasters: PlotMasterRecord[];
  reconciliation: InventoryReconciliationReport;
  milestones: ProjectMilestone[];
  vendors: VendorRecord[];
  procurementRequests: ProcurementRequest[];
  snags: SnagDefectRecord[];
  maintenanceTickets: MaintenanceTicket[];
  handovers: HandoverReadinessRecord[];
  asOfDate?: string;
}): OperationsActionResult<OperationsAnalyticsSnapshot> {
  const cap = getOperationsCapabilities(params.role);
  if (!cap.canAccessOperationsHub) {
    return {
      ok: false,
      error: 'Customer accounts are not authorized to access internal property operations analytics.',
    };
  }

  const asOf = params.asOfDate ?? new Date().toISOString().slice(0, 10);
  const projectSummaries: ProjectProgressSummary[] = params.projects.map((p) => {
    const pMilestones = params.milestones.filter((m) => m.projectId === p.id);
    const weighted = calculateWeightedProjectCompletion(pMilestones);
    const { delayed } = getDelayedAndUpcomingMilestones(pMilestones, asOf);
    const pSites = params.sites.filter((s) => s.projectId === p.id);
    const ddItems = pSites.flatMap((s) => s.checklist);
    const ddVerified = ddItems.filter(
      (i) => i.status === 'VERIFIED' || i.status === 'NOT_APPLICABLE'
    ).length;

    return {
      projectId: p.projectId,
      projectName: p.name,
      ventureId: p.ventureId,
      status: p.status,
      weightedCompletionPercent: weighted,
      completedMilestones: pMilestones.filter((m) => m.status === 'COMPLETED').length,
      totalMilestones: pMilestones.filter((m) => m.status !== 'CANCELLED').length,
      delayedMilestones: delayed.length,
      dueDiligenceVerifiedCount: ddVerified,
      dueDiligenceTotalCount: ddItems.length,
      openSnagCount: params.snags.filter((s) => s.projectId === p.id && s.status !== 'CLOSED')
        .length,
      openMaintenanceCount: params.maintenanceTickets.filter(
        (t) => t.projectId === p.id && t.status !== 'CLOSED'
      ).length,
    };
  });

  const avgWeighted =
    projectSummaries.length > 0
      ? Math.round(
          (projectSummaries.reduce((acc, s) => acc + s.weightedCompletionPercent, 0) /
            projectSummaries.length) *
            10
        ) / 10
      : 0;

  const { delayed: allDelayed } = getDelayedAndUpcomingMilestones(params.milestones, asOf);

  const snapshot: OperationsAnalyticsSnapshot = {
    scopeLabel:
      params.role === 'CHAIRMAN' || params.role === 'SENIOR_MANAGEMENT'
        ? 'Executive Portfolio Operations Scope'
        : params.role === 'MANAGER'
        ? 'Operations Manager Execution Scope'
        : 'Field Agent Read-Only Operations View',
    totalProjects: params.projects.length,
    activeProjects: params.projects.filter(
      (p) => p.status !== 'COMPLETED' && p.status !== 'CANCELLED'
    ).length,
    completedProjects: params.projects.filter((p) => p.status === 'COMPLETED').length,
    averageWeightedCompletionPercent: avgWeighted,
    totalSitesOnboarded: params.sites.length,
    totalLayoutsRegistered: params.layouts.length,
    approvedLayoutsCount: params.layouts.filter((l) => l.approvalStatus === 'APPROVED').length,
    totalPlotMasters: params.plotMasters.length,
    availablePlotCount: params.plotMasters.filter((p) => p.operationalStatus === 'AVAILABLE')
      .length,
    reservedPlotCount: params.plotMasters.filter((p) => p.operationalStatus === 'RESERVED').length,
    soldPlotCount: params.plotMasters.filter((p) => p.operationalStatus === 'SOLD').length,
    blockedPlotCount: params.plotMasters.filter((p) => p.operationalStatus === 'BLOCKED').length,
    reconciliationIssueCount: params.reconciliation.issueCount,
    delayedMilestonesCount: allDelayed.length,
    approvedVendorsCount: params.vendors.filter((v) => v.approvalStatus === 'APPROVED').length,
    openProcurementCount: params.procurementRequests.filter(
      (r) => r.status !== 'CLOSED' && r.status !== 'REJECTED'
    ).length,
    openSnagsCount: params.snags.filter((s) => s.status !== 'CLOSED').length,
    openMaintenanceCount: params.maintenanceTickets.filter((t) => t.status !== 'CLOSED').length,
    handoverCompletedCount: params.handovers.filter((h) => h.status === 'HANDED_OVER').length,
    projectSummaries,
  };

  return { ok: true, data: snapshot };
}

/**
 * Formula-injection safe CSV cell encoder.
 * Neutralizes leading '=', '+', '-', '@', '\t', '\r' so spreadsheets cannot execute formulas.
 */
export function sanitizeOpsCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildPortfolioOperationsCsv(snapshot: OperationsAnalyticsSnapshot): string {
  const headers = [
    'Project ID',
    'Project Name',
    'Lifecycle Stage',
    'Weighted Completion %',
    'Completed Milestones',
    'Total Milestones',
    'Delayed Milestones',
    'Due Diligence Verified',
    'Open Snags',
    'Open Maintenance Tickets',
  ];
  const rows = snapshot.projectSummaries.map((p) =>
    [
      p.projectId,
      p.projectName,
      p.status,
      p.weightedCompletionPercent,
      p.completedMilestones,
      p.totalMilestones,
      p.delayedMilestones,
      `${p.dueDiligenceVerifiedCount}/${p.dueDiligenceTotalCount}`,
      p.openSnagCount,
      p.openMaintenanceCount,
    ]
      .map(sanitizeOpsCsvCell)
      .join(',')
  );

  return [headers.map(sanitizeOpsCsvCell).join(','), ...rows].join('\n');
}

export function buildInventoryReconciliationCsv(report: InventoryReconciliationReport): string {
  const headers = ['Finding ID', 'Issue Type', 'Severity', 'Entity Reference', 'Detail'];
  const rows = report.findings.map((f) =>
    [f.id, f.issueType, f.severity, f.entityRef, f.detail].map(sanitizeOpsCsvCell).join(',')
  );
  return [headers.map(sanitizeOpsCsvCell).join(','), ...rows].join('\n');
}
