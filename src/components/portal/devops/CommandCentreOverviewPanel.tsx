import React from 'react';
import { Download, Printer, ShieldAlert, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useDevOpsStore } from '../../../context/DevOpsContext';
import { buildCommandCentreCsv } from '../../../lib/devops/continuityIncidentReleaseService';

function downloadCsv(filename: string, csvText: string) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export const CommandCentreOverviewPanel: React.FC = () => {
  const { commandCentre, envHealth, firebaseServices, deployments, capabilities } = useDevOpsStore();

  const readyCount = commandCentre.scorecard.filter((s) => s.status === 'READY').length;
  const blockedCount = commandCentre.scorecard.filter((s) => s.status === 'BLOCKED').length;
  const partialCount = commandCentre.scorecard.filter(
    (s) => s.status === 'PARTIAL' || s.status === 'NOT_CONFIGURED'
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[var(--aja-text-primary)]">
            Enterprise Operations Command Centre &amp; 14-Category Scorecard (13.9)
          </h3>
          <p className="text-xs text-[var(--aja-text-secondary)]">
            Technical readiness and statutory/business authorization are strictly separated. Zero
            fabricated uptime or fake launch approvals.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {capabilities.canExportOpsCsv && (
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `aja-command-centre-${new Date().toISOString().slice(0, 10)}.csv`,
                  buildCommandCentreCsv(commandCentre)
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-card)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text-primary)] hover:bg-[var(--aja-surface-hover)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Scorecard CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-card)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text-primary)] hover:bg-[var(--aja-surface-hover)]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Command Brief
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Launch Authorization State
          </div>
          <div
            className={`mt-2 font-mono text-base font-semibold ${
              commandCentre.launchState === 'GO_LIVE_APPROVED'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {commandCentre.launchState}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Open statutory gates (DEC-01/02/03): {commandCentre.statutoryBlockersCount}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Technical Validation Status
          </div>
          <div className="mt-2 font-mono text-base font-semibold text-emerald-600 dark:text-emerald-400">
            {commandCentre.technicalReadinessStatus}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Env: {commandCentre.activeEnvironment} · v{commandCentre.appVersion}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            14-Category Readiness Split
          </div>
          <div className="mt-2 font-mono text-base font-semibold tabular-nums text-[var(--aja-text-primary)]">
            {readyCount} Ready · {partialCount} Partial · {blockedCount} Blocked
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Latest deploy: {deployments[0]?.result ?? 'NOT_CONFIGURED'}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Continuity &amp; Incidents
          </div>
          <div className="mt-2 font-mono text-base font-semibold tabular-nums text-[var(--aja-text-primary)]">
            {commandCentre.openCriticalIncidents} SEV-1 · {commandCentre.verifiedBackupsCount} Backups
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Firebase DB: {envHealth.firestoreDatabaseId.slice(0, 26)}…
          </div>
        </div>
      </div>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3.5">
          <h4 className="text-sm font-semibold text-[var(--aja-text-primary)]">
            Live Service &amp; Provider Evidence Matrix
          </h4>
        </div>
        <div className="grid grid-cols-1 divide-y divide-[var(--aja-border)] sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4">
          {firebaseServices.map((svc) => (
            <div key={svc.service} className="p-4 text-xs">
              <div className="font-mono font-semibold text-[var(--aja-text-primary)]">
                {svc.service}
              </div>
              <div
                className={`mt-1 font-mono text-[11px] font-semibold ${
                  svc.status === 'VERIFIED_CONNECTED' || svc.status === 'CONFIGURED'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : svc.status === 'NOT_CONFIGURED'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {svc.status}
              </div>
              <p className="mt-1.5 leading-relaxed text-[var(--aja-text-secondary)]">{svc.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3.5">
          <h4 className="text-sm font-semibold text-[var(--aja-text-primary)]">
            Production Readiness Scorecard — All 14 Enterprise Dimensions
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] uppercase text-[var(--aja-text-muted)]">
                <th className="px-4 py-2.5">#</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Verified Evidence</th>
                <th className="px-4 py-2.5">Active Blocker / Pending Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {commandCentre.scorecard.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-[var(--aja-text-muted)]">
                    {String(row.order).padStart(2, '0')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-medium text-[var(--aja-text-primary)]">
                    {row.category}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold">
                    {row.status === 'READY' && (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        READY
                      </span>
                    )}
                    {row.status === 'BLOCKED' && (
                      <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        BLOCKED
                      </span>
                    )}
                    {(row.status === 'PARTIAL' || row.status === 'NOT_CONFIGURED') && (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {row.status}
                      </span>
                    )}
                  </td>
                  <td className="max-w-sm px-4 py-2.5 text-[var(--aja-text-secondary)]">
                    {row.evidence}
                  </td>
                  <td className="max-w-sm px-4 py-2.5 text-[var(--aja-text-secondary)]">
                    {row.blocker ?? 'None'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
