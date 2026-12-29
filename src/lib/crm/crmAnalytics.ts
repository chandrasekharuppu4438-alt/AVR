import { Booking, Member, Venture } from '../../types/aja';
import {
  CrmLeadSource,
  CrmPipelineStage,
  CrmSlaConfig,
  Customer,
  CustomerClassification,
  EnrichedCrmLead,
  FollowUpRecord,
  SiteVisitRecord,
} from '../../types/crm';
import { CRM_LEAD_SOURCE_LABELS, CRM_PIPELINE_STAGES, calculateLeadAgeing } from './crmPipeline';

export interface CrmAnalyticsFilters {
  dateFrom?: string;
  dateTo?: string;
  managerId?: string;
  agentId?: string;
  ventureId?: string;
  source?: CrmLeadSource | 'ALL';
}

export interface CrmAnalyticsSnapshot {
  isEmpty: boolean;
  customerAnalytics: {
    totalCustomers: number;
    newCustomers: number;
    activeCustomers: number;
    inactiveCustomers: number;
    repeatCustomers: number;
    categoryDistribution: { classification: CustomerClassification; count: number }[];
  };
  leadAnalytics: {
    totalLeads: number;
    newLeads: number;
    qualifiedLeads: number;
    unassignedLeads: number;
    assignedLeads: number;
    convertedLeads: number;
    lostLeads: number;
    onHoldLeads: number;
  };
  pipelineAnalytics: {
    leadsByStage: { stage: CrmPipelineStage; label: string; count: number; avgDaysInStage: number }[];
    overallConversionRatePercent: number;
    averageDaysToConversion: number | null;
    avgLeadAgeDays: number;
    lostReasons: { reason: string; count: number }[];
  };
  agentAnalytics: {
    memberId: string;
    name: string;
    rank: Member['rank'];
    leadsAssigned: number;
    leadsContacted: number;
    qualifiedLeads: number;
    followUpsCompleted: number;
    outstandingFollowUps: number;
    siteVisitsCompleted: number;
    verifiedConversions: number;
  }[];
  siteVisitAnalytics: {
    requested: number;
    confirmed: number;
    completed: number;
    cancelled: number;
    noShows: number;
    repeatVisits: number;
    visitToBookingConversionPercent: number | null;
    verifiedVisitBookings: number;
  };
  sourceAnalytics: {
    source: CrmLeadSource;
    label: string;
    count: number;
    converted: number;
  }[];
}

