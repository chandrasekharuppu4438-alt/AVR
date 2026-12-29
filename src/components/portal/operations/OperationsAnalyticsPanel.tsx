import React from 'react';
import { Download, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useOperationsStore } from '../../../context/OperationsContext';
import { CHAPTER_10_SUBMODULES } from '../../../lib/operations/operationsFirestoreConfig';
import {
  buildInventoryReconciliationCsv,
  buildPortfolioOperationsCsv,
} from '../../../lib/operations/qualityHandoverAnalyticsService';

function downloadCsv(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export const OperationsAnalyticsPanel: React.FC = () => {
  const { capabilities, analyticsSnapshot, reconciliationReport, auditRecords } =
    useOperationsStore();

  if (!analyticsSnapshot) {
    return (
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-6 text-xs text-[var(--aja-text-muted)]">
        Operations analytics are unavailable for your current role.
      </div>
    );
  }

  const chartData = analyticsSnapshot.projectSummaries.map((p) => ({
    name: p.projectId,
    completion: p.weightedCompletionPercent,
    delayed: p.delayedMilestones,
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] pb-4">
        <div>
          <h3 className="text-base font-semibold text-[var(--aja-text)]">
            10.9 Inventory Intelligence, Operational Analytics & Executive Reports
          </h3>
          <p className="text-xs text-[var(--aja-text-muted)]">
            {analyticsSnapshot.scopeLabel} · Formula-safe CSV exports and live reconciliation intelligence.
          </p>
        </div>
        {capabilities.canExportOperationsCsv && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'aja-portfolio-operations-report.csv',
                  buildPortfolioOperationsCsv(analyticsSnapshot)
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--aja-surface-muted)]"
            >
              <Download className="h-3.5 w-3.5" /> Portfolio CSV
            </button>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'aja-inventory-reconciliation.csv',
                  buildInventoryReconciliationCsv(reconciliationReport)
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--aja-surface-muted)]"
            >
              <Download className="h-3.5 w-3.5" /> Reconciliation CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-primary)] px-3 py-1.5 text-xs font-medium text-white"
            >
              <Printer className="h-3.5 w-3.5" /> Print Summary
            </button>
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <div className="text-[11px] text-[var(--aja-text-muted)]">Avg Weighted Completion</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--aja-text)]">
            {analyticsSnapshot.averageWeightedCompletionPercent}%
          </div>
          <div className="mt-1 font-mono text-[11px] text-[var(--aja-text-muted)]">
            {analyticsSnapshot.activeProjects} active / {analyticsSnapshot.totalProjects} projects
          </div>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <div className="text-[11px] text-[var(--aja-text-muted)]">Plot Inventory Intelligence</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--aja-text)]">
            {analyticsSnapshot.availablePlotCount} / {analyticsSnapshot.totalPlotMasters}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[var(--aja-text-muted)]">
            {analyticsSnapshot.reservedPlotCount} res · {analyticsSnapshot.soldPlotCount} sold ·{' '}
            {analyticsSnapshot.reconciliationIssueCount} issues
          </div>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <div className="text-[11px] text-[var(--aja-text-muted)]">Schedule & Quality Health</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--aja-text)]">
            {analyticsSnapshot.delayedMilestonesCount} Delayed
          </div>
          <div className="mt-1 font-mono text-[11px] text-[var(--aja-text-muted)]">
            {analyticsSnapshot.openSnagsCount} open snags · {analyticsSnapshot.openMaintenanceCount} tickets
          </div>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <div className="text-[11px] text-[var(--aja-text-muted)]">Supply Chain & Handover</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--aja-text)]">
            {analyticsSnapshot.approvedVendorsCount} Vendors
          </div>
          <div className="mt-1 font-mono text-[11px] text-[var(--aja-text-muted)]">
            {analyticsSnapshot.openProcurementCount} open PRs · {analyticsSnapshot.handoverCompletedCount} handovers
          </div>
        </div>
      </div>

      {/* Weighted Completion Bar Chart */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
        <h4 className="mb-3 text-xs font-semibold text-[var(--aja-text)]">
          Portfolio Weighted Infrastructure Progress (%)
        </h4>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="completion" name="Weighted Completion %" fill="#C9A45C" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Project Roll-Up Table */}
      <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-muted)] text-[11px] uppercase tracking-wide text-[var(--aja-text-muted)]">
            <tr>
              <th className="px-3 py-2">Project</th>
              <th className="px-3 py-2">Stage</th>
              <th className="px-3 py-2 text-right">Weighted %</th>
              <th className="px-3 py-2 text-right">Milestones</th>
              <th className="px-3 py-2 text-right">Delayed</th>
              <th className="px-3 py-2 text-right">Open Snags</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--aja-border)]">
            {analyticsSnapshot.projectSummaries.map((p) => (
              <tr key={p.projectId}>
                <td className="px-3 py-2">
                  <span className="font-mono font-medium">{p.projectId}</span> · {p.projectName}
                </td>
                <td className="px-3 py-2 font-mono text-[11px]">{p.status}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                  {p.weightedCompletionPercent}%
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {p.completedMilestones}/{p.totalMilestones}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{p.delayedMilestones}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{p.openSnagCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Audit Log & Submodule Architecture */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <h4 className="text-xs font-semibold text-[var(--aja-text)]">
            Recent Operations Governance Audit Trail ({auditRecords.length})
          </h4>
          {auditRecords.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--aja-text-muted)]">
              Operational mutations (stage transitions, due-diligence reviews, layout approvals, milestone verifications, procurement receipts, and handover sign-offs) are recorded here and mirrored to the executive audit log.
            </p>
          ) : (
            <div className="mt-2 max-h-56 space-y-2 overflow-y-auto pr-1 text-xs">
              {auditRecords.slice(0, 12).map((a) => (
                <div key={a.id} className="border-b border-[var(--aja-border)] pb-1.5 last:border-b-0">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="font-medium text-[var(--aja-text)]">{a.action}</span>
                    <span className="text-[var(--aja-text-muted)]">{a.entityRef}</span>
                  </div>
                  <div className="text-[11px] text-[var(--aja-text-muted)]">
                    {a.details} — {a.actorName} ({a.actorRole})
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <h4 className="text-xs font-semibold text-[var(--aja-text)]">
            Chapter 10 Architecture Coverage (9 Submodules)
          </h4>
          <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-1 text-xs">
            {CHAPTER_10_SUBMODULES.map((sub) => (
              <div key={sub.id} className="border-b border-[var(--aja-border)] pb-1.5 last:border-b-0">
                <div className="font-medium text-[var(--aja-text)]">
                  <span className="font-mono text-[var(--aja-primary)]">{sub.id}</span> {sub.title}
                </div>
                <div className="text-[11px] text-[var(--aja-text-muted)]">{sub.summary}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
