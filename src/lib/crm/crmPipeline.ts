import { UserRole } from '../../types/aja';
import {
  CrmLeadSource,
  CrmPipelineStage,
  CrmSlaConfig,
  Customer,
  CustomerSegmentDefinition,
  EnrichedCrmLead,
  FollowUpRecord,
  LeadAgeingMetrics,
  LeadPriorityAssessment,
  LeadPriorityLevel,
  PriorityReasonFactor,
  SiteVisitRecord,
} from '../../types/crm';
import { getCrmCapabilities } from './crmPermissions';

export interface PipelineStageMeta {
  id: CrmPipelineStage;
  label: string;
  description: string;
  order: number;
  terminal: boolean;
  tone: 'neutral' | 'info' | 'accent' | 'warning' | 'success' | 'error';
}

export const CRM_PIPELINE_STAGES: PipelineStageMeta[] = [
  { id: 'NEW', label: 'New', description: 'Enquiry received', order: 1, terminal: false, tone: 'info' },
  { id: 'CONTACT_PENDING', label: 'Contact Pending', description: 'Contact not yet completed', order: 2, terminal: false, tone: 'warning' },
  { id: 'CONTACTED', label: 'Contacted', description: 'Initial communication completed', order: 3, terminal: false, tone: 'info' },
  { id: 'QUALIFIED', label: 'Qualified', description: 'Genuine property interest established', order: 4, terminal: false, tone: 'accent' },
  { id: 'REQUIREMENT_COLLECTED', label: 'Requirement Collected', description: 'Requirements documented', order: 5, terminal: false, tone: 'accent' },
  { id: 'SITE_VISIT_SCHEDULED', label: 'Site Visit Scheduled', description: 'Visit booked', order: 6, terminal: false, tone: 'accent' },
  { id: 'SITE_VISIT_COMPLETED', label: 'Site Visit Completed', description: 'Visit outcome recorded', order: 7, terminal: false, tone: 'accent' },
  { id: 'NEGOTIATION', label: 'Negotiation', description: 'Commercial discussion', order: 8, terminal: false, tone: 'warning' },
  { id: 'BOOKING_IN_PROGRESS', label: 'Booking In Progress', description: 'Booking process initiated', order: 9, terminal: false, tone: 'warning' },
  { id: 'CONVERTED', label: 'Converted', description: 'Verified conversion', order: 10, terminal: true, tone: 'success' },
  { id: 'ON_HOLD', label: 'On Hold', description: 'Temporarily paused', order: 11, terminal: false, tone: 'neutral' },
  { id: 'LOST', label: 'Lost', description: 'Customer did not proceed', order: 12, terminal: true, tone: 'error' },
];

export const CRM_LEAD_SOURCE_LABELS: Record<CrmLeadSource, string> = {
  COMPANY_WEBSITE: 'Company Website',
  VENTURE_ENQUIRY: 'Venture Enquiry',
  PROPERTY_ENQUIRY: 'Property Enquiry',
  RECOMMENDATION_ENQUIRY: 'Recommendation Enquiry',
  EMI_PLANNER_ENQUIRY: 'EMI Planner Enquiry',
  AGENT_REFERRAL: 'Agent Referral',
  CUSTOMER_REFERRAL: 'Customer Referral',
  WALK_IN: 'Walk-in Enquiry',
  TELEPHONE: 'Telephone Enquiry',
  CAMPAIGN: 'Campaign Enquiry',
  SOCIAL_MEDIA: 'Social Media Enquiry',
  OTHER: 'Other Configured Source',
};

export const ALLOWED_STAGE_TRANSITIONS: Record<CrmPipelineStage, CrmPipelineStage[]> = {
  NEW: ['CONTACT_PENDING', 'CONTACTED', 'ON_HOLD', 'LOST'],
  CONTACT_PENDING: ['CONTACTED', 'ON_HOLD', 'LOST'],
  CONTACTED: ['QUALIFIED', 'REQUIREMENT_COLLECTED', 'SITE_VISIT_SCHEDULED', 'ON_HOLD', 'LOST'],
  QUALIFIED: ['REQUIREMENT_COLLECTED', 'SITE_VISIT_SCHEDULED', 'NEGOTIATION', 'ON_HOLD', 'LOST'],
  REQUIREMENT_COLLECTED: ['SITE_VISIT_SCHEDULED', 'NEGOTIATION', 'ON_HOLD', 'LOST'],
  SITE_VISIT_SCHEDULED: ['SITE_VISIT_COMPLETED', 'ON_HOLD', 'LOST'],
  SITE_VISIT_COMPLETED: ['NEGOTIATION', 'SITE_VISIT_SCHEDULED', 'BOOKING_IN_PROGRESS', 'ON_HOLD', 'LOST'],
  NEGOTIATION: ['BOOKING_IN_PROGRESS', 'SITE_VISIT_SCHEDULED', 'ON_HOLD', 'LOST'],
  BOOKING_IN_PROGRESS: ['CONVERTED', 'NEGOTIATION', 'ON_HOLD', 'LOST'],
  CONVERTED: [], // Terminal: verified conversion cannot be dragged backward via CRM
  ON_HOLD: ['CONTACT_PENDING', 'CONTACTED', 'QUALIFIED', 'REQUIREMENT_COLLECTED', 'SITE_VISIT_SCHEDULED', 'NEGOTIATION', 'LOST'],
  LOST: ['CONTACTED', 'QUALIFIED'], // Re-open allowed only for management roles via explicit reason
};

