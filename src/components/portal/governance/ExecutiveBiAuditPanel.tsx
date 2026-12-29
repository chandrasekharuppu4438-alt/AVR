import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Printer, Search, Shield, BarChart3 } from 'lucide-react';
import { useGovernanceStore } from '../../../context/GovernanceContext';
import { useAjaStore } from '../../../context/AjaStoreContext';
import {
  buildAuditTrailCsv,
  buildExecutiveBiCsv,
} from '../../../lib/governance/executiveBiService';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function downloadCsv(filename: string, csvText: string) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export const ExecutiveBiAuditPanel: React.FC = () => {
  const { executiveBiSnapshot, auditSummary, capabilities } = useGovernanceStore();
  const { auditLogs } = useAjaStore();
  const [auditQuery, setAuditQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');

  const chartData = useMemo(
    () =>
      executiveBiSnapshot.ventureRows.map((row) => ({
        name: row.ventureCode,
        AgreementLakhs: Number((row.agreementValueInr / 100000).toFixed(2)),
        CollectedLakhs: Number((row.verifiedCollectedInr / 100000).toFixed(2)),
        CommissionLakhs: Number((row.commissionLiabilityInr / 100000).toFixed(2)),
      })),
    [executiveBiSnapshot.ventureRows]
  );

  const filteredAudits = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (roleFilter !== 'ALL' && entry.actorRole !== roleFilter) return false;
      if (!q) return true;
      return (
        entry.action.toLowerCase().includes(q) ||
        entry.actorName.toLowerCase().includes(q) ||
        entry.entityRef.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditQuery, roleFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--aja-text-muted)]">
            {executiveBiSnapshot.scopeLabel}
          </div>
          <h3 className="text-base font-semibold text-[var(--aja-text-primary)]">
            Cross-Domain Executive Business Intelligence (11.6 &amp; 11.9)
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {capabilities.canExportGovernanceCsv && (
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `aja-executive-bi-${new Date().toISOString().slice(0, 10)}.csv`,
                  buildExecutiveBiCsv(executiveBiSnapshot)
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-card)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text-primary)] hover:bg-[var(--aja-surface-hover)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export BI CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-card)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text-primary)] hover:bg-[var(--aja-surface-hover)]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Board Pack
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Agreement Value
          </div>
          <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-[var(--aja-text-primary)]">
            {formatInr(executiveBiSnapshot.totalAgreementValueInr)}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            {executiveBiSnapshot.totalBookings} active bookings · {executiveBiSnapshot.soldPlots} sold /{' '}
            {executiveBiSnapshot.reservedPlots} reserved
          </div>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Verified Collections
          </div>
          <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatInr(executiveBiSnapshot.totalVerifiedCollectionsInr)}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Collection ratio: {executiveBiSnapshot.collectionRatioPercent}%
          </div>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Differential Commission Pool
          </div>
          <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-[var(--aja-text-primary)]">
            {formatInr(executiveBiSnapshot.totalCommissionLiabilityInr)}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            CC excluded (0%) · {executiveBiSnapshot.activeVerifiedAgents} active KYC agents
          </div>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            CRM &amp; Compliance Health
          </div>
          <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-[var(--aja-text-primary)]">
            {executiveBiSnapshot.leadConversionPercent}% Conv
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            {executiveBiSnapshot.convertedLeads}/{executiveBiSnapshot.totalLeads} leads ·{' '}
            {executiveBiSnapshot.pendingComplianceGates} open legal gates
          </div>
        </div>
      </div>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
          <BarChart3 className="h-4 w-4 text-[var(--aja-accent)]" />
          Venture Financial Synthesis (₹ Lakhs)
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--aja-border)" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--aja-text-secondary)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--aja-text-secondary)' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--aja-surface-card)',
                  borderColor: 'var(--aja-border)',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="AgreementLakhs" name="Agreement (₹L)" fill="#0f766e" radius={[3, 3, 0, 0]} />
              <Bar dataKey="CollectedLakhs" name="Verified Collected (₹L)" fill="#d97706" radius={[3, 3, 0, 0]} />
              <Bar dataKey="CommissionLakhs" name="Commission Pool (₹L)" fill="#475569" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3.5">
          <h4 className="text-sm font-semibold text-[var(--aja-text-primary)]">
            Venture-Wise Executive Performance Matrix
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] uppercase text-[var(--aja-text-muted)]">
                <th className="px-4 py-2.5">Venture</th>
                <th className="px-4 py-2.5">RERA Ref</th>
                <th className="px-4 py-2.5 text-right">Plots (S/R/A)</th>
                <th className="px-4 py-2.5 text-right">Sell-Through</th>
                <th className="px-4 py-2.5 text-right">Agreement</th>
                <th className="px-4 py-2.5 text-right">Collected</th>
                <th className="px-4 py-2.5 text-right">Commission</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {executiveBiSnapshot.ventureRows.map((row) => (
                <tr key={row.ventureId}>
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-[var(--aja-text-primary)]">{row.ventureName}</div>
                    <div className="text-[var(--aja-text-muted)]">
                      {row.ventureCode} · {row.district}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[var(--aja-text-secondary)]">
                    {row.reraNumber}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--aja-text-primary)]">
                    {row.soldPlots}/{row.reservedPlots}/{row.availablePlots}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--aja-text-primary)]">
                    {row.sellThroughPercent}%
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--aja-text-primary)]">
                    {formatInr(row.agreementValueInr)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatInr(row.verifiedCollectedInr)} ({row.collectionEfficiencyPercent}%)
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--aja-text-secondary)]">
                    {formatInr(row.commissionLiabilityInr)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {capabilities.canInspectEnterpriseAudit && (
        <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] px-5 py-4">
            <div>
              <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
                <Shield className="h-4 w-4 text-[var(--aja-accent)]" />
                Immutable Enterprise Audit Explorer (11.8)
              </h4>
              <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-[11px] text-[var(--aja-text-muted)]">
                <span>Entries: {auditSummary.totalEntries}</span>
                <span>Unique Actions: {auditSummary.uniqueActions}</span>
                <span>Integrity Fingerprint: {auditSummary.integrityChecksum}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `aja-audit-trail-${new Date().toISOString().slice(0, 10)}.csv`,
                  buildAuditTrailCsv(filteredAudits)
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text-primary)] hover:bg-[var(--aja-surface-hover)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Audit CSV
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-b border-[var(--aja-border)] px-5 py-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--aja-text-muted)]" />
              <input
                type="text"
                value={auditQuery}
                onChange={(e) => setAuditQuery(e.target.value)}
                placeholder="Filter by action, actor, entity reference, or details..."
                className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] py-1.5 pl-8 pr-3 text-xs text-[var(--aja-text-primary)]"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 text-xs text-[var(--aja-text-primary)]"
            >
              <option value="ALL">All Roles</option>
              <option value="CHAIRMAN">CHAIRMAN</option>
              <option value="SENIOR_MANAGEMENT">SENIOR_MANAGEMENT</option>
              <option value="MANAGER">MANAGER</option>
              <option value="AGENT">AGENT</option>
              <option value="CUSTOMER">CUSTOMER</option>
            </select>
          </div>

          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] uppercase text-[var(--aja-text-muted)]">
                  <th className="px-4 py-2">Timestamp</th>
                  <th className="px-4 py-2">Actor</th>
                  <th className="px-4 py-2">Action</th>
                  <th className="px-4 py-2">Entity</th>
                  <th className="px-4 py-2">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]">
                {filteredAudits.slice(0, 50).map((entry) => (
                  <tr key={entry.id}>
                    <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] text-[var(--aja-text-muted)]">
                      {entry.timestamp}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2">
                      <span className="font-medium text-[var(--aja-text-primary)]">{entry.actorName}</span>{' '}
                      <span className="font-mono text-[10px] text-[var(--aja-text-muted)]">
                        ({entry.actorRole})
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] text-[var(--aja-text-primary)]">
                      {entry.action}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] text-[var(--aja-text-secondary)]">
                      {entry.entityRef}
                    </td>
                    <td className="px-4 py-2 text-[var(--aja-text-secondary)]">{entry.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
