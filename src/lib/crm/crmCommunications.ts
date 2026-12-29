import {
  CommunicationDispatchResult,
  CommunicationTemplate,
  CRMConsent,
  FollowUpCategory,
  FollowUpRecord,
} from '../../types/crm';

export const FOLLOW_UP_CATEGORY_LABELS: Record<FollowUpCategory, string> = {
  PHONE_CALL: 'Phone Call',
  WHATSAPP: 'WhatsApp',
  SMS: 'SMS',
  EMAIL: 'Email',
  PERSONAL_MEETING: 'Personal Meeting',
  VIDEO_MEETING: 'Video Meeting',
  SITE_VISIT_FOLLOW_UP: 'Site Visit Follow-up',
  PAYMENT_FOLLOW_UP: 'Payment-Related Follow-up',
  OTHER: 'Other Activity',
};

export const CRM_COMMUNICATION_TEMPLATES: CommunicationTemplate[] = [
  {
    id: 'tpl-new-enq',
    type: 'NEW_ENQUIRY_ACK',
    name: 'New Enquiry Acknowledgement',
    channel: 'WHATSAPP',
    body: 'Namaste {{customerName}}, thank you for contacting AJA Real Estate regarding {{ventureName}}. Your reference ID is {{leadId}}. Our authorized advisor {{agentName}} will connect with you shortly.',
    approvedWording: true,
    placeholders: ['customerName', 'ventureName', 'leadId', 'agentName'],
  },
  {
    id: 'tpl-prop-details',
    type: 'PROPERTY_DETAILS_SHARE',
    name: 'Property Details Sharing',
    channel: 'EMAIL',
    subject: 'AJA Real Estate — Requested Layout Details for {{ventureName}}',
    body: 'Dear {{customerName}}, as requested, please find the public layout summary for {{ventureName}} (Plot Ref: {{plotNumber}}). Reach out to {{agentName}} to arrange an authorized site inspection.',
    approvedWording: true,
    placeholders: ['customerName', 'ventureName', 'plotNumber', 'agentName'],
  },
  {
    id: 'tpl-visit-confirm',
    type: 'SITE_VISIT_CONFIRMATION',
    name: 'Site Visit Confirmation',
    channel: 'SMS',
    body: 'AJA Real Estate: Your site visit for {{ventureName}} is confirmed on {{visitDate}} at {{visitTime}}. Meeting point: {{meetingPoint}}. Advisor: {{agentName}}.',
    approvedWording: true,
    placeholders: ['ventureName', 'visitDate', 'visitTime', 'meetingPoint', 'agentName'],
  },
  {
    id: 'tpl-visit-reminder',
    type: 'SITE_VISIT_REMINDER',
    name: 'Site Visit Reminder',
    channel: 'WHATSAPP',
    body: 'Reminder from AJA Real Estate: We look forward to welcoming you at {{ventureName}} on {{visitDate}} at {{visitTime}} ({{meetingPoint}}). Please reply if you wish to reschedule.',
    approvedWording: true,
    placeholders: ['ventureName', 'visitDate', 'visitTime', 'meetingPoint'],
  },
  {
    id: 'tpl-post-visit',
    type: 'POST_VISIT_FEEDBACK',
    name: 'Post-Visit Feedback',
    channel: 'EMAIL',
    subject: 'Thank you for visiting {{ventureName}} — AJA Real Estate',
    body: 'Dear {{customerName}}, thank you for visiting {{ventureName}} with {{agentName}}. We welcome your feedback and are happy to share RERA verification copies or arrange a second visit.',
    approvedWording: true,
    placeholders: ['customerName', 'ventureName', 'agentName'],
  },
  {
    id: 'tpl-followup-rem',
    type: 'FOLLOW_UP_REMINDER',
    name: 'Follow-up Reminder',
    channel: 'SMS',
    body: 'AJA Real Estate: Friendly reminder regarding your upcoming discussion for {{ventureName}} (Ref {{leadId}}) with {{agentName}}.',
    approvedWording: true,
    placeholders: ['ventureName', 'leadId', 'agentName'],
  },
  {
    id: 'tpl-booking-info',
    type: 'BOOKING_PROCESS_INFO',
    name: 'Booking Process Information',
    channel: 'EMAIL',
    subject: 'Plot Booking Documentation Checklist — AJA Real Estate',
    body: 'Dear {{customerName}}, to proceed with plot booking at {{ventureName}} (Plot {{plotNumber}}), please note all payments are accepted strictly against official AJA Real Estate receipts and verified booking allotments.',
    approvedWording: true,
    placeholders: ['customerName', 'ventureName', 'plotNumber'],
  },
];

