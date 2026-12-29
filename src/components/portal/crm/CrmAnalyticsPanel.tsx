import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useCrmStore } from '../../../context/CrmContext';
import { CrmLeadSource } from '../../../types/crm';
import {
  CrmOperationalReportId,
  buildCrmOperationalReport,
  computeCrmAnalytics,
} from '../../../lib/crm/crmAnalytics';
import { CRM_LEAD_SOURCE_LABELS } from '../../../lib/crm/crmPipeline';
import {
  filterCustomersForRole,
  filterFollowUpsForRole,
  filterLeadsForRole,
  filterSiteVisitsForRole,
  getCrmCapabilities,
} from '../../../lib/crm/crmPermissions';
import { sanitizeCsvCell } from '../../../lib/crm/crmValidation';
import { exportToCsv } from '../../../lib/exportUtils';

const OPERATIONAL_REPORTS: { id: CrmOperationalReportId; label: string }[] = [
  { id: 'LEAD_SOURCE', label: 'Lead Source Report' },
  { id: 'LEAD_AGEING', label: 'Lead Ageing & SLA' },
  { id: 'AGENT_WORKLOAD', label: 'Agent Workload' },
  { id: 'FOLLOW_UP_COMPLETION', label: 'Follow-up Completion' },
  { id: 'SITE_VISIT', label: 'Site Visit Operations' },
  { id: 'CONVERSION', label: 'Lead Conversion' },
  { id: 'LOST_LEAD', label: 'Lost Lead Analysis' },
  { id: 'CUSTOMER_ACQUISITION', label: 'Customer Acquisition' },
];