function inDateRange(isoDate: string, from?: string, to?: string): boolean {
  const day = isoDate.slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

export function computeCrmAnalytics(params: {
  customers: Customer[];
  leads: EnrichedCrmLead[];
  followUps: FollowUpRecord[];
  siteVisits: SiteVisitRecord[];
  members: Member[];
  bookings: Booking[];
  sla: CrmSlaConfig;
  filters?: CrmAnalyticsFilters;
  referenceNow?: Date;
}): CrmAnalyticsSnapshot {
  const { customers, leads, followUps, siteVisits, members, bookings, sla } = params;
  const f = params.filters ?? {};
  const now = params.referenceNow ?? new Date();

  const managerTeamIds = f.managerId && f.managerId !== 'ALL'
    ? new Set(
        members
          .filter((m) => m.memberId === f.managerId || m.parentMemberId === f.managerId || m.sponsorId === f.managerId)
          .map((m) => m.memberId)
      )
    : null;

  const filteredLeads = leads.filter((l) => {
    if (!inDateRange(l.createdAt, f.dateFrom, f.dateTo)) return false;
    if (f.ventureId && f.ventureId !== 'ALL' && l.ventureId !== f.ventureId) return false;
    if (f.source && f.source !== 'ALL' && l.meta.crmSource !== f.source) return false;
    if (f.agentId && f.agentId !== 'ALL' && l.assignedAgentId !== f.agentId) return false;
    if (managerTeamIds && l.assignedAgentId && !managerTeamIds.has(l.assignedAgentId)) return false;
    return true;
  });

  const filteredCustomers = customers.filter((c) => {
    if (c.archived) return false;
    if (!inDateRange(c.createdAt, f.dateFrom, f.dateTo)) return false;
    if (f.ventureId && f.ventureId !== 'ALL' && c.requirements.interestedVentureId && c.requirements.interestedVentureId !== f.ventureId) {
      return false;
    }
    if (f.agentId && f.agentId !== 'ALL' && c.assignedAgentId !== f.agentId) return false;
    if (managerTeamIds && c.assignedAgentId && !managerTeamIds.has(c.assignedAgentId)) return false;
    return true;
  });

  const filteredFollowUps = followUps.filter((fu) => {
    if (!inDateRange(fu.scheduledDate, f.dateFrom, f.dateTo)) return false;
    if (f.agentId && f.agentId !== 'ALL' && fu.ownerAgentId !== f.agentId) return false;
    if (managerTeamIds && !managerTeamIds.has(fu.ownerAgentId)) return false;
    return true;
  });

  const filteredVisits = siteVisits.filter((v) => {
    if (!inDateRange(v.visitDate, f.dateFrom, f.dateTo)) return false;
    if (f.ventureId && f.ventureId !== 'ALL' && v.ventureId !== f.ventureId) return false;
    if (f.agentId && f.agentId !== 'ALL' && v.assignedAgentId !== f.agentId) return false;
    if (managerTeamIds && !managerTeamIds.has(v.assignedAgentId)) return false;
    return true;
  });

  // A. Customer Analytics
  const classifications: CustomerClassification[] = [
    'NEW',
    'ACTIVE',
    'QUALIFIED',
    'HIGH_PRIORITY',
    'REPEAT',
    'CONVERTED',
    'INACTIVE',
  ];
  const categoryDistribution = classifications.map((classification) => ({
    classification,
    count: filteredCustomers.filter((c) => c.classification === classification).length,
  }));

  const customerAnalytics = {
    totalCustomers: filteredCustomers.length,
    newCustomers: filteredCustomers.filter((c) => c.classification === 'NEW').length,
    activeCustomers: filteredCustomers.filter((c) =>
      ['ACTIVE', 'QUALIFIED', 'HIGH_PRIORITY', 'REPEAT', 'CONVERTED'].includes(c.classification)
    ).length,
    inactiveCustomers: filteredCustomers.filter((c) => c.classification === 'INACTIVE').length,
    repeatCustomers: filteredCustomers.filter((c) => c.classification === 'REPEAT' || c.linkedBookingIds.length > 1).length,
    categoryDistribution,
  };

  // B. Lead Analytics
  const qualifiedStages: CrmPipelineStage[] = [
    'QUALIFIED',
    'REQUIREMENT_COLLECTED',
    'SITE_VISIT_SCHEDULED',
    'SITE_VISIT_COMPLETED',
    'NEGOTIATION',
    'BOOKING_IN_PROGRESS',
    'CONVERTED',
  ];
  const leadAnalytics = {
    totalLeads: filteredLeads.length,
    newLeads: filteredLeads.filter((l) => l.meta.crmStage === 'NEW' || l.meta.crmStage === 'CONTACT_PENDING').length,
    qualifiedLeads: filteredLeads.filter((l) => qualifiedStages.includes(l.meta.crmStage)).length,
    unassignedLeads: filteredLeads.filter((l) => !l.assignedAgentId).length,
    assignedLeads: filteredLeads.filter((l) => Boolean(l.assignedAgentId)).length,
    convertedLeads: filteredLeads.filter((l) => l.meta.crmStage === 'CONVERTED').length,
    lostLeads: filteredLeads.filter((l) => l.meta.crmStage === 'LOST').length,
    onHoldLeads: filteredLeads.filter((l) => l.meta.crmStage === 'ON_HOLD').length,
  };

  // C. Sales Pipeline Analytics
  const leadsByStage = CRM_PIPELINE_STAGES.map((stageMeta) => {
    const inStage = filteredLeads.filter((l) => l.meta.crmStage === stageMeta.id);
    const totalStageDays = inStage.reduce(
      (sum, l) => sum + calculateLeadAgeing({ lead: l, followUps: filteredFollowUps, sla, referenceNow: now }).daysInCurrentStage,
      0
    );
    return {
      stage: stageMeta.id,
      label: stageMeta.label,
      count: inStage.length,
      avgDaysInStage: inStage.length > 0 ? Math.round((totalStageDays / inStage.length) * 10) / 10 : 0,
    };
  });

  const conversionDays: number[] = [];
  for (const l of filteredLeads) {
    if (l.meta.crmStage !== 'CONVERTED') continue;
    const convEntry = [...l.meta.stageHistory].reverse().find((h) => h.toStage === 'CONVERTED');
    if (convEntry) {
      const startMs = Date.parse(l.createdAt);
      const endMs = Date.parse(convEntry.changedAt);
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
        conversionDays.push((endMs - startMs) / 86_400_000);
      }
    }
  }

  const totalAgeDays = filteredLeads.reduce(
    (s, l) => s + calculateLeadAgeing({ lead: l, followUps: filteredFollowUps, sla, referenceNow: now }).daysSinceEnquiry,
    0
  );

  const lostReasonMap = new Map<string, number>();
  filteredLeads
    .filter((l) => l.meta.crmStage === 'LOST')
    .forEach((l) => {
      const reason = l.meta.lostReason?.trim() || 'Unspecified';
      lostReasonMap.set(reason, (lostReasonMap.get(reason) ?? 0) + 1);
    });

  const pipelineAnalytics = {
    leadsByStage,
    overallConversionRatePercent:
      filteredLeads.length > 0 ? Math.round((leadAnalytics.convertedLeads / filteredLeads.length) * 1000) / 10 : 0,
    averageDaysToConversion:
      conversionDays.length > 0
        ? Math.round((conversionDays.reduce((a, b) => a + b, 0) / conversionDays.length) * 10) / 10
        : null,
    avgLeadAgeDays: filteredLeads.length > 0 ? Math.round((totalAgeDays / filteredLeads.length) * 10) / 10 : 0,
    lostReasons: [...lostReasonMap.entries()].map(([reason, count]) => ({ reason, count })),
  };

  // D. Agent Analytics (strictly from real records, zero fabricated metrics)
  const relevantMembers = members.filter((m) => {
    if (m.role === 'CUSTOMER' || m.rank === 'CC') return false;
    if (f.agentId && f.agentId !== 'ALL') return m.memberId === f.agentId;
    if (managerTeamIds) return managerTeamIds.has(m.memberId);
    return true;
  });

  const agentAnalytics = relevantMembers.map((m) => {
    const aLeads = filteredLeads.filter((l) => l.assignedAgentId === m.memberId);
    const aFollowUps = filteredFollowUps.filter((fu) => fu.ownerAgentId === m.memberId);
    const aVisits = filteredVisits.filter((v) => v.assignedAgentId === m.memberId);
    return {
      memberId: m.memberId,
      name: m.name,
      rank: m.rank,
      leadsAssigned: aLeads.length,
      leadsContacted: aLeads.filter((l) => l.meta.crmStage !== 'NEW' && l.meta.crmStage !== 'CONTACT_PENDING').length,
      qualifiedLeads: aLeads.filter((l) => qualifiedStages.includes(l.meta.crmStage)).length,
      followUpsCompleted: aFollowUps.filter((fu) => fu.status === 'COMPLETED').length,
      outstandingFollowUps: aFollowUps.filter((fu) => fu.status === 'SCHEDULED' || fu.status === 'RESCHEDULED').length,
      siteVisitsCompleted: aVisits.filter((v) => v.status === 'COMPLETED').length,
      verifiedConversions: aLeads.filter(
        (l) => l.meta.crmStage === 'CONVERTED' && Boolean(l.meta.convertedBookingId)
      ).length,
    };
  });

  // E. Site Visit Analytics
  const visitsByCustomer = new Map<string, number>();
  filteredVisits.forEach((v) => visitsByCustomer.set(v.customerId, (visitsByCustomer.get(v.customerId) ?? 0) + 1));
  const repeatVisits = [...visitsByCustomer.values()].filter((count) => count > 1).length;

  const confirmedBookingIds = new Set(bookings.filter((b) => b.status === 'CONFIRMED').map((b) => b.bookingId));
  const completedVisitCustomerIds = new Set(
    filteredVisits.filter((v) => v.status === 'COMPLETED').map((v) => v.customerId)
  );
  const verifiedVisitBookings = [...completedVisitCustomerIds].filter((cid) => {
    const cust = customers.find((c) => c.customerId === cid);
    return cust ? cust.linkedBookingIds.some((bid) => confirmedBookingIds.has(bid)) : false;
  }).length;

  const siteVisitAnalytics = {
    requested: filteredVisits.filter((v) => v.status === 'REQUESTED').length,
    confirmed: filteredVisits.filter((v) => v.status === 'CONFIRMED').length,
    completed: filteredVisits.filter((v) => v.status === 'COMPLETED').length,
    cancelled: filteredVisits.filter((v) => v.status === 'CANCELLED').length,
    noShows: filteredVisits.filter((v) => v.status === 'NO_SHOW').length,
    repeatVisits,
    verifiedVisitBookings,
    visitToBookingConversionPercent:
      completedVisitCustomerIds.size > 0
        ? Math.round((verifiedVisitBookings / completedVisitCustomerIds.size) * 1000) / 10
        : null,
  };

  // F. Source Analytics
  const sourceAnalytics = (Object.keys(CRM_LEAD_SOURCE_LABELS) as CrmLeadSource[]).map((source) => {
    const matching = filteredLeads.filter((l) => l.meta.crmSource === source);
    return {
      source,
      label: CRM_LEAD_SOURCE_LABELS[source],
      count: matching.length,
      converted: matching.filter((l) => l.meta.crmStage === 'CONVERTED').length,
    };
  });

  return {
    isEmpty:
      filteredCustomers.length === 0 &&
      filteredLeads.length === 0 &&
      filteredFollowUps.length === 0 &&
      filteredVisits.length === 0,
    customerAnalytics,
    leadAnalytics,
    pipelineAnalytics,
    agentAnalytics,
    siteVisitAnalytics,
    sourceAnalytics,
  };
}

