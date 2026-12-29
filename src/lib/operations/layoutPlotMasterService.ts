import { Booking, Plot, UserRole, Venture } from '../../types/aja';
import {
  InventoryReconciliationFinding,
  InventoryReconciliationReport,
  LayoutApprovalStatus,
  OperationsActionResult,
  PlotMasterRecord,
  ProjectLayoutRecord,
  RealEstateProject,
} from '../../types/operations';
import {
  checkExecutiveApprovalGuard,
  getOperationsCapabilities,
} from './operationsPermissions';

export interface RegisterLayoutInput {
  ventureId: string;
  projectId: string;
  name: string;
  documentRef: string;
  totalArea: number;
  measurementUnit: 'ACRES' | 'SQ_YARDS';
  summary: string;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  existingLayouts: ProjectLayoutRecord[];
}

export function registerProjectLayout(
  input: RegisterLayoutInput
): OperationsActionResult<ProjectLayoutRecord> {
  const cap = getOperationsCapabilities(input.actorRole);
  if (!cap.canManageLayoutsAndPlots) {
    return { ok: false, error: 'Your role is not authorized to register project layouts.' };
  }

  if (!input.name || input.name.trim().length < 3) {
    return { ok: false, error: 'Layout name must be at least 3 characters.' };
  }
  if (!Number.isFinite(input.totalArea) || input.totalArea <= 0) {
    return { ok: false, error: 'Layout total area must be a positive number.' };
  }

  const sameProjectLayouts = input.existingLayouts.filter((l) => l.projectId === input.projectId);
  const nextVersion = sameProjectLayouts.length + 1;
  const now = new Date().toISOString();
  const layoutRef = `LAY-${String(301 + input.existingLayouts.length).padStart(4, '0')}`;

  const layout: ProjectLayoutRecord = {
    id: `lay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    layoutRef,
    ventureId: input.ventureId,
    projectId: input.projectId,
    name: input.name.trim(),
    approvedDocumentRef: null,
    version: nextVersion,
    totalArea: input.totalArea,
    measurementUnit: input.measurementUnit,
    approvalStatus: 'DRAFT',
    /** Strictly false until approved by Chairman / Senior Management */
    publishableToDiscovery: false,
    revisions: [
      {
        version: nextVersion,
        changedAt: now,
        changedBy: input.actorName,
        summary: input.summary.trim() || 'Initial layout draft uploaded for operational review.',
        documentRef: input.documentRef.trim() || `private/layouts/${layoutRef}-v${nextVersion}.pdf`,
      },
    ],
    createdByMemberId: input.actorMemberId,
    createdAt: now,
  };

  return { ok: true, data: layout };
}

export function transitionLayoutApproval(params: {
  layout: ProjectLayoutRecord;
  nextStatus: LayoutApprovalStatus;
  approvedDocumentRef?: string;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
}): OperationsActionResult<ProjectLayoutRecord> {
  const { layout, nextStatus, approvedDocumentRef, actorMemberId, actorName, actorRole } = params;
  const cap = getOperationsCapabilities(actorRole);

  if (nextStatus === 'APPROVED' || nextStatus === 'REVISION_REQUIRED' || nextStatus === 'SUPERSEDED') {
    const auth = checkExecutiveApprovalGuard({
      role: actorRole,
      actorMemberId,
      submitterMemberId: layout.createdByMemberId,
      actionLabel: `mark layout ${nextStatus}`,
      allowedFlag: cap.canApproveLayouts,
    });
    if (!auth.allowed) {
      return { ok: false, error: auth.reason };
    }
  } else if (!cap.canManageLayoutsAndPlots) {
    return { ok: false, error: 'Your role cannot submit layouts.' };
  }

  if (nextStatus === 'APPROVED' && (!approvedDocumentRef || approvedDocumentRef.trim().length < 4)) {
    return {
      ok: false,
      error: 'Approving a layout requires an authorized approved layout document reference.',
    };
  }

  const now = new Date().toISOString();
  return {
    ok: true,
    data: {
      ...layout,
      approvalStatus: nextStatus,
      approvedDocumentRef:
        nextStatus === 'APPROVED' ? approvedDocumentRef!.trim() : layout.approvedDocumentRef,
      publishableToDiscovery: nextStatus === 'APPROVED',
      approvedByMemberId: nextStatus === 'APPROVED' ? actorMemberId : layout.approvedByMemberId,
      approvedAt: nextStatus === 'APPROVED' ? now : layout.approvedAt,
      revisions: [
        {
          version: layout.version,
          changedAt: now,
          changedBy: actorName,
          summary: `Layout transitioned to ${nextStatus}.`,
          documentRef: approvedDocumentRef?.trim() || layout.revisions[0]?.documentRef || 'N/A',
        },
        ...layout.revisions,
      ],
    },
  };
}

export interface CreatePlotMasterInput {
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
  actorRole: UserRole;
  existingPlots: PlotMasterRecord[];
  layouts: ProjectLayoutRecord[];
}

export function createPlotMasterRecord(
  input: CreatePlotMasterInput
): OperationsActionResult<PlotMasterRecord> {
  const cap = getOperationsCapabilities(input.actorRole);
  if (!cap.canManageLayoutsAndPlots) {
    return { ok: false, error: 'Your role cannot register operational plot masters.' };
  }

  const layout = input.layouts.find((l) => l.id === input.layoutId);
  if (!layout) {
    return { ok: false, error: 'Referenced layout does not exist.' };
  }

  const normalizedNo = input.plotNumber.trim().toUpperCase();
  if (!normalizedNo) {
    return { ok: false, error: 'Plot number is required.' };
  }

  const duplicate = input.existingPlots.some(
    (p) => p.layoutId === input.layoutId && p.plotNumber.trim().toUpperCase() === normalizedNo
  );
  if (duplicate) {
    return {
      ok: false,
      error: `Duplicate plot number blocked: ${normalizedNo} already exists in layout ${layout.layoutRef}.`,
    };
  }

  if (
    !Number.isFinite(input.widthFt) ||
    input.widthFt <= 0 ||
    !Number.isFinite(input.lengthFt) ||
    input.lengthFt <= 0 ||
    !Number.isFinite(input.areaSqYd) ||
    input.areaSqYd <= 0
  ) {
    return { ok: false, error: 'Plot width, length, and area (sq yd) must all be positive values.' };
  }

  const plotRef = `PM-${layout.layoutRef}-${normalizedNo}`;
  const record: PlotMasterRecord = {
    id: `pm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    plotRef,
    ventureId: input.ventureId,
    projectId: input.projectId,
    layoutId: input.layoutId,
    plotNumber: normalizedNo,
    plotCategory: input.plotCategory,
    areaSqYd: input.areaSqYd,
    widthFt: input.widthFt,
    lengthFt: input.lengthFt,
    roadFacingDetails: input.roadFacingDetails.trim() || '40-ft Internal Avenue',
    isCorner: input.isCorner,
    orientation: input.orientation,
    approvedPricePerSqYd: Math.max(1000, Math.round(input.approvedPricePerSqYd)),
    operationalStatus: 'AVAILABLE',
    supportingDocumentRefs: [],
    /** Never invent GPS coordinates */
    verifiedCoordinates: null,
  };

  return { ok: true, data: record };
}

