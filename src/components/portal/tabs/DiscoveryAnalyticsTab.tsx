import React, { useMemo, useState } from 'react';
import { Download, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import {
  ANALYTICS_COLLECTION_POLICY,
  clearDiscoveryEvents,
  computeDiscoveryAnalyticsSummary,
  getAnalyticsConsent,
  loadDiscoveryEvents,
  setAnalyticsConsent,
} from '../../../lib/discoveryAnalytics';
import {
  projectPropertyForPublic,
  projectVentureForPublic,
} from '../../../lib/publicProjection';
import { exportToCsv } from '../../../lib/exportUtils';
import { Badge, Button, Card, EmptyState, StatCard } from '../../ui';

export function DiscoveryAnalyticsTab() {
  const { ventures, plots } = useAjaStore();
  const [events, setEvents] = useState(() => loadDiscoveryEvents());
  const [consent, setConsent] = useState(() => getAnalyticsConsent());

  const publicVentures = useMemo(
    () => ventures.map((v) => projectVentureForPublic(v, plots)),
    [ventures, plots]
  );

  const publicProperties = useMemo(() => {
    const vMap = new Map(ventures.map((v) => [v.id, v]));
    return plots
      .map((p) => {
        const v = vMap.get(p.ventureId);
        return v ? projectPropertyForPublic(p, v) : null;
      })
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
  }, [ventures, plots]);

  const summary = useMemo(
    () => computeDiscoveryAnalyticsSummary(events, publicVentures, publicProperties),
    [events, publicVentures, publicProperties]
  );

  const handleRefresh = () => {
    setEvents(loadDiscoveryEvents());
    setConsent(getAnalyticsConsent());
  };

  const handleToggleConsent = () => {
    const next = !consent;
    setAnalyticsConsent(next);
    setConsent(next);
    setEvents(loadDiscoveryEvents());
  };

  const handleClear = () => {
    clearDiscoveryEvents();
    setEvents([]);
  };

  const handleExportCsv = () => {
    exportToCsv(
      'aja-discovery-analytics.csv',
      ['Event Type', 'Timestamp (UTC)', 'Venture ID', 'Property ID', 'Location', 'Source Page'],
      events.map((e) => [
        e.type,
        e.timestamp,
        e.ventureId ?? '',
        e.propertyId ?? '',
        e.locationLabel ?? '',
        e.sourcePage ?? '',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] font-semibold tracking-wider text-[var(--aja-accent)] uppercase">
            Chapter 5.9 · Privacy-Conscious Telemetry
          </p>
          <h1 className="mt-1 font-display text-3xl font-medium text-[var(--aja-text)]">
            Property Discovery Analytics
          </h1>
          <p className="mt-1 text-sm text-[var(--aja-text-muted)]">
            Aggregates actual recorded public browsing events locally with zero PII, zero sensitive search text, and explicit consent control.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleRefresh} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={events.length === 0}
            onClick={handleExportCsv}
            leftIcon={<Download className="h-3.5 w-3.5" />}
          >
            Export CSV
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={events.length === 0}
            onClick={handleClear}
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
          >
            Clear Events
          </Button>
        </div>
      </div>

      {/* Consent & Policy Bar */}
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--aja-accent)]" aria-hidden="true" />
          <div className="text-xs">
            <p className="font-medium text-[var(--aja-text)]">
              Local Discovery Event Recording:{' '}
              <Badge tone={consent ? 'success' : 'neutral'}>{consent ? 'Enabled' : 'Opted Out'}</Badge>
            </p>
            <p className="mt-1 text-[var(--aja-text-muted)]">
              Planned Firestore path: <span className="font-mono">{ANALYTICS_COLLECTION_POLICY.plannedCollectionPath}</span> · Retention: {ANALYTICS_COLLECTION_POLICY.retentionDays} days · PII allowed: No.
            </p>
          </div>
        </div>
        <Button variant={consent ? 'outline' : 'primary'} size="sm" onClick={handleToggleConsent}>
          {consent ? 'Opt Out & Clear' : 'Enable Tracking'}
        </Button>
      </Card>

      {events.length === 0 ? (
        <EmptyState
          title="No discovery events recorded yet"
          description="Browse Ventures, filter Property Listings, inspect Plot Details, or compare properties on the Public Website to populate real discovery analytics. Zero synthetic data is shown."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <StatCard label="Total Events" value={summary.totalEvents} tone="accent" />
            <StatCard label="Searches" value={summary.searchCount} />
            <StatCard label="Compare Adds" value={summary.comparisonAddCount} />
            <StatCard label="EMI Opens" value={summary.emiOpenCount} />
            <StatCard label="Enquiry CTAs" value={summary.enquiryClickCount} tone="success" />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card className="space-y-3">
              <h2 className="font-display text-2xl text-[var(--aja-text)]">Most Viewed Ventures</h2>
              {summary.mostViewedVentures.length === 0 ? (
                <p className="text-xs text-[var(--aja-text-subtle)]">No venture views recorded yet.</p>
              ) : (
                <ul className="divide-y divide-[var(--aja-border)]/60 text-xs tabular-nums">
                  {summary.mostViewedVentures.map((v) => (
                    <li key={v.id} className="flex items-center justify-between py-2">
                      <span className="text-[var(--aja-text)]">{v.label}</span>
                      <span className="font-mono font-semibold text-[var(--aja-accent)]">{v.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="space-y-3">
              <h2 className="font-display text-2xl text-[var(--aja-text)]">Most Viewed Properties</h2>
              {summary.mostViewedProperties.length === 0 ? (
                <p className="text-xs text-[var(--aja-text-subtle)]">No property views recorded yet.</p>
              ) : (
                <ul className="divide-y divide-[var(--aja-border)]/60 text-xs tabular-nums">
                  {summary.mostViewedProperties.map((p) => (
                    <li key={p.id} className="flex items-center justify-between py-2">
                      <span className="truncate pr-4 text-[var(--aja-text)]">{p.label}</span>
                      <span className="font-mono font-semibold text-[var(--aja-accent)]">{p.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="space-y-3">
              <h2 className="font-display text-2xl text-[var(--aja-text)]">Popular Locations</h2>
              {summary.popularLocations.length === 0 ? (
                <p className="text-xs text-[var(--aja-text-subtle)]">No location events recorded yet.</p>
              ) : (
                <ul className="divide-y divide-[var(--aja-border)]/60 text-xs tabular-nums">
                  {summary.popularLocations.map((l) => (
                    <li key={l.label} className="flex items-center justify-between py-2">
                      <span className="text-[var(--aja-text)]">{l.label}</span>
                      <span className="font-mono font-semibold text-[var(--aja-success)]">{l.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="space-y-3">
              <h2 className="font-display text-2xl text-[var(--aja-text)]">Filter Usage</h2>
              {summary.filterUsage.length === 0 ? (
                <p className="text-xs text-[var(--aja-text-subtle)]">No filter events recorded yet.</p>
              ) : (
                <ul className="divide-y divide-[var(--aja-border)]/60 text-xs tabular-nums">
                  {summary.filterUsage.map((f) => (
                    <li key={f.filter} className="flex items-center justify-between py-2">
                      <span className="font-mono text-[var(--aja-text)]">{f.filter}</span>
                      <span className="font-mono font-semibold text-[var(--aja-accent)]">{f.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
