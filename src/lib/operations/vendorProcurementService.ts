import { UserRole } from '../../types/aja';
import {
  ContractorAssignment,
  OperationsActionResult,
  ProcurementRequest,
  ProcurementStatus,
  ProjectMilestone,
  RealEstateProject,
  SiteMaterialAssetRecord,
  VendorCategory,
  VendorRecord,
} from '../../types/operations';
import {
  checkExecutiveApprovalGuard,
  getOperationsCapabilities,
} from './operationsPermissions';

// ============================================================================
// 10.5 Contractor, Vendor & Service Provider Management
// ============================================================================

export interface RegisterVendorInput {
  businessName: string;
  contactPerson: string;
  phone: string;
  email: string;
  businessAddress: string;
  category: VendorCategory;
  registrationNumber?: string | null;
  taxIdMasked?: string | null;
  supportingDocumentRefs?: string[];
  actorMemberId: string;
  actorRole: UserRole;
  existingVendors: VendorRecord[];
}

export function registerVendor(input: RegisterVendorInput): OperationsActionResult<VendorRecord> {
  const cap = getOperationsCapabilities(input.actorRole);
  if (!cap.canRegisterVendor) {
    return { ok: false, error: 'Your role is not authorized to register vendors or contractors.' };
  }

  if (!input.businessName || input.businessName.trim().length < 3) {
    return { ok: false, error: 'Vendor business name must be at least 3 characters.' };
  }
  if (!input.contactPerson || input.contactPerson.trim().length < 2) {
    return { ok: false, error: 'Primary vendor contact person is required.' };
  }
  if (!input.phone || input.phone.trim().length < 8) {
    return { ok: false, error: 'Valid vendor contact phone number is required.' };
  }
  if (!input.email || !input.email.includes('@')) {
    return { ok: false, error: 'Valid vendor email address is required.' };
  }

  const normalizedName = input.businessName.trim().toLowerCase();
  const duplicate = input.existingVendors.find(
    (v) => v.businessName.trim().toLowerCase() === normalizedName && v.category === input.category
  );
  if (duplicate) {
    return {
      ok: false,
      error: `Vendor "${input.businessName.trim()}" is already registered in category ${input.category}.`,
    };
  }

  const docs = (input.supportingDocumentRefs ?? []).map((d) => d.trim()).filter(Boolean);
  const vendor: VendorRecord = {
    id: `vnd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    vendorId: `VND-${String(101 + input.existingVendors.length).padStart(4, '0')}`,
    businessName: input.businessName.trim(),
    contactPerson: input.contactPerson.trim(),
    phone: input.phone.trim(),
    email: input.email.trim().toLowerCase(),
    businessAddress: input.businessAddress.trim() || 'Address pending verification',
    category: input.category,
    registrationNumber: input.registrationNumber?.trim() || null,
    registrationVerified: false,
    taxIdMasked: input.taxIdMasked?.trim() || null,
    supportingDocumentRefs: docs,
    verificationStatus: docs.length > 0 ? 'DOCUMENTS_SUBMITTED' : 'UNVERIFIED',
    approvalStatus: 'PENDING',
    registeredByMemberId: input.actorMemberId,
    createdAt: new Date().toISOString(),
  };

  return { ok: true, data: vendor };
}

export type VendorGovernanceAction =
  | 'SUBMIT_DOCUMENTS'
  | 'VERIFY_DOCUMENTS'
  | 'APPROVE'
  | 'REJECT'
  | 'SUSPEND'
  | 'REACTIVATE';

export interface TransitionVendorApprovalInput {
  vendor: VendorRecord;
  action: VendorGovernanceAction;
  documentRef?: string;
  actorMemberId: string;
  actorRole: UserRole;
}

export function transitionVendorApproval(
  input: TransitionVendorApprovalInput
): OperationsActionResult<VendorRecord> {
  const { vendor, action, documentRef, actorMemberId, actorRole } = input;
  const cap = getOperationsCapabilities(actorRole);

  if (action === 'SUBMIT_DOCUMENTS') {
    if (!cap.canRegisterVendor) {
      return { ok: false, error: 'Your role cannot upload vendor verification documents.' };
    }
    if (!documentRef || documentRef.trim().length < 4) {
      return { ok: false, error: 'A supporting vendor document reference is required.' };
    }
    const ref = documentRef.trim();
    const nextDocs = vendor.supportingDocumentRefs.includes(ref)
      ? vendor.supportingDocumentRefs
      : [...vendor.supportingDocumentRefs, ref];
    return {
      ok: true,
      data: {
        ...vendor,
        supportingDocumentRefs: nextDocs,
        verificationStatus: 'DOCUMENTS_SUBMITTED',
      },
    };
  }

  if (action === 'VERIFY_DOCUMENTS') {
    if (!cap.canApproveVendor) {
      return {
        ok: false,
        error: 'Only Chairman or Senior Management can mark vendor documents VERIFIED.',
      };
    }
    if (vendor.supportingDocumentRefs.length === 0) {
      return {
        ok: false,
        error: 'Cannot verify vendor before supporting registration/KYC document references are submitted.',
      };
    }
    return {
      ok: true,
      data: {
        ...vendor,
        registrationVerified: true,
        verificationStatus: 'VERIFIED',
      },
    };
  }

  const execGuard = checkExecutiveApprovalGuard({
    role: actorRole,
    actorMemberId,
    submitterMemberId: vendor.registeredByMemberId,
    actionLabel: `${action.toLowerCase()} vendor ${vendor.vendorId}`,
    allowedFlag: cap.canApproveVendor,
  });
  if (!execGuard.allowed) {
    return { ok: false, error: execGuard.reason };
  }

  const now = new Date().toISOString();

  if (action === 'APPROVE') {
    if (vendor.verificationStatus !== 'VERIFIED') {
      return {
        ok: false,
        error: 'Vendor documents must be marked VERIFIED before executive approval.',
      };
    }
    return {
      ok: true,
      data: {
        ...vendor,
        approvalStatus: 'APPROVED',
        approvedByMemberId: actorMemberId,
        approvedAt: now,
      },
    };
  }

  if (action === 'REJECT') {
    return {
      ok: true,
      data: {
        ...vendor,
        verificationStatus: 'REJECTED',
        approvalStatus: 'REJECTED',
        approvedByMemberId: actorMemberId,
        approvedAt: now,
      },
    };
  }

  if (action === 'SUSPEND') {
    if (vendor.approvalStatus !== 'APPROVED') {
      return { ok: false, error: 'Only currently APPROVED vendors can be suspended.' };
    }
    return {
      ok: true,
      data: {
        ...vendor,
        approvalStatus: 'SUSPENDED',
      },
    };
  }

  if (action === 'REACTIVATE') {
    if (vendor.approvalStatus !== 'SUSPENDED') {
      return { ok: false, error: 'Only SUSPENDED vendors can be reactivated.' };
    }
    return {
      ok: true,
      data: {
        ...vendor,
        approvalStatus: 'APPROVED',
        approvedByMemberId: actorMemberId,
        approvedAt: now,
      },
    };
  }

  return { ok: false, error: 'Unsupported vendor governance action.' };
}

export interface AssignContractorWorkPackageInput {
  vendor: VendorRecord;
  project: RealEstateProject;
  workPackage: string;
  scopeOfWork: string;
  assignedMilestoneIds: string[];
  startDate: string;
  expectedCompletion: string;
  contractRef: string;
  contractDocumentRef: string;
  actorRole: UserRole;
  projectMilestones: ProjectMilestone[];
  existingAssignments: ContractorAssignment[];
}

/**
 * Assigns an APPROVED contractor to a project work package and milestones.
 * Strictly isolated from Chapter 8 financials: createsFinancialLedgerEntry is always false.
 */
export function assignContractorWorkPackage(
  input: AssignContractorWorkPackageInput
): OperationsActionResult<ContractorAssignment> {
  const cap = getOperationsCapabilities(input.actorRole);
  if (!cap.canManageMilestones) {
    return { ok: false, error: 'Your role cannot assign contractor work packages.' };
  }

  if (input.vendor.approvalStatus !== 'APPROVED') {
    return {
      ok: false,
      error: `Vendor ${input.vendor.vendorId} is ${input.vendor.approvalStatus}. Only APPROVED vendors can be assigned work packages.`,
    };
  }

  if (!input.workPackage || input.workPackage.trim().length < 4) {
    return { ok: false, error: 'Work package title must be at least 4 characters.' };
  }
  if (!input.contractRef || input.contractRef.trim().length < 3) {
    return { ok: false, error: 'Signed contract reference ID is required.' };
  }
  if (!input.startDate || !input.expectedCompletion || input.expectedCompletion < input.startDate) {
    return { ok: false, error: 'Valid start and expected completion dates are required.' };
  }

  const validMilestoneIds = new Set(
    input.projectMilestones.filter((m) => m.projectId === input.project.id).map((m) => m.id)
  );
  for (const msId of input.assignedMilestoneIds) {
    if (!validMilestoneIds.has(msId)) {
      return { ok: false, error: `Milestone ${msId} does not belong to project ${input.project.projectId}.` };
    }
  }

  const assignment: ContractorAssignment = {
    id: `cwp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    assignmentId: `CWP-${String(101 + input.existingAssignments.length).padStart(4, '0')}`,
    vendorId: input.vendor.id,
    projectId: input.project.id,
    workPackage: input.workPackage.trim(),
    scopeOfWork: input.scopeOfWork.trim() || input.workPackage.trim(),
    assignedMilestoneIds: input.assignedMilestoneIds,
    startDate: input.startDate,
    expectedCompletion: input.expectedCompletion,
    contractRef: input.contractRef.trim(),
    contractDocumentRef: input.contractDocumentRef.trim() || `contracts/${input.contractRef.trim()}.pdf`,
    workStatus: 'ASSIGNED',
    defectCount: 0,
    delayDays: 0,
    complianceNotes: 'Operational tracking only — no financial ledger entry created.',
    createsFinancialLedgerEntry: false,
  };

  return { ok: true, data: assignment };
}