// ============================================================================
// 8 Dedicated CRM Operational Reports (Strictly separate from Commission/Finance Reports)
// ============================================================================

export type CrmOperationalReportId =
  | 'LEAD_SOURCE'
  | 'LEAD_AGEING'
  | 'AGENT_WORKLOAD'
  | 'FOLLOW_UP_COMPLETION'
  | 'SITE_VISIT'
  | 'CONVERSION'
  | 'LOST_LEAD'
  | 'CUSTOMER_ACQUISITION';

export interface CrmOperationalReportTable {
  id: CrmOperationalReportId;
  title: string;
  description: string;
  headers: string[];
  rows: (string | number)[][];
}

export function buildCrmOperationalReport(params: {
  reportId: CrmOperationalReportId;
  analytics: CrmAnalyticsSnapshot;
  leads: EnrichedCrmLead[];
  customers: Customer[];
  followUps: FollowUpRecord[];
  siteVisits: SiteVisitRecord[];
  ventures: Venture[];
  members: Member[];
  sla: CrmSlaConfig;
}): CrmOperationalReportTable {
  const { reportId, analytics, leads, customers, followUps, siteVisits, ventures, members, sla } = params;
  const ventureName = (id?: string) => ventures.find((v) => v.id === id)?.name ?? id ?? '—';
  const agentName = (id?: string | null) => members.find((m) => m.memberId === id)?.name ?? id ?? 'Unassigned';

  switch (reportId) {
    case 'LEAD_SOURCE':
      return {
        id: reportId,
        title: 'Lead Source Report',
        description: 'Channel-wise lead volume and verified conversions across all 12 configured acquisition sources.',
        headers: ['Source', 'Leads Captured', 'Converted', 'Conversion %'],
        rows: analytics.sourceAnalytics.map((s) => [
          s.label,
          s.count,
          s.converted,
          s.count > 0 ? `${Math.round((s.converted / s.count) * 1000) / 10}%` : '0%',
        ]),
      };
    case 'LEAD_AGEING':
      return {
        id: reportId,
        title: 'Lead Ageing & SLA Report',
        description: 'Days since enquiry, current stage duration, and SLA threshold alerts per active lead.',
        headers: ['Lead ID', 'Customer', 'Stage', 'Age (Days)', 'Stage Days', 'SLA Alerts'],
        rows: leads.map((l) => {
          const age = calculateLeadAgeing({ lead: l, followUps, sla });
          const alerts = [
            age.isFirstContactBreach ? 'First-Contact' : '',
            age.isUnassignedBreach ? 'Unassigned' : '',
            age.isStageStale ? 'Stage-Stale' : '',
            age.isFollowUpOverdue ? 'Follow-up Overdue' : '',
          ].filter(Boolean);
          return [
            l.leadId,
            l.customerName,
            l.meta.crmStage.replace(/_/g, ' '),
            age.daysSinceEnquiry,
            age.daysInCurrentStage,
            alerts.length > 0 ? alerts.join(', ') : 'Within Target',
          ];
        }),
      };
    case 'AGENT_WORKLOAD':
      return {
        id: reportId,
        title: 'Agent Workload & Engagement Report',
        description: 'Operational lead load, contact rate, follow-ups, and site visits per advisor (non-commission report).',
        headers: ['Member ID', 'Agent', 'Rank', 'Assigned', 'Contacted', 'Qualified', 'Completed F/Us', 'Open F/Us', 'Completed Visits'],
        rows: analytics.agentAnalytics.map((a) => [
          a.memberId,
          a.name,
          a.rank,
          a.leadsAssigned,
          a.leadsContacted,
          a.qualifiedLeads,
          a.followUpsCompleted,
          a.outstandingFollowUps,
          a.siteVisitsCompleted,
        ]),
      };
    case 'FOLLOW_UP_COMPLETION':
      return {
        id: reportId,
        title: 'Follow-up Completion Report',
        description: 'Scheduled, completed, rescheduled, and cancelled communication follow-ups.',
        headers: ['Follow-up ID', 'Lead ID', 'Category', 'Owner', 'Scheduled', 'Status', 'Outcome'],
        rows: followUps.map((fu) => [
          fu.followUpId,
          fu.leadId,
          fu.category.replace(/_/g, ' '),
          agentName(fu.ownerAgentId),
          `${fu.scheduledDate} ${fu.scheduledTime}`,
          fu.status,
          fu.outcome ?? '—',
        ]),
      };
    case 'SITE_VISIT':
      return {
        id: reportId,
        title: 'Site Visit Operations Report',
        description: 'Site visit scheduling, customer confirmations, attendance, and documented visit outcomes.',
        headers: ['Visit ID', 'Venture', 'Plot', 'Agent', 'Date / Time', 'Status', 'Outcome', 'Interest'],
        rows: siteVisits.map((v) => [
          v.visitId,
          ventureName(v.ventureId),
          v.plotNumber ?? '—',
          agentName(v.assignedAgentId),
          `${v.visitDate} ${v.visitTime}`,
          v.status,
          v.outcome ? v.outcome.replace(/_/g, ' ') : '—',
          v.interestRating ? `${v.interestRating}/5` : '—',
        ]),
      };
    case 'CONVERSION':
      return {
        id: reportId,
        title: 'Lead Conversion Report',
        description: 'Stage-wise lead distribution and verified conversion references.',
        headers: ['Pipeline Stage', 'Lead Count', 'Avg Days in Stage'],
        rows: analytics.pipelineAnalytics.leadsByStage.map((s) => [s.label, s.count, s.avgDaysInStage]),
      };
    case 'LOST_LEAD':
      return {
        id: reportId,
        title: 'Lost Lead Analysis Report',
        description: 'Documented lost reasons across closed-lost opportunities.',
        headers: ['Lost Reason', 'Lead Count'],
        rows: analytics.pipelineAnalytics.lostReasons.map((r) => [r.reason, r.count]),
      };
    case 'CUSTOMER_ACQUISITION':
      return {
        id: reportId,
        title: 'Customer Acquisition Report',
        description: 'Active registered customer profiles segmented by classification and venture interest.',
        headers: ['Customer ID', 'Full Name', 'City', 'Classification', 'Interested Venture', 'Assigned Agent', 'Created'],
        rows: customers
          .filter((c) => !c.archived)
          .map((c) => [
            c.customerId,
            c.fullName,
            c.city,
            c.classification,
            ventureName(c.requirements.interestedVentureId),
            agentName(c.assignedAgentId),
            c.createdAt,
          ]),
      };
  }
}
