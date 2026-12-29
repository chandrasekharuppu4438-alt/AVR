import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useCrmStore } from '../../../context/CrmContext';
import {
  CommunicationDispatchResult,
  FollowUpCategory,
  FollowUpRecord,
  LeadPriorityLevel,
} from '../../../types/crm';
import {
  CRM_COMMUNICATION_TEMPLATES,
  FOLLOW_UP_CATEGORY_LABELS,
  classifyFollowUpsBySchedule,
  getCommunicationAdapter,
  renderCommunicationTemplate,
} from '../../../lib/crm/crmCommunications';
import {
  filterCustomersForRole,
  filterFollowUpsForRole,
  filterLeadsForRole,
} from '../../../lib/crm/crmPermissions';

type ScheduleView = 'OVERDUE' | 'TODAY' | 'UPCOMING' | 'CALENDAR' | 'HISTORY';

export function FollowUpsCommsPanel() {
  const { activeRole, activeMemberId, members, ventures } = useAjaStore();
  const {
    customers,
    enrichedLeads,
    followUps,
    customerSelfId,
    scheduleFollowUp,
    rescheduleFollowUp,
    completeFollowUp,
    cancelFollowUp,
    attemptExternalTemplateDispatch,
  } = useCrmStore();

  const visibleCustomers = useMemo(
    () => filterCustomersForRole(customers, activeRole, activeMemberId, members, customerSelfId),
    [customers, activeRole, activeMemberId, members, customerSelfId]
  );
  const visibleLeads = useMemo(
    () => filterLeadsForRole(enrichedLeads, activeRole, activeMemberId, members),
    [enrichedLeads, activeRole, activeMemberId, members]
  );
  const visibleFollowUps = useMemo(
    () => filterFollowUpsForRole(followUps, activeRole, activeMemberId, members),
    [followUps, activeRole, activeMemberId, members]
  );

  const classified = useMemo(() => classifyFollowUpsBySchedule(visibleFollowUps), [visibleFollowUps]);

  const [view, setView] = useState<ScheduleView>('TODAY');
  const [categoryFilter, setCategoryFilter] = useState<FollowUpCategory | 'ALL'>('ALL');
  const [showScheduleForm, setShowScheduleForm] = useState(false);

  // Schedule form state
  const [leadId, setLeadId] = useState(visibleLeads[0]?.leadId ?? '');
  const [category, setCategory] = useState<FollowUpCategory>('PHONE_CALL');
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scheduledTime, setScheduledTime] = useState('11:00');
  const [priority, setPriority] = useState<LeadPriorityLevel>('MEDIUM');
  const [notes, setNotes] = useState('');

  // Action modal state
  const [activeAction, setActiveAction] = useState<{
    type: 'COMPLETE' | 'RESCHEDULE' | 'CANCEL';
    record: FollowUpRecord;
  } | null>(null);
  const [outcomeText, setOutcomeText] = useState('');
  const [nextActionText, setNextActionText] = useState('');
  const [reschedDate, setReschedDate] = useState('');
  const [reschedTime, setReschedTime] = useState('11:00');
  const [reasonText, setReasonText] = useState('');

  // Template studio state
  const [selectedTemplateId, setSelectedTemplateId] = useState(CRM_COMMUNICATION_TEMPLATES[0].id);
  const [templateCustomerId, setTemplateCustomerId] = useState(visibleCustomers[0]?.customerId ?? '');
  const [dispatchFeedback, setDispatchFeedback] = useState<CommunicationDispatchResult | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);

  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const agentName = (id: string) => members.find((m) => m.memberId === id)?.name ?? id;
  const customerName = (id: string) => customers.find((c) => c.customerId === id)?.fullName ?? id;

  const activeList = useMemo(() => {
    let base: FollowUpRecord[] = [];
    if (view === 'OVERDUE') base = classified.overdue;
    else if (view === 'TODAY') base = classified.today;
    else if (view === 'UPCOMING') base = classified.upcoming;
    else if (view === 'HISTORY') base = classified.history;
    else base = [...classified.overdue, ...classified.today, ...classified.upcoming];

    if (categoryFilter !== 'ALL') {
      base = base.filter((f) => f.category === categoryFilter);
    }
    return [...base].sort((a, b) =>
      `${a.scheduledDate} ${a.scheduledTime}`.localeCompare(`${b.scheduledDate} ${b.scheduledTime}`)
    );
  }, [classified, view, categoryFilter]);

  const calendarGrouped = useMemo(() => {
    const map = new Map<string, FollowUpRecord[]>();
    for (const fu of activeList) {
      const list = map.get(fu.scheduledDate) ?? [];
      list.push(fu);
      map.set(fu.scheduledDate, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [activeList]);

  const selectedTemplate = useMemo(
    () => CRM_COMMUNICATION_TEMPLATES.find((t) => t.id === selectedTemplateId) ?? CRM_COMMUNICATION_TEMPLATES[0],
    [selectedTemplateId]
  );

  const templateCustomer = useMemo(
    () => visibleCustomers.find((c) => c.customerId === templateCustomerId) ?? visibleCustomers[0],
    [visibleCustomers, templateCustomerId]
  );

  const templateVars = useMemo(() => {
    const linkedLead = visibleLeads.find((l) => l.meta.customerId === templateCustomer?.customerId);
    const venture = ventures.find(
      (v) => v.id === (linkedLead?.ventureId ?? templateCustomer?.requirements.interestedVentureId)
    );
    return {
      customerName: templateCustomer?.fullName ?? 'Valued Customer',
      ventureName: venture?.name ?? 'AJA Real Estate Venture',
      leadId: linkedLead?.leadId ?? 'PENDING',
      plotNumber: linkedLead?.plotNumber ?? templateCustomer?.requirements.interestedPlotNumber ?? 'TBD',
      agentName: agentName(linkedLead?.assignedAgentId ?? templateCustomer?.assignedAgentId ?? activeMemberId),
      visitDate: new Date().toISOString().slice(0, 10),
      visitTime: '11:00',
      meetingPoint: `${venture?.name ?? 'Site'} Main Gate Office`,
    };
  }, [templateCustomer, visibleLeads, ventures, activeMemberId]);

  const renderedTemplate = useMemo(
    () => renderCommunicationTemplate(selectedTemplate, templateVars),
    [selectedTemplate, templateVars]
  );

  const handleCreateFollowUp = (e: React.FormEvent) => {
    e.preventDefault();
    const targetLead = visibleLeads.find((l) => l.leadId === leadId);
    if (!targetLead) {
      setBanner({ tone: 'err', text: 'Select a valid lead to schedule a follow-up.' });
      return;
    }
    const res = scheduleFollowUp({
      customerId: targetLead.meta.customerId,
      leadId: targetLead.leadId,
      ownerAgentId: targetLead.assignedAgentId || activeMemberId,
      category,
      scheduledDate,
      scheduledTime,
      priority,
      notes,
    });
    if (!res.ok) {
      setBanner({ tone: 'err', text: res.error ?? 'Could not schedule follow-up.' });
      return;
    }
    setNotes('');
    setShowScheduleForm(false);
    setBanner({ tone: 'ok', text: `Follow-up ${res.data?.followUpId} scheduled for ${scheduledDate} at ${scheduledTime}.` });
  };

  const handleActionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAction) return;
    const { type, record } = activeAction;
    if (type === 'COMPLETE') {
      const res = completeFollowUp(record.followUpId, outcomeText, nextActionText);
      if (!res.ok) {
        setBanner({ tone: 'err', text: res.error ?? 'Failed to complete follow-up.' });
        return;
      }
      setBanner({ tone: 'ok', text: `Marked ${record.followUpId} as completed and recorded outcome.` });
    } else if (type === 'RESCHEDULE') {
      const res = rescheduleFollowUp(record.followUpId, reschedDate, reschedTime, reasonText);
      if (!res.ok) {
        setBanner({ tone: 'err', text: res.error ?? 'Failed to reschedule follow-up.' });
        return;
      }
      setBanner({ tone: 'ok', text: `Rescheduled ${record.followUpId} to ${reschedDate} ${reschedTime}.` });
    } else {
      const res = cancelFollowUp(record.followUpId, reasonText);
      if (!res.ok) {
        setBanner({ tone: 'err', text: res.error ?? 'Failed to cancel follow-up.' });
        return;
      }
      setBanner({ tone: 'ok', text: `Cancelled follow-up ${record.followUpId}.` });
    }
    setActiveAction(null);
    setOutcomeText('');
    setNextActionText('');
    setReasonText('');
  };

  const handleDispatchAttempt = () => {
    if (!templateCustomer) {
      setBanner({ tone: 'err', text: 'Select a customer before testing external provider dispatch.' });
      return;
    }
    const res = attemptExternalTemplateDispatch({
      customerId: templateCustomer.customerId,
      templateId: selectedTemplate.id,
      variables: templateVars,
    });
    setDispatchFeedback(res);
  };

  const handleCopyRendered = async () => {
    const text = renderedTemplate.subject
      ? `Subject: ${renderedTemplate.subject}\n\n${renderedTemplate.body}`
      : renderedTemplate.body;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNotice('Approved wording copied to clipboard for manual outreach.');
      setTimeout(() => setCopiedNotice(null), 3000);
    } catch {
      setCopiedNotice('Clipboard unavailable — copy text manually from the preview box.');
    }
  };

  const adapters = [
    getCommunicationAdapter('WHATSAPP'),
    getCommunicationAdapter('SMS'),
    getCommunicationAdapter('EMAIL'),
  ];

  return (
    <div className="space-y-6">
      {/* Header & KPI Strip */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-medium text-[var(--aja-text)]">
            Follow-ups & Customer Communication
          </h2>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            Schedule, track, and log customer follow-ups across 9 activity categories with approved wording templates and honest external provider status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowScheduleForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--aja-accent-fg)] hover:opacity-95 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          {showScheduleForm ? 'Close Form' : 'Schedule Follow-up'}
        </button>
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

      {/* Compact Schedule KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[11px] text-[var(--aja-text-subtle)] uppercase">Overdue</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-red-400 tabular-nums">
            {classified.overdue.length}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[11px] text-[var(--aja-text-subtle)] uppercase">Due Today</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-accent)] tabular-nums">
            {classified.today.length}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[11px] text-[var(--aja-text-subtle)] uppercase">Upcoming</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-text)] tabular-nums">
            {classified.upcoming.length}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[11px] text-[var(--aja-text-subtle)] uppercase">Completed / Closed</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-success)] tabular-nums">
            {classified.history.length}
          </p>
        </div>
      </div>

      {/* Schedule New Follow-up Form */}
      {showScheduleForm && (
        <form
          onSubmit={handleCreateFollowUp}
          className="grid grid-cols-1 gap-3.5 rounded-lg border border-[var(--aja-accent)]/40 bg-[var(--aja-surface)] p-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Target Lead *</label>
            <select
              required
              value={leadId}
              onChange={(e) => setLeadId(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
            >
              <option value="">Select lead...</option>
              {visibleLeads.map((l) => (
                <option key={l.leadId} value={l.leadId}>
                  {l.leadId} · {l.customerName} ({l.meta.crmStage.replace(/_/g, ' ')})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Follow-up Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as FollowUpCategory)}
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
            >
              {(Object.keys(FOLLOW_UP_CATEGORY_LABELS) as FollowUpCategory[]).map((key) => (
                <option key={key} value={key}>
                  {FOLLOW_UP_CATEGORY_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as LeadPriorityLevel)}
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Scheduled Date *</label>
            <input
              type="date"
              required
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Scheduled Time *</label>
            <input
              type="time"
              required
              value={scheduledTime}
              onChange={(e) => setScheduledTime(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Action Notes *</label>
            <input
              type="text"
              required
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Confirm RERA layout brochure review and site visit window"
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 sm:col-span-2 lg:col-span-3">
            <button
              type="button"
              onClick={() => setShowScheduleForm(false)}
              className="rounded-md border border-[var(--aja-border-strong)] px-3.5 py-2 text-xs text-[var(--aja-text-muted)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-accent)] px-4 py-2 text-xs font-semibold text-[var(--aja-accent-fg)]"
            >
              Save Follow-up Task
            </button>
          </div>
        </form>
      )}

      {/* View Switcher + Category Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] pb-3">
        <div className="flex flex-wrap gap-1">
          {(
            [
              { id: 'OVERDUE', label: `Overdue (${classified.overdue.length})` },
              { id: 'TODAY', label: `Today (${classified.today.length})` },
              { id: 'UPCOMING', label: `Upcoming (${classified.upcoming.length})` },
              { id: 'CALENDAR', label: 'Calendar View' },
              { id: 'HISTORY', label: `History (${classified.history.length})` },
            ] as { id: ScheduleView; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                view === tab.id
                  ? 'bg-[var(--aja-accent)] text-[var(--aja-accent-fg)]'
                  : 'border border-[var(--aja-border)] bg-[var(--aja-surface)] text-[var(--aja-text-muted)] hover:text-[var(--aja-text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter follow-ups by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as FollowUpCategory | 'ALL')}
          className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs text-[var(--aja-text)]"
        >
          <option value="ALL">All 9 Categories</option>
          {(Object.keys(FOLLOW_UP_CATEGORY_LABELS) as FollowUpCategory[]).map((key) => (
            <option key={key} value={key}>
              {FOLLOW_UP_CATEGORY_LABELS[key]}
            </option>
          ))}
        </select>
      </div>

      {/* Follow-up List / Calendar View */}
      {activeList.length === 0 ? (
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-8 text-center">
          <Clock className="mx-auto h-6 w-6 text-[var(--aja-text-subtle)]" />
          <p className="mt-2 text-sm font-medium text-[var(--aja-text)]">No follow-ups in this view</p>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            No follow-up tasks are currently recorded for the selected schedule window and category. Use “Schedule Follow-up” to add a real customer outreach task.
          </p>
        </div>
      ) : view === 'CALENDAR' ? (
        <div className="space-y-4">
          {calendarGrouped.map(([dateKey, items]) => (
            <div key={dateKey} className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <div className="flex items-center justify-between border-b border-[var(--aja-border)] pb-2">
                <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-[var(--aja-accent)]">
                  <Calendar className="h-3.5 w-3.5" />
                  {dateKey}
                </span>
                <span className="font-mono text-[11px] text-[var(--aja-text-subtle)] tabular-nums">
                  {items.length} scheduled
                </span>
              </div>
              <div className="mt-3 divide-y divide-[var(--aja-border)]">
                {items.map((fu) => (
                  <div key={fu.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <span className="font-mono text-[var(--aja-text)]">{fu.scheduledTime}</span>
                      <span className="mx-2 text-[var(--aja-text-subtle)]">·</span>
                      <span className="font-medium text-[var(--aja-text)]">{customerName(fu.customerId)}</span>
                      <span className="mx-2 text-[var(--aja-text-subtle)]">·</span>
                      <span className="text-[var(--aja-text-muted)]">{FOLLOW_UP_CATEGORY_LABELS[fu.category]}</span>
                      <p className="mt-0.5 text-[11px] text-[var(--aja-text-subtle)]">{fu.notes}</p>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--aja-text-muted)]">
                      {agentName(fu.ownerAgentId)} · {fu.priority}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-bg)]/60 font-mono text-[11px] text-[var(--aja-text-subtle)] uppercase">
              <tr>
                <th className="px-4 py-3">Task / Lead</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Schedule</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Notes / Outcome</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {activeList.map((fu) => (
                <tr key={fu.id} className="hover:bg-[var(--aja-bg)]/40">
                  <td className="px-4 py-3 font-mono">
                    <p className="font-medium text-[var(--aja-text)]">{fu.followUpId}</p>
                    <p className="text-[11px] text-[var(--aja-text-subtle)]">
                      {fu.leadId} · {fu.priority}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-medium text-[var(--aja-text)]">
                    {customerName(fu.customerId)}
                  </td>
                  <td className="px-4 py-3 text-[var(--aja-text-muted)]">
                    {FOLLOW_UP_CATEGORY_LABELS[fu.category]}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums">
                    <p className="text-[var(--aja-text)]">{fu.scheduledDate}</p>
                    <p className="text-[11px] text-[var(--aja-text-subtle)]">
                      {fu.scheduledTime} {fu.rescheduleCount > 0 ? `· Resched ×${fu.rescheduleCount}` : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-[var(--aja-text-muted)]">{agentName(fu.ownerAgentId)}</td>
                  <td className="max-w-[260px] px-4 py-3">
                    <p className="text-[var(--aja-text)]">{fu.notes}</p>
                    {fu.outcome && (
                      <p className="mt-0.5 text-[11px] text-[var(--aja-success)]">Outcome: {fu.outcome}</p>
                    )}
                    {fu.nextActionRecommendation && (
                      <p className="text-[11px] text-[var(--aja-accent)]">
                        Next: {fu.nextActionRecommendation}
                      </p>
                    )}
                    {fu.cancellationReason && (
                      <p className="text-[11px] text-red-400">Cancelled: {fu.cancellationReason}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {fu.status === 'SCHEDULED' || fu.status === 'RESCHEDULED' ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveAction({ type: 'COMPLETE', record: fu });
                            setOutcomeText('');
                            setNextActionText('');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[#1E7E5A]/50 px-2 py-1 text-[11px] text-[var(--aja-success)] hover:bg-[#1E7E5A]/15"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Complete
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveAction({ type: 'RESCHEDULE', record: fu });
                            setReschedDate(fu.scheduledDate);
                            setReschedTime(fu.scheduledTime);
                            setReasonText('');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[var(--aja-border-strong)] px-2 py-1 text-[11px] text-[var(--aja-text-muted)] hover:text-[var(--aja-text)]"
                        >
                          <RefreshCw className="h-3 w-3" /> Reschedule
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveAction({ type: 'CANCEL', record: fu });
                            setReasonText('');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-red-500/40 px-2 py-1 text-[11px] text-red-400 hover:bg-red-500/10"
                        >
                          <XCircle className="h-3 w-3" /> Cancel
                        </button>
                      </div>
                    ) : (
                      <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">{fu.status}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Inline Action Drawer for Complete / Reschedule / Cancel */}
      {activeAction && (
        <form
          onSubmit={handleActionSubmit}
          className="rounded-lg border border-[var(--aja-accent)]/50 bg-[var(--aja-surface)] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--aja-text)]">
              {activeAction.type === 'COMPLETE'
                ? `Complete Follow-up ${activeAction.record.followUpId}`
                : activeAction.type === 'RESCHEDULE'
                ? `Reschedule Follow-up ${activeAction.record.followUpId}`
                : `Cancel Follow-up ${activeAction.record.followUpId}`}
            </h3>
            <button
              type="button"
              onClick={() => setActiveAction(null)}
              className="text-xs text-[var(--aja-text-muted)] hover:text-[var(--aja-text)]"
            >
              Close
            </button>
          </div>

          {activeAction.type === 'COMPLETE' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Call / Outreach Outcome *</label>
                <input
                  type="text"
                  required
                  value={outcomeText}
                  onChange={(e) => setOutcomeText(e.target.value)}
                  placeholder="Customer confirmed interest in East-facing 200 sq yd plot"
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Next Action Recommendation</label>
                <input
                  type="text"
                  value={nextActionText}
                  onChange={(e) => setNextActionText(e.target.value)}
                  placeholder="Schedule weekend site visit"
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
                />
              </div>
            </div>
          )}

          {activeAction.type === 'RESCHEDULE' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">New Date *</label>
                <input
                  type="date"
                  required
                  value={reschedDate}
                  onChange={(e) => setReschedDate(e.target.value)}
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">New Time *</label>
                <input
                  type="time"
                  required
                  value={reschedTime}
                  onChange={(e) => setReschedTime(e.target.value)}
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Reason *</label>
                <input
                  type="text"
                  required
                  value={reasonText}
                  onChange={(e) => setReasonText(e.target.value)}
                  placeholder="Customer requested afternoon callback"
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
                />
              </div>
            </div>
          )}

          {activeAction.type === 'CANCEL' && (
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Cancellation Reason *</label>
              <input
                type="text"
                required
                value={reasonText}
                onChange={(e) => setReasonText(e.target.value)}
                placeholder="Customer postponed plot search indefinitely"
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActiveAction(null)}
              className="rounded-md border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs text-[var(--aja-text-muted)]"
            >
              Back
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--aja-accent-fg)]"
            >
              Confirm Update
            </button>
          </div>
        </form>
      )}

      {/* Approved Communication Templates & External Provider Adapters */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--aja-border)] pb-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[var(--aja-accent)]" />
              <h3 className="text-sm font-semibold text-[var(--aja-text)]">
                Approved Communication Templates ({CRM_COMMUNICATION_TEMPLATES.length})
              </h3>
            </div>
            <select
              aria-label="Preview customer context"
              value={templateCustomer?.customerId ?? ''}
              onChange={(e) => {
                setTemplateCustomerId(e.target.value);
                setDispatchFeedback(null);
              }}
              className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
            >
              {visibleCustomers.map((c) => (
                <option key={c.customerId} value={c.customerId}>
                  {c.customerId} · {c.fullName}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              {CRM_COMMUNICATION_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setSelectedTemplateId(tpl.id);
                    setDispatchFeedback(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                    tpl.id === selectedTemplate.id
                      ? 'border-[var(--aja-accent)] bg-[var(--aja-accent)]/10 text-[var(--aja-text)]'
                      : 'border-[var(--aja-border)] bg-[var(--aja-bg)]/50 text-[var(--aja-text-muted)] hover:text-[var(--aja-text)]'
                  }`}
                >
                  <span className="truncate font-medium">{tpl.name}</span>
                  <span className="ml-2 font-mono text-[10px] text-[var(--aja-accent)]">{tpl.channel}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-col justify-between rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] p-4 space-y-3">
              <div className="space-y-2">
                <p className="font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">
                  Channel: {selectedTemplate.channel} · Approved Wording
                </p>
                {renderedTemplate.subject && (
                  <p className="text-xs font-semibold text-[var(--aja-text)]">
                    Subject: {renderedTemplate.subject}
                  </p>
                )}
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--aja-text-muted)]">
                  {renderedTemplate.body}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--aja-border)] pt-3">
                <button
                  type="button"
                  onClick={handleCopyRendered}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs text-[var(--aja-text)] hover:border-[var(--aja-accent)]"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy Text
                </button>
                <button
                  type="button"
                  onClick={handleDispatchAttempt}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--aja-accent-fg)]"
                >
                  <Send className="h-3.5 w-3.5" /> Test {selectedTemplate.channel} Adapter
                </button>
              </div>

              {copiedNotice && <p className="text-[11px] text-[var(--aja-success)]">{copiedNotice}</p>}
              {dispatchFeedback && (
                <div className="rounded border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-300">
                  <p className="font-mono font-semibold">{dispatchFeedback.status}</p>
                  <p className="mt-0.5">{dispatchFeedback.message}</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* External Provider Configuration Status Panel */}
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 lg:col-span-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-[var(--aja-border)] pb-3">
            <ShieldAlert className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-[var(--aja-text)]">External Provider Adapters</h3>
          </div>
          <p className="text-xs leading-relaxed text-[var(--aja-text-muted)]">
            AJA Real Estate never simulates SMS, WhatsApp, or transactional email delivery. Live external delivery requires configured backend provider credentials and explicit customer channel consent.
          </p>
          <div className="space-y-2.5">
            {adapters.map((adapter) => (
              <div
                key={adapter.channel}
                className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] p-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[var(--aja-text)]">{adapter.providerName}</span>
                  <span className="font-mono text-[10px] text-amber-400">
                    {adapter.isConfigured() ? 'CONFIGURED' : 'NOT CONFIGURED'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--aja-text-subtle)]">
                  Channel: {adapter.channel} · Consent gate active
                </p>
              </div>
            ))}
          </div>
          {templateCustomer && (
            <div className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)]/60 p-3 text-[11px] text-[var(--aja-text-muted)]">
              <div className="flex items-center gap-1.5 font-medium text-[var(--aja-text)]">
                <AlertTriangle className="h-3.5 w-3.5 text-[var(--aja-accent)]" />
                Consent Status: {templateCustomer.fullName}
              </div>
              <p className="mt-1 font-mono text-[10px]">
                Phone: {templateCustomer.consent.phoneAllowed ? 'YES' : 'NO'} · WhatsApp:{' '}
                {templateCustomer.consent.whatsappAllowed ? 'YES' : 'NO'} · SMS:{' '}
                {templateCustomer.consent.smsAllowed ? 'YES' : 'NO'} · Email:{' '}
                {templateCustomer.consent.emailAllowed ? 'YES' : 'NO'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
