import { UserRole, Venture } from '../../types/aja';
import {
  GovernanceActionResult,
  LegalComplianceRecord,
  NotificationTemplateSpec,
  OmnichannelProviderStatus,
  PrivacyDataRequest,
  PrivacyRequestType,
  StatutoryFilingStatus,
} from '../../types/governance';
import { PENDING_BUSINESS_DECISIONS } from '../businessRules';
import { canActorResolvePrivacyRequest, getGovernanceCapabilities } from './governancePermissions';

/**
 * Hydrates baseline legal & regulatory tracking records strictly from real ventures
 * and pending DEC-01/02/03 governance items — never fabricating statutory completion certificates.
 */
export function buildInitialLegalComplianceRecords(ventures: Venture[]): LegalComplianceRecord[] {
  const now = new Date().toISOString().slice(0, 10);

  const ventureFilings: LegalComplianceRecord[] = ventures.map((v, idx) => ({
    id: `leg-rera-${v.id}`,
    recordCode: `LEG-RERA-${String(idx + 1).padStart(3, '0')}`,
    ventureId: v.id,
    ventureName: v.name,
    category: 'RERA_REGISTRATION',
    referenceNumber: v.reraNumber,
    authority: 'AP RERA (Demo Reference — Awaiting Live Filing Verification)',
    status: v.status === 'ACTIVE' ? 'IN_REVIEW' : 'PENDING_COUNSEL',
    expiryDate: null,
    statutoryCertificateClaimed: false,
    notes: `Layout & link documents tracked for ${v.ventureCode} (${v.district}, ${v.state}). Requires external AP RERA portal verification prior to commercial launch.`,
    lastReviewedBy: 'Compliance Desk',
    lastReviewedRole: 'CHAIRMAN',
    lastReviewedAt: now,
  }));

  const enterpriseGates: LegalComplianceRecord[] = PENDING_BUSINESS_DECISIONS.filter(
    (d) => d.status === 'PENDING_CONFIRMATION'
  ).map((dec, idx) => ({
    id: `leg-gate-${dec.id.toLowerCase()}`,
    recordCode: `LEG-GATE-${String(idx + 1).padStart(3, '0')}`,
    ventureId: null,
    ventureName: 'Enterprise Governance',
    category:
      dec.id === 'DEC-02'
        ? 'DIRECT_SELLING_REVIEW'
        : dec.id === 'DEC-03'
        ? 'TAX_STATUTORY_POLICY'
        : 'DPDP_PRIVACY_POLICY',
    referenceNumber: dec.id,
    authority:
      dec.id === 'DEC-02'
        ? 'External Indian Legal Counsel (AP RERA & Direct Selling)'
        : dec.id === 'DEC-03'
        ? 'Chartered Accountant (TDS / GST Policy)'
        : 'Executive Board Policy',
    status: 'PENDING_COUNSEL',
    expiryDate: null,
    statutoryCertificateClaimed: false,
    notes: `${dec.topic}: ${dec.ownerAction}`,
    lastReviewedBy: 'Governance Register',
    lastReviewedRole: 'CHAIRMAN',
    lastReviewedAt: now,
  }));

  return [...ventureFilings, ...enterpriseGates];
}

export function updateLegalComplianceStatus(params: {
  record: LegalComplianceRecord;
  newStatus: StatutoryFilingStatus;
  notes: string;
  actorName: string;
  actorRole: UserRole;
}): GovernanceActionResult<LegalComplianceRecord> {
  const cap = getGovernanceCapabilities(params.actorRole);
  if (!cap.canSignOffLegalCompliance) {
    return {
      ok: false,
      error: 'Only Chairman and Senior Management may update statutory compliance status.',
    };
  }
  if (params.notes.trim().length < 8) {
    return {
      ok: false,
      error: 'Provide a concise legal review note (at least 8 characters) for audit history.',
    };
  }

  return {
    ok: true,
    data: {
      ...params.record,
      status: params.newStatus,
      statutoryCertificateClaimed: params.newStatus === 'VERIFIED',
      notes: params.notes.trim(),
      lastReviewedBy: params.actorName,
      lastReviewedRole: params.actorRole,
      lastReviewedAt: new Date().toISOString().slice(0, 10),
    },
  };
}

