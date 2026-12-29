import React, { useMemo, useState } from 'react';
import { Scale, Wallet } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useFinancialStore } from '../../../context/FinancialContext';
import { getFinanceCapabilities } from '../../../lib/finance/financePermissions';
import { buildWalletStatement } from '../../../lib/finance/walletService';
import { formatPaiseINR } from '../../../lib/finance/moneyMath';

export function LedgerWalletPanel() {
  const { activeRole, members } = useAjaStore();
  const { scopedWalletAccounts, walletTransactions, recordWalletAdjustment } = useFinancialStore();
  const caps = getFinanceCapabilities(activeRole);

  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    scopedWalletAccounts[0]?.memberId ?? ''
  );
  const [adjDirection, setAdjDirection] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [adjAmountInr, setAdjAmountInr] = useState<string>('');
  const [adjReason, setAdjReason] = useState<string>('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const effectiveMemberId =
    selectedMemberId && scopedWalletAccounts.some((w) => w.memberId === selectedMemberId)
      ? selectedMemberId
      : scopedWalletAccounts[0]?.memberId ?? '';

  const selectedMember = useMemo(
    () => members.find((m) => m.id === effectiveMemberId),
    [members, effectiveMemberId]
  );

  const statement = useMemo(() => {
    if (!selectedMember) return null;
    const today = new Date().toISOString().slice(0, 10);
    return buildWalletStatement({
      member: selectedMember,
      walletTransactions,
      fromDate: '2025-01-01',
      toDate: today,
    });
  }, [selectedMember, walletTransactions]);

  const handleAdjustmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(adjAmountInr);
    if (!effectiveMemberId || !Number.isFinite(numeric) || numeric <= 0) {
      setFeedback({ tone: 'error', text: 'Enter a positive INR adjustment amount.' });
      return;
    }
    const res = recordWalletAdjustment({
      memberId: effectiveMemberId,
      direction: adjDirection,
      amountInr: numeric,
      reason: adjReason,
    });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Adjustment blocked.' });
    } else if (res.data) {
      setFeedback({
        tone: 'success',
        text: `Authorized wallet adjustment ${res.data.txnRef} recorded.`,
      });
      setAdjAmountInr('');
      setAdjReason('');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-medium text-[var(--aja-text)]">
          Authoritative Ledger-Derived Wallets (8.4)
        </h2>
        <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
          All six balance categories are derived strictly from immutable commission ledger entries, authorized adjustments, and payouts — never mutable client balance fields.
        </p>
      </div>

      {/* Derived Wallet Accounts Table */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
            Derived Agent Wallet Accounts ({scopedWalletAccounts.length})
          </h3>
          <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
            SOURCE_OF_TRUTH = IMMUTABLE_LEDGER
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] text-[11px] text-[var(--aja-text-subtle)]">
                <th className="px-4 py-2.5">Member</th>
                <th className="px-4 py-2.5">Cadre</th>
                <th className="px-4 py-2.5 text-right">Pending</th>
                <th className="px-4 py-2.5 text-right">Available</th>
                <th className="px-4 py-2.5 text-right">Reserved</th>
                <th className="px-4 py-2.5 text-right">Paid / Settled</th>
                <th className="px-4 py-2.5 text-right">Reversed</th>
                <th className="px-4 py-2.5 text-right">Adjusted Net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]/60 tabular-nums">
              {scopedWalletAccounts.map((w) => {
                const isSelected = w.memberId === effectiveMemberId;
                return (
                  <tr
                    key={w.memberId}
                    onClick={() => setSelectedMemberId(w.memberId)}
                    className={`cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--aja-accent)]/10'
                        : 'hover:bg-[var(--aja-surface-elevated)]/40'
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <span className="font-medium text-[var(--aja-text)]">{w.memberName}</span>
                      <span className="ml-2 font-mono text-[11px] text-[var(--aja-text-subtle)]">
                        {w.bankMasked}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[var(--aja-accent)]">{w.rank}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#D97706]">
                      {formatPaiseINR(w.pendingPaise, true)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#16A34A]">
                      {formatPaiseINR(w.availableForSettlementPaise, true)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[var(--aja-text-muted)]">
                      {formatPaiseINR(w.reservedForPayoutPaise, true)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[var(--aja-text)]">
                      {formatPaiseINR(w.paidSettledPaise, true)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#DC2626]">
                      {formatPaiseINR(w.reversedPaise, true)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[var(--aja-text-muted)]">
                      {formatPaiseINR(w.adjustedNetPaise, true)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Governed Authorized Wallet Adjustment */}
      {caps.canRecordWalletAdjustment && selectedMember && (
        <form
          onSubmit={handleAdjustmentSubmit}
          className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-4"
        >
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
            <Scale className="h-3.5 w-3.5 text-[var(--aja-accent)]" />
            Governed Wallet Adjustment · {selectedMember.name} ({selectedMember.rank})
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <select
              value={adjDirection}
              onChange={(e) => setAdjDirection(e.target.value as 'CREDIT' | 'DEBIT')}
              className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
            >
              <option value="CREDIT">Authorized Credit (+)</option>
              <option value="DEBIT">Authorized Debit (-)</option>
            </select>
            <input
              type="number"
              min="1"
              step="0.01"
              value={adjAmountInr}
              onChange={(e) => setAdjAmountInr(e.target.value)}
              placeholder="Amount (INR)"
              className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)] tabular-nums"
            />
            <input
              type="text"
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="Mandatory audit justification"
              className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
            />
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-accent)] px-4 py-2 text-xs font-semibold text-[var(--aja-accent-fg)] hover:opacity-90 whitespace-nowrap"
            >
              Post Adjustment
            </button>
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
        </form>
      )}

      {/* Selected Member Opening/Closing Wallet Statement */}
      {statement && (
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
              <Wallet className="h-3.5 w-3.5 text-[var(--aja-accent)]" />
              Wallet Statement · {statement.memberName} ({statement.fromDate} to {statement.toDate})
            </div>
            <div className="flex flex-wrap gap-4 font-mono text-xs tabular-nums">
              <span>Opening: {formatPaiseINR(statement.openingAvailablePaise, true)}</span>
              <span className="text-[#16A34A]">
                Credits: +{formatPaiseINR(statement.periodCreditsPaise, true)}
              </span>
              <span className="text-[#DC2626]">
                Debits: -{formatPaiseINR(statement.periodDebitsPaise + statement.periodReversalsPaise, true)}
              </span>
              <span className="font-semibold text-[var(--aja-text)]">
                Closing: {formatPaiseINR(statement.closingAvailablePaise, true)}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--aja-border)] text-[11px] text-[var(--aja-text-subtle)]">
                  <th className="py-2 pr-3">Txn Ref</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Source Ref</th>
                  <th className="py-2 pr-3">Description</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]/60 tabular-nums">
                {statement.transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 pr-3 font-mono text-[var(--aja-accent)]">{t.txnRef}</td>
                    <td className="py-2 pr-3 font-mono text-[11px] text-[var(--aja-text-muted)]">{t.type}</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">{t.sourceRefId}</td>
                    <td className="py-2 pr-3 text-[var(--aja-text)]">{t.description}</td>
                    <td
                      className={`py-2 text-right font-mono font-semibold ${
                        t.amountPaise < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
                      }`}
                    >
                      {t.amountPaise >= 0 ? '+' : ''}
                      {formatPaiseINR(t.amountPaise, true)}
                    </td>
                  </tr>
                ))}
                {statement.transactions.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-[var(--aja-text-muted)]">
                      No wallet ledger transactions recorded for this member in the selected period.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