/**
 * Safely maps existing AJA ventures & plots into operational layouts & plot masters
 * without creating duplicates, mutating existing bookings, or inventing GPS coordinates.
 */
export function buildBaselineLayoutsAndPlotMasters(
  ventures: Venture[],
  projects: RealEstateProject[],
  plots: Plot[]
): { layouts: ProjectLayoutRecord[]; plotMasters: PlotMasterRecord[] } {
  const layouts: ProjectLayoutRecord[] = [];
  const plotMasters: PlotMasterRecord[] = [];

  for (let i = 0; i < ventures.length; i++) {
    const v = ventures[i];
    const proj = projects.find((p) => p.ventureId === v.id);
    if (!proj) continue;

    const layoutId = `lay-base-${v.id}`;
    const isApproved = v.status !== 'PRE_LAUNCH';
    layouts.push({
      id: layoutId,
      layoutRef: `LAY-${String(301 + i).padStart(4, '0')}`,
      ventureId: v.id,
      projectId: proj.id,
      name: `${v.name} — Master Layout v1`,
      approvedDocumentRef: isApproved ? `RERA-${v.reraNumber}-LAYOUT-V1.pdf` : null,
      version: 1,
      totalArea: v.totalAcres,
      measurementUnit: 'ACRES',
      approvalStatus: isApproved ? 'APPROVED' : 'DRAFT',
      publishableToDiscovery: isApproved,
      revisions: [
        {
          version: 1,
          changedAt: `${v.launchDate}T10:00:00.000Z`,
          changedBy: 'Venture Planning Desk',
          summary: isApproved
            ? 'Baseline approved layout synchronized with venture plot inventory.'
            : 'Pre-launch draft layout awaiting formal authority approval.',
          documentRef: isApproved ? `RERA-${v.reraNumber}-LAYOUT-V1.pdf` : `DRAFT-${v.ventureCode}-V1.pdf`,
        },
      ],
      createdByMemberId: 'AJA000001',
      approvedByMemberId: isApproved ? 'AJA000001' : undefined,
      approvedAt: isApproved ? `${v.launchDate}T10:00:00.000Z` : undefined,
      createdAt: `${v.launchDate}T10:00:00.000Z`,
    });

    const vPlots = plots.filter((p) => p.ventureId === v.id);
    for (const p of vPlots) {
      plotMasters.push({
        id: `pm-base-${p.id}`,
        plotRef: `PM-${v.ventureCode}-${p.plotNumber}`,
        sourcePlotId: p.id,
        ventureId: v.id,
        projectId: proj.id,
        layoutId,
        plotNumber: p.plotNumber,
        plotCategory: p.isCorner ? 'CORNER' : 'STANDARD',
        areaSqYd: p.areaSqYd,
        widthFt: p.widthFt,
        lengthFt: p.lengthFt,
        roadFacingDetails: p.isCorner ? '60-ft & 40-ft Corner Junction' : '40-ft Internal Avenue',
        isCorner: p.isCorner,
        orientation: p.facing,
        approvedPricePerSqYd: p.pricePerSqYd,
        operationalStatus: p.status,
        supportingDocumentRefs: [],
        verifiedCoordinates: null,
      });
    }
  }

  return { layouts, plotMasters };
}