export const DEFAULT_CRM_SLA_CONFIG: CrmSlaConfig = {
  firstContactHours: 24,
  unassignedHours: 12,
  stageStaleDays: 7,
  overdueFollowUpGraceHours: 2,
  configuredByLabel: 'Configurable Workspace Default (Pending Management Sign-off)',
  isOfficialBusinessSla: false,
  updatedAt: '2026-12-28',
};

export interface StageTransitionValidationResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Single authoritative transition validator invoked by BOTH normal stage controls
 * AND drag-and-drop cards. Drag-and-drop can NEVER bypass permissions or transition rules.
 */
export function validateStageTransition(params: {
  currentStage: CrmPipelineStage;
  targetStage: CrmPipelineStage;
  actorRole: UserRole;
  lostReason?: string;
  hasVerifiedBookingRef?: boolean;
  reopenReason?: string;
}): StageTransitionValidationResult {
  const { currentStage, targetStage, actorRole, lostReason, hasVerifiedBookingRef, reopenReason } = params;

  const caps = getCrmCapabilities(actorRole);
  if (!caps.ownAssignedLeads) {
    return {
      allowed: false,
      reason: `${actorRole} role is not permitted to transition sales pipeline stages.`,
    };
  }

  if (currentStage === targetStage) {
    return { allowed: false, reason: 'Lead is already in this pipeline stage.' };
  }

  const allowedNext = ALLOWED_STAGE_TRANSITIONS[currentStage] ?? [];
  if (!allowedNext.includes(targetStage)) {
    return {
      allowed: false,
      reason: `Transition from "${currentStage.replace(/_/g, ' ')}" to "${targetStage.replace(/_/g, ' ')}" violates pipeline stage rules.`,
    };
  }

  if (currentStage === 'LOST') {
    if (actorRole === 'AGENT') {
      return {
        allowed: false,
        reason: 'Only Managers, Senior Management, or Chairman may reopen a Lost lead.',
      };
    }
    if (!reopenReason || reopenReason.trim().length < 5) {
      return {
        allowed: false,
        reason: 'Reopening a Lost lead requires a documented reason (at least 5 characters).',
      };
    }
  }

  if (targetStage === 'LOST' && (!lostReason || lostReason.trim().length < 4)) {
    return {
      allowed: false,
      reason: 'Moving a lead to Lost requires recording a specific lost reason.',
    };
  }

  if (targetStage === 'CONVERTED' && !hasVerifiedBookingRef) {
    return {
      allowed: false,
      reason: 'Converted stage requires linking a verified booking reference.',
    };
  }

  return { allowed: true };
}

/**
 * Deterministic, transparent priority scoring using strictly business/engagement criteria.
 * Never uses protected or sensitive personal characteristics.
 */
