import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  CalendarClock,
  FileUp,
  GitBranch,
  History,
  Kanban,
  MapPin,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useCrmStore } from '../../../context/CrmContext';
import {
  filterCustomersForRole,
  filterFollowUpsForRole,
  filterInteractionsForRole,
  filterLeadsForRole,
  filterSiteVisitsForRole,
  getCrmCapabilities,
} from '../../../lib/crm/crmPermissions';
import { SITE_VISIT_STATUS_LABELS } from '../../../lib/crm/crmSiteVisits';
import { CustomersPanel } from './CustomersPanel';
import { LeadsCapturePanel } from './LeadsCapturePanel';
import { AssignmentPanel } from './AssignmentPanel';
import { SalesPipelinePanel } from './SalesPipelinePanel';
import { FollowUpsCommsPanel } from './FollowUpsCommsPanel';
import { SiteVisitsPanel } from './SiteVisitsPanel';
import { InteractionTimelinePanel } from './InteractionTimelinePanel';
import { CrmAnalyticsPanel } from './CrmAnalyticsPanel';
import { CrmCsvImportModal } from './CrmCsvImportModal';

type CrmSubView =
  | 'customers'
  | 'leads'
  | 'assignment'
  | 'pipeline'
  | 'followups'
  | 'sitevisits'
  | 'timeline'
  | 'analytics';

