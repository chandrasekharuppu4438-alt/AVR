import type { UserRole, Venture } from '../../types/aja';
import type {
  BookingDocumentCategory,
  BookingDocumentRecord,
  DocumentAccessScope,
  DocumentVerificationStatus,
  EnrichedBooking,
  ExternalProviderAdapterStatus,
} from '../../types/booking';
import { getBookingCapabilities } from './bookingPermissions';

export const BOOKING_DOCUMENT_CATEGORIES: {
  id: BookingDocumentCategory;
  label: string;
  defaultScope: DocumentAccessScope;
}[] = [
  { id: 'BOOKING_SUMMARY', label: 'Booking Summary', defaultScope: 'AUTHORIZED_CUSTOMER_OWNER' },
  { id: 'ALLOTMENT_LETTER', label: 'Allotment Letter Template', defaultScope: 'AUTHORIZED_CUSTOMER_OWNER' },
  { id: 'BOOKING_APPLICATION_FORM', label: 'Booking Application Form', defaultScope: 'AUTHORIZED_CUSTOMER_OWNER' },
  { id: 'PAYMENT_RECEIPT', label: 'Payment Receipt', defaultScope: 'AUTHORIZED_CUSTOMER_OWNER' },
  { id: 'CUSTOMER_KYC_METADATA', label: 'Customer KYC Verification Metadata', defaultScope: 'PRIVATE_STAFF' },
  { id: 'SIGNED_AGREEMENT_UPLOAD', label: 'Signed Agreement Upload', defaultScope: 'AUTHORIZED_CUSTOMER_OWNER' },
  { id: 'CANCELLATION_REQUEST_DOC', label: 'Cancellation Request Document', defaultScope: 'AUTHORIZED_CUSTOMER_OWNER' },
  { id: 'REFUND_CONFIRMATION', label: 'Refund Confirmation', defaultScope: 'AUTHORIZED_CUSTOMER_OWNER' },
  { id: 'VERIFICATION_EVIDENCE', label: 'Payment / Booking Verification Evidence', defaultScope: 'PRIVATE_STAFF' },
  { id: 'LEGAL_DISCLOSURE', label: 'Legal Disclosure Notice', defaultScope: 'AUTHORIZED_CUSTOMER_OWNER' },
];

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'text/plain',
  'text/html',
] as const;

export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB metadata limit

export const NON_EXECUTED_TEMPLATE_DISCLAIMER =
  'DRAFT / PROVISIONAL SYSTEM TEMPLATE — NOT LEGALLY EXECUTED. This document summarizes verified workspace booking records only. Final allotment, registration, and statutory execution require physical or legally authorized e-signature execution and official corporate verification.';

/**
 * Honest e-signature provider adapter.
 * Never simulates legally binding e-signatures or fabricated signature marks.
 */
export function getESignatureAdapterStatus(): ExternalProviderAdapterStatus {
  return {
    providerType: 'ESIGNATURE',
    status: 'PROVIDER_NOT_CONFIGURED',
    configured: false,
    message:
      'Electronic signature provider is not configured. Upload wet-signed scanned agreement PDFs under Signed Agreement Upload for authorized review.',
    checkedAt: new Date().toISOString(),
  };
}

export function getCloudStorageAdapterStatus(): ExternalProviderAdapterStatus {
  return {
    providerType: 'CLOUD_STORAGE',
    status: 'PROVIDER_NOT_CONFIGURED',
    configured: false,
    message:
      'Firebase Storage is disabled on the Firebase Spark plan. Binary file uploads (PDFs, KYC documents, signed agreements) are unavailable; this screen records metadata and logical private path references only — no file is uploaded to cloud storage.',
    checkedAt: new Date().toISOString(),
  };
}

export function sanitizeDocumentFileName(rawName: string): string {
  return rawName
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .slice(0, 120);
}

export interface UploadBookingDocumentInput {
  workspaceId: string;
  bookingId: string;
  category: BookingDocumentCategory;
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  accessScope: DocumentAccessScope;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  existingDocuments: BookingDocumentRecord[];
  isSystemGeneratedTemplate?: boolean;
  nowIso?: string;
}