export function calculateLeadPriority(params: {
  lead: EnrichedCrmLead;
  followUps: FollowUpRecord[];
  siteVisits: SiteVisitRecord[];
  referenceNow?: Date;
}): LeadPriorityAssessment {
  const { lead, followUps, siteVisits } = params;
  const now = params.referenceNow ?? new Date();
  const reasons: PriorityReasonFactor[] = [];
  let score = 0;

  // 1. Stated purchase timeline (0–30 pts)
  const tf = lead.meta.purchaseTimeframe;
  if (tf === 'IMMEDIATE_0_30_DAYS') {
    score += 30;
    reasons.push({ rule: 'Purchase Timeline', points: 30, explanation: 'Customer stated immediate purchase window (0–30 days).' });
  } else if (tf === 'SHORT_1_3_MONTHS') {
    score += 22;
    reasons.push({ rule: 'Purchase Timeline', points: 22, explanation: 'Customer stated 1–3 month purchase timeframe.' });
  } else if (tf === 'MEDIUM_3_6_MONTHS') {
    score += 12;
    reasons.push({ rule: 'Purchase Timeline', points: 12, explanation: 'Customer stated 3–6 month purchase timeframe.' });
  } else {
    score += 5;
    reasons.push({ rule: 'Purchase Timeline', points: 5, explanation: 'Exploratory or long-horizon purchase timeline.' });
  }

  // 2. Budget & property match (0–25 pts)
  if (lead.budget > 0 && lead.plotNumber) {
    score += 25;
    reasons.push({ rule: 'Budget & Plot Match', points: 25, explanation: `Stated budget (₹${lead.budget.toLocaleString('en-IN')}) with specific plot reference (${lead.plotNumber}).` });
  } else if (lead.budget > 0) {
    score += 16;
    reasons.push({ rule: 'Budget & Plot Match', points: 16, explanation: `Budget documented (₹${lead.budget.toLocaleString('en-IN')}) for venture interest.` });
  } else {
    reasons.push({ rule: 'Budget & Plot Match', points: 0, explanation: 'Budget not yet documented.' });
  }

  // 3. Verified site visit activity (0–20 pts)
  const leadVisits = siteVisits.filter((v) => v.leadId === lead.leadId || v.customerId === lead.meta.customerId);
  const completedVisits = leadVisits.filter((v) => v.status === 'COMPLETED');
  const confirmedVisits = leadVisits.filter((v) => v.status === 'CONFIRMED');
  if (completedVisits.length > 0) {
    score += 20;
    reasons.push({ rule: 'Verified Site Visit', points: 20, explanation: `${completedVisits.length} completed site visit(s) logged.` });
  } else if (confirmedVisits.length > 0) {
    score += 14;
    reasons.push({ rule: 'Verified Site Visit', points: 14, explanation: `${confirmedVisits.length} confirmed upcoming site visit(s).` });
  }

  // 4. Documented engagement / pipeline depth (0–15 pts)
  const stageMeta = CRM_PIPELINE_STAGES.find((s) => s.id === lead.meta.crmStage);
  if (stageMeta && stageMeta.order >= 7 && !stageMeta.terminal) {
    score += 15;
    reasons.push({ rule: 'Documented Engagement', points: 15, explanation: `Active late-stage discussion (${stageMeta.label}).` });
  } else if (stageMeta && stageMeta.order >= 4 && !stageMeta.terminal) {
    score += 10;
    reasons.push({ rule: 'Documented Engagement', points: 10, explanation: `Qualified / active requirement stage (${stageMeta.label}).` });
  } else {
    score += 4;
    reasons.push({ rule: 'Documented Engagement', points: 4, explanation: `Early enquiry stage (${stageMeta?.label ?? lead.meta.crmStage}).` });
  }

  // 5. Follow-up urgency (0–10 pts)
  const leadFollowUps = followUps.filter((f) => f.leadId === lead.leadId && f.status === 'SCHEDULED');
  const todayIso = now.toISOString().slice(0, 10);
  const overdueCount = leadFollowUps.filter((f) => f.scheduledDate < todayIso).length;
  const dueTodayCount = leadFollowUps.filter((f) => f.scheduledDate === todayIso).length;
  if (overdueCount > 0) {
    score += 10;
    reasons.push({ rule: 'Follow-up Urgency', points: 10, explanation: `${overdueCount} overdue scheduled follow-up(s) requiring attention.` });
  } else if (dueTodayCount > 0) {
    score += 6;
    reasons.push({ rule: 'Follow-up Urgency', points: 6, explanation: `${dueTodayCount} follow-up(s) due today.` });
  }

  const bounded = Math.min(100, Math.max(0, score));
  let level: LeadPriorityLevel = 'LOW';
  if (bounded >= 75) level = 'CRITICAL';
  else if (bounded >= 55) level = 'HIGH';
  else if (bounded >= 35) level = 'MEDIUM';

  if (lead.meta.priorityOverride) {
    level = lead.meta.priorityOverride;
    reasons.push({
      rule: 'Authorized Override',
      points: 0,
      explanation: `Manually set to ${lead.meta.priorityOverride} by authorized CRM staff.`,
    });
  }

  return {
    score: bounded,
    level,
    reasons,
    protectedAttributesExcluded: true,
  };
}