export function CrmHubTab() {
  const { activeRole, activeMemberId, members, ventures } = useAjaStore();
  const {
    customers,
    enrichedLeads,
    followUps,
    siteVisits,
    interactions,
    crmNotifications,
    customerSelfId,
    markCrmNotificationRead,
    markAllCrmNotificationsRead,
    scheduleSiteVisit,
    updateCustomerConsent,
  } = useCrmStore();

  const caps = getCrmCapabilities(activeRole);

  const [subView, setSubView] = useState<CrmSubView>('leads');
  const [globalQuery, setGlobalQuery] = useState('');
  const [showNotifDrawer, setShowNotifDrawer] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importEntityType, setImportEntityType] = useState<'CUSTOMER' | 'LEAD'>('CUSTOMER');

  // Customer Portal Self-Service state (only used when activeRole === 'CUSTOMER')
  const [reqVentureId, setReqVentureId] = useState(ventures[0]?.id ?? '');
  const [reqDate, setReqDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reqTime, setReqTime] = useState('11:00');
  const [reqNotes, setReqNotes] = useState('');
  const [selfBanner, setSelfBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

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
  const visibleVisits = useMemo(
    () => filterSiteVisitsForRole(siteVisits, activeRole, activeMemberId, members, customerSelfId),
    [siteVisits, activeRole, activeMemberId, members, customerSelfId]
  );

  const visibleNotifs = useMemo(() => {
    if (activeRole === 'CHAIRMAN' || activeRole === 'SENIOR_MANAGEMENT') {
      return crmNotifications;
    }
    return crmNotifications.filter((n) => n.recipientMemberId === activeMemberId);
  }, [crmNotifications, activeRole, activeMemberId]);

  const unreadNotifs = visibleNotifs.filter((n) => !n.read).length;

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (q.length < 2) return null;
    return {
      customers: visibleCustomers
        .filter((c) => `${c.customerId} ${c.fullName} ${c.mobile} ${c.email} ${c.city}`.toLowerCase().includes(q))
        .slice(0, 5),
      leads: visibleLeads
        .filter((l) => `${l.leadId} ${l.customerName} ${l.mobile} ${l.meta.crmStage} ${l.meta.crmSource}`.toLowerCase().includes(q))
        .slice(0, 5),
      visits: visibleVisits
        .filter((v) => `${v.visitId} ${v.visitDate} ${v.plotNumber ?? ''} ${v.meetingPoint}`.toLowerCase().includes(q))
        .slice(0, 5),
    };
  }, [globalQuery, visibleCustomers, visibleLeads, visibleVisits]);

  // ============================================================================
  // Customer Role Strict Self-Service View (Zero internal CRM leakage)
  // ============================================================================
  if (activeRole === 'CUSTOMER') {
    const selfProfile = visibleCustomers[0];
    const selfVisibleIds = new Set(selfProfile ? [selfProfile.customerId] : []);
    const selfUpdates = filterInteractionsForRole(interactions, 'CUSTOMER', selfVisibleIds);
    const defaultAdvisor =
      members.find((m) => m.memberId === selfProfile?.assignedAgentId && m.accountStatus === 'ACTIVE') ??
      members.find((m) => m.accountStatus === 'ACTIVE' && m.role !== 'CUSTOMER' && m.rank !== 'CC');

    const handleRequestVisit = (e: React.FormEvent) => {
      e.preventDefault();
      if (!selfProfile || !defaultAdvisor) return;
      const res = scheduleSiteVisit({
        customerId: selfProfile.customerId,
        ventureId: reqVentureId,
        assignedAgentId: defaultAdvisor.memberId,
        visitDate: reqDate,
        visitTime: reqTime,
        meetingPoint: 'Venture Main Gate Reception',
        instructions: reqNotes.trim() || 'Customer requested guided site visit via portal.',
      });
      if (!res.ok) {
        setSelfBanner({ tone: 'err', text: res.error ?? 'Could not submit site visit request.' });
        return;
      }
      setReqNotes('');
      setSelfBanner({
        tone: 'ok',
        text: `Site visit request ${res.data?.visitId} submitted for ${reqDate} at ${reqTime}. Our advisor will confirm shortly.`,
      });
    };

    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-3xl font-medium text-[var(--aja-text)]">
            My Requests & Site Visits
          </h1>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            View your communication preferences, request a guided venture site visit, and review authorized updates from your AJA Real Estate advisor.
          </p>
        </div>

        <div className="flex items-start gap-2.5 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface)] px-4 py-2.5 text-xs text-[var(--aja-text-muted)]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--aja-accent)]" />
          <span>
            <strong className="text-[var(--aja-text)]">Customer Privacy Isolation:</strong> You only see your own profile, site visit schedule, and explicitly authorized customer updates. Internal CRM notes, other customers, and operational audit trails are never exposed here.
          </span>
        </div>

        {selfBanner && (
          <div
            className={`rounded-md border px-3.5 py-2.5 text-xs ${
              selfBanner.tone === 'ok'
                ? 'border-[#1E7E5A]/40 bg-[#1E7E5A]/10 text-[var(--aja-success)]'
                : 'border-red-500/40 bg-red-500/10 text-red-400'
            }`}
          >
            {selfBanner.text}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Own Profile & Consent */}
          <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--aja-text)]">My Contact & Communication Consent</h2>
            {selfProfile ? (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-[var(--aja-text-subtle)]">Name</span>
                    <p className="font-medium text-[var(--aja-text)]">{selfProfile.fullName}</p>
                  </div>
                  <div>
                    <span className="text-[var(--aja-text-subtle)]">Customer ID</span>
                    <p className="font-mono text-[var(--aja-accent)]">{selfProfile.customerId}</p>
                  </div>
                  <div>
                    <span className="text-[var(--aja-text-subtle)]">Mobile</span>
                    <p className="font-mono text-[var(--aja-text)]">{selfProfile.mobile}</p>
                  </div>
                  <div>
                    <span className="text-[var(--aja-text-subtle)]">Email</span>
                    <p className="text-[var(--aja-text)]">{selfProfile.email || '—'}</p>
                  </div>
                </div>

                <div className="border-t border-[var(--aja-border)] pt-3 space-y-2">
                  <p className="font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">
                    Channel Consent Preferences
                  </p>
                  <div className="flex flex-wrap gap-4">
                    {(
                      [
                        { key: 'phoneAllowed', label: 'Phone' },
                        { key: 'whatsappAllowed', label: 'WhatsApp' },
                        { key: 'smsAllowed', label: 'SMS' },
                        { key: 'emailAllowed', label: 'Email' },
                      ] as const
                    ).map((ch) => (
                      <label key={ch.key} className="flex items-center gap-1.5 text-xs text-[var(--aja-text)]">
                        <input
                          type="checkbox"
                          checked={selfProfile.consent[ch.key]}
                          onChange={(e) =>
                            updateCustomerConsent(selfProfile.customerId, { [ch.key]: e.target.checked })
                          }
                          className="accent-[var(--aja-accent)]"
                        />
                        {ch.label}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--aja-text-muted)]">No customer profile linked yet.</p>
            )}
          </div>

          {/* Request Site Visit Form */}
          <form
            onSubmit={handleRequestVisit}
            className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold text-[var(--aja-text)]">Request a Guided Site Visit</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Venture *</label>
                <select
                  value={reqVentureId}
                  onChange={(e) => setReqVentureId(e.target.value)}
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
                >
                  {ventures.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} — {v.location}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Preferred Date *</label>
                <input
                  type="date"
                  required
                  value={reqDate}
                  onChange={(e) => setReqDate(e.target.value)}
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Preferred Time *</label>
                <input
                  type="time"
                  required
                  value={reqTime}
                  onChange={(e) => setReqTime(e.target.value)}
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Special Requests</label>
                <input
                  type="text"
                  value={reqNotes}
                  onChange={(e) => setReqNotes(e.target.value)}
                  placeholder="Preferred plot facing, family visit count, pickup notes..."
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
                />
              </div>
            </div>
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-accent)] px-4 py-2 text-xs font-semibold text-[var(--aja-accent-fg)]"
            >
              Submit Site Visit Request
            </button>
          </form>
        </div>

        {/* Own Site Visits */}
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--aja-text)]">
            My Scheduled Site Visits ({visibleVisits.length})
          </h2>
          {visibleVisits.length === 0 ? (
            <p className="text-xs text-[var(--aja-text-muted)]">
              You have no site visits scheduled yet. Submit a request above to arrange a guided inspection.
            </p>
          ) : (
            <div className="divide-y divide-[var(--aja-border)] text-xs">
              {visibleVisits.map((v) => (
                <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <span className="font-mono font-medium text-[var(--aja-accent)]">{v.visitId}</span>
                    <span className="mx-2 text-[var(--aja-text-subtle)]">·</span>
                    <span className="text-[var(--aja-text)]">
                      {ventures.find((vn) => vn.id === v.ventureId)?.name ?? v.ventureId}
                    </span>
                    <span className="mx-2 text-[var(--aja-text-subtle)]">·</span>
                    <span className="font-mono text-[var(--aja-text-muted)]">
                      {v.visitDate} {v.visitTime}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[var(--aja-text)]">
                    {SITE_VISIT_STATUS_LABELS[v.status]}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Authorized Customer-Visible Updates */}
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--aja-text)]">
            Authorized Advisor Updates ({selfUpdates.length})
          </h2>
          {selfUpdates.length === 0 ? (
            <p className="text-xs text-[var(--aja-text-muted)]">
              No advisor updates published to your portal yet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--aja-border)] text-xs">
              {selfUpdates.map((u) => (
                <div key={u.id} className="py-2.5">
                  <p className="text-[var(--aja-text)]">{u.customerVisibleNote}</p>
                  <p className="mt-0.5 font-mono text-[10px] text-[var(--aja-text-subtle)]">
                    {u.actorName} · {u.timestamp.replace('T', ' ').slice(0, 16)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // Staff CRM Hub (Chairman, Senior Management, Manager, Agent)
  // ============================================================================
  const navTabs: {
    id: CrmSubView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
    visible: boolean;
  }[] = [
    { id: 'customers', label: 'Customers', icon: Users, count: visibleCustomers.filter((c) => !c.archived).length, visible: true },
    { id: 'leads', label: 'Leads & Capture', icon: UserPlus, count: visibleLeads.length, visible: true },
    { id: 'assignment', label: 'Assignment', icon: GitBranch, visible: caps.canAssignLeads },
    { id: 'pipeline', label: 'Sales Pipeline', icon: Kanban, visible: true },
    { id: 'followups', label: 'Follow-ups', icon: CalendarClock, count: visibleFollowUps.filter((f) => f.status === 'SCHEDULED' || f.status === 'RESCHEDULED').length, visible: caps.followUpScope !== 'NONE' },
    { id: 'sitevisits', label: 'Site Visits', icon: MapPin, count: visibleVisits.length, visible: true },
    { id: 'timeline', label: 'Timeline & Audit', icon: History, visible: true },
    { id: 'analytics', label: 'CRM Analytics', icon: BarChart3, visible: caps.analyticsScope !== 'NONE' },
  ];

  const activeSafeSubView: CrmSubView =
    subView === 'assignment' && !caps.canAssignLeads ? 'leads' : subView;

  return (
    <div className="space-y-6">
      {/* Top CRM Hub Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--aja-border)] pb-4">
        <div>
          <h1 className="font-display text-3xl font-medium text-[var(--aja-text)]">
            Customer Management & Advanced CRM
          </h1>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            Chapter 6 Unified CRM · Role Scope: <span className="font-mono text-[var(--aja-accent)]">{activeRole}</span> ({caps.teamCrmScope.replace(/_/g, ' ')})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Role-Scoped Global CRM Search */}
          <div className="relative w-60 sm:w-72">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[var(--aja-text-subtle)]" />
            <input
              type="text"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Search customers, leads, visits..."
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] py-1.5 pr-7 pl-8 text-xs text-[var(--aja-text)] focus:border-[var(--aja-accent)] focus:outline-none"
            />
            {globalQuery && (
              <button
                type="button"
                onClick={() => setGlobalQuery('')}
                aria-label="Clear search"
                className="absolute top-2 right-2 text-[var(--aja-text-subtle)] hover:text-[var(--aja-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {caps.canImportExportCsv && (
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text)] hover:border-[var(--aja-accent)]"
            >
              <FileUp className="h-3.5 w-3.5 text-[var(--aja-accent)]" /> CSV Import
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowNotifDrawer((v) => !v)}
            className="relative inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text)] hover:border-[var(--aja-accent)]"
          >
            <Bell className="h-3.5 w-3.5 text-[var(--aja-accent)]" />
            <span>CRM Alerts</span>
            {unreadNotifs > 0 && (
              <span className="rounded bg-[var(--aja-accent)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--aja-accent-fg)] tabular-nums">
                {unreadNotifs}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Role-Scoped Global Search Results Popover */}
      {searchResults && (
        <div className="rounded-lg border border-[var(--aja-accent)]/50 bg-[var(--aja-surface)] p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-[var(--aja-accent)] uppercase">
              Role-Scoped Search Results for “{globalQuery}”
            </span>
            <button type="button" onClick={() => setGlobalQuery('')} className="text-[11px] underline">
              Close
            </button>
          </div>
          {searchResults.customers.length === 0 &&
          searchResults.leads.length === 0 &&
          searchResults.visits.length === 0 ? (
            <p className="text-[var(--aja-text-muted)]">No authorized CRM records matched your query.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <p className="font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">
                  Customers ({searchResults.customers.length})
                </p>
                {searchResults.customers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSubView('customers');
                      setGlobalQuery('');
                    }}
                    className="mt-1 block w-full rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-left hover:border-[var(--aja-accent)]"
                  >
                    <span className="font-medium text-[var(--aja-text)]">{c.fullName}</span>
                    <span className="block font-mono text-[10px] text-[var(--aja-text-subtle)]">
                      {c.customerId} · {c.mobile}
                    </span>
                  </button>
                ))}
              </div>
              <div>
                <p className="font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">
                  Leads ({searchResults.leads.length})
                </p>
                {searchResults.leads.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setSubView('pipeline');
                      setGlobalQuery('');
                    }}
                    className="mt-1 block w-full rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-left hover:border-[var(--aja-accent)]"
                  >
                    <span className="font-medium text-[var(--aja-text)]">{l.leadId} · {l.customerName}</span>
                    <span className="block font-mono text-[10px] text-[var(--aja-text-subtle)]">
                      {l.meta.crmStage.replace(/_/g, ' ')}
                    </span>
                  </button>
                ))}
              </div>
              <div>
                <p className="font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">
                  Site Visits ({searchResults.visits.length})
                </p>
                {searchResults.visits.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSubView('sitevisits');
                      setGlobalQuery('');
                    }}
                    className="mt-1 block w-full rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-left hover:border-[var(--aja-accent)]"
                  >
                    <span className="font-medium text-[var(--aja-text)]">{v.visitId} · {v.visitDate}</span>
                    <span className="block font-mono text-[10px] text-[var(--aja-text-subtle)]">
                      {v.visitTime} · {v.status}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* In-App CRM Notification Center Drawer */}
      {showNotifDrawer && (
        <div className="rounded-lg border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--aja-border)] pb-2.5">
            <div>
              <h3 className="text-xs font-semibold text-[var(--aja-text)]">
                In-App CRM Notification Center ({visibleNotifs.length})
              </h3>
              <p className="text-[11px] text-[var(--aja-text-muted)]">
                Channel: IN_APP only (externalDeliverySent: false — strictly separate from SMS, WhatsApp, and Email providers).
              </p>
            </div>
            <div className="flex items-center gap-2">
              {unreadNotifs > 0 && (
                <button
                  type="button"
                  onClick={markAllCrmNotificationsRead}
                  className="text-xs text-[var(--aja-accent)] hover:underline"
                >
                  Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNotifDrawer(false)}
                className="rounded p-1 text-[var(--aja-text-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          {visibleNotifs.length === 0 ? (
            <p className="text-xs text-[var(--aja-text-muted)]">
              No in-app CRM alerts yet. Assignments, follow-ups, site visit updates, and pipeline changes create alerts here.
            </p>
          ) : (
            <div className="max-h-56 divide-y divide-[var(--aja-border)] overflow-y-auto text-xs">
              {visibleNotifs.slice(0, 15).map((n) => (
                <div
                  key={n.id}
                  className={`flex items-start justify-between gap-3 py-2 ${
                    n.read ? 'opacity-65' : ''
                  }`}
                >
                  <div>
                    <p className="font-medium text-[var(--aja-text)]">
                      {n.title}{' '}
                      <span className="font-mono text-[10px] text-[var(--aja-accent)]">
                        [{n.channel}]
                      </span>
                    </p>
                    <p className="text-[11px] text-[var(--aja-text-muted)]">{n.message}</p>
                    <p className="font-mono text-[10px] text-[var(--aja-text-subtle)]">
                      {n.notificationId} · {n.createdAt.replace('T', ' ').slice(0, 16)}
                    </p>
                  </div>
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => markCrmNotificationRead(n.id)}
                      className="shrink-0 text-[11px] text-[var(--aja-accent)] hover:underline"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sub-module Navigation Bar */}
      <nav aria-label="CRM submodules" className="flex flex-wrap gap-1.5 border-b border-[var(--aja-border)] pb-3">
        {navTabs
          .filter((t) => t.visible)
          .map((t) => {
            const Icon = t.icon;
            const active = activeSafeSubView === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubView(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[var(--aja-accent)] text-[var(--aja-accent-fg)]'
                    : 'border border-[var(--aja-border)] bg-[var(--aja-surface)] text-[var(--aja-text-muted)] hover:text-[var(--aja-text)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{t.label}</span>
                {t.count !== undefined && (
                  <span
                    className={`ml-0.5 font-mono text-[10px] tabular-nums ${
                      active ? 'opacity-90' : 'text-[var(--aja-text-subtle)]'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
      </nav>

      {/* Active CRM Submodule Panel */}
      <div>
        {activeSafeSubView === 'customers' && (
          <CustomersPanel
            globalSearch={globalQuery}
            onOpenCsvImport={(entity) => {
              setImportEntityType(entity);
              setShowImportModal(true);
            }}
          />
        )}
        {activeSafeSubView === 'leads' && (
          <LeadsCapturePanel
            globalSearch={globalQuery}
            onOpenCsvImport={(entity) => {
              setImportEntityType(entity);
              setShowImportModal(true);
            }}
          />
        )}
        {activeSafeSubView === 'assignment' && caps.canAssignLeads && <AssignmentPanel />}
        {activeSafeSubView === 'pipeline' && <SalesPipelinePanel globalSearch={globalQuery} />}
        {activeSafeSubView === 'followups' && <FollowUpsCommsPanel />}
        {activeSafeSubView === 'sitevisits' && <SiteVisitsPanel />}
        {activeSafeSubView === 'timeline' && <InteractionTimelinePanel />}
        {activeSafeSubView === 'analytics' && <CrmAnalyticsPanel />}
      </div>

      {showImportModal && caps.canImportExportCsv && (
        <CrmCsvImportModal
          initialEntityType={importEntityType}
          onClose={() => setShowImportModal(false)}
        />
      )}
    </div>
  );
}