export function updateContractorAssignmentPerformance(params: {
  assignment: ContractorAssignment;
  workStatus?: ContractorAssignment['workStatus'];
  addDefects?: number;
  delayDays?: number;
  complianceNotes?: string;
  actorRole: UserRole;
}): OperationsActionResult<ContractorAssignment> {
  const cap = getOperationsCapabilities(params.actorRole);
  if (!cap.canManageMilestones) {
    return { ok: false, error: 'Your role cannot update contractor performance logs.' };
  }
  const nextDefects = Math.max(0, params.assignment.defectCount + (params.addDefects ?? 0));
  const nextDelay =
    params.delayDays !== undefined ? Math.max(0, params.delayDays) : params.assignment.delayDays;

  return {
    ok: true,
    data: {
      ...params.assignment,
      workStatus: params.workStatus ?? params.assignment.workStatus,
      defectCount: nextDefects,
      delayDays: nextDelay,
      complianceNotes: params.complianceNotes?.trim() || params.assignment.complianceNotes,
      createsFinancialLedgerEntry: false,
    },
  };
}

// ============================================================================
// 10.6 Procurement, Materials & Asset Management
// ============================================================================

export const ALLOWED_PROCUREMENT_TRANSITIONS: Record<ProcurementStatus, ProcurementStatus[]> = {
  DRAFT: ['SUBMITTED'],
  SUBMITTED: ['UNDER_REVIEW', 'REJECTED'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED'],
  APPROVED: ['ORDERED'],
  REJECTED: ['DRAFT'],
  ORDERED: ['PARTIALLY_RECEIVED', 'RECEIVED'],
  PARTIALLY_RECEIVED: ['PARTIALLY_RECEIVED', 'RECEIVED'],
  RECEIVED: ['CLOSED'],
  CLOSED: [],
};

export interface CreateProcurementRequestInput {
  projectId: string;
  department: string;
  materialCategory: string;
  itemDescription: string;
  quantityOrdered: number;
  unit: string;
  requiredByDate: string;
  justification: string;
  preferredVendorId?: string | null;
  supportingDocumentRefs?: string[];
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  existingRequests: ProcurementRequest[];
}

export function createProcurementRequest(
  input: CreateProcurementRequestInput
): OperationsActionResult<ProcurementRequest> {
  const cap = getOperationsCapabilities(input.actorRole);
  if (!cap.canSubmitProcurement) {
    return { ok: false, error: 'Your role is not authorized to create procurement requisitions.' };
  }

  if (!input.itemDescription || input.itemDescription.trim().length < 3) {
    return { ok: false, error: 'Item description must be at least 3 characters.' };
  }
  if (!Number.isFinite(input.quantityOrdered) || input.quantityOrdered <= 0) {
    return { ok: false, error: 'Requested quantity must be greater than zero.' };
  }
  if (!input.requiredByDate) {
    return { ok: false, error: 'Site required-by date is mandatory.' };
  }
  if (!input.justification || input.justification.trim().length < 6) {
    return { ok: false, error: 'Operational justification (min 6 characters) is required.' };
  }

  const now = new Date().toISOString();
  const req: ProcurementRequest = {
    id: `prc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    requestRef: `PRQ-${String(101 + input.existingRequests.length).padStart(4, '0')}`,
    projectId: input.projectId,
    department: input.department.trim() || 'Site Engineering',
    requestedByMemberId: input.actorMemberId,
    requestedByName: input.actorName,
    materialCategory: input.materialCategory.trim() || 'Civil Construction Materials',
    itemDescription: input.itemDescription.trim(),
    quantityOrdered: Math.round(input.quantityOrdered * 100) / 100,
    quantityReceived: 0,
    unit: input.unit.trim() || 'Units',
    requiredByDate: input.requiredByDate,
    justification: input.justification.trim(),
    preferredVendorId: input.preferredVendorId ?? null,
    supportingDocumentRefs: (input.supportingDocumentRefs ?? []).map((r) => r.trim()).filter(Boolean),
    status: 'DRAFT',
    createdAt: now,
    updatedAt: now,
    triggersFinancialPayout: false,
  };

  return { ok: true, data: req };
}

export interface TransitionProcurementStatusInput {
  request: ProcurementRequest;
  targetStatus: ProcurementStatus;
  decisionNote?: string;
  receivedQuantityIncrement?: number;
  actorMemberId: string;
  actorRole: UserRole;
}

export interface ProcurementTransitionOutput {
  request: ProcurementRequest;
  stockReceipt?: {
    projectId: string;
    name: string;
    quantityAdded: number;
    unit: string;
  };
}

export function transitionProcurementStatus(
  input: TransitionProcurementStatusInput
): OperationsActionResult<ProcurementTransitionOutput> {
  const { request, targetStatus, decisionNote, receivedQuantityIncrement, actorMemberId, actorRole } =
    input;
  const cap = getOperationsCapabilities(actorRole);

  const allowed = ALLOWED_PROCUREMENT_TRANSITIONS[request.status] ?? [];
  if (!allowed.includes(targetStatus)) {
    return {
      ok: false,
      error: `Invalid procurement transition: ${request.status} → ${targetStatus} is not permitted.`,
    };
  }

  if (targetStatus === 'APPROVED' || targetStatus === 'REJECTED') {
    const auth = checkExecutiveApprovalGuard({
      role: actorRole,
      actorMemberId,
      submitterMemberId: request.requestedByMemberId,
      actionLabel: `${targetStatus.toLowerCase()} procurement request ${request.requestRef}`,
      allowedFlag: cap.canApproveProcurement,
    });
    if (!auth.allowed) {
      return { ok: false, error: auth.reason };
    }
    if (targetStatus === 'REJECTED' && (!decisionNote || decisionNote.trim().length < 5)) {
      return { ok: false, error: 'Rejection note (min 5 characters) is mandatory.' };
    }
  } else if (!cap.canSubmitProcurement) {
    return { ok: false, error: 'Your role cannot execute procurement workflow steps.' };
  }

  const now = new Date().toISOString();
  let nextQuantityReceived = request.quantityReceived;
  let resolvedStatus: ProcurementStatus = targetStatus;
  let stockReceipt: ProcurementTransitionOutput['stockReceipt'];

  if (targetStatus === 'PARTIALLY_RECEIVED' || targetStatus === 'RECEIVED') {
    const remaining = Math.max(0, request.quantityOrdered - request.quantityReceived);
    const delta =
      receivedQuantityIncrement !== undefined
        ? receivedQuantityIncrement
        : targetStatus === 'RECEIVED'
        ? remaining
        : 0;

    if (!Number.isFinite(delta) || delta <= 0) {
      return { ok: false, error: 'Received quantity must be a positive number.' };
    }
    if (request.quantityReceived + delta > request.quantityOrdered + 0.0001) {
      return {
        ok: false,
        error: `Cannot receive ${delta} ${request.unit}: exceeds remaining ordered quantity (${remaining} ${request.unit}).`,
      };
    }

    nextQuantityReceived = Math.round((request.quantityReceived + delta) * 100) / 100;
    resolvedStatus =
      nextQuantityReceived >= request.quantityOrdered ? 'RECEIVED' : 'PARTIALLY_RECEIVED';

    stockReceipt = {
      projectId: request.projectId,
      name: request.itemDescription,
      quantityAdded: delta,
      unit: request.unit,
    };
  }

  const updated: ProcurementRequest = {
    ...request,
    status: resolvedStatus,
    quantityReceived: nextQuantityReceived,
    reviewedByMemberId:
      targetStatus === 'APPROVED' || targetStatus === 'REJECTED' || targetStatus === 'UNDER_REVIEW'
        ? actorMemberId
        : request.reviewedByMemberId,
    decisionNote: decisionNote?.trim() || request.decisionNote,
    updatedAt: now,
    triggersFinancialPayout: false,
  };

  return { ok: true, data: { request: updated, stockReceipt } };
}

export function applySiteStockReceipt(
  existingAssets: SiteMaterialAssetRecord[],
  receipt: { projectId: string; name: string; quantityAdded: number; unit: string }
): SiteMaterialAssetRecord[] {
  const now = new Date().toISOString();
  const norm = receipt.name.trim().toLowerCase();
  const idx = existingAssets.findIndex(
    (a) =>
      a.projectId === receipt.projectId &&
      a.assetType === 'MATERIAL_STOCK' &&
      a.name.trim().toLowerCase() === norm
  );

  if (idx >= 0) {
    return existingAssets.map((a, i) =>
      i === idx
        ? {
            ...a,
            quantityOnHand: Math.round((a.quantityOnHand + receipt.quantityAdded) * 100) / 100,
            lastUpdatedAt: now,
          }
        : a
    );
  }

  const created: SiteMaterialAssetRecord = {
    id: `ast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    assetRef: `MAT-${String(101 + existingAssets.length).padStart(4, '0')}`,
    projectId: receipt.projectId,
    name: receipt.name.trim(),
    assetType: 'MATERIAL_STOCK',
    quantityOnHand: Math.round(receipt.quantityAdded * 100) / 100,
    unit: receipt.unit,
    condition: 'GOOD',
    lastUpdatedAt: now,
  };

  return [created, ...existingAssets];
}

export function registerSiteEquipmentAsset(params: {
  projectId: string;
  name: string;
  quantityOnHand: number;
  unit: string;
  condition: SiteMaterialAssetRecord['condition'];
  actorRole: UserRole;
  existingAssets: SiteMaterialAssetRecord[];
}): OperationsActionResult<SiteMaterialAssetRecord> {
  const cap = getOperationsCapabilities(params.actorRole);
  if (!cap.canSubmitProcurement) {
    return { ok: false, error: 'Your role cannot register site material or equipment assets.' };
  }
  if (!params.name || params.name.trim().length < 3) {
    return { ok: false, error: 'Asset name must be at least 3 characters.' };
  }
  if (!Number.isFinite(params.quantityOnHand) || params.quantityOnHand <= 0) {
    return { ok: false, error: 'Quantity on hand must be positive.' };
  }

  return {
    ok: true,
    data: {
      id: `ast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      assetRef: `EQP-${String(101 + params.existingAssets.length).padStart(4, '0')}`,
      projectId: params.projectId,
      name: params.name.trim(),
      assetType: 'SITE_EQUIPMENT',
      quantityOnHand: params.quantityOnHand,
      unit: params.unit.trim() || 'Units',
      condition: params.condition,
      lastUpdatedAt: new Date().toISOString(),
    },
  };
}
