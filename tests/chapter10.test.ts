import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SEED_BOOKINGS,
  SEED_MEMBERS,
  SEED_PLOTS,
  SEED_VENTURES,
} from '../src/data/seedData';
import {
  CHAPTER_10_SUBMODULES,
  DUE_DILIGENCE_CATEGORIES,
  FIRESTORE_OPERATIONS_COLLECTIONS,
  FIRESTORE_OPERATIONS_INDEX_PLAN,
  MILESTONE_CATEGORIES,
  OPERATIONS_GOVERNANCE_INVARIANTS,
  PROJECT_LIFECYCLE_STAGES,
  VENDOR_CATEGORIES,
} from '../src/lib/operations/operationsFirestoreConfig';
import { getOperationsCapabilities } from '../src/lib/operations/operationsPermissions';
import {
  buildBaselineProjectsFromVentures,
  createRealEstateProject,
  transitionProjectLifecycleStage,
} from '../src/lib/operations/projectLifecycleService';
import {
  approveSiteDueDiligence,
  createDocumentAccessLog,
  onboardLandSite,
  sanitizeSiteForRole,
  updateDueDiligenceItem,
} from '../src/lib/operations/landDueDiligenceService';
import {
  buildBaselineLayoutsAndPlotMasters,
  createPlotMasterRecord,
  registerProjectLayout,
  runInventoryReconciliation,
  transitionLayoutApproval,
} from '../src/lib/operations/layoutPlotMasterService';
import {
  calculateWeightedProjectCompletion,
  createProjectMilestone,
  getDelayedAndUpcomingMilestones,
  submitMilestoneEvidence,
  updateMilestoneProgress,
  verifyAndCompleteMilestone,
} from '../src/lib/operations/milestoneTrackingService';
import {
  applySiteStockReceipt,
  assignContractorWorkPackage,
  createProcurementRequest,
  registerVendor,
  transitionProcurementStatus,
  transitionVendorApproval,
} from '../src/lib/operations/vendorProcurementService';
import {
  buildInventoryReconciliationCsv,
  buildOperationsAnalyticsSnapshot,
  buildPortfolioOperationsCsv,
  createHandoverReadinessRecord,
  createMaintenanceTicket,
  createQualityInspection,
  logSnagDefect,
  sanitizeOpsCsvCell,
  signOffHandoverReadiness,
  signOffQualityInspection,
  transitionMaintenanceTicket,
  transitionSnagStatus,
  updateHandoverChecklist,
} from '../src/lib/operations/qualityHandoverAnalyticsService';

test('10.1 Config: 9 submodules, 12 stages, 12 collections, 10 composite indexes, and RBAC', () => {
  assert.equal(CHAPTER_10_SUBMODULES.length, 9);
  assert.equal(PROJECT_LIFECYCLE_STAGES.length, 12);
  assert.equal(Object.keys(FIRESTORE_OPERATIONS_COLLECTIONS).length, 12);
  assert.equal(FIRESTORE_OPERATIONS_INDEX_PLAN.length, 10);
  assert.equal(DUE_DILIGENCE_CATEGORIES.length, 11);
  assert.equal(MILESTONE_CATEGORIES.length, 12);
  assert.equal(VENDOR_CATEGORIES.length, 10);
  assert.equal(OPERATIONS_GOVERNANCE_INVARIANTS.projectCompletionDoesNotMutatePlotBooking, true);
  assert.equal(OPERATIONS_GOVERNANCE_INVARIANTS.neverInventGpsCoordinates, true);

  assert.equal(getOperationsCapabilities('CUSTOMER').canAccessOperationsHub, false);
  assert.equal(getOperationsCapabilities('AGENT').canApproveProjectStage, false);
  assert.equal(getOperationsCapabilities('MANAGER').canViewRestrictedOwnershipDocs, false);
  assert.equal(getOperationsCapabilities('CHAIRMAN').canApproveProjectStage, true);
});