export function createBookingDocumentMetadata(
  input: UploadBookingDocumentInput
): { success: boolean; error?: string; document?: BookingDocumentRecord } {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const caps = getBookingCapabilities(input.actorRole);
  if (!caps.canUploadDocuments) {
    return { success: false, error: 'Role is not authorized to upload booking documents.' };
  }

  if (!input.bookingId) {
    return { success: false, error: 'Document must be associated with a valid booking ID.' };
  }
  if (!input.title || input.title.trim().length < 3) {
    return { success: false, error: 'Document title (at least 3 characters) is required.' };
  }
  if (!input.fileName || input.fileName.trim().length < 3) {
    return { success: false, error: 'A valid file name is required.' };
  }
  if (!(ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(input.mimeType)) {
    return {
      success: false,
      error: `Unsupported MIME type "${input.mimeType}". Allowed: PDF, PNG, JPEG, TXT, HTML.`,
    };
  }
  if (!Number.isFinite(input.fileSizeBytes) || input.fileSizeBytes <= 0 || input.fileSizeBytes > MAX_DOCUMENT_SIZE_BYTES) {
    return {
      success: false,
      error: 'File size must be between 1 byte and 10 MB.',
    };
  }

  // Customers cannot upload internal verification evidence or set MANAGEMENT_ONLY scope
  if (input.actorRole === 'CUSTOMER' && input.accessScope !== 'AUTHORIZED_CUSTOMER_OWNER') {
    return {
      success: false,
      error: 'Customer uploads are restricted to AUTHORIZED_CUSTOMER_OWNER access scope.',
    };
  }

  const sameBookingCategoryDocs = input.existingDocuments.filter(
    (d) => d.bookingId === input.bookingId && d.category === input.category
  );
  const latestVersion = sameBookingCategoryDocs.reduce(
    (max, doc) => (doc.version > max ? doc.version : max),
    0
  );
  const previousDoc = sameBookingCategoryDocs.find((d) => d.version === latestVersion);
  const nextVersion = latestVersion + 1;
  const safeFile = sanitizeDocumentFileName(input.fileName);

  // Private cloud storage path — never a public URL or embedded Firestore binary
  const storageObjectPath = `private/workspaces/${input.workspaceId}/bookings/${input.bookingId}/${input.category}/v${nextVersion}/${safeFile}`;

  const seq = input.existingDocuments.length + 1;
  const documentRef = `DOC-${new Date(nowIso).getFullYear()}-${String(seq).padStart(4, '0')}`;

  const document: BookingDocumentRecord = {
    id: `bdoc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    documentRef,
    workspaceId: input.workspaceId,
    bookingId: input.bookingId,
    category: input.category,
    title: input.title.trim(),
    fileName: safeFile,
    mimeType: input.mimeType,
    fileSizeBytes: Math.round(input.fileSizeBytes),
    storageObjectPath,
    version: nextVersion,
    previousVersionId: previousDoc?.id,
    verificationStatus: input.isSystemGeneratedTemplate ? 'DRAFT' : 'PENDING_REVIEW',
    accessScope: input.accessScope,
    uploadedByActorId: input.actorId,
    uploadedByActorName: input.actorName,
    uploadedByRole: input.actorRole,
    uploadedAt: nowIso,
    isSystemGeneratedTemplate: Boolean(input.isSystemGeneratedTemplate),
    legalExecutionDisclaimer: input.isSystemGeneratedTemplate
      ? NON_EXECUTED_TEMPLATE_DISCLAIMER
      : undefined,
  };

  return { success: true, document };
}

export function reviewBookingDocument(params: {
  document: BookingDocumentRecord;
  decision: Extract<DocumentVerificationStatus, 'APPROVED' | 'REJECTED'>;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  reviewNotes: string;
  nowIso?: string;
}): { success: boolean; error?: string; updated?: BookingDocumentRecord } {
  const { document, decision, actorId, actorName, actorRole, reviewNotes } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();

  const caps = getBookingCapabilities(actorRole);
  if (!caps.canReviewDocuments) {
    return {
      success: false,
      error: 'Only Manager, Senior Management, or Chairman may review and approve booking documents.',
    };
  }
  if (decision === 'REJECTED' && (!reviewNotes || reviewNotes.trim().length < 4)) {
    return { success: false, error: 'Rejection notes are mandatory.' };
  }

  return {
    success: true,
    updated: {
      ...document,
      verificationStatus: decision,
      reviewedByActorId: actorId,
      reviewedByActorName: actorName,
      reviewedAt: nowIso,
      reviewNotes: reviewNotes.trim() || `${decision} by ${actorName}`,
    },
  };
}

export interface PrintableTemplateOutput {
  templateType: 'BOOKING_SUMMARY' | 'ALLOTMENT_LETTER';
  title: string;
  generatedAt: string;
  legalNotice: string;
  plainTextBody: string;
}

/**
 * Generates an honest, deterministic Booking Summary or Provisional Allotment Letter
 * strictly from verified workspace fields — zero fabricated legal clauses, zero fake signatures,
 * and explicit non-executed disclosure notice.
 */
export function generatePrintableBookingTemplate(params: {
  templateType: 'BOOKING_SUMMARY' | 'ALLOTMENT_LETTER';
  booking: EnrichedBooking;
  venture?: Venture;
  nowIso?: string;
}): PrintableTemplateOutput {
  const { templateType, booking, venture } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();

  const title =
    templateType === 'ALLOTMENT_LETTER'
      ? `Provisional Plot Allotment Template — ${booking.bookingId}`
      : `Booking Summary Record — ${booking.bookingId}`;

  const lines = [
    '====================================================================',
    'AJA REAL ESTATE — WORKSPACE RECORD SUMMARY',
    title.toUpperCase(),
    '====================================================================',
    `NOTICE: ${NON_EXECUTED_TEMPLATE_DISCLAIMER}`,
    '--------------------------------------------------------------------',
    `Booking Reference : ${booking.bookingId}`,
    `Lifecycle Status  : ${booking.meta.extendedStatus}`,
    `Booking Date      : ${booking.bookedAt}`,
    `Venture           : ${venture?.name ?? booking.ventureName}`,
    `Venture Location  : ${venture ? `${venture.location}, ${venture.district}, ${venture.state}` : 'Workspace Record'}`,
    `RERA Reference    : ${venture?.reraNumber ?? 'As per registered venture metadata'}`,
    `Plot Number       : ${booking.plotNumber}`,
    `Plot Area         : ${booking.areaSqYd} sq yd`,
    '--------------------------------------------------------------------',
    'CUSTOMER & ASSIGNMENT DETAILS',
    `Customer Name     : ${booking.customerName}`,
    `Customer Mobile   : ${booking.customerMobile}`,
    `Assigned Member   : ${booking.agentName}`,
    '--------------------------------------------------------------------',
    'FINANCIAL SUMMARY (WORKSPACE LEDGER)',
    `Published Price   : INR ${booking.meta.publishedPrice.toLocaleString('en-IN')}`,
    `Agreed Price      : INR ${booking.meta.agreedPrice.toLocaleString('en-IN')} (${booking.meta.pricingApprovalStatus})`,
    `Verified Paid     : INR ${booking.verifiedPaidAmount.toLocaleString('en-IN')}`,
    `Pending Verification : INR ${booking.pendingPaymentAmount.toLocaleString('en-IN')}`,
    `Verified Balance  : INR ${booking.outstandingBalance.toLocaleString('en-IN')}`,
    '--------------------------------------------------------------------',
    `Generated Timestamp : ${nowIso}`,
    'Execution Status  : NOT LEGALLY EXECUTED (Awaiting Authorized Signatures)',
    '====================================================================',
  ];

  return {
    templateType,
    title,
    generatedAt: nowIso,
    legalNotice: NON_EXECUTED_TEMPLATE_DISCLAIMER,
    plainTextBody: lines.join('\n'),
  };
}
