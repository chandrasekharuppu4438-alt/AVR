import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarCheck2,
  CheckCircle2,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  UserX,
  XCircle,
} from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useCrmStore } from '../../../context/CrmContext';
import { SiteVisitOutcome, SiteVisitRecord } from '../../../types/crm';
import {
  SITE_VISIT_OUTCOME_LABELS,
  SITE_VISIT_STATUS_LABELS,
  detectSiteVisitConflicts,
  filterSiteVisitsByWindow,
  recommendNextFollowUpDays,
} from '../../../lib/crm/crmSiteVisits';
import {
  filterCustomersForRole,
  filterLeadsForRole,
  filterSiteVisitsForRole,
} from '../../../lib/crm/crmPermissions';

type VisitViewMode = 'DAILY' | 'WEEKLY' | 'ALL' | 'CALENDAR';

export function SiteVisitsPanel() {
  const { activeRole, activeMemberId, members, ventures, plots } = useAjaStore();
  const {
    customers,
    enrichedLeads,
    siteVisits,
    customerSelfId,
    scheduleSiteVisit,
    updateSiteVisitStatus,
  } = useCrmStore();

  const visibleCustomers = useMemo(
    () => filterCustomersForRole(customers, activeRole, activeMemberId, members, customerSelfId),
    [customers, activeRole, activeMemberId, members, customerSelfId]
  );
  const visibleLeads = useMemo(
    () => filterLeadsForRole(enrichedLeads, activeRole, activeMemberId, members),
    [enrichedLeads, activeRole, activeMemberId, members]
  );
  const visibleVisits = useMemo(
    () => filterSiteVisitsForRole(siteVisits, activeRole, activeMemberId, members, customerSelfId),
    [siteVisits, activeRole, activeMemberId, members, customerSelfId]
  );

  const eligibleAgents = useMemo(
    () => members.filter((m) => m.accountStatus === 'ACTIVE' && m.role !== 'CUSTOMER' && m.rank !== 'CC'),
    [members]
  );

  const [windowMode, setWindowMode] = useState<VisitViewMode>('ALL');
  const [agentFilter, setAgentFilter] = useState('ALL');
  const [ventureFilter, setVentureFilter] = useState('ALL');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create form state
  const [customerId, setCustomerId] = useState(visibleCustomers[0]?.customerId ?? '');
  const [leadId, setLeadId] = useState('');
  const [ventureId, setVentureId] = useState(ventures[0]?.id ?? '');
  const [plotNumber, setPlotNumber] = useState('');
  const [assignedAgentId, setAssignedAgentId] = useState(
    eligibleAgents[0]?.memberId ?? activeMemberId
  );
  const [visitDate, setVisitDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [visitTime, setVisitTime] = useState('10:30');
  const [meetingPoint, setMeetingPoint] = useState('Venture Main Arch Entrance');
  const [instructions, setInstructions] = useState('Carry layout map and RERA approval copy');

  // Action editor state
  const [actionModal, setActionModal] = useState<{
    mode: 'COMPLETE' | 'RESCHEDULE' | 'CANCEL';
    visit: SiteVisitRecord;
  } | null>(null);
  const [feedbackText, setFeedbackText] = useState('');
  const [interestRating, setInterestRating] = useState<1 | 2 | 3 | 4 | 5>(4);
  const [outcome, setOutcome] = useState<SiteVisitOutcome>('INTERESTED');
  const [autoFollowUp, setAutoFollowUp] = useState(true);
  const [reschedDate, setReschedDate] = useState('');
  const [reschedTime, setReschedTime] = useState('11:00');
  const [cancelReason, setCancelReason] = useState('');

  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const venturePlots = useMemo(
    () => plots.filter((p) => p.ventureId === ventureId && p.status === 'AVAILABLE'),
    [plots, ventureId]
  );

  const liveConflicts = useMemo(() => {
    if (!showCreateForm || !visitDate || !visitTime || !assignedAgentId) return [];
    return detectSiteVisitConflicts(
      { assignedAgentId, ventureId, plotNumber: plotNumber || undefined, visitDate, visitTime },
      siteVisits
    );
  }, [showCreateForm, assignedAgentId, ventureId, plotNumber, visitDate, visitTime, siteVisits]);

  const filteredVisits = useMemo(() => {
    const windowBase =
      windowMode === 'CALENDAR'
        ? visibleVisits
        : filterSiteVisitsByWindow(visibleVisits, windowMode);
    return windowBase
      .filter((v) => {
        if (agentFilter !== 'ALL' && v.assignedAgentId !== agentFilter) return false;
        if (ventureFilter !== 'ALL' && v.ventureId !== ventureFilter) return false;
        return true;
      })
      .sort((a, b) => `${a.visitDate} ${a.visitTime}`.localeCompare(`${b.visitDate} ${b.visitTime}`));
  }, [visibleVisits, windowMode, agentFilter, ventureFilter]);

  const calendarGroups = useMemo(() => {
    const map = new Map<string, SiteVisitRecord[]>();
    for (const v of filteredVisits) {
      const list = map.get(v.visitDate) ?? [];
      list.push(v);
      map.set(v.visitDate, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filteredVisits]);

  const customerName = (id: string) => customers.find((c) => c.customerId === id)?.fullName ?? id;
  const ventureName = (id: string) => ventures.find((v) => v.id === id)?.name ?? id;
  const agentName = (id: string) => members.find((m) => m.memberId === id)?.name ?? id;

  const handleScheduleVisit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = scheduleSiteVisit({
      customerId,
      leadId: leadId || undefined,
      ventureId,
      plotNumber: plotNumber || undefined,
      assignedAgentId,
      visitDate,
      visitTime,
      meetingPoint,
      instructions,
    });
    if (!res.ok) {
      setBanner({ tone: 'err', text: res.error ?? 'Unable to schedule site visit.' });
      return;
    }
    setShowCreateForm(false);
    setBanner({
      tone: 'ok',
      text: `Site visit ${res.data?.visitId} scheduled for ${visitDate} at ${visitTime} (does not auto-create any booking or payment).`,
    });
  };

  const handleActionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    const { mode, visit } = actionModal;
    if (mode === 'COMPLETE') {
      const res = updateSiteVisitStatus({
        visitId: visit.visitId,
        status: 'COMPLETED',
        feedback: feedbackText,
        interestRating,
        outcome,
        autoCreateNextFollowUp: autoFollowUp,
      });
      if (!res.ok) {
        setBanner({ tone: 'err', text: res.error ?? 'Unable to complete visit.' });
        return;
      }
      setBanner({
        tone: 'ok',
        text: `Site visit ${visit.visitId} completed (${SITE_VISIT_OUTCOME_LABELS[outcome]}).${
          autoFollowUp ? ` Next follow-up auto-scheduled in ${recommendNextFollowUpDays(outcome)} day(s).` : ''
        }`,
      });
    } else if (mode === 'RESCHEDULE') {
      const res = updateSiteVisitStatus({
        visitId: visit.visitId,
        status: 'RESCHEDULED',
        visitDate: reschedDate,
        visitTime: reschedTime,
      });
      if (!res.ok) {
        setBanner({ tone: 'err', text: res.error ?? 'Reschedule conflict or validation error.' });
        return;
      }
      setBanner({ tone: 'ok', text: `Site visit ${visit.visitId} rescheduled to ${reschedDate} ${reschedTime}.` });
    } else {
      const res = updateSiteVisitStatus({
        visitId: visit.visitId,
        status: 'CANCELLED',
        cancellationReason: cancelReason,
      });
      if (!res.ok) {
        setBanner({ tone: 'err', text: res.error ?? 'Cancellation requires a documented reason.' });
        return;
      }
      setBanner({ tone: 'ok', text: `Site visit ${visit.visitId} cancelled.` });
    }
    setActionModal(null);
    setFeedbackText('');
    setCancelReason('');
  };

  const counts = useMemo(
    () => ({
      requested: visibleVisits.filter((v) => v.status === 'REQUESTED').length,
      confirmed: visibleVisits.filter((v) => v.status === 'CONFIRMED' || v.status === 'RESCHEDULED').length,
      completed: visibleVisits.filter((v) => v.status === 'COMPLETED').length,
      noShowOrCancel: visibleVisits.filter((v) => v.status === 'NO_SHOW' || v.status === 'CANCELLED').length,
    }),
    [visibleVisits]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-medium text-[var(--aja-text)]">
            Site Visit Scheduling & Management
          </h2>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            Coordinate guided venture inspections with 60-minute conflict detection, confirmation tracking, structured post-visit feedback, and optional follow-up creation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--aja-accent-fg)] whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          {showCreateForm ? 'Close Form' : 'Schedule Site Visit'}
        </button>
      </div>

      {/* Non-booking Safeguard Strip */}
      <div className="flex items-start gap-2.5 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface)] px-4 py-2.5 text-xs text-[var(--aja-text-muted)]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--aja-accent)]" />
        <span>
          <strong className="text-[var(--aja-text)]">Booking & Payment Safeguard:</strong> Scheduling or completing a site visit never auto-creates a plot booking, payment receipt, or commission payout. Bookings require separate verification in the Bookings workflow.
        </span>
      </div>

      {banner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-md border px-3.5 py-2.5 text-xs ${
            banner.tone === 'ok'
              ? 'border-[#1E7E5A]/40 bg-[#1E7E5A]/10 text-[var(--aja-success)]'
              : 'border-red-500/40 bg-red-500/10 text-red-400'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-[11px] underline">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[11px] text-[var(--aja-text-subtle)] uppercase">Requested</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-text)] tabular-nums">
            {counts.requested}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[11px] text-[var(--aja-text-subtle)] uppercase">Confirmed / Active</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-accent)] tabular-nums">
            {counts.confirmed}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[11px] text-[var(--aja-text-subtle)] uppercase">Completed</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-success)] tabular-nums">
            {counts.completed}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[11px] text-[var(--aja-text-subtle)] uppercase">Cancelled / No-Show</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-red-400 tabular-nums">
            {counts.noShowOrCancel}
          </p>
        </div>
      </div>

      {/* Create Site Visit Form */}
      {showCreateForm && (
        <form
          onSubmit={handleScheduleVisit}
          className="rounded-lg border border-[var(--aja-accent)]/40 bg-[var(--aja-surface)] p-5 space-y-4"
        >
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Customer *</label>
              <select
                required
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                <option value="">Select customer...</option>
                {visibleCustomers.map((c) => (
                  <option key={c.customerId} value={c.customerId}>
                    {c.customerId} · {c.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Linked Lead (Optional)</label>
              <select
                value={leadId}
                onChange={(e) => setLeadId(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                <option value="">None / Direct Visit</option>
                {visibleLeads
                  .filter((l) => !customerId || l.meta.customerId === customerId)
                  .map((l) => (
                    <option key={l.leadId} value={l.leadId}>
                      {l.leadId} · {l.customerName}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Venture *</label>
              <select
                required
                value={ventureId}
                onChange={(e) => {
                  setVentureId(e.target.value);
                  setPlotNumber('');
                }}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                {ventures.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Specific Plot (Optional)</label>
              <select
                value={plotNumber}
                onChange={(e) => setPlotNumber(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
              >
                <option value="">General Venture Tour</option>
                {venturePlots.slice(0, 24).map((p) => (
                  <option key={p.id} value={p.plotNumber}>
                    Plot {p.plotNumber} ({p.areaSqYd} sq yd · {p.facing})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Assigned Advisor *</label>
              <select
                required
                value={assignedAgentId}
                onChange={(e) => setAssignedAgentId(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                {eligibleAgents.map((m) => (
                  <option key={m.memberId} value={m.memberId}>
                    {m.name} ({m.rank})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Visit Date *</label>
              <input
                type="date"
                required
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Visit Time *</label>
              <input
                type="time"
                required
                value={visitTime}
                onChange={(e) => setVisitTime(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Meeting Point *</label>
              <input
                type="text"
                required
                value={meetingPoint}
                onChange={(e) => setMeetingPoint(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Visit Instructions</label>
              <input
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              />
            </div>
          </div>

          {liveConflicts.length > 0 && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300 space-y-1">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4" />
                Scheduling Conflict Detected (60-minute window)
              </p>
              {liveConflicts.map((c, idx) => (
                <p key={idx}>• {c.message}</p>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-md border border-[var(--aja-border-strong)] px-3.5 py-2 text-xs text-[var(--aja-text-muted)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={liveConflicts.length > 0}
              className="rounded-md bg-[var(--aja-accent)] px-4 py-2 text-xs font-semibold text-[var(--aja-accent-fg)] disabled:opacity-40"
            >
              Confirm Site Visit Slot
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] pb-3">
        <div className="flex flex-wrap gap-1">
          {(
            [
              { id: 'ALL', label: 'All Visits' },
              { id: 'DAILY', label: 'Today' },
              { id: 'WEEKLY', label: 'Next 7 Days' },
              { id: 'CALENDAR', label: 'Calendar' },
            ] as { id: VisitViewMode; label: string }[]
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setWindowMode(mode.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                windowMode === mode.id
                  ? 'bg-[var(--aja-accent)] text-[var(--aja-accent-fg)]'
                  : 'border border-[var(--aja-border)] bg-[var(--aja-surface)] text-[var(--aja-text-muted)]'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter visits by venture"
            value={ventureFilter}
            onChange={(e) => setVentureFilter(e.target.value)}
            className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
          >
            <option value="ALL">All Ventures</option>
            {ventures.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter visits by agent"
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
            className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
          >
            <option value="ALL">All Advisors</option>
            {eligibleAgents.map((m) => (
              <option key={m.memberId} value={m.memberId}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Visits Table or Calendar */}
      {filteredVisits.length === 0 ? (
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-8 text-center">
          <MapPin className="mx-auto h-6 w-6 text-[var(--aja-text-subtle)]" />
          <p className="mt-2 text-sm font-medium text-[var(--aja-text)]">No site visits recorded</p>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            No scheduled site visits match the active filter. Schedule a real visit to track confirmations, attendance, and post-visit feedback.
          </p>
        </div>
      ) : windowMode === 'CALENDAR' ? (
        <div className="space-y-4">
          {calendarGroups.map(([dateKey, items]) => (
            <div key={dateKey} className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="border-b border-[var(--aja-border)] pb-2 font-mono text-xs font-semibold text-[var(--aja-accent)]">
                {dateKey} · {items.length} visit(s)
              </p>
              <div className="mt-2 divide-y divide-[var(--aja-border)]">
                {items.map((v) => (
                  <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                    <div>
                      <span className="font-mono text-[var(--aja-text)]">{v.visitTime}</span>
                      <span className="mx-2 text-[var(--aja-text-subtle)]">·</span>
                      <span className="font-medium text-[var(--aja-text)]">{customerName(v.customerId)}</span>
                      <span className="mx-2 text-[var(--aja-text-subtle)]">·</span>
                      <span className="text-[var(--aja-text-muted)]">
                        {ventureName(v.ventureId)} {v.plotNumber ? `(Plot ${v.plotNumber})` : ''}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--aja-text-muted)]">
                      {agentName(v.assignedAgentId)} · {SITE_VISIT_STATUS_LABELS[v.status]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
          <table className="w-full min-w-[840px] text-left text-xs">
            <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-bg)]/60 font-mono text-[11px] text-[var(--aja-text-subtle)] uppercase">
              <tr>
                <th className="px-4 py-3">Visit / Customer</th>
                <th className="px-4 py-3">Venture & Plot</th>
                <th className="px-4 py-3">Date & Slot</th>
                <th className="px-4 py-3">Advisor</th>
                <th className="px-4 py-3">Status & Confirmation</th>
                <th className="px-4 py-3">Outcome / Feedback</th>
                <th className="px-4 py-3 text-right">Workflow Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {filteredVisits.map((v) => {
                const isOpen = v.status === 'REQUESTED' || v.status === 'CONFIRMED' || v.status === 'RESCHEDULED';
                return (
                  <tr key={v.id} className="hover:bg-[var(--aja-bg)]/40">
                    <td className="px-4 py-3">
                      <p className="font-mono font-medium text-[var(--aja-text)]">{v.visitId}</p>
                      <p className="text-[11px] text-[var(--aja-text-muted)]">{customerName(v.customerId)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[var(--aja-text)]">{ventureName(v.ventureId)}</p>
                      <p className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
                        {v.plotNumber ? `Plot ${v.plotNumber}` : 'General Tour'} · {v.meetingPoint}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      <p className="text-[var(--aja-text)]">{v.visitDate}</p>
                      <p className="text-[11px] text-[var(--aja-text-subtle)]">{v.visitTime}</p>
                    </td>
                    <td className="px-4 py-3 text-[var(--aja-text-muted)]">{agentName(v.assignedAgentId)}</td>
                    <td className="px-4 py-3">
                      <p className="font-mono text-[11px] font-medium text-[var(--aja-accent)]">
                        {SITE_VISIT_STATUS_LABELS[v.status]}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {isOpen && !v.customerConfirmed && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSiteVisitStatus({
                                visitId: v.visitId,
                                status: 'CONFIRMED',
                                customerConfirmed: true,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-[#1E7E5A]/40 px-1.5 py-0.5 text-[10px] text-[var(--aja-success)]"
                          >
                            <CalendarCheck2 className="h-3 w-3" /> Confirm
                          </button>
                        )}
                        {v.customerConfirmed && (
                          <span className="text-[10px] text-[var(--aja-success)]">Customer Confirmed</span>
                        )}
                        {isOpen && !v.reminderNoted && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSiteVisitStatus({
                                visitId: v.visitId,
                                status: v.status,
                                reminderNoted: true,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-[var(--aja-border-strong)] px-1.5 py-0.5 text-[10px] text-[var(--aja-text-muted)]"
                          >
                            <BellRing className="h-3 w-3" /> Log Reminder
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="max-w-[220px] px-4 py-3">
                      {v.outcome ? (
                        <div>
                          <p className="font-medium text-[var(--aja-text)]">
                            {SITE_VISIT_OUTCOME_LABELS[v.outcome]}
                          </p>
                          {v.interestRating && (
                            <p className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--aja-accent)]">
                              <Star className="h-3 w-3 fill-current" /> {v.interestRating}/5
                            </p>
                          )}
                          {v.feedback && (
                            <p className="text-[11px] text-[var(--aja-text-muted)]">{v.feedback}</p>
                          )}
                        </div>
                      ) : v.cancellationReason ? (
                        <p className="text-[11px] text-red-400">Reason: {v.cancellationReason}</p>
                      ) : (
                        <span className="text-[11px] text-[var(--aja-text-subtle)]">Pending visit</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isOpen ? (
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActionModal({ mode: 'COMPLETE', visit: v });
                              setFeedbackText('');
                              setOutcome('INTERESTED');
                              setInterestRating(4);
                              setAutoFollowUp(true);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-[#1E7E5A]/50 px-2 py-1 text-[11px] text-[var(--aja-success)]"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Complete
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActionModal({ mode: 'RESCHEDULE', visit: v });
                              setReschedDate(v.visitDate);
                              setReschedTime(v.visitTime);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-[var(--aja-border-strong)] px-2 py-1 text-[11px] text-[var(--aja-text-muted)]"
                          >
                            <RefreshCw className="h-3 w-3" /> Reschedule
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateSiteVisitStatus({ visitId: v.visitId, status: 'NO_SHOW' })
                            }
                            className="inline-flex items-center gap-1 rounded border border-amber-500/40 px-2 py-1 text-[11px] text-amber-400"
                          >
                            <UserX className="h-3 w-3" /> No-Show
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActionModal({ mode: 'CANCEL', visit: v });
                              setCancelReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded border border-red-500/40 px-2 py-1 text-[11px] text-red-400"
                          >
                            <XCircle className="h-3 w-3" /> Cancel
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">Closed</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Action Editor */}
      {actionModal && (
        <form
          onSubmit={handleActionSubmit}
          className="rounded-lg border border-[var(--aja-accent)]/50 bg-[var(--aja-surface)] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--aja-text)]">
              {actionModal.mode === 'COMPLETE'
                ? `Complete Site Visit ${actionModal.visit.visitId}`
                : actionModal.mode === 'RESCHEDULE'
                ? `Reschedule Site Visit ${actionModal.visit.visitId}`
                : `Cancel Site Visit ${actionModal.visit.visitId}`}
            </h3>
            <button
              type="button"
              onClick={() => setActionModal(null)}
              className="text-xs text-[var(--aja-text-muted)]"
            >
              Close
            </button>
          </div>

          {actionModal.mode === 'COMPLETE' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Visit Outcome *</label>
                <select
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value as SiteVisitOutcome)}
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
                >
                  {(Object.keys(SITE_VISIT_OUTCOME_LABELS) as SiteVisitOutcome[]).map((o) => (
                    <option key={o} value={o}>
                      {SITE_VISIT_OUTCOME_LABELS[o]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Interest Rating (1–5) *</label>
                <select
                  value={interestRating}
                  onChange={(e) => setInterestRating(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} / 5
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs text-[var(--aja-text)]">
                  <input
                    type="checkbox"
                    checked={autoFollowUp}
                    onChange={(e) => setAutoFollowUp(e.target.checked)}
                    className="accent-[var(--aja-accent)]"
                  />
                  Auto-create next follow-up (+{recommendNextFollowUpDays(outcome)}d)
                </label>
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Customer Feedback & Inspection Notes *</label>
                <input
                  type="text"
                  required
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  placeholder="Liked road width and park facing; requested EMI calculation for 200 sq yd plot"
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
                />
              </div>
            </div>
          )}

          {actionModal.mode === 'RESCHEDULE' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">New Visit Date *</label>
                <input
                  type="date"
                  required
                  value={reschedDate}
                  onChange={(e) => setReschedDate(e.target.value)}
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">New Visit Time *</label>
                <input
                  type="time"
                  required
                  value={reschedTime}
                  onChange={(e) => setReschedTime(e.target.value)}
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
                />
              </div>
            </div>
          )}

          {actionModal.mode === 'CANCEL' && (
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Cancellation Reason *</label>
              <input
                type="text"
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Customer traveling out of town this week"
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActionModal(null)}
              className="rounded-md border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs text-[var(--aja-text-muted)]"
            >
              Back
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--aja-accent-fg)]"
            >
              Save Site Visit Update
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