test('10.1 Project Lifecycle: enforces valid transitions, reason/ref, executive gates, and state isolation', () => {
  const existing = buildBaselineProjectsFromVentures(SEED_VENTURES, SEED_MEMBERS);
  const created = createRealEstateProject({
    name: 'Amaravati Phase 2 Expansion',
    ventureId: SEED_VENTURES[0].id,
    category: 'PLOTTED_DEVELOPMENT',
    description: 'Phase 2 infrastructure execution',
    location: 'Amaravati',
    siteAddress: 'Thullur Sector 4',
    projectManagerMemberId: 'AJA000006',
    department: 'Site Engineering',
    plannedStartDate: '2026-07-01',
    targetCompletionDate: '2027-07-01',
    priority: 'HIGH',
    objectives: ['Deliver internal BT roads and water lines'],
    actorMemberId: 'AJA000006',
    actorRole: 'MANAGER',
    ventures: SEED_VENTURES,
    members: SEED_MEMBERS,
    existingProjects: existing,
  });
  assert.equal(created.ok, true);
  const prj = created.data!;
  assert.equal(prj.status, 'INITIATION');

  // Invalid stage jump INITIATION -> DEVELOPMENT blocked
  const badJump = transitionProjectLifecycleStage({
    project: prj,
    requestedStage: 'DEVELOPMENT',
    reason: 'Skipping due diligence and planning',
    supportingRef: 'REF-01',
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(badJump.ok, false);

  // Missing reason blocked
  const noReason = transitionProjectLifecycleStage({
    project: prj,
    requestedStage: 'LAND_DUE_DILIGENCE',
    reason: 'short',
    supportingRef: 'REF-01',
    actorMemberId: 'AJA000006',
    actorName: 'Manager',
    actorRole: 'MANAGER',
  });
  assert.equal(noReason.ok, false);

  // Valid transition to LAND_DUE_DILIGENCE -> PLANNING -> APPROVAL_PENDING
  const s1 = transitionProjectLifecycleStage({
    project: prj,
    requestedStage: 'LAND_DUE_DILIGENCE',
    reason: 'Land parcel onboarded for due diligence checklist review.',
    supportingRef: 'SITE-201',
    actorMemberId: 'AJA000006',
    actorName: 'Manager',
    actorRole: 'MANAGER',
  });
  assert.equal(s1.ok, true);
  const s2 = transitionProjectLifecycleStage({
    project: s1.data!,
    requestedStage: 'PLANNING',
    reason: 'Due diligence packet assembled for layout engineering.',
    supportingRef: 'DD-201',
    actorMemberId: 'AJA000006',
    actorName: 'Manager',
    actorRole: 'MANAGER',
  });
  assert.equal(s2.ok, true);
  const s3 = transitionProjectLifecycleStage({
    project: s2.data!,
    requestedStage: 'APPROVAL_PENDING',
    reason: 'Submitted planning dossier to executive leadership.',
    supportingRef: 'PLAN-201',
    actorMemberId: 'AJA000006',
    actorName: 'Manager',
    actorRole: 'MANAGER',
  });
  assert.equal(s3.ok, true);

  // Manager blocked from APPROVED
  const mgrApprove = transitionProjectLifecycleStage({
    project: s3.data!,
    requestedStage: 'APPROVED',
    reason: 'Attempting manager approval of executive stage.',
    supportingRef: 'MGR-01',
    actorMemberId: 'AJA000006',
    actorName: 'Manager',
    actorRole: 'MANAGER',
    dueDiligenceApproved: true,
  });
  assert.equal(mgrApprove.ok, false);

  // Chairman blocked when due diligence not yet approved
  const ddBlock = transitionProjectLifecycleStage({
    project: s3.data!,
    requestedStage: 'APPROVED',
    reason: 'Attempting executive approval before due diligence review.',
    supportingRef: 'BOARD-01',
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    dueDiligenceApproved: false,
  });
  assert.equal(ddBlock.ok, false);

  // Chairman succeeds when due diligence approved
  const approved = transitionProjectLifecycleStage({
    project: s3.data!,
    requestedStage: 'APPROVED',
    reason: 'Executive board approved project charter and site readiness.',
    supportingRef: 'BOARD-2026-11',
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    dueDiligenceApproved: true,
  });
  assert.equal(approved.ok, true);
  assert.equal(approved.data!.status, 'APPROVED');

  // Cannot enter DEVELOPMENT without approved layout
  const layoutBlock = transitionProjectLifecycleStage({
    project: approved.data!,
    requestedStage: 'DEVELOPMENT',
    reason: 'Starting site work before layout approval.',
    supportingRef: 'WORK-01',
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    hasApprovedLayout: false,
  });
  assert.equal(layoutBlock.ok, false);
});

test('10.2 Land Due Diligence: 11 items, evidence/rejection gates, ownership doc masking, and non-legal disclaimer', () => {
  const onboarded = onboardLandSite({
    ventureId: SEED_VENTURES[0].id,
    projectId: 'prj-base-v1',
    siteName: 'Thullur Sector 4 Parcel',
    location: 'Thullur, Guntur',
    surveyNumber: 'Sy.No. 118/3',
    surveyNumberVerified: true,
    landExtent: 14.5,
    measurementUnit: 'ACRES',
    landClassification: 'RESIDENTIAL',
    ownershipSummary: 'Private link deed chain held by AJA Land SPV',
    acquisitionStatus: 'AGREEMENT_SIGNED',
    boundaryReferences: 'North: 60ft road; South: Canal buffer',
    supportingDocumentRefs: ['private/deeds/link-deed-118.pdf', 'private/survey/map-118.pdf'],
    actorRole: 'CHAIRMAN',
    existingSites: [],
  });
  assert.equal(onboarded.ok, true);
  let site = onboarded.data!;
  assert.equal(site.checklist.length, 11);
  assert.equal(site.internalChecklistNotLegalCertification, true);

  // Manager cannot view or edit restricted ownership docs
  const restrictedItem = site.checklist.find((i) => i.restrictedOwnershipDoc)!;
  const mgrEditRestricted = updateDueDiligenceItem({
    site,
    itemId: restrictedItem.id,
    newStatus: 'VERIFIED',
    documentRef: 'deed-01.pdf',
    remarks: 'Manager trying to verify restricted deed',
    actorMemberId: 'AJA000006',
    actorName: 'Manager',
    actorRole: 'MANAGER',
  });
  assert.equal(mgrEditRestricted.ok, false);

  // VERIFIED without documentRef blocked
  const noDocVerify = updateDueDiligenceItem({
    site,
    itemId: restrictedItem.id,
    newStatus: 'VERIFIED',
    remarks: 'Missing doc ref',
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(noDocVerify.ok, false);

  // REJECTED without rejection reason blocked
  const noRejReason = updateDueDiligenceItem({
    site,
    itemId: restrictedItem.id,
    newStatus: 'REJECTED',
    remarks: 'Rejected',
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(noRejReason.ok, false);

  // Complete all 11 items as Chairman with document references
  for (const item of site.checklist) {
    const res = updateDueDiligenceItem({
      site,
      itemId: item.id,
      newStatus: 'VERIFIED',
      documentRef: `private/dd/${item.category.toLowerCase()}.pdf`,
      remarks: 'Document uploaded and reviewed internally.',
      actorMemberId: 'AJA000001',
      actorName: 'Chairman',
      actorRole: 'CHAIRMAN',
    });
    assert.equal(res.ok, true);
    site = res.data!;
  }

  // Sanitization masks restricted ownership docs for MANAGER
  const sanitizedForManager = sanitizeSiteForRole(site, 'MANAGER');
  assert.match(sanitizedForManager.ownershipSummary, /Restricted/);
  const maskedRestricted = sanitizedForManager.checklist.find((i) => i.restrictedOwnershipDoc)!;
  assert.equal(maskedRestricted.documentRef, '[RESTRICTED_OWNERSHIP_DOC]');

  // Access log creation
  const accessLog = createDocumentAccessLog({
    siteId: site.id,
    documentRef: 'private/dd/ownership_documentation.pdf',
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(accessLog.siteId, site.id);

  // Approve operational checklist completion
  const approved = approveSiteDueDiligence({
    site,
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(approved.ok, true);
  assert.equal(approved.data!.dueDiligenceApproved, true);
  assert.equal(approved.data!.internalChecklistNotLegalCertification, true);
});

test('10.3 Layout & Plot Master: unapproved publish guard, duplicate check, null GPS, and 6-class reconciliation', () => {
  const projects = buildBaselineProjectsFromVentures(SEED_VENTURES, SEED_MEMBERS);
  const { layouts, plotMasters } = buildBaselineLayoutsAndPlotMasters(
    SEED_VENTURES,
    projects,
    SEED_PLOTS
  );

  // Baseline reconciliation should be completely healthy
  const baselineReport = runInventoryReconciliation({
    projects,
    layouts,
    plotMasters,
    bookings: SEED_BOOKINGS,
    livePlots: SEED_PLOTS,
  });
  assert.equal(baselineReport.healthy, true);
  assert.equal(baselineReport.issueCount, 0);

  // Register new draft layout — must stay unpublishable
  const draftRes = registerProjectLayout({
    ventureId: SEED_VENTURES[0].id,
    projectId: projects[0].id,
    name: 'Phase 2 Revised Layout',
    documentRef: 'private/layouts/p2-draft.pdf',
    totalArea: 12,
    measurementUnit: 'ACRES',
    summary: 'Initial draft',
    actorMemberId: 'AJA000006',
    actorName: 'Manager',
    actorRole: 'MANAGER',
    existingLayouts: layouts,
  });
  assert.equal(draftRes.ok, true);
  assert.equal(draftRes.data!.publishableToDiscovery, false);

  // Approving without doc ref blocked; with doc ref by Chairman succeeds
  const noDocApprove = transitionLayoutApproval({
    layout: draftRes.data!,
    nextStatus: 'APPROVED',
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(noDocApprove.ok, false);

  const okApprove = transitionLayoutApproval({
    layout: draftRes.data!,
    nextStatus: 'APPROVED',
    approvedDocumentRef: 'DTCP-AP-2026-991.pdf',
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(okApprove.ok, true);
  assert.equal(okApprove.data!.publishableToDiscovery, true);

  // Add valid plot master -> verifiedCoordinates strictly null
  const allLayouts = [...layouts, okApprove.data!];
  const pmRes = createPlotMasterRecord({
    ventureId: SEED_VENTURES[0].id,
    projectId: projects[0].id,
    layoutId: okApprove.data!.id,
    plotNumber: 'P2-101',
    plotCategory: 'CORNER',
    widthFt: 40,
    lengthFt: 60,
    areaSqYd: 266,
    roadFacingDetails: '60ft & 40ft Junction',
    isCorner: true,
    orientation: 'Corner',
    approvedPricePerSqYd: 22500,
    actorRole: 'MANAGER',
    existingPlots: plotMasters,
    layouts: allLayouts,
  });
  assert.equal(pmRes.ok, true);
  assert.equal(pmRes.data!.verifiedCoordinates, null);

  // Duplicate plot number blocked
  const dupRes = createPlotMasterRecord({
    ventureId: SEED_VENTURES[0].id,
    projectId: projects[0].id,
    layoutId: okApprove.data!.id,
    plotNumber: 'p2-101',
    plotCategory: 'STANDARD',
    widthFt: 30,
    lengthFt: 60,
    areaSqYd: 200,
    roadFacingDetails: '40ft Avenue',
    isCorner: false,
    orientation: 'East',
    approvedPricePerSqYd: 20000,
    actorRole: 'MANAGER',
    existingPlots: [...plotMasters, pmRes.data!],
    layouts: allLayouts,
  });
  assert.equal(dupRes.ok, false);

  // Inject all 6 anomaly classes into reconciliation engine and verify detection
  const activeBooking = SEED_BOOKINGS.find((b) => b.status !== 'CANCELLED')!;
  const bookedLivePlot = SEED_PLOTS.find((p) => p.id === activeBooking.plotId)!;
  const tamperedLayouts = [
    ...allLayouts,
    { ...draftRes.data!, id: 'lay-corrupt', publishableToDiscovery: true },
  ];
  const tamperedPlots = [
    ...plotMasters,
    pmRes.data!,
    { ...pmRes.data!, id: 'pm-dup' }, // DUPLICATE_PLOT_NUMBER
    { ...pmRes.data!, id: 'pm-dim', plotNumber: 'BAD-DIM', areaSqYd: 0 }, // INVALID_DIMENSIONS
    { ...pmRes.data!, id: 'pm-mlay', plotNumber: 'NO-LAY', layoutId: 'missing-lay' }, // MISSING_LAYOUT_REF
    { ...pmRes.data!, id: 'pm-proj', plotNumber: 'BAD-PRJ', projectId: 'wrong-prj' }, // INCONSISTENT_PROJECT_REF
  ];
  const tamperedLivePlots = SEED_PLOTS.map((p) =>
    p.id === bookedLivePlot.id ? { ...p, status: 'AVAILABLE' as const } : p
  );

  const anomalyReport = runInventoryReconciliation({
    projects,
    layouts: tamperedLayouts,
    plotMasters: tamperedPlots,
    bookings: SEED_BOOKINGS,
    livePlots: tamperedLivePlots,
  });
  assert.equal(anomalyReport.healthy, false);
  const foundTypes = new Set(anomalyReport.findings.map((f) => f.issueType));
  assert.equal(foundTypes.has('UNAPPROVED_LAYOUT_PUBLISHED'), true);
  assert.equal(foundTypes.has('DUPLICATE_PLOT_NUMBER'), true);
  assert.equal(foundTypes.has('INVALID_DIMENSIONS'), true);
  assert.equal(foundTypes.has('MISSING_LAYOUT_REF'), true);
  assert.equal(foundTypes.has('INCONSISTENT_PROJECT_REF'), true);
  assert.equal(foundTypes.has('CONFLICTING_BOOKING_STATUS'), true);
});

test('10.4 Milestones: explicit weighted completion, dependency & evidence gates, anti-self-approval, delay detection', () => {
  assert.equal(calculateWeightedProjectCompletion([]), 0);

  const m1Res = createProjectMilestone({
    projectId: 'prj-1',
    category: 'SITE_PREPARATION',
    title: 'Site Clearing & Pegging',
    description: 'Clear site',
    responsibleMemberId: 'AJA000006',
    plannedStart: '2026-01-01',
    plannedCompletion: '2026-02-01',
    weight: 10,
    actorRole: 'MANAGER',
    members: SEED_MEMBERS,
    existingMilestones: [],
  });
  assert.equal(m1Res.ok, true);
  let m1 = m1Res.data!;

  const m2Res = createProjectMilestone({
    projectId: 'prj-1',
    category: 'INTERNAL_ROADS',
    title: 'Internal BT Roads Formation',
    description: 'Lay BT roads',
    responsibleMemberId: 'AJA000006',
    plannedStart: '2026-02-02',
    plannedCompletion: '2026-05-01',
    weight: 90,
    dependencyMilestoneIds: [m1.id],
    actorRole: 'MANAGER',
    members: SEED_MEMBERS,
    existingMilestones: [m1],
  });
  assert.equal(m2Res.ok, true);
  let m2 = m2Res.data!;

  // Cannot complete m1 without evidence
  const noEvidence = verifyAndCompleteMilestone({
    milestone: m1,
    allProjectMilestones: [m1, m2],
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    verificationNote: 'Trying without evidence',
  });
  assert.equal(noEvidence.ok, false);

  // Submit evidence for m1 as Senior Mgmt (AJA000002), verify anti-self-approval blocks AJA000002
  const ev1 = submitMilestoneEvidence({
    milestone: m1,
    evidenceRef: 'site-logs/pegging-report.pdf',
    note: 'Survey completed',
    actorMemberId: 'AJA000002',
    actorName: 'Sr ED',
    actorRole: 'SENIOR_MANAGEMENT',
  });
  assert.equal(ev1.ok, true);
  m1 = ev1.data!;

  const selfVerify = verifyAndCompleteMilestone({
    milestone: m1,
    allProjectMilestones: [m1, m2],
    actorMemberId: 'AJA000002',
    actorName: 'Sr ED',
    actorRole: 'SENIOR_MANAGEMENT',
    verificationNote: 'Self-verify attempt',
  });
  assert.equal(selfVerify.ok, false);

  // Cannot complete m2 while dependency m1 is still UNDER_REVIEW
  const ev2 = submitMilestoneEvidence({
    milestone: m2,
    evidenceRef: 'site-logs/road-test.pdf',
    note: 'Early evidence',
    actorMemberId: 'AJA000006',
    actorName: 'Manager',
    actorRole: 'MANAGER',
  });
  m2 = ev2.data!;
  const depBlocked = verifyAndCompleteMilestone({
    milestone: m2,
    allProjectMilestones: [m1, m2],
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    verificationNote: 'Premature completion attempt',
  });
  assert.equal(depBlocked.ok, false);

  // Chairman completes m1; weighted completion with m1 (weight 10, 100%) and m2 (weight 90, 0%) MUST be 10%, NOT 50%
  const verified1 = verifyAndCompleteMilestone({
    milestone: m1,
    allProjectMilestones: [m1, m2],
    actorMemberId: 'AJA000001',
    actorName: 'Chairman',
    actorRole: 'CHAIRMAN',
    verificationNote: 'Verified survey evidence',
  });
  assert.equal(verified1.ok, true);
  m1 = verified1.data!;

  const resetM2 = updateMilestoneProgress({
    milestone: m2,
    status: 'PLANNED',
    progressPercent: 0,
    actorMemberId: 'AJA000006',
    actorName: 'Manager',
    actorRole: 'MANAGER',
  });
  assert.equal(resetM2.ok, true);
  m2 = resetM2.data!;

  const weighted = calculateWeightedProjectCompletion([m1, m2]);
  assert.equal(weighted, 10);

  // Delay check as of 2026-06-01 catches m2 (planned 2026-05-01)
  const { delayed } = getDelayedAndUpcomingMilestones([m1, m2], '2026-06-01');
  assert.equal(delayed.length, 1);
  assert.equal(delayed[0].id, m2.id);
});

test('10.5 & 10.6 Vendors & Procurement: governance approval, stock receipt, and zero financial ledger coupling', () => {
  const projects = buildBaselineProjectsFromVentures(SEED_VENTURES, SEED_MEMBERS);

  const vRes = registerVendor({
    businessName: 'Krishna Civil Infra LLP',
    contactPerson: 'Suresh Rao',
    phone: '+91 98480 12345',
    email: 'ops@krishnacivil.example',
    businessAddress: 'Vijayawada',
    category: 'ROAD_CONTRACTOR',
    supportingDocumentRefs: ['kyc/krishna-gst.pdf'],
    actorMemberId: 'AJA000006',
    actorRole: 'MANAGER',
    existingVendors: [],
  });
  assert.equal(vRes.ok, true);
  let vendor = vRes.data!;

  // Cannot assign work package before APPROVED
  const unapprovedAssign = assignContractorWorkPackage({
    vendor,
    project: projects[0],
    workPackage: 'Main Avenue BT Road',
    scopeOfWork: 'WMM + BT layer',
    assignedMilestoneIds: [],
    startDate: '2026-09-01',
    expectedCompletion: '2026-12-01',
    contractRef: 'CNT-01',
    contractDocumentRef: 'contracts/CNT-01.pdf',
    actorRole: 'MANAGER',
    projectMilestones: [],
    existingAssignments: [],
  });
  assert.equal(unapprovedAssign.ok, false);

  // Verify docs then approve as Chairman
  const verified = transitionVendorApproval({
    vendor,
    action: 'VERIFY_DOCUMENTS',
    actorMemberId: 'AJA000001',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(verified.ok, true);
  const approved = transitionVendorApproval({
    vendor: verified.data!,
    action: 'APPROVE',
    actorMemberId: 'AJA000001',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(approved.ok, true);
  vendor = approved.data!;

  const assigned = assignContractorWorkPackage({
    vendor,
    project: projects[0],
    workPackage: 'Main Avenue BT Road',
    scopeOfWork: 'WMM + BT layer',
    assignedMilestoneIds: [],
    startDate: '2026-09-01',
    expectedCompletion: '2026-12-01',
    contractRef: 'CNT-01',
    contractDocumentRef: 'contracts/CNT-01.pdf',
    actorRole: 'MANAGER',
    projectMilestones: [],
    existingAssignments: [],
  });
  assert.equal(assigned.ok, true);
  assert.equal(assigned.data!.createsFinancialLedgerEntry, false);

  // Procurement end-to-end: DRAFT -> SUBMITTED -> UNDER_REVIEW -> APPROVED -> ORDERED -> PARTIALLY_RECEIVED -> RECEIVED -> CLOSED
  const prRes = createProcurementRequest({
    projectId: projects[0].id,
    department: 'Site Engineering',
    materialCategory: 'Aggregates',
    itemDescription: '40mm Granite WMM Metal',
    quantityOrdered: 100,
    unit: 'MT',
    requiredByDate: '2026-10-01',
    justification: 'Required for Sector A internal road formation.',
    preferredVendorId: vendor.id,
    actorMemberId: 'AJA000006',
    actorName: 'Manager',
    actorRole: 'MANAGER',
    existingRequests: [],
  });
  assert.equal(prRes.ok, true);
  let req = prRes.data!;
  assert.equal(req.triggersFinancialPayout, false);

  req = transitionProcurementStatus({ request: req, targetStatus: 'SUBMITTED', actorMemberId: 'AJA000006', actorRole: 'MANAGER' }).data!.request;
  req = transitionProcurementStatus({ request: req, targetStatus: 'UNDER_REVIEW', actorMemberId: 'AJA000001', actorRole: 'CHAIRMAN' }).data!.request;
  req = transitionProcurementStatus({ request: req, targetStatus: 'APPROVED', actorMemberId: 'AJA000001', actorRole: 'CHAIRMAN' }).data!.request;
  req = transitionProcurementStatus({ request: req, targetStatus: 'ORDERED', actorMemberId: 'AJA000006', actorRole: 'MANAGER' }).data!.request;

  // Over-receiving blocked
  const overRecv = transitionProcurementStatus({
    request: req,
    targetStatus: 'PARTIALLY_RECEIVED',
    receivedQuantityIncrement: 120,
    actorMemberId: 'AJA000006',
    actorRole: 'MANAGER',
  });
  assert.equal(overRecv.ok, false);

  // Partial receipt 40 MT + final receipt 60 MT -> auto stock updates
  const part = transitionProcurementStatus({
    request: req,
    targetStatus: 'PARTIALLY_RECEIVED',
    receivedQuantityIncrement: 40,
    actorMemberId: 'AJA000006',
    actorRole: 'MANAGER',
  });
  assert.equal(part.ok, true);
  assert.equal(part.data!.request.status, 'PARTIALLY_RECEIVED');
  let stock = applySiteStockReceipt([], part.data!.stockReceipt!);
  assert.equal(stock[0].quantityOnHand, 40);

  const full = transitionProcurementStatus({
    request: part.data!.request,
    targetStatus: 'RECEIVED',
    receivedQuantityIncrement: 60,
    actorMemberId: 'AJA000006',
    actorRole: 'MANAGER',
  });
  assert.equal(full.ok, true);
  assert.equal(full.data!.request.status, 'RECEIVED');
  stock = applySiteStockReceipt(stock, full.data!.stockReceipt!);
  assert.equal(stock[0].quantityOnHand, 100);

  const closed = transitionProcurementStatus({
    request: full.data!.request,
    targetStatus: 'CLOSED',
    actorMemberId: 'AJA000006',
    actorRole: 'MANAGER',
  });
  assert.equal(closed.ok, true);
  assert.equal(closed.data!.request.status, 'CLOSED');
  assert.equal(closed.data!.request.triggersFinancialPayout, false);
});

test('10.7 & 10.8 QA Inspections, Snags, Maintenance & Handover Readiness gates', () => {
  const inspRes = createQualityInspection({
    projectId: 'prj-base-v1',
    title: 'Stormwater Drain Alignment Inspection',
    inspectionArea: 'Sector A Drains',
    scheduledDate: '2026-10-10',
    inspectorMemberId: 'AJA000006',
    inspectorName: 'Manager',
    actorRole: 'MANAGER',
    existingInspections: [],
  });
  assert.equal(inspRes.ok, true);
  assert.equal(inspRes.data!.internalQaNotStatutoryCertification, true);

  // Sign-off blocked without evidence ref
  const badSignOff = signOffQualityInspection({
    inspection: inspRes.data!,
    outcome: 'PASSED',
    evidenceRef: '',
    findingsSummary: 'Looks good',
    actorMemberId: 'AJA000001',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(badSignOff.ok, false);

  const okSignOff = signOffQualityInspection({
    inspection: inspRes.data!,
    outcome: 'FAILED_WITH_SNAGS',
    evidenceRef: 'qa/drain-audit-101.pdf',
    findingsSummary: 'Minor culvert crack requires sealing.',
    actorMemberId: 'AJA000001',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(okSignOff.ok, true);

  // Log CRITICAL snag
  const snagRes = logSnagDefect({
    inspectionId: inspRes.data!.id,
    projectId: 'prj-base-v1',
    description: 'Stormwater culvert joint seepage near Avenue 2',
    severity: 'CRITICAL',
    actorRole: 'MANAGER',
    existingSnags: [],
  });
  assert.equal(snagRes.ok, true);
  let snag = snagRes.data!;

  // Handover readiness blocked while open CRITICAL snag exists
  const hndRes = createHandoverReadinessRecord({
    projectId: 'prj-base-v1',
    plot: SEED_PLOTS[0],
    booking: SEED_BOOKINGS[0],
    remarks: 'Preparing handover pack',
    actorMemberId: 'AJA000006',
    actorRole: 'MANAGER',
    existingHandovers: [],
  });
  assert.equal(hndRes.ok, true);
  assert.equal(hndRes.data!.mutatesBookingOrFinancialState, false);

  const checked = updateHandoverChecklist({
    record: hndRes.data!,
    infrastructureVerified: true,
    openCriticalSnagsZero: true,
    documentsPackReady: true,
    siteBoundaryDemarcated: true,
    actorRole: 'MANAGER',
  });
  assert.equal(checked.ok, true);

  const blockedBySnag = signOffHandoverReadiness({
    record: checked.data!,
    projectSnags: [snag],
    actorMemberId: 'AJA000001',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(blockedBySnag.ok, false);

  // Remediate & close snag with evidence
  snag = transitionSnagStatus({ snag, targetStatus: 'IN_REMEDIATION', actorRole: 'MANAGER' }).data!;
  snag = transitionSnagStatus({ snag, targetStatus: 'RE_INSPECTION', actorRole: 'MANAGER' }).data!;
  const noEvidenceClose = transitionSnagStatus({ snag, targetStatus: 'CLOSED', actorRole: 'CHAIRMAN' });
  assert.equal(noEvidenceClose.ok, false);
  snag = transitionSnagStatus({
    snag,
    targetStatus: 'CLOSED',
    remediationEvidenceRef: 'qa/culvert-retest-pass.pdf',
    actorRole: 'CHAIRMAN',
  }).data!;
  assert.equal(snag.status, 'CLOSED');

  // Now handover sign-off succeeds
  const signedHandover = signOffHandoverReadiness({
    record: checked.data!,
    projectSnags: [snag],
    actorMemberId: 'AJA000001',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(signedHandover.ok, true);
  assert.equal(signedHandover.data!.status, 'HANDED_OVER');
  assert.equal(signedHandover.data!.mutatesBookingOrFinancialState, false);

  // Maintenance ticket workflow (AGENT can log)
  const mnt = createMaintenanceTicket({
    projectId: 'prj-base-v1',
    category: 'ELECTRICAL',
    priority: 'HIGH',
    summary: 'Entrance avenue pole 4 LED driver offline',
    actorMemberId: 'AJA000010',
    actorRole: 'AGENT',
    existingTickets: [],
  });
  assert.equal(mnt.ok, true);
  const resolved = transitionMaintenanceTicket({
    ticket: transitionMaintenanceTicket({
      ticket: mnt.data!,
      targetStatus: 'IN_PROGRESS',
      actorRole: 'MANAGER',
    }).data!,
    targetStatus: 'RESOLVED',
    actorRole: 'MANAGER',
  });
  assert.equal(resolved.ok, true);
});

test('10.9 Analytics, Formula-Safe CSV Exports, and All 9 Chapter 10 Documentation Files', () => {
  const projects = buildBaselineProjectsFromVentures(SEED_VENTURES, SEED_MEMBERS);
  const { layouts, plotMasters } = buildBaselineLayoutsAndPlotMasters(
    SEED_VENTURES,
    projects,
    SEED_PLOTS
  );
  const recon = runInventoryReconciliation({
    projects,
    layouts,
    plotMasters,
    bookings: SEED_BOOKINGS,
    livePlots: SEED_PLOTS,
  });

  // CUSTOMER strictly blocked from operations analytics
  const custSnap = buildOperationsAnalyticsSnapshot({
    role: 'CUSTOMER',
    projects,
    sites: [],
    layouts,
    plotMasters,
    reconciliation: recon,
    milestones: [],
    vendors: [],
    procurementRequests: [],
    snags: [],
    maintenanceTickets: [],
    handovers: [],
  });
  assert.equal(custSnap.ok, false);

  // CHAIRMAN gets full snapshot
  const execSnap = buildOperationsAnalyticsSnapshot({
    role: 'CHAIRMAN',
    projects,
    sites: [],
    layouts,
    plotMasters,
    reconciliation: recon,
    milestones: [],
    vendors: [],
    procurementRequests: [],
    snags: [],
    maintenanceTickets: [],
    handovers: [],
  });
  assert.equal(execSnap.ok, true);
  assert.equal(execSnap.data!.totalProjects, projects.length);

  // CSV formula injection neutralization
  assert.equal(sanitizeOpsCsvCell('=CMD()'), `"'=CMD()"`);
  assert.equal(sanitizeOpsCsvCell('+SUM(A1:A2)'), `"'+SUM(A1:A2)"`);
  assert.equal(sanitizeOpsCsvCell('-1+1'), `"'-1+1"`);
  assert.equal(sanitizeOpsCsvCell('@HYPERLINK'), `"'@HYPERLINK"`);

  const portfolioCsv = buildPortfolioOperationsCsv(execSnap.data!);
  assert.match(portfolioCsv, /Project ID/);
  const reconCsv = buildInventoryReconciliationCsv(recon);
  assert.match(reconCsv, /Finding ID/);

  // Verify all 9 Chapter 10 docs exist and are non-empty
  const requiredDocs = [
    'docs/PROJECT_PORTFOLIO_LIFECYCLE.md',
    'docs/LAND_ACQUISITION_DUE_DILIGENCE.md',
    'docs/LAYOUT_PLANNING_PLOT_MASTER.md',
    'docs/PROJECT_DEVELOPMENT_MILESTONES.md',
    'docs/CONTRACTOR_VENDOR_MANAGEMENT.md',
    'docs/PROCUREMENT_MATERIALS_ASSETS.md',
    'docs/QUALITY_INSPECTIONS_SNAG_MANAGEMENT.md',
    'docs/MAINTENANCE_AND_HANDOVER_OPERATIONS.md',
    'docs/OPERATIONS_INVENTORY_INTELLIGENCE.md',
  ];

  for (const rel of requiredDocs) {
    const abs = path.resolve(process.cwd(), rel);
    assert.equal(fs.existsSync(abs), true, `Missing required Chapter 10 doc: ${rel}`);
    const content = fs.readFileSync(abs, 'utf8');
    assert.ok(content.trim().length > 200, `Chapter 10 doc too short: ${rel}`);
  }
});
