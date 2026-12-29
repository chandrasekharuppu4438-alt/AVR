import React from 'react';
import { CheckCircle2, RefreshCw, ShieldCheck, XCircle, Calculator } from 'lucide-react';
import { useReadinessStore } from '../../../context/ReadinessContext';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export const SecurityQaPanel: React.FC = () => {
  const { securityReport, qaReport, rerunSecurityAndQaAudit } = useReadinessStore();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[var(--aja-text-primary)]">
            Runtime Security Verification &amp; 5-Column QA Proof (12.2 &amp; 12.3)
          </h3>
          <p className="text-xs text-[var(--aja-text-secondary)]">
            Deterministic controls verified directly against live workspace records and the core
            differential commission engine.
          </p>
        </div>
        <button
          type="button"
          onClick={rerunSecurityAndQaAudit}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-card)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text-primary)] hover:bg-[var(--aja-surface-hover)]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Re-Run Audit &amp; Log
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Security Controls Passing
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {securityReport.passedCount} / {securityReport.checks.length}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Critical controls passed: {securityReport.allCriticalPassed ? 'YES' : 'NO'}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            5-Column QA Reconciliation
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {qaReport.allColumnsReconciled ? '5 / 5 PASS' : 'CHECK FAIL'}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            CC=₹0 verified: {String(qaReport.ccZeroVerified)} · 50% scaling:{' '}
            {String(qaReport.partialScalingVerified)}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Last Verification Stamp
          </div>
          <div className="mt-2 font-mono text-sm font-semibold text-[var(--aja-text-primary)]">
            {securityReport.executedAt.slice(0, 19).replace('T', ' ')} UTC
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Actor: {securityReport.executedBy}
          </div>
        </div>
      </div>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3.5">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
            <ShieldCheck className="h-4 w-4 text-[var(--aja-accent)]" />
            10-Point Application Security &amp; RBAC Matrix Verification (12.2)
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] uppercase text-[var(--aja-text-muted)]">
                <th className="px-4 py-2.5">Control</th>
                <th className="px-4 py-2.5">Severity</th>
                <th className="px-4 py-2.5">Verification Check</th>
                <th className="px-4 py-2.5">Evidence</th>
                <th className="px-4 py-2.5 text-right">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {securityReport.checks.map((chk) => (
                <tr key={chk.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[var(--aja-text-primary)]">
                    {chk.controlCode}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[var(--aja-text-secondary)]">
                    {chk.severity}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-[var(--aja-text-primary)]">
                    {chk.title}
                  </td>
                  <td className="max-w-md px-4 py-2.5 text-[var(--aja-text-secondary)]">
                    {chk.evidence}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold">
                    {chk.status === 'PASS' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        PASS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                        <XCircle className="h-3.5 w-3.5" />
                        {chk.status}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3.5">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
            <Calculator className="h-4 w-4 text-[var(--aja-accent)]" />
            Deterministic 5-Rate-Column Differential Commission QA Proof (200 Sq.Yd) (12.3)
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] uppercase text-[var(--aja-text-muted)]">
                <th className="px-4 py-2.5">Rate Column</th>
                <th className="px-4 py-2.5 text-right">100% Pool</th>
                <th className="px-4 py-2.5 text-right">Allocated %</th>
                <th className="px-4 py-2.5 text-right">Allocated ₹</th>
                <th className="px-4 py-2.5 text-right">Chairman Club (CC)</th>
                <th className="px-4 py-2.5 text-right">50% Partial Release</th>
                <th className="px-4 py-2.5 text-right">Reconciled</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {qaReport.rows.map((row) => (
                <tr key={row.rateColumn}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-[var(--aja-text-primary)]">
                    ₹{row.rateColumn}/Sq.Yd
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--aja-text-primary)]">
                    {formatInr(row.fullPoolInr)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--aja-text-primary)]">
                    {row.fullAllocatedPercent}%
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--aja-text-primary)]">
                    {formatInr(row.fullAllocatedInr)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatInr(row.ccAllocatedInr)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--aja-text-secondary)]">
                    {formatInr(row.partial50AllocatedInr)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {row.reconciled ? 'PASS' : 'FAIL'}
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
