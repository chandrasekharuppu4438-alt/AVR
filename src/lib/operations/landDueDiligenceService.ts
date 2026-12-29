import { UserRole } from '../../types/aja';
import {
  AcquisitionStatus,
  DueDiligenceItem,
  DueDiligenceStatus,
  LandSiteRecord,
  OperationsActionResult,
  SiteDocumentAccessLog,
} from '../../types/operations';
import { DUE_DILIGENCE_CATEGORIES } from './operationsFirestoreConfig';
import {
  checkExecutiveApprovalGuard,
  getOperationsCapabilities,
} from './operationsPermissions';

export function buildDefaultDueDiligenceChecklist(siteId: string): DueDiligenceItem[] {
  return DUE_DILIGENCE_CATEGORIES.map((def, idx) => ({
    id: `${siteId}-dd-${idx + 1}`,
    category: def.category,
    label: def.label,
    status: 'NOT_STARTED',
    remarks: 'Pending authorized document upload and operational review.',
    followUpRequired: false,
    restrictedOwnershipDoc: def.restrictedOwnershipDoc,
  }));
}

export interface CreateLandSiteInput {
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
  acquisitionStatus: AcquisitionStatus;
  boundaryReferences: string;
  supportingDocumentRefs: string[];
  actorRole: UserRole;
  existingSites: LandSiteRecord[];
}

