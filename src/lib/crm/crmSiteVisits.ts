import { SiteVisitOutcome, SiteVisitRecord, SiteVisitStatus } from '../../types/crm';

export const SITE_VISIT_STATUS_LABELS: Record<SiteVisitStatus, string> = {
  REQUESTED: 'Requested',
  CONFIRMED: 'Confirmed',
  RESCHEDULED: 'Rescheduled',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'No Show',
};

export const SITE_VISIT_OUTCOME_LABELS: Record<SiteVisitOutcome, string> = {
  INTERESTED: 'Interested',
  HIGHLY_INTERESTED: 'Highly Interested',
  NEEDS_ANOTHER_VISIT: 'Needs Another Visit',
  PRICE_NEGOTIATION_REQUIRED: 'Price Negotiation Required',
  NOT_INTERESTED: 'Not Interested',
  DECISION_PENDING: 'Decision Pending',
};

export interface SiteVisitConflict {
  conflictingVisitId: string;
  type: 'AGENT_TIME_CONFLICT' | 'PLOT_SLOT_CONFLICT';
  message: string;
}

const ACTIVE_VISIT_STATUSES: SiteVisitStatus[] = ['REQUESTED', 'CONFIRMED', 'RESCHEDULED'];

function parseMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '10:00').split(':').map((n) => Number(n));
  return (Number.isFinite(h) ? h : 10) * 60 + (Number.isFinite(m) ? m : 0);
}

/**
 * Detects scheduling conflicts within a 60-minute window on the same date for:
 * 1) Same assigned agent double-booked
 * 2) Same venture + plot number double-booked
 */
export function detectSiteVisitConflicts(
  candidate: {
    visitId?: string;
    assignedAgentId: string;
    ventureId: string;
    plotNumber?: string;
    visitDate: string;
    visitTime: string;
  },
  existingVisits: SiteVisitRecord[]
): SiteVisitConflict[] {
  const conflicts: SiteVisitConflict[] = [];
  const candidateMin = parseMinutes(candidate.visitTime);

  for (const v of existingVisits) {
    if (candidate.visitId && v.visitId === candidate.visitId) continue;
    if (!ACTIVE_VISIT_STATUSES.includes(v.status)) continue;
    if (v.visitDate !== candidate.visitDate) continue;

    const existingMin = parseMinutes(v.visitTime);
    if (Math.abs(existingMin - candidateMin) >= 60) continue;

    if (v.assignedAgentId === candidate.assignedAgentId) {
      conflicts.push({
        conflictingVisitId: v.visitId,
        type: 'AGENT_TIME_CONFLICT',
        message: `Agent already has visit ${v.visitId} scheduled at ${v.visitTime} on ${v.visitDate}.`,
      });
    }

    if (
      candidate.plotNumber &&
      v.plotNumber &&
      v.ventureId === candidate.ventureId &&
      v.plotNumber.toLowerCase() === candidate.plotNumber.toLowerCase()
    ) {
      conflicts.push({
        conflictingVisitId: v.visitId,
        type: 'PLOT_SLOT_CONFLICT',
        message: `Plot ${v.plotNumber} already has visit ${v.visitId} booked at ${v.visitTime} on ${v.visitDate}.`,
      });
    }
  }

  return conflicts;
}

export function filterSiteVisitsByWindow(
  visits: SiteVisitRecord[],
  mode: 'DAILY' | 'WEEKLY' | 'ALL',
  referenceDateIso?: string
): SiteVisitRecord[] {
  if (mode === 'ALL') return visits;
  const baseDate = referenceDateIso ?? new Date().toISOString().slice(0, 10);
  if (mode === 'DAILY') {
    return visits.filter((v) => v.visitDate === baseDate);
  }
  const startMs = Date.parse(baseDate);
  const endMs = startMs + 7 * 86_400_000;
  return visits.filter((v) => {
    const ms = Date.parse(v.visitDate);
    return Number.isFinite(ms) && ms >= startMs && ms <= endMs;
  });
}

export function recommendNextFollowUpDays(outcome: SiteVisitOutcome): number {
  switch (outcome) {
    case 'HIGHLY_INTERESTED':
    case 'PRICE_NEGOTIATION_REQUIRED':
      return 1;
    case 'INTERESTED':
    case 'NEEDS_ANOTHER_VISIT':
      return 2;
    case 'DECISION_PENDING':
      return 4;
    case 'NOT_INTERESTED':
      return 14;
  }
}