export function renderCommunicationTemplate(
  template: CommunicationTemplate,
  variables: Record<string, string>
): { subject?: string; body: string } {
  const replaceVars = (text: string) =>
    text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
      const val = variables[key];
      return val && val.trim() ? val.trim() : `[${key}]`;
    });

  return {
    subject: template.subject ? replaceVars(template.subject) : undefined,
    body: replaceVars(template.body),
  };
}

export function classifyFollowUpsBySchedule(
  followUps: FollowUpRecord[],
  referenceDateIso?: string
): {
  overdue: FollowUpRecord[];
  today: FollowUpRecord[];
  upcoming: FollowUpRecord[];
  history: FollowUpRecord[];
} {
  const today = referenceDateIso ?? new Date().toISOString().slice(0, 10);
  const overdue: FollowUpRecord[] = [];
  const todayList: FollowUpRecord[] = [];
  const upcoming: FollowUpRecord[] = [];
  const history: FollowUpRecord[] = [];

  for (const fu of followUps) {
    if (fu.status === 'COMPLETED' || fu.status === 'CANCELLED') {
      history.push(fu);
    } else if (fu.scheduledDate < today) {
      overdue.push(fu);
    } else if (fu.scheduledDate === today) {
      todayList.push(fu);
    } else {
      upcoming.push(fu);
    }
  }

  return { overdue, today: todayList, upcoming, history };
}

// ============================================================================
// External Provider Adapter Interfaces (WhatsApp, SMS, Email)
// Never simulates delivery — reports PROVIDER_NOT_CONFIGURED until live provider confirms.
// ============================================================================

export interface ICommunicationProviderAdapter {
  channel: 'WHATSAPP' | 'SMS' | 'EMAIL';
  providerName: string;
  isConfigured: () => boolean;
  send: (params: {
    recipient: string;
    subject?: string;
    body: string;
    consent: CRMConsent;
  }) => CommunicationDispatchResult;
}

function checkConsentForChannel(channel: 'WHATSAPP' | 'SMS' | 'EMAIL', consent: CRMConsent): boolean {
  if (channel === 'WHATSAPP') return consent.whatsappAllowed;
  if (channel === 'SMS') return consent.smsAllowed;
  return consent.emailAllowed;
}

function createUnconfiguredAdapter(
  channel: 'WHATSAPP' | 'SMS' | 'EMAIL',
  providerName: string,
  envHint: string
): ICommunicationProviderAdapter {
  return {
    channel,
    providerName,
    isConfigured: () => false,
    send: ({ consent }) => {
      const timestamp = new Date().toISOString();
      if (!checkConsentForChannel(channel, consent)) {
        return {
          channel,
          providerName,
          configured: false,
          status: 'PROVIDER_FAILED',
          message: `Blocked: customer has not granted ${channel} communication consent.`,
          timestamp,
        };
      }
      return {
        channel,
        providerName,
        configured: false,
        status: 'PROVIDER_NOT_CONFIGURED',
        message: `${providerName} is not configured (${envHint}). Message was NOT sent or simulated.`,
        timestamp,
      };
    },
  };
}

export const WHATSAPP_PROVIDER_ADAPTER = createUnconfiguredAdapter(
  'WHATSAPP',
  'WhatsApp Business API Adapter',
  'WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID required on trusted backend'
);

export const SMS_PROVIDER_ADAPTER = createUnconfiguredAdapter(
  'SMS',
  'DLT SMS Gateway Adapter',
  'SMS_PROVIDER_API_KEY / SMS_SENDER_ID required on trusted backend'
);

export const EMAIL_PROVIDER_ADAPTER = createUnconfiguredAdapter(
  'EMAIL',
  'Transactional Email Provider Adapter',
  'EMAIL_PROVIDER_API_KEY / EMAIL_FROM_ADDRESS required on trusted backend'
);

export function getCommunicationAdapter(channel: 'WHATSAPP' | 'SMS' | 'EMAIL'): ICommunicationProviderAdapter {
  if (channel === 'WHATSAPP') return WHATSAPP_PROVIDER_ADAPTER;
  if (channel === 'SMS') return SMS_PROVIDER_ADAPTER;
  return EMAIL_PROVIDER_ADAPTER;
}
