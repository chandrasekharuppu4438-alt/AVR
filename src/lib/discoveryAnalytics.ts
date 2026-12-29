import {
  DiscoveryAnalyticsEvent,
  DiscoveryAnalyticsEventType,
  DiscoveryAnalyticsSummary,
  Property,
} from '../types/discovery';
import { PublicVentureProjection } from './publicProjection';

const EVENTS_KEY = 'aja_discovery_analytics_v1';
const CONSENT_KEY = 'aja_discovery_analytics_consent_v1';
export const MAX_ANALYTICS_EVENTS = 200;

/**
 * Planned Firestore collection governance for aggregated discovery telemetry.
 * Not deployed in live Firestore rules during Chapter 5 to avoid unauthorized
 * schema changes or weakening anonymous write protection.
 */
export const ANALYTICS_COLLECTION_POLICY = {
  plannedCollectionPath: '/workspaces/{workspaceId}/discoveryEvents/{eventId}',
  ownership: 'Workspace owner / Admin read-only; write via rate-limited backend or consented session',
  retentionDays: 90,
  piiAllowed: false,
  consentRequired: true,
};

export function getAnalyticsConsent(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const val = window.localStorage.getItem(CONSENT_KEY);
    // Default opt-in for anonymous local event counts unless explicitly opted out
    return val !== 'DENIED';
  } catch {
    return false;
  }
}

export function setAnalyticsConsent(allowed: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSENT_KEY, allowed ? 'GRANTED' : 'DENIED');
    if (!allowed) {
      window.localStorage.removeItem(EVENTS_KEY);
    }
  } catch {
    // Ignore storage restrictions
  }
}

export function loadDiscoveryEvents(): DiscoveryAnalyticsEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiscoveryAnalyticsEvent[]) : [];
  } catch {
    return [];
  }
}

export function clearDiscoveryEvents(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(EVENTS_KEY);
  } catch {
    // Ignore storage restrictions
  }
}

export function sanitizeQueryLengthBucket(query: string): 'SHORT' | 'MEDIUM' | 'LONG' {
  const len = query.trim().length;
  if (len <= 5) return 'SHORT';
  if (len <= 20) return 'MEDIUM';
  return 'LONG';
}

export function recordDiscoveryEvent(
  type: DiscoveryAnalyticsEventType,
  meta: Omit<DiscoveryAnalyticsEvent, 'id' | 'type' | 'timestamp'> = {}
): DiscoveryAnalyticsEvent | null {
  if (!getAnalyticsConsent()) return null;

  const event: DiscoveryAnalyticsEvent = {
    id: `da-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    timestamp: new Date().toISOString(),
    ...(meta.ventureId ? { ventureId: meta.ventureId.slice(0, 64) } : {}),
    ...(meta.propertyId ? { propertyId: meta.propertyId.slice(0, 64) } : {}),
    ...(meta.locationLabel ? { locationLabel: meta.locationLabel.slice(0, 80) } : {}),
    ...(meta.filterKeys && meta.filterKeys.length > 0 ? { filterKeys: meta.filterKeys.slice(0, 10) } : {}),
    ...(meta.queryLengthBucket ? { queryLengthBucket: meta.queryLengthBucket } : {}),
    ...(meta.sourcePage ? { sourcePage: meta.sourcePage.slice(0, 40) } : {}),
  };

  if (typeof window !== 'undefined') {
    try {
      const existing = loadDiscoveryEvents();
      const next = [event, ...existing].slice(0, MAX_ANALYTICS_EVENTS);
      window.localStorage.setItem(EVENTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }

  return event;
}

export function computeDiscoveryAnalyticsSummary(
  events: DiscoveryAnalyticsEvent[],
  ventures: PublicVentureProjection[],
  properties: Property[]
): DiscoveryAnalyticsSummary {
  const ventureMap = new Map(ventures.map((v) => [v.id, v.name]));
  const propertyMap = new Map(properties.map((p) => [p.id, p.title]));

  const ventureCounts = new Map<string, number>();
  const propertyCounts = new Map<string, number>();
  const locationCounts = new Map<string, number>();
  const filterCounts = new Map<string, number>();

  let searchCount = 0;
  let comparisonAddCount = 0;
  let comparisonOpenCount = 0;
  let emiOpenCount = 0;
  let enquiryClickCount = 0;

  for (const ev of events) {
    if (ev.type === 'VENTURE_VIEWED' && ev.ventureId) {
      ventureCounts.set(ev.ventureId, (ventureCounts.get(ev.ventureId) ?? 0) + 1);
    }
    if (ev.type === 'PROPERTY_VIEWED' && ev.propertyId) {
      propertyCounts.set(ev.propertyId, (propertyCounts.get(ev.propertyId) ?? 0) + 1);
    }
    if (ev.type === 'SEARCH_PERFORMED') searchCount++;
    if (ev.type === 'FILTER_APPLIED' && ev.filterKeys) {
      for (const k of ev.filterKeys) {
        filterCounts.set(k, (filterCounts.get(k) ?? 0) + 1);
      }
    }
    if (ev.locationLabel) {
      locationCounts.set(ev.locationLabel, (locationCounts.get(ev.locationLabel) ?? 0) + 1);
    }
    if (ev.type === 'COMPARISON_ADDED') comparisonAddCount++;
    if (ev.type === 'COMPARISON_OPENED') comparisonOpenCount++;
    if (ev.type === 'EMI_OPENED_FROM_PROPERTY') emiOpenCount++;
    if (ev.type === 'ENQUIRY_CTA_CLICKED') enquiryClickCount++;
  }

  return {
    totalEvents: events.length,
    mostViewedVentures: Array.from(ventureCounts.entries())
      .map(([id, count]) => ({ id, label: ventureMap.get(id) ?? id, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
    mostViewedProperties: Array.from(propertyCounts.entries())
      .map(([id, count]) => ({ id, label: propertyMap.get(id) ?? id, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
    popularLocations: Array.from(locationCounts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
    filterUsage: Array.from(filterCounts.entries())
      .map(([filter, count]) => ({ filter, count }))
      .sort((a, b) => b.count - a.count),
    searchCount,
    comparisonAddCount,
    comparisonOpenCount,
    emiOpenCount,
    enquiryClickCount,
  };
}