export function CrmAnalyticsPanel() {
  const { activeRole, activeMemberId, members, ventures, bookings } = useAjaStore();
  const {
    customers,
    enrichedLeads,
    followUps,
    siteVisits,
    slaConfig,
    customerSelfId,
  } = useCrmStore();

  const caps = getCrmCapabilities(activeRole);

  const scopedCustomers = useMemo(
    () => filterCustomersForRole(customers, activeRole, activeMemberId, members, customerSelfId),
    [customers, activeRole, activeMemberId, members, customerSelfId]
  );
  const scopedLeads = useMemo(
    () => filterLeadsForRole(enrichedLeads, activeRole, activeMemberId, members),
    [enrichedLeads, activeRole, activeMemberId, members]
  );
  const scopedFollowUps = useMemo(
    () => filterFollowUpsForRole(followUps, activeRole, activeMemberId, members),
    [followUps, activeRole, activeMemberId, members]
  );
  const scopedVisits = useMemo(
    () => filterSiteVisitsForRole(siteVisits, activeRole, activeMemberId, members, customerSelfId),
    [siteVisits, activeRole, activeMemberId, members, customerSelfId]
  );

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [managerId, setManagerId] = useState('ALL');
  const [agentId, setAgentId] = useState('ALL');
  const [ventureId, setVentureId] = useState('ALL');
  const [source, setSource] = useState<CrmLeadSource | 'ALL'>('ALL');
  const [selectedReportId, setSelectedReportId] = useState<CrmOperationalReportId>('LEAD_SOURCE');
  const [refreshedAt, setRefreshedAt] = useState(() => new Date().toLocaleTimeString());

  const managers = useMemo(
    () => members.filter((m) => m.role === 'MANAGER' || m.role === 'SENIOR_MANAGEMENT'),
    [members]
  );
  const agents = useMemo(
    () => members.filter((m) => m.role !== 'CUSTOMER' && m.rank !== 'CC'),
    [members]
  );

  const snapshot = useMemo(
    () =>
      computeCrmAnalytics({
        customers: scopedCustomers,
        leads: scopedLeads,
        followUps: scopedFollowUps,
        siteVisits: scopedVisits,
        members,
        bookings,
        sla: slaConfig,
        filters: {
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          managerId,
          agentId,
          ventureId,
          source,
        },
      }),
    [
      scopedCustomers,
      scopedLeads,
      scopedFollowUps,
      scopedVisits,
      members,
      bookings,
      slaConfig,
      dateFrom,
      dateTo,
      managerId,
      agentId,
      ventureId,
      source,
      refreshedAt,
    ]
  );

  const activeReport = useMemo(
    () =>
      buildCrmOperationalReport({
        reportId: selectedReportId,
        analytics: snapshot,
        leads: scopedLeads,
        customers: scopedCustomers,
        followUps: scopedFollowUps,
        siteVisits: scopedVisits,
        ventures,
        members,
        sla: slaConfig,
      }),
    [
      selectedReportId,
      snapshot,
      scopedLeads,
      scopedCustomers,
      scopedFollowUps,
      scopedVisits,
      ventures,
      members,
      slaConfig,
    ]
  );

  const handleExportReportCsv = () => {
    const safeRows = activeReport.rows.map((row) =>
      row.map((cell) => (typeof cell === 'string' ? sanitizeCsvCell(cell) : cell))
    );
    exportToCsv(
      `aja-crm-${activeReport.id.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`,
      activeReport.headers,
      safeRows
    );
  };

  const maxStageCount = Math.max(
    1,
    ...snapshot.pipelineAnalytics.leadsByStage.map((s) => s.count)
  );
  const maxSourceCount = Math.max(
    1,
    ...snapshot.sourceAnalytics.map((s) => s.count)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-medium text-[var(--aja-text)]">
            CRM Analytics & Operational Reports
          </h2>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            Role-scoped metrics ({caps.analyticsScope.replace(/_/g, ' ')}) computed strictly from stored workspace records. Commission and financial reconciliation remain isolated in Executive Reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRefreshedAt(new Date().toLocaleTimeString())}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs text-[var(--aja-text)] hover:border-[var(--aja-accent)]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh ({refreshedAt})
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs text-[var(--aja-text)] hover:border-[var(--aja-accent)]"
          >
            <Printer className="h-3.5 w-3.5" /> Print
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <label className="mb-1 block font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">From Date</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1.5 font-mono text-xs text-[var(--aja-text)]"
          />
        </div>
        <div>
          <label className="mb-1 block font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">To Date</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1.5 font-mono text-xs text-[var(--aja-text)]"
          />
        </div>
        {caps.analyticsScope === 'GLOBAL' && (
          <div>
            <label className="mb-1 block font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">Manager Team</label>
            <select
              value={managerId}
              onChange={(e) => setManagerId(e.target.value)}
              className="w-full rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1.5 text-xs text-[var(--aja-text)]"
            >
              <option value="ALL">All Teams</option>
              {managers.map((m) => (
                <option key={m.memberId} value={m.memberId}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="mb-1 block font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">Advisor</label>
          <select
            value={agentId}
            onChange={(e) => setAgentId(e.target.value)}
            className="w-full rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1.5 text-xs text-[var(--aja-text)]"
          >
            <option value="ALL">All Advisors</option>
            {agents.map((m) => (
              <option key={m.memberId} value={m.memberId}>
                {m.name} ({m.rank})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">Venture</label>
          <select
            value={ventureId}
            onChange={(e) => setVentureId(e.target.value)}
            className="w-full rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1.5 text-xs text-[var(--aja-text)]"
          >
            <option value="ALL">All Ventures</option>
            {ventures.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">Lead Source</label>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as CrmLeadSource | 'ALL')}
            className="w-full rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1.5 text-xs text-[var(--aja-text)]"
          >
            <option value="ALL">All 12 Sources</option>
            {(Object.keys(CRM_LEAD_SOURCE_LABELS) as CrmLeadSource[]).map((s) => (
              <option key={s} value={s}>
                {CRM_LEAD_SOURCE_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {snapshot.isEmpty ? (
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-10 text-center">
          <BarChart3 className="mx-auto h-6 w-6 text-[var(--aja-text-subtle)]" />
          <p className="mt-2 text-sm font-medium text-[var(--aja-text)]">
            No CRM records match the active filters
          </p>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            AJA Real Estate never fabricates placeholder CRM analytics. Widen your date range or clear filters to inspect real customer, lead, follow-up, and site visit metrics.
          </p>
        </div>
      ) : (
        <>
          {/* Section A & B: Customer & Lead Analytics Summary */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">Customers</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-text)] tabular-nums">
                {snapshot.customerAnalytics.totalCustomers}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
                Active {snapshot.customerAnalytics.activeCustomers} · Repeat {snapshot.customerAnalytics.repeatCustomers}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">Total Leads</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-text)] tabular-nums">
                {snapshot.leadAnalytics.totalLeads}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
                Qualified {snapshot.leadAnalytics.qualifiedLeads} · Unassigned {snapshot.leadAnalytics.unassignedLeads}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">Conversion Rate</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-success)] tabular-nums">
                {snapshot.pipelineAnalytics.overallConversionRatePercent}%
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
                {snapshot.leadAnalytics.convertedLeads} converted · {snapshot.leadAnalytics.lostLeads} lost
              </p>
            </div>
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">Avg Lead Age</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-accent)] tabular-nums">
                {snapshot.pipelineAnalytics.avgLeadAgeDays}d
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
                To conv: {snapshot.pipelineAnalytics.averageDaysToConversion ?? 'N/A'}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">Site Visits Done</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-text)] tabular-nums">
                {snapshot.siteVisitAnalytics.completed}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
                Confirmed {snapshot.siteVisitAnalytics.confirmed} · No-show {snapshot.siteVisitAnalytics.noShows}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">Visit → Booking</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-success)] tabular-nums">
                {snapshot.siteVisitAnalytics.visitToBookingConversionPercent !== null
                  ? `${snapshot.siteVisitAnalytics.visitToBookingConversionPercent}%`
                  : '—'}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
                Verified bookings: {snapshot.siteVisitAnalytics.verifiedVisitBookings}
              </p>
            </div>
          </div>

          {/* Section C & F: Pipeline Funnel & Lead Source Breakdown */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--aja-text)]">
                Pipeline Stage Distribution (12 Stages)
              </h3>
              <div className="space-y-2">
                {snapshot.pipelineAnalytics.leadsByStage.map((row) => (
                  <div key={row.stage} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--aja-text-muted)]">{row.label}</span>
                      <span className="font-mono text-[var(--aja-text)] tabular-nums">
                        {row.count} · avg {row.avgDaysInStage}d
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded bg-[var(--aja-bg)]">
                      <div
                        className="h-full bg-[var(--aja-accent)]"
                        style={{ width: `${Math.round((row.count / maxStageCount) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--aja-text)]">
                Acquisition Source Performance (12 Sources)
              </h3>
              <div className="space-y-2">
                {snapshot.sourceAnalytics.map((row) => (
                  <div key={row.source} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--aja-text-muted)]">{row.label}</span>
                      <span className="font-mono text-[var(--aja-text)] tabular-nums">
                        {row.count} leads · {row.converted} conv.
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded bg-[var(--aja-bg)]">
                      <div
                        className="h-full bg-[#44B688]"
                        style={{ width: `${Math.round((row.count / maxSourceCount) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Section D: Agent Operational Engagement Table */}
          <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--aja-text)]">
                Advisor Operational Engagement (Non-Commission Metrics)
              </h3>
              <span className="font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">
                Chairman Club (CC) Excluded · Real Stored Records Only
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead className="border-b border-[var(--aja-border)] font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">
                  <tr>
                    <th className="py-2 pr-4">Advisor</th>
                    <th className="py-2 px-3">Rank</th>
                    <th className="py-2 px-3 text-right">Assigned</th>
                    <th className="py-2 px-3 text-right">Contacted</th>
                    <th className="py-2 px-3 text-right">Qualified</th>
                    <th className="py-2 px-3 text-right">F/Us Done</th>
                    <th className="py-2 px-3 text-right">Open F/Us</th>
                    <th className="py-2 px-3 text-right">Visits Done</th>
                    <th className="py-2 pl-3 text-right">Verified Conv.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--aja-border)] tabular-nums">
                  {snapshot.agentAnalytics.map((a) => (
                    <tr key={a.memberId}>
                      <td className="py-2.5 pr-4 font-medium text-[var(--aja-text)]">
                        {a.name}{' '}
                        <span className="font-mono text-[10px] text-[var(--aja-text-subtle)]">
                          ({a.memberId})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[var(--aja-accent)]">{a.rank}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{a.leadsAssigned}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{a.leadsContacted}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{a.qualifiedLeads}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{a.followUpsCompleted}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{a.outstandingFollowUps}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{a.siteVisitsCompleted}</td>
                      <td className="py-2.5 pl-3 text-right font-mono text-[var(--aja-success)]">
                        {a.verifiedConversions}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* 8 Dedicated CRM Operational Reports */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] pb-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[var(--aja-accent)]" />
            <div>
              <h3 className="text-sm font-semibold text-[var(--aja-text)]">
                CRM Operational Reports (8 Dedicated Reports)
              </h3>
              <p className="text-[11px] text-[var(--aja-text-muted)]">
                Strictly separated from Financial, TDS, and Differential Commission Reconciliation reports.
              </p>
            </div>
          </div>
          {caps.canImportExportCsv && (
            <button
              type="button"
              onClick={handleExportReportCsv}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--aja-accent-fg)]"
            >
              <Download className="h-3.5 w-3.5" /> Export Sanitized CSV
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {OPERATIONAL_REPORTS.map((rep) => (
            <button
              key={rep.id}
              type="button"
              onClick={() => setSelectedReportId(rep.id)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                selectedReportId === rep.id
                  ? 'bg-[var(--aja-accent)] text-[var(--aja-accent-fg)]'
                  : 'border border-[var(--aja-border)] bg-[var(--aja-bg)] text-[var(--aja-text-muted)] hover:text-[var(--aja-text)]'
              }`}
            >
              {rep.label}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          <p className="text-xs text-[var(--aja-text-muted)]">{activeReport.description}</p>
          {activeReport.rows.length === 0 ? (
            <div className="rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] p-6 text-center text-xs text-[var(--aja-text-muted)]">
              No rows available for {activeReport.title} under the active scope.
            </div>
          ) : (
            <div className="overflow-x-auto rounded border border-[var(--aja-border)]">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-bg)] font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">
                  <tr>
                    {activeReport.headers.map((h) => (
                      <th key={h} className="px-3 py-2.5">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--aja-border)] tabular-nums">
                  {activeReport.rows.map((row, idx) => (
                    <tr key={idx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 text-[var(--aja-text)]">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[var(--aja-text-subtle)]">
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--aja-accent)]" />
          <span>CSV exports apply formula-injection neutralization (=, +, -, @) before download.</span>
        </div>
      </div>
    </div>
  );
}
