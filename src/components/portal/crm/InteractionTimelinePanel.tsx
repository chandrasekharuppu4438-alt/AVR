import React, { useMemo, useState } from 'react';
import {
  Clock,
  FileText,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useCrmStore } from '../../../context/CrmContext';
import { CustomerInteractionType } from '../../../types/crm';
import {
  filterAuditLogsForRole,
  filterCustomersForRole,
  filterInteractionsForRole,
  filterLeadsForRole,
  getCrmCapabilities,
} from '../../../lib/crm/crmPermissions';

const INTERACTION_TYPE_LABELS: Record<CustomerInteractionType, string> = {
  CUSTOMER_REGISTERED: 'Customer Registered',
  ENQUIRY_RECEIVED: 'Enquiry Received',
  LEAD_CREATED: 'Lead Created',
  LEAD_ASSIGNED: 'Lead Assigned',
  LEAD_REASSIGNED: 'Lead Reassigned',
  AGENT_CONTACT: 'Agent Contact',
  REQUIREMENT_UPDATED: 'Requirement Updated',
  PROPERTY_VIEWED_CRM: 'Property Viewed (CRM)',
  FOLLOW_UP_SCHEDULED: 'Follow-up Scheduled',
  FOLLOW_UP_COMPLETED: 'Follow-up Completed',
  SITE_VISIT_SCHEDULED: 'Site Visit Scheduled',
  SITE_VISIT_COMPLETED: 'Site Visit Completed',
  NEGOTIATION_STARTED: 'Negotiation Started',
  BOOKING_INITIATED: 'Booking Initiated',
  BOOKING_VERIFIED: 'Booking Verified',
  LEAD_LOST: 'Lead Lost',
  PROFILE_ARCHIVED: 'Profile Archived',
  PROFILE_RESTORED: 'Profile Restored',
};

const LOGGABLE_TYPES: CustomerInteractionType[] = [
  'AGENT_CONTACT',
  'PROPERTY_VIEWED_CRM',
  'REQUIREMENT_UPDATED',
  'NEGOTIATION_STARTED',
  'BOOKING_INITIATED',
];

