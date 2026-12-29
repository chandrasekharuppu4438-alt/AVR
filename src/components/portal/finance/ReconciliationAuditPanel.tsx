import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Play, ShieldCheck } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useFinancialStore } from '../../../context/FinancialContext';
import { getFinanceCapabilities } from '../../../lib/finance/financePermissions';
import { formatPaiseINR } from '../../../lib/finance/moneyMath';

export function ReconciliationAuditPanel() {
  const { activeRole } = useAjaStore();
  const { scopedReconciliations, scopedAudits, executeFinancialReconciliation } = useFinancialStore();
  const caps = getFinanceCapabilities(activeRole);

  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const handleRunRecon = () => {
    const res = executeFinancialReconciliation(notes);
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Reconciliation unauthorized.' });
    } else if (res.data) {
      setFeedback({
        tone: res.data.status === 'BALANCED' ? 'success' : 'error',
        text: `Reconciliation ${res.data.reconciliationRef} completed: ${res.data.status} (${res.data.discrepancyCount} discrepancy item(s)).`,
      });
      setNotes('');
    }
  };

  const latest = scopedReconciliations[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-medium text-[var(--aja-text)]">
            Financial Reconciliation & Audit Controls (8.8)
          </h2>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            Cross-checks verified customer collections, commission pools, immutable ledger entries, derived wallet balances, tax deductions, and confirmed bank payouts to exact integer paise.
          </p>
        </div>
        {caps.canRunReconciliation && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional audit sign-off note"
              className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-1.5 text-xs text-[var(--aja-text)]"
            />
            <button
              type="button"
              onClick={handleRunRecon}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--aja-accent-fg)] whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              Run Deterministic Reconciliation
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-md border px-3 py-2 text-xs ${
            feedback.tone === 'success'
              ? 'border-[#16A34A]/40 bg-[#16A34A]/10 text-[#16A34A]'
              : 'border-[#DC2626]/40 bg-[#DC2626]/10 text-[#DC2626]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Latest Reconciliation Snapshot */}
      {latest ? (
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {latest.status === 'BALANCED' ? (
                <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
              ) : (
                <AlertCircle className="h-4 w-4 text-[#DC2626]" />
              )}
              <span className="font-mono text-xs font-semibold text-[var(--aja-text)]">
                {latest.reconciliationRef} · {latest.status}
              </span>
            </div>
            <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
              Run by {latest.runByActorName} ({latest.runByRole}) · {latest.runAt.slice(0, 19).replace('T', ' ')}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 border-y border-[var(--aja-border)] py-4 text-xs sm:grid-cols-4 tabular-nums">
            <div>
              <span className="text-[11px] text-[var(--aja-text-subtle)]">Verified Collections</span>
              <p className="font-mono font-semibold text-[var(--aja-text)]">
                {formatPaiseINR(latest.verifiedCollectionsPaise, true)}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-[var(--aja-text-subtle)]">Active Ledger Net</span>
              <p className="font-mono font-semibold text-[var(--aja-accent)]">
                {formatPaiseINR(latest.totalLedgerNetPaise, true)}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-[var(--aja-text-subtle)]">Derived Wallet Sum</span>
              <p className="font-mono font-semibold text-[#16A34A]">
                {formatPaiseINR(latest.totalWalletDerivedSumPaise, true)}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-[var(--aja-text-subtle)]">Confirmed Payouts (Net)</span>
              <p className="font-mono font-semibold text-[var(--aja-text)]">
                {formatPaiseINR(latest.totalConfirmedPayoutsNetPaise, true)}
              </p>
            </div>
          </div>

          {latest.discrepancies.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#DC2626]">
                Flagged Discrepancies ({latest.discrepancies.length})
              </p>
              {latest.discrepancies.map((d) => (
                <div
                  key={d.id}
                  className="rounded border border-[#DC2626]/40 bg-[#DC2626]/5 p-3 text-xs tabular-nums"
                >
                  <div className="font-mono font-semibold text-[#DC2626]">
                    {d.code} · {d.entityRef} (Variance: {formatPaiseINR(d.variancePaise, true)})
                  </div>
                  <p className="mt-0.5 text-[var(--aja-text-muted)]">{d.description}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#16A34A]">{latest.notes}</p>
          )}
        </div>
      ) : (
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-6 text-center text-xs text-[var(--aja-text-muted)]">
          {caps.canRunReconciliation
            ? 'No reconciliation snapshots executed yet. Click "Run Deterministic Reconciliation" above to verify exact paise parity across all sub-ledgers.'
            : 'Financial reconciliation snapshots are restricted to Senior Management and Chairman roles.'}
        </div>
      )}

      {/* Immutable Financial Audit Trail */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3 flex items-center gap-2">
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--aja-accent)]" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
            Immutable Financial Audit Trail ({scopedAudits.length})
          </h3>
        </div>
        {scopedAudits.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--aja-text-muted)]">
            No financial audit entries recorded in this session yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--aja-border)] text-[11px] text-[var(--aja-text-subtle)]">
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Entity</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]/60 tabular-nums">
                {scopedAudits.slice(0, 25).map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2 font-mono text-[11px] text-[var(--aja-text-subtle)] whitespace-nowrap">
                      {a.timestamp.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="px-4 py-2 font-mono text-[11px] text-[var(--aja-accent)]">{a.action}</td>
                    <td className="px-4 py-2 font-mono text-[11px]">{a.entityId}</td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      {a.actorName} <span className="font-mono text-[10px] text-[var(--aja-text-subtle)]">({a.actorRole})</span>
                    </td>
                    <td className="px-4 py-2 text-[var(--aja-text-muted)]">{a.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