/**
 * Deterministic Inventory Reconciliation Engine (10.3):
 * Detects duplicate plot numbers per layout, invalid dimensions, missing layout refs,
 * inconsistent project refs, conflicting booking/reservation statuses, and unapproved layouts marked publishable.
 */
export function runInventoryReconciliation(params: {
  projects: RealEstateProject[];
  layouts: ProjectLayoutRecord[];
  plotMasters: PlotMasterRecord[];
  bookings: Booking[];
  livePlots: Plot[];
}): InventoryReconciliationReport {
  const { projects, layouts, plotMasters, bookings, livePlots } = params;
  const findings: InventoryReconciliationFinding[] = [];

  const projectById = new Map(projects.map((p) => [p.id, p]));
  const layoutById = new Map(layouts.map((l) => [l.id, l]));
  const livePlotById = new Map(livePlots.map((p) => [p.id, p]));
  const activeBookingByPlotId = new Map<string, Booking>();
  for (const b of bookings) {
    if (b.status !== 'CANCELLED') {
      activeBookingByPlotId.set(b.plotId, b);
    }
  }

  // Check layouts for unapproved publishable flag
  for (const layout of layouts) {
    if (layout.publishableToDiscovery && layout.approvalStatus !== 'APPROVED') {
      findings.push({
        id: `rec-lay-${layout.id}`,
        issueType: 'UNAPPROVED_LAYOUT_PUBLISHED',
        severity: 'CRITICAL',
        entityRef: layout.layoutRef,
        detail: `Layout ${layout.layoutRef} is marked publishable while status is ${layout.approvalStatus}.`,
      });
    }
  }

  const seenKey = new Set<string>();
  for (const pm of plotMasters) {
    const dupKey = `${pm.layoutId}::${pm.plotNumber.trim().toUpperCase()}`;
    if (seenKey.has(dupKey)) {
      findings.push({
        id: `rec-dup-${pm.id}`,
        issueType: 'DUPLICATE_PLOT_NUMBER',
        severity: 'CRITICAL',
        entityRef: pm.plotRef,
        detail: `Duplicate plot number ${pm.plotNumber} detected inside layout ${pm.layoutId}.`,
      });
    }
    seenKey.add(dupKey);

    if (pm.widthFt <= 0 || pm.lengthFt <= 0 || pm.areaSqYd <= 0) {
      findings.push({
        id: `rec-dim-${pm.id}`,
        issueType: 'INVALID_DIMENSIONS',
        severity: 'CRITICAL',
        entityRef: pm.plotRef,
        detail: `Plot ${pm.plotNumber} has non-positive dimensions (${pm.widthFt}×${pm.lengthFt} ft, ${pm.areaSqYd} sq yd).`,
      });
    }

    const layout = layoutById.get(pm.layoutId);
    if (!layout) {
      findings.push({
        id: `rec-mlay-${pm.id}`,
        issueType: 'MISSING_LAYOUT_REF',
        severity: 'CRITICAL',
        entityRef: pm.plotRef,
        detail: `Plot ${pm.plotNumber} references missing layout ID ${pm.layoutId}.`,
      });
    } else if (layout.projectId !== pm.projectId || !projectById.has(pm.projectId)) {
      findings.push({
        id: `rec-proj-${pm.id}`,
        issueType: 'INCONSISTENT_PROJECT_REF',
        severity: 'WARNING',
        entityRef: pm.plotRef,
        detail: `Plot ${pm.plotNumber} project reference ${pm.projectId} conflicts with layout project ${layout.projectId}.`,
      });
    }

    if (pm.sourcePlotId) {
      const livePlot = livePlotById.get(pm.sourcePlotId);
      const activeBooking = activeBookingByPlotId.get(pm.sourcePlotId);
      const effectiveStatus = livePlot?.status ?? pm.operationalStatus;
      if (activeBooking && effectiveStatus === 'AVAILABLE') {
        findings.push({
          id: `rec-bkg-${pm.id}`,
          issueType: 'CONFLICTING_BOOKING_STATUS',
          severity: 'CRITICAL',
          entityRef: pm.plotRef,
          detail: `Plot ${pm.plotNumber} is marked AVAILABLE despite active booking ${activeBooking.bookingId}.`,
        });
      }
    }
  }

  return {
    runAt: new Date().toISOString(),
    totalPlotsChecked: plotMasters.length,
    totalLayoutsChecked: layouts.length,
    issueCount: findings.length,
    healthy: findings.length === 0,
    findings,
  };
}