export function InteractionTimelinePanel() {
  const { activeRole, activeMemberId, members } = useAjaStore();
  const {
    customers,
    enrichedLeads,
    interactions,
    crmAuditLogs,
    customerSelfId,
    logCustomerInteraction,
  } = useCrmStore();

  const caps = getCrmCapabilities(activeRole);

  const visibleCustomers = useMemo(
    () => filterCustomersForRole(customers, activeRole, activeMemberId, members, customerSelfId),
    [customers, activeRole, activeMemberId, members, customerSelfId]
  );
  const visibleCustomerIds = useMemo(
    () => new Set(visibleCustomers.map((c) => c.customerId)),
    [visibleCustomers]
  );
  const visibleLeads = useMemo(
    () => filterLeadsForRole(enrichedLeads, activeRole, activeMemberId, members),
    [enrichedLeads, activeRole, activeMemberId, members]
  );
  const visibleInteractions = useMemo(
    () => filterInteractionsForRole(interactions, activeRole, visibleCustomerIds),
    [interactions, activeRole, visibleCustomerIds]
  );
  const visibleAudits = useMemo(
    () => filterAuditLogsForRole(crmAuditLogs, activeRole, activeMemberId, members),
    [crmAuditLogs, activeRole, activeMemberId, members]
  );

  const [subTab, setSubTab] = useState<'TIMELINE' | 'AUDIT'>('TIMELINE');
  const [customerFilter, setCustomerFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState<CustomerInteractionType | 'ALL'>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Log interaction form
  const [showLogForm, setShowLogForm] = useState(false);
  const [formCustomerId, setFormCustomerId] = useState(visibleCustomers[0]?.customerId ?? '');
  const [formLeadId, setFormLeadId] = useState('');
  const [formType, setFormType] = useState<CustomerInteractionType>('AGENT_CONTACT');
  const [formSummary, setFormSummary] = useState('');
  const [formInternalNotes, setFormInternalNotes] = useState('');
  const [formCustomerNote, setFormCustomerNote] = useState('');
  const [formCustomerVisible, setFormCustomerVisible] = useState(false);
  const [formAttachmentRef, setFormAttachmentRef] = useState('');
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const customerName = (id: string) => customers.find((c) => c.customerId === id)?.fullName ?? id;

  const filteredTimeline = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleInteractions
      .filter((item) => {
        if (customerFilter !== 'ALL' && item.customerId !== customerFilter) return false;
        if (typeFilter !== 'ALL' && item.type !== typeFilter) return false;
        if (dateFrom && item.timestamp.slice(0, 10) < dateFrom) return false;
        if (q) {
          const hay = `${item.interactionId} ${item.customerId} ${customerName(item.customerId)} ${item.summary} ${item.actorName} ${item.internalNotes ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [visibleInteractions, customerFilter, typeFilter, dateFrom, searchQuery, customers]);

  const handleLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = logCustomerInteraction({
      customerId: formCustomerId,
      leadId: formLeadId || undefined,
      type: formType,
      summary: formSummary,
      internalNotes: formInternalNotes || undefined,
      customerVisibleNote: formCustomerVisible ? formCustomerNote : undefined,
      customerVisibleAuthorized: formCustomerVisible && Boolean(formCustomerNote.trim()),
      attachmentRefs: formAttachmentRef.trim() ? [formAttachmentRef.trim()] : undefined,
    });
    if (!res.ok) {
      setBanner({ tone: 'err', text: res.error ?? 'Failed to record interaction.' });
      return;
    }
    setFormSummary('');
    setFormInternalNotes('');
    setFormCustomerNote('');
    setFormCustomerVisible(false);
    setFormAttachmentRef('');
    setShowLogForm(false);
    setBanner({
      tone: 'ok',
      text: `Immutable interaction ${res.data?.interactionId} appended to customer journey timeline.`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-medium text-[var(--aja-text)]">
            Customer Interaction History & CRM Audit Trail
          </h2>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            Immutable chronological activity timeline separating internal staff notes from authorized customer-visible updates, paired with a read-only CRM audit ledger.
          </p>
        </div>
        {caps.canViewInternalNotes && (
          <button
            type="button"
            onClick={() => setShowLogForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--aja-accent-fg)] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            {showLogForm ? 'Close Form' : 'Log Customer Interaction'}
          </button>
        )}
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

      {/* Sub-view switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] pb-3">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('TIMELINE')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${
              subTab === 'TIMELINE'
                ? 'bg-[var(--aja-accent)] text-[var(--aja-accent-fg)]'
                : 'border border-[var(--aja-border)] bg-[var(--aja-surface)] text-[var(--aja-text-muted)]'
            }`}
          >
            Journey Timeline ({visibleInteractions.length})
          </button>
          {caps.auditHistoryScope !== 'NONE' && (
            <button
              type="button"
              onClick={() => setSubTab('AUDIT')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${
                subTab === 'AUDIT'
                  ? 'bg-[var(--aja-accent)] text-[var(--aja-accent-fg)]'
                  : 'border border-[var(--aja-border)] bg-[var(--aja-surface)] text-[var(--aja-text-muted)]'
              }`}
            >
              Immutable CRM Audit Trail ({visibleAudits.length})
            </button>
          )}
        </div>
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--aja-text-subtle)]">
          <Lock className="h-3.5 w-3.5 text-[var(--aja-accent)]" />
          Append-Only · No Hard Deletes
        </span>
      </div>

      {/* Log New Interaction Form */}
      {showLogForm && caps.canViewInternalNotes && (
        <form
          onSubmit={handleLogSubmit}
          className="rounded-lg border border-[var(--aja-accent)]/40 bg-[var(--aja-surface)] p-5 space-y-3.5"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Customer *</label>
              <select
                required
                value={formCustomerId}
                onChange={(e) => setFormCustomerId(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                {visibleCustomers.map((c) => (
                  <option key={c.customerId} value={c.customerId}>
                    {c.customerId} · {c.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Linked Lead</label>
              <select
                value={formLeadId}
                onChange={(e) => setFormLeadId(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                <option value="">General Customer Event</option>
                {visibleLeads
                  .filter((l) => !formCustomerId || l.meta.customerId === formCustomerId)
                  .map((l) => (
                    <option key={l.leadId} value={l.leadId}>
                      {l.leadId} · {l.meta.crmStage}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Interaction Type *</label>
              <select
                value={formType}
                onChange={(e) => setFormType(e.target.value as CustomerInteractionType)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                {LOGGABLE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {INTERACTION_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Activity Summary *</label>
            <input
              type="text"
              required
              value={formSummary}
              onChange={(e) => setFormSummary(e.target.value)}
              placeholder="Discussed corner plot pricing and RERA verification checklist"
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Internal Staff Notes (Never exposed to Customer)
              </label>
              <textarea
                rows={2}
                value={formInternalNotes}
                onChange={(e) => setFormInternalNotes(e.target.value)}
                placeholder="Internal context for advisor & manager handoff"
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              />
            </div>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs text-[var(--aja-text)]">
                <input
                  type="checkbox"
                  checked={formCustomerVisible}
                  onChange={(e) => setFormCustomerVisible(e.target.checked)}
                  className="accent-[var(--aja-accent)]"
                />
                Authorize customer-visible summary note
              </label>
              {formCustomerVisible && (
                <textarea
                  rows={2}
                  value={formCustomerNote}
                  onChange={(e) => setFormCustomerNote(e.target.value)}
                  placeholder="Note explicitly approved for display in the Customer Portal"
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
                />
              )}
              <input
                type="text"
                value={formAttachmentRef}
                onChange={(e) => setFormAttachmentRef(e.target.value)}
                placeholder="Optional attachment reference (e.g. layout-brochure-v2.pdf)"
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-1.5 text-xs text-[var(--aja-text)]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowLogForm(false)}
              className="rounded-md border border-[var(--aja-border-strong)] px-3.5 py-2 text-xs text-[var(--aja-text-muted)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-accent)] px-4 py-2 text-xs font-semibold text-[var(--aja-accent-fg)]"
            >
              Append Interaction Record
            </button>
          </div>
        </form>
      )}

      {subTab === 'TIMELINE' ? (
        <div className="space-y-4">
          {/* Timeline Filters */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[var(--aja-text-subtle)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notes, actor, ID..."
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] py-2 pr-3 pl-8 text-xs text-[var(--aja-text)]"
              />
            </div>
            <select
              aria-label="Filter timeline by customer"
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
              className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-3 py-2 text-xs text-[var(--aja-text)]"
            >
              <option value="ALL">All Authorized Customers</option>
              {visibleCustomers.map((c) => (
                <option key={c.customerId} value={c.customerId}>
                  {c.customerId} · {c.fullName}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter timeline by activity type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as CustomerInteractionType | 'ALL')}
              className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-3 py-2 text-xs text-[var(--aja-text)]"
            >
              <option value="ALL">All 18 Activity Types</option>
              {(Object.keys(INTERACTION_TYPE_LABELS) as CustomerInteractionType[]).map((t) => (
                <option key={t} value={t}>
                  {INTERACTION_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
            <input
              type="date"
              aria-label="Filter from date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
            />
          </div>

          {filteredTimeline.length === 0 ? (
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-8 text-center">
              <Clock className="mx-auto h-6 w-6 text-[var(--aja-text-subtle)]" />
              <p className="mt-2 text-sm font-medium text-[var(--aja-text)]">No matching interactions</p>
              <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
                Adjust filters or log a new customer interaction to record timeline events.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--aja-border)] rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
              {filteredTimeline.map((item) => (
                <div key={item.id} className="p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-[var(--aja-accent)]">
                        {INTERACTION_TYPE_LABELS[item.type]}
                      </span>
                      <span className="text-[var(--aja-text-subtle)]">·</span>
                      <span className="font-medium text-[var(--aja-text)]">
                        {customerName(item.customerId)} ({item.customerId})
                      </span>
                      {item.leadId && (
                        <>
                          <span className="text-[var(--aja-text-subtle)]">·</span>
                          <span className="font-mono text-[11px] text-[var(--aja-text-muted)]">{item.leadId}</span>
                        </>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-[var(--aja-text-subtle)] tabular-nums">
                      {item.timestamp.replace('T', ' ').slice(0, 16)}
                    </span>
                  </div>

                  <p className="text-xs text-[var(--aja-text)]">{item.summary}</p>

                  {(item.previousValue || item.newValue) && (
                    <p className="font-mono text-[11px] text-[var(--aja-text-muted)]">
                      Transition: {item.previousValue ?? '—'} → {item.newValue ?? '—'}
                      {item.reason ? ` · Reason: ${item.reason}` : ''}
                    </p>
                  )}

                  {caps.canViewInternalNotes && item.internalNotes && (
                    <div className="rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-3 py-2 text-[11px] text-[var(--aja-text-muted)]">
                      <span className="font-mono text-[10px] text-amber-400 uppercase">Internal Staff Note: </span>
                      {item.internalNotes}
                    </div>
                  )}

                  {item.customerVisibleAuthorized && item.customerVisibleNote && (
                    <div className="rounded border border-[#1E7E5A]/30 bg-[#1E7E5A]/10 px-3 py-2 text-[11px] text-[var(--aja-success)]">
                      <span className="font-mono text-[10px] uppercase">Customer-Visible Update: </span>
                      {item.customerVisibleNote}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-1 font-mono text-[10px] text-[var(--aja-text-subtle)]">
                    <span className="inline-flex items-center gap-1">
                      <UserCheck className="h-3 w-3" />
                      {item.actorName} ({item.actorRole})
                    </span>
                    <span>{item.interactionId}</span>
                    {item.attachmentRefs && item.attachmentRefs.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-[var(--aja-accent)]">
                        <FileText className="h-3 w-3" />
                        {item.attachmentRefs.join(', ')}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
          {visibleAudits.length === 0 ? (
            <div className="p-8 text-center">
              <ShieldCheck className="mx-auto h-6 w-6 text-[var(--aja-text-subtle)]" />
              <p className="mt-2 text-sm font-medium text-[var(--aja-text)]">No CRM audit entries yet</p>
              <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
                CRM actions (profile edits, lead capture, assignments, stage transitions, follow-ups, site visits, and CSV imports) are automatically written to this immutable ledger.
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-bg)]/60 font-mono text-[11px] text-[var(--aja-text-subtle)] uppercase">
                <tr>
                  <th className="px-4 py-3">Audit ID / Time</th>
                  <th className="px-4 py-3">Actor & Role</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Change / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]">
                {visibleAudits.map((aud) => (
                  <tr key={aud.id}>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      <p className="text-[var(--aja-text)]">{aud.auditId}</p>
                      <p className="text-[10px] text-[var(--aja-text-subtle)]">
                        {aud.timestamp.replace('T', ' ').slice(0, 16)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[var(--aja-text)]">{aud.actorName}</p>
                      <p className="font-mono text-[10px] text-[var(--aja-text-subtle)]">{aud.actorRole}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--aja-accent)]">{aud.action}</td>
                    <td className="px-4 py-3 font-mono text-[var(--aja-text-muted)]">
                      {aud.targetType} · {aud.targetId}
                    </td>
                    <td className="px-4 py-3 text-[var(--aja-text-muted)]">
                      {aud.previousValue || aud.newValue
                        ? `${aud.previousValue ?? '—'} → ${aud.newValue ?? '—'}`
                        : '—'}
                      {aud.reason ? ` (${aud.reason})` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
