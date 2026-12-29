import React, { useMemo, useState } from 'react';
import { Download, Printer, RotateCcw, Search } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useFinancialStore } from '../../../context/FinancialContext';
import {
  buildCadreEarningSummary,
  buildCommissionLedgerCsv,
  buildMonthlyEarningSummary,
} from '../../../lib/finance/commissionLedgerService';
import { getFinanceCapabilities } from '../../../lib/finance/financePermissions';
import { formatPaiseINR } from '../../../lib/finance/moneyMath';
import type { CommissionLedgerStatus } from '../../../types/finance';

export function AgentCommissionLedgerPanel() {
  const { activeRole } = useAjaStore();
  const {
    scopedLedgerEntries,
    agentEarningSummaries,
    reverseCommissionLedgerEntry,
  } = useFinancialStore();
  const caps = getFinanceCapabilities(activeRole);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CommissionLedgerStatus>('ALL');
  const [reversalTargetId, setReversalTargetId] = useState<string | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedLedgerEntries.filter((e) => {
      if (statusFilter !== 'ALL' && e.status !== statusFilter) return false;
      if (!q) return true;
      return (
        e.ledgerRef.toLowerCase().includes(q) ||
        e.bookingRef.toLowerCase().includes(q) ||
        e.recipientName.toLowerCase().includes(q) ||
        e.plotNumber.toLowerCase().includes(q) ||
        e.rank.toLowerCase().includes(q)
      );
    });
  }, [scopedLedgerEntries, query, statusFilter]);

  const monthlySummary = useMemo(
    () => buildMonthlyEarningSummary(scopedLedgerEntries),
    [scopedLedgerEntries]
  );
  const cadreSummary = useMemo(
    () => buildCadreEarningSummary(scopedLedgerEntries),
    [scopedLedgerEntries]
  );

  const handleExportCsv = () => {
    const csv = buildCommissionLedgerCsv(filteredEntries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aja-commission-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmReversal = () => {
    if (!reversalTargetId) return;
    const res = reverseCommissionLedgerEntry({
      entryId: reversalTargetId,
      reason: reversalReason,
    });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Reversal failed.' });
    } else if (res.data) {
      setFeedback({
        tone: 'success',
        text: `Immutable reversal entry ${res.data.ledgerRef} recorded.`,
      });
      setReversalTargetId(null);
      setReversalReason('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-medium text-[var(--aja-text)]">
            Agent Commission Ledger & Earnings (8.3)
          </h2>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            Immutable role-scoped ledger entries with idempotency keys, adjustment/reversal tracking, and monthly/cadre summaries.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {caps.canExportFinancialCsv && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text)] hover:border-[var(--aja-accent)] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text)] hover:border-[var(--aja-accent)] whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Statement
          </button>
        </div>
      </div>

      {/* Agent Earnings Summary */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
            Agent Earnings Summary ({agentEarningSummaries.length})
          </h3>
        </div>
        {agentEarningSummaries.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--aja-text-muted)]">
            No commission earnings recorded within your role scope.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--aja-border)] text-[11px] text-[var(--aja-text-subtle)]">
                  <th className="px-4 py-2.5">Agent</th>
                  <th className="px-4 py-2.5">Cadre</th>
                  <th className="px-4 py-2.5 text-right">Entries</th>
                  <th className="px-4 py-2.5 text-right">Gross Earned</th>
                  <th className="px-4 py-2.5 text-right">Pending</th>
                  <th className="px-4 py-2.5 text-right">Approved / Payable</th>
                  <th className="px-4 py-2.5 text-right">Settled</th>
                  <th className="px-4 py-2.5 text-right">Reversed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]/60 tabular-nums">
                {agentEarningSummaries.map((s) => (
                  <tr key={s.memberId} className="hover:bg-[var(--aja-surface-elevated)]/40">
                    <td className="px-4 py-2.5 font-medium text-[var(--aja-text)]">{s.memberName}</td>
                    <td className="px-4 py-2.5 font-mono text-[var(--aja-accent)]">{s.rank}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{s.entryCount}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-medium">
                      {formatPaiseINR(s.grossEarnedPaise, true)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#D97706]">
                      {formatPaiseINR(s.pendingPaise + s.managerReviewedPaise, true)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#16A34A]">
                      {formatPaiseINR(s.remainingPayablePaise, true)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[var(--aja-text-muted)]">
                      {formatPaiseINR(s.settledPaise, true)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#DC2626]">
                      {formatPaiseINR(s.reversedPaise, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Filters & Immutable Ledger Table */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] px-5 py-3">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[var(--aja-text-subtle)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter ledger, booking, plot, agent..."
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] py-1.5 pr-3 pl-8 text-xs text-[var(--aja-text)] focus:border-[var(--aja-accent)] focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | CommissionLedgerStatus)}
            className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)] focus:border-[var(--aja-accent)] focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="MANAGER_REVIEWED">MANAGER_REVIEWED</option>
            <option value="APPROVED">APPROVED</option>
            <option value="SETTLEMENT_ELIGIBLE">SETTLEMENT_ELIGIBLE</option>
            <option value="SETTLED">SETTLED</option>
            <option value="RETURNED_FOR_CORRECTION">RETURNED_FOR_CORRECTION</option>
            <option value="REJECTED">REJECTED</option>
            <option value="REVERSED">REVERSED</option>
          </select>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mx-5 mt-3 rounded-md border px-3 py-2 text-xs ${
              feedback.tone === 'success'
                ? 'border-[#16A34A]/40 bg-[#16A34A]/10 text-[#16A34A]'
                : 'border-[#DC2626]/40 bg-[#DC2626]/10 text-[#DC2626]'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {reversalTargetId && (
          <div className="mx-5 mt-3 flex flex-wrap items-center gap-2 rounded-md border border-[#DC2626]/40 bg-[#DC2626]/5 p-3">
            <input
              type="text"
              value={reversalReason}
              onChange={(e) => setReversalReason(e.target.value)}
              placeholder="Mandatory reversal reason (e.g. Booking cancelled / Payment reversed)"
              className="flex-1 min-w-[220px] rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
            />
            <button
              type="button"
              onClick={handleConfirmReversal}
              className="rounded bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
            >
              Confirm Reversal
            </button>
            <button
              type="button"
              onClick={() => {
                setReversalTargetId(null);
                setReversalReason('');
              }}
              className="rounded border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs text-[var(--aja-text-muted)]"
            >
              Cancel
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] text-[11px] text-[var(--aja-text-subtle)]">
                <th className="px-4 py-2.5">Ledger Ref</th>
                <th className="px-4 py-2.5">Booking / Plot</th>
                <th className="px-4 py-2.5">Recipient</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5 text-right">Diff %</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
                <th className="px-4 py-2.5">Status</th>
                {caps.canRecalculateOrAdjust && <th className="px-4 py-2.5 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]/60 tabular-nums">
              {filteredEntries.map((e) => (
                <tr key={e.id} className="hover:bg-[var(--aja-surface-elevated)]/40">
                  <td className="px-4 py-2.5 font-mono text-[var(--aja-accent)]">{e.ledgerRef}</td>
                  <td className="px-4 py-2.5">
                    <span className="font-mono text-[var(--aja-text)]">{e.bookingRef}</span>
                    {e.plotNumber && (
                      <span className="ml-1.5 text-[11px] text-[var(--aja-text-muted)]">
                        Plot {e.plotNumber}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="font-medium text-[var(--aja-text)]">{e.recipientName}</span>
                    <span className="ml-1.5 font-mono text-[11px] text-[var(--aja-text-muted)]">
                      {e.rank}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--aja-text-muted)]">
                    {e.entryType}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">{e.differentialPercent}%</td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono font-semibold ${
                      e.amountPaise < 0 ? 'text-[#DC2626]' : 'text-[var(--aja-text)]'
                    }`}
                  >
                    {formatPaiseINR(e.amountPaise, true)}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px]">
                    <span
                      className={
                        e.status === 'SETTLED' || e.status === 'APPROVED' || e.status === 'SETTLEMENT_ELIGIBLE'
                          ? 'text-[#16A34A]'
                          : e.status === 'REVERSED' || e.status === 'REJECTED'
                            ? 'text-[#DC2626]'
                            : 'text-[#D97706]'
                      }
                    >
                      {e.status}
                    </span>
                  </td>
                  {caps.canRecalculateOrAdjust && (
                    <td className="px-4 py-2.5 text-right">
                      {e.entryType !== 'REVERSAL' && e.status !== 'REVERSED' && e.status !== 'REJECTED' && (
                        <button
                          type="button"
                          onClick={() => setReversalTargetId(e.id)}
                          className="inline-flex items-center gap-1 rounded border border-[#DC2626]/40 px-2 py-1 text-[11px] text-[#DC2626] hover:bg-[#DC2626]/10"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Reverse
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {filteredEntries.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-xs text-[var(--aja-text-muted)]">
                    No ledger entries match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Monthly & Cadre Breakdowns */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
            Monthly Commission Summary
          </h3>
          {monthlySummary.length === 0 ? (
            <p className="text-xs text-[var(--aja-text-muted)]">No monthly activity yet.</p>
          ) : (
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--aja-border)] text-[11px] text-[var(--aja-text-subtle)]">
                  <th className="py-1.5">Month</th>
                  <th className="py-1.5 text-right">Entries</th>
                  <th className="py-1.5 text-right">Earned</th>
                  <th className="py-1.5 text-right">Approved/Settled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]/60">
                {monthlySummary.map((m) => (
                  <tr key={m.monthKey}>
                    <td className="py-1.5 font-mono">{m.monthKey}</td>
                    <td className="py-1.5 text-right font-mono">{m.entryCount}</td>
                    <td className="py-1.5 text-right font-mono">{formatPaiseINR(m.earnedPaise, true)}</td>
                    <td className="py-1.5 text-right font-mono text-[#16A34A]">
                      {formatPaiseINR(m.approvedOrSettledPaise, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
            Cadre Earnings Breakdown
          </h3>
          {cadreSummary.length === 0 ? (
            <p className="text-xs text-[var(--aja-text-muted)]">No cadre allocations yet.</p>
          ) : (
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--aja-border)] text-[11px] text-[var(--aja-text-subtle)]">
                  <th className="py-1.5">Cadre</th>
                  <th className="py-1.5 text-right">Entries</th>
                  <th className="py-1.5 text-right">Total Earned</th>
                  <th className="py-1.5 text-right">Pending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]/60">
                {cadreSummary.map((c) => (
                  <tr key={c.rank}>
                    <td className="py-1.5 font-mono text-[var(--aja-accent)]">{c.rank}</td>
                    <td className="py-1.5 text-right font-mono">{c.entryCount}</td>
                    <td className="py-1.5 text-right font-mono">{formatPaiseINR(c.totalEarnedPaise, true)}</td>
                    <td className="py-1.5 text-right font-mono text-[#D97706]">
                      {formatPaiseINR(c.pendingPaise, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