export function calculateLeadAgeing(params: {
  lead: EnrichedCrmLead;
  followUps: FollowUpRecord[];
  sla: CrmSlaConfig;
  referenceNow?: Date;
}): LeadAgeingMetrics {
  const { lead, followUps, sla } = params;
  const now = params.referenceNow ?? new Date();
  const createdMs = Date.parse(lead.createdAt) || now.getTime();
  const stageMs = Date.parse(lead.meta.stageEnteredAt) || createdMs;

  const hoursSinceEnquiry = Math.max(0, Math.round((now.getTime() - createdMs) / 3_600_000));
  const daysSinceEnquiry = Math.floor(hoursSinceEnquiry / 24);
  const daysInCurrentStage = Math.max(0, Math.floor((now.getTime() - stageMs) / 86_400_000));

  const hoursToFirstContact = lead.meta.firstContactedAt
    ? Math.max(0, Math.round((Date.parse(lead.meta.firstContactedAt) - createdMs) / 3_600_000))
    : null;

  const hoursUnassigned = !lead.assignedAgentId ? hoursSinceEnquiry : 0;

  let overdueFollowUpHours = 0;
  for (const fu of followUps) {
    if (fu.leadId !== lead.leadId || fu.status !== 'SCHEDULED') continue;
    const dueMs = Date.parse(`${fu.scheduledDate}T${fu.scheduledTime || '10:00'}:00`);
    if (Number.isFinite(dueMs) && now.getTime() > dueMs) {
      const diffHours = Math.round((now.getTime() - dueMs) / 3_600_000);
      if (diffHours > overdueFollowUpHours) overdueFollowUpHours = diffHours;
    }
  }

  const isTerminal = lead.meta.crmStage === 'CONVERTED' || lead.meta.crmStage === 'LOST';

  return {
    hoursSinceEnquiry,
    daysSinceEnquiry,
    hoursToFirstContact,
    daysInCurrentStage,
    hoursUnassigned,
    overdueFollowUpHours,
    isFirstContactBreach: !isTerminal && hoursToFirstContact === null && hoursSinceEnquiry > sla.firstContactHours,
    isUnassignedBreach: !isTerminal && !lead.assignedAgentId && hoursUnassigned > sla.unassignedHours,
    isStageStale: !isTerminal && daysInCurrentStage > sla.stageStaleDays,
    isFollowUpOverdue: !isTerminal && overdueFollowUpHours > sla.overdueFollowUpGraceHours,
  };
}

// ============================================================================
// Configurable Customer Segmentation (7 Dimensions)
// ============================================================================

export const CUSTOMER_SEGMENTS: CustomerSegmentDefinition[] = [
  { id: 'seg-budget-high', name: 'Premium Budget (₹45L+)', dimension: 'BUDGET', description: 'Budget max >= ₹45,00,000' },
  { id: 'seg-budget-mid', name: 'Mid-Range Budget (₹20L–₹45L)', dimension: 'BUDGET', description: 'Budget between ₹20L and ₹45L' },
  { id: 'seg-location-capital', name: 'Amaravati / Guntur Belt', dimension: 'LOCATION', description: 'Preferred location or city in Amaravati / Guntur / Vijayawada' },
  { id: 'seg-category-villa', name: 'Residential Villa Plots', dimension: 'PROPERTY_CATEGORY', description: 'Interested in Residential / Villa Plots' },
  { id: 'seg-timeline-urgent', name: 'Immediate Buyers (0–90 Days)', dimension: 'PURCHASE_TIMELINE', description: 'Purchase timeframe within 3 months' },
  { id: 'seg-status-qualified', name: 'Qualified & High-Priority', dimension: 'LEAD_STATUS', description: 'Classification QUALIFIED, HIGH_PRIORITY, or CONVERTED' },
  { id: 'seg-engaged-visits', name: 'Site-Visited Prospects', dimension: 'SITE_VISIT_HISTORY', description: 'At least one scheduled or completed site visit' },
  { id: 'seg-engaged-multi', name: 'Active Multi-Touch Customers', dimension: 'ENGAGEMENT', description: 'Linked leads or bookings with documented activity' },
];

export function evaluateCustomerSegments(
  customer: Customer,
  siteVisits: SiteVisitRecord[]
): string[] {
  const matched: string[] = [];
  const budget = Math.max(customer.requirements.budgetMax, customer.requirements.budgetMin);
  if (budget >= 4_500_000) matched.push('seg-budget-high');
  else if (budget >= 2_000_000) matched.push('seg-budget-mid');

  const locBlob = `${customer.city} ${customer.district} ${customer.requirements.preferredLocation}`.toLowerCase();
  if (/amaravati|guntur|vijayawada|thullur|ntr/.test(locBlob)) {
    matched.push('seg-location-capital');
  }

  if (/villa|residential|plot/i.test(customer.requirements.propertyCategory)) {
    matched.push('seg-category-villa');
  }

  if (
    customer.requirements.purchaseTimeframe === 'IMMEDIATE_0_30_DAYS' ||
    customer.requirements.purchaseTimeframe === 'SHORT_1_3_MONTHS'
  ) {
    matched.push('seg-timeline-urgent');
  }

  if (['QUALIFIED', 'HIGH_PRIORITY', 'CONVERTED', 'REPEAT'].includes(customer.classification)) {
    matched.push('seg-status-qualified');
  }

  const visitsCount = siteVisits.filter((v) => v.customerId === customer.customerId).length;
  if (visitsCount > 0) {
    matched.push('seg-engaged-visits');
  }

  if (customer.linkedLeadIds.length + customer.linkedBookingIds.length >= 1) {
    matched.push('seg-engaged-multi');
  }

  return matched;
}