export function onboardLandSite(
  input: CreateLandSiteInput
): OperationsActionResult<LandSiteRecord> {
  const cap = getOperationsCapabilities(input.actorRole);
  if (!cap.canManageLandSite) {
    return { ok: false, error: 'Your role cannot onboard land sites or due-diligence files.' };
  }

  if (!input.siteName || input.siteName.trim().length < 3) {
    return { ok: false, error: 'Site name must be at least 3 characters.' };
  }

  if (!Number.isFinite(input.landExtent) || input.landExtent <= 0) {
    return { ok: false, error: 'Land extent must be a positive numeric measurement.' };
  }

  if (input.surveyNumberVerified && (!input.surveyNumber || input.surveyNumber.trim().length < 2)) {
    return {
      ok: false,
      error: 'Cannot mark survey number verified without providing a valid survey reference.',
    };
  }

  const id = `site-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const siteRef = `SITE-${String(201 + input.existingSites.length).padStart(4, '0')}`;

  const record: LandSiteRecord = {
    id,
    siteRef,
    ventureId: input.ventureId,
    projectId: input.projectId,
    siteName: input.siteName.trim(),
    location: input.location.trim(),
    surveyNumber: input.surveyNumber?.trim() || null,
    surveyNumberVerified: Boolean(input.surveyNumberVerified && input.surveyNumber?.trim()),
    landExtent: input.landExtent,
    measurementUnit: input.measurementUnit,
    landClassification: input.landClassification,
    ownershipSummary:
      input.ownershipSummary.trim() || 'Ownership summary pending legal counsel verification.',
    acquisitionStatus: input.acquisitionStatus,
    boundaryReferences: input.boundaryReferences.trim() || 'Pending boundary survey plan.',
    supportingDocumentRefs: input.supportingDocumentRefs.map((d) => d.trim()).filter(Boolean),
    checklist: buildDefaultDueDiligenceChecklist(id),
    dueDiligenceApproved: false,
    internalChecklistNotLegalCertification: true,
    createdAt: new Date().toISOString(),
  };

  return { ok: true, data: record };
}

export interface UpdateChecklistItemInput {
  site: LandSiteRecord;
  itemId: string;
  newStatus: DueDiligenceStatus;
  documentRef?: string;
  remarks: string;
  rejectionReason?: string;
  followUpRequired?: boolean;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
}

export function updateDueDiligenceItem(
  input: UpdateChecklistItemInput
): OperationsActionResult<LandSiteRecord> {
  const cap = getOperationsCapabilities(input.actorRole);
  if (!cap.canManageLandSite) {
    return { ok: false, error: 'Your role cannot update land due-diligence items.' };
  }

  const item = input.site.checklist.find((i) => i.id === input.itemId);
  if (!item) {
    return { ok: false, error: 'Checklist item was not found.' };
  }

  if (item.restrictedOwnershipDoc && !cap.canViewRestrictedOwnershipDocs) {
    return {
      ok: false,
      error:
        'Restricted ownership & title verification items can only be modified by Chairman or Senior Management.',
    };
  }

  if (input.newStatus === 'VERIFIED' && (!input.documentRef || input.documentRef.trim().length < 3)) {
    return {
      ok: false,
      error:
        'Cannot mark a due-diligence item VERIFIED without an authorized supporting document reference.',
    };
  }

  if (
    input.newStatus === 'REJECTED' &&
    (!input.rejectionReason || input.rejectionReason.trim().length < 6)
  ) {
    return {
      ok: false,
      error: 'A rejection reason (at least 6 characters) is required when rejecting an item.',
    };
  }

  const today = new Date().toISOString().slice(0, 10);
  const updatedChecklist = input.site.checklist.map((entry) =>
    entry.id === item.id
      ? {
          ...entry,
          status: input.newStatus,
          reviewerMemberId: input.actorMemberId,
          reviewerName: input.actorName,
          reviewDate: today,
          documentRef: input.documentRef?.trim() || entry.documentRef,
          remarks: input.remarks.trim() || entry.remarks,
          rejectionReason:
            input.newStatus === 'REJECTED' ? input.rejectionReason?.trim() : undefined,
          followUpRequired: Boolean(
            input.followUpRequired ??
              (input.newStatus === 'REJECTED' ||
                input.newStatus === 'DOCUMENTS_PENDING' ||
                input.newStatus === 'EXPIRED')
          ),
        }
      : entry
  );

  // If any previously verified item is reverted, revoke operational due-diligence approval
  const stillAllReady = updatedChecklist.every(
    (c) => c.status === 'VERIFIED' || c.status === 'NOT_APPLICABLE'
  );

  return {
    ok: true,
    data: {
      ...input.site,
      checklist: updatedChecklist,
      dueDiligenceApproved: stillAllReady ? input.site.dueDiligenceApproved : false,
      internalChecklistNotLegalCertification: true,
    },
  };
}

/**
 * Authorizes operational due-diligence completion review.
 * Explicitly NEVER claims legal title certification — strictly tracks internal checklist clearance.
 */
export function approveSiteDueDiligence(params: {
  site: LandSiteRecord;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
}): OperationsActionResult<LandSiteRecord> {
  const cap = getOperationsCapabilities(params.actorRole);
  const auth = checkExecutiveApprovalGuard({
    role: params.actorRole,
    actorMemberId: params.actorMemberId,
    actionLabel: 'approve due-diligence checklist completion',
    allowedFlag: cap.canApproveDueDiligence,
  });
  if (!auth.allowed) {
    return { ok: false, error: auth.reason };
  }

  const incomplete = params.site.checklist.filter(
    (i) => i.status !== 'VERIFIED' && i.status !== 'NOT_APPLICABLE'
  );
  if (incomplete.length > 0) {
    return {
      ok: false,
      error: `${incomplete.length} checklist item(s) remain unverified (${incomplete[0].label}).`,
    };
  }

  return {
    ok: true,
    data: {
      ...params.site,
      dueDiligenceApproved: true,
      dueDiligenceApprovedBy: `${params.actorName} (${params.actorMemberId})`,
      dueDiligenceApprovedAt: new Date().toISOString(),
      internalChecklistNotLegalCertification: true,
    },
  };
}

/**
 * Strips restricted ownership document references for roles without leadership clearance.
 */
export function sanitizeSiteForRole(site: LandSiteRecord, role: UserRole): LandSiteRecord {
  const cap = getOperationsCapabilities(role);
  if (cap.canViewRestrictedOwnershipDocs) return site;

  return {
    ...site,
    ownershipSummary: 'Restricted to Chairman & Senior Management.',
    supportingDocumentRefs: site.supportingDocumentRefs.map((ref) =>
      ref.toLowerCase().includes('deed') || ref.toLowerCase().includes('title')
        ? '[RESTRICTED_OWNERSHIP_DOC]'
        : ref
    ),
    checklist: site.checklist.map((item) =>
      item.restrictedOwnershipDoc
        ? {
            ...item,
            documentRef: item.documentRef ? '[RESTRICTED_OWNERSHIP_DOC]' : undefined,
          }
        : item
    ),
  };
}

export function createDocumentAccessLog(params: {
  siteId: string;
  documentRef: string;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
}): SiteDocumentAccessLog {
  return {
    id: `sdal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    siteId: params.siteId,
    documentRef: params.documentRef,
    actorMemberId: params.actorMemberId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    accessedAt: new Date().toISOString(),
  };
}