export function createPrivacyDataRequest(params: {
  subjectName: string;
  subjectContact: string;
  subjectRole: UserRole;
  requestType: PrivacyRequestType;
  reason: string;
  existingCount: number;
}): GovernanceActionResult<PrivacyDataRequest> {
  if (params.subjectName.trim().length < 2) {
    return { ok: false, error: 'Subject name is required.' };
  }
  if (params.subjectContact.trim().length < 5) {
    return { ok: false, error: 'Valid contact email or mobile is required.' };
  }
  if (params.reason.trim().length < 6) {
    return { ok: false, error: 'Provide a clear request description (at least 6 characters).' };
  }

  const request: PrivacyDataRequest = {
    id: `dpdp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    requestId: `DPDP-${String(1001 + params.existingCount).padStart(4, '0')}`,
    subjectName: params.subjectName.trim(),
    subjectContact: params.subjectContact.trim(),
    subjectRole: params.subjectRole,
    requestType: params.requestType,
    status: 'SUBMITTED',
    reason: params.reason.trim(),
    statutoryRetentionProtected: params.requestType === 'ERASURE',
    createdAt: new Date().toISOString().slice(0, 10),
  };

  return { ok: true, data: request };
}

export function resolvePrivacyDataRequest(params: {
  request: PrivacyDataRequest;
  outcome: 'COMPLETED' | 'RETAINED_BY_LAW';
  resolutionNote: string;
  actorName: string;
  actorRole: UserRole;
}): GovernanceActionResult<PrivacyDataRequest> {
  const auth = canActorResolvePrivacyRequest(
    params.actorRole,
    params.actorName,
    params.request.subjectName
  );
  if (!auth.allowed) {
    return { ok: false, error: auth.reason };
  }
  if (params.request.status === 'COMPLETED' || params.request.status === 'RETAINED_BY_LAW') {
    return { ok: false, error: `Request ${params.request.requestId} is already closed.` };
  }

  // Enforce statutory retention rule for erasure requests touching financial/RERA audit ledgers
  const finalStatus =
    params.request.requestType === 'ERASURE' && params.request.statutoryRetentionProtected
      ? 'RETAINED_BY_LAW'
      : params.outcome;

  return {
    ok: true,
    data: {
      ...params.request,
      status: finalStatus,
      resolutionNote:
        params.resolutionNote.trim() ||
        (finalStatus === 'RETAINED_BY_LAW'
          ? 'Marketing contact suppressed; statutory booking, payment, and tax ledgers retained as required by Indian law.'
          : 'Data-subject request fulfilled and archived.'),
      resolvedBy: `${params.actorName} (${params.actorRole})`,
      resolvedAt: new Date().toISOString().slice(0, 10),
    },
  };
}

export const APPROVED_NOTIFICATION_TEMPLATES: NotificationTemplateSpec[] = [
  {
    templateId: 'TPL-BKG-01',
    channel: 'EMAIL',
    category: 'BOOKING',
    title: 'Plot Reservation & Booking Confirmation',
    requiresExplicitConsent: true,
    bodyPreview: 'Plot {{plotNumber}} at {{ventureName}} booked under Ref {{bookingId}}.',
  },
  {
    templateId: 'TPL-PAY-01',
    channel: 'EMAIL',
    category: 'PAYMENT',
    title: 'Verified Payment Receipt Notice',
    requiresExplicitConsent: true,
    bodyPreview: 'Verified receipt {{receiptNo}} issued for ₹{{amount}} against {{bookingId}}.',
  },
  {
    templateId: 'TPL-COM-01',
    channel: 'IN_APP',
    category: 'COMMISSION',
    title: 'Differential Commission Ledger Credit',
    requiresExplicitConsent: false,
    bodyPreview: '{{rank}} differential ({{percent}}%) credited to ledger for {{bookingId}}.',
  },
  {
    templateId: 'TPL-PAYOUT-01',
    channel: 'SMS',
    category: 'PAYOUT',
    title: 'Payout Settlement UTR Confirmation',
    requiresExplicitConsent: true,
    bodyPreview: 'Payout {{payoutId}} settled via UTR {{utrRef}} to masked bank {{bankMasked}}.',
  },
  {
    templateId: 'TPL-KYC-01',
    channel: 'WHATSAPP',
    category: 'KYC',
    title: 'Member KYC Status Update',
    requiresExplicitConsent: true,
    bodyPreview: 'Member {{memberId}} KYC verification status is now {{kycStatus}}.',
  },
  {
    templateId: 'TPL-PRM-01',
    channel: 'IN_APP',
    category: 'PROMOTION',
    title: 'Cadre Promotion Approval Notice',
    requiresExplicitConsent: false,
    bodyPreview: 'Congratulations {{memberName}} — approved upgrade {{fromRank}} → {{toRank}}.',
  },
];

export function getOmnichannelProviderStatuses(): OmnichannelProviderStatus[] {
  return [
    {
      channel: 'EMAIL',
      status: 'PROVIDER_NOT_CONFIGURED',
      requiredEnvVars: ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'],
      detail: 'Transactional email gateway awaits server-side SMTP/SES credentials; never simulates delivery.',
    },
    {
      channel: 'SMS',
      status: 'PROVIDER_NOT_CONFIGURED',
      requiredEnvVars: ['SMS_PROVIDER_API_KEY', 'SMS_DLT_TEMPLATE_ID'],
      detail: 'DLT-registered Indian SMS gateway awaits production backend credentials.',
    },
    {
      channel: 'WHATSAPP',
      status: 'PROVIDER_NOT_CONFIGURED',
      requiredEnvVars: ['WHATSAPP_CLOUD_API_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
      detail: 'WhatsApp Business Cloud API requires explicit opt-in consent and server credentials.',
    },
    {
      channel: 'PUSH',
      status: 'PROVIDER_NOT_CONFIGURED',
      requiredEnvVars: ['FIREBASE_CLOUD_MESSAGING_VAPID_KEY'],
      detail: 'Web Push / FCM delivery awaits VAPID key and service worker registration.',
    },
  ];
}
