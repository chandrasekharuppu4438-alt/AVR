import React, { useState } from 'react';
import { Banknote, CheckCircle2, Info, RotateCcw, XCircle } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useFinancialStore } from '../../../context/FinancialContext';
import { getFinanceCapabilities } from '../../../lib/finance/financePermissions';
import { formatPaiseINR } from '../../../lib/finance/moneyMath';

export function PayoutDisbursementPanel() {
  const { activeRole, activeMemberId } = useAjaStore();
  const {
    scopedWalletAccounts,
    scopedPayouts,
    bankAdapterStatus,
    submitAgentPayoutRequest,
    processPayoutAction,
  } = useFinancialStore();
  const caps = getFinanceCapabilities(activeRole);

  const ownWallet = scopedWalletAccounts.find((w) => w.memberId === activeMemberId);
  const [reqAmountInr, setReqAmountInr] = useState('');
  const [utrByPayoutId, setUtrByPayoutId] = useState<Record<string, string>>({});
  const [reasonByPayoutId, setReasonByPayoutId] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const handleRequestPayout = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(reqAmountInr);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setFeedback({ tone: 'error', text: 'Enter a valid INR payout amount.' });
      return;
    }
    const res = submitAgentPayoutRequest({
      memberId: activeMemberId,
      amountInr: numeric,
    });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Payout request blocked.' });
    } else if (res.data) {
      setFeedback({
        tone: 'success',
        text: `Payout request ${res.data.payoutRef} submitted for treasury verification.`,
      });
      setReqAmountInr('');
    }
  };

  const handleAction = (
    payoutId: string,
    action: 'APPROVE' | 'CONFIRM_PAID' | 'MARK_FAILED' | 'REJECT' | 'REVERSE'
  ) => {
    const res = processPayoutAction({
      payoutId,
      action,
      utrReference: utrByPayoutId[payoutId],
      reason: reasonByPayoutId[payoutId],
    });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Payout action blocked.' });
    } else if (res.data) {
      setFeedback({
        tone: 'success',
        text: `Payout ${res.data.payoutRef} transitioned to ${res.data.status}.`,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-medium text-[var(--aja-text)]">
          Agent Payouts & Bank Disbursement Queue (8.7)
        </h2>
        <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
          Disbursements strictly validate against ledger-derived available balances and require a real bank UTR confirmation reference before marking PAID.
        </p>
      </div>

      {/* Honest Bank Adapter Status Banner */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] p-4 text-xs">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--aja-accent)]" />
        <div>
          <span className="font-mono font-semibold text-[var(--aja-accent)]">
            {bankAdapterStatus.providerType} · {bankAdapterStatus.status}
          </span>
          <p className="mt-0.5 text-[var(--aja-text-muted)]">{bankAdapterStatus.message}</p>
        </div>
      </div>

      {/* Agent Self-Payout Request Form */}
      {caps.canRequestOwnPayout && ownWallet && ownWallet.isCommissionEligible && (
        <form
          onSubmit={handleRequestPayout}
          className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
              Submit Own Payout Request ({ownWallet.memberName} · {ownWallet.rank})
            </span>
            <span className="font-mono text-[#16A34A] tabular-nums">
              Derived Available: {formatPaiseINR(ownWallet.availableForSettlementPaise, true)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="number"
              min={1}
              step="0.01"
              value={reqAmountInr}
              onChange={(e) => setReqAmountInr(e.target.value)}
              placeholder="Amount in INR"
              className="w-48 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)] tabular-nums"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-accent)] px-4 py-2 text-xs font-semibold text-[var(--aja-accent-fg)]"
            >
              <Banknote className="h-3.5 w-3.5" />
              Request Disbursement
            </button>
            <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
              Bank: {ownWallet.bankMasked}
            </span>
          </div>
        </form>
      )}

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

      {/* Payout Queue Table */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
            Payout & Disbursement Register ({scopedPayouts.length})
          </h3>
        </div>
        {scopedPayouts.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--aja-text-muted)]">
            No payout requests recorded in your role scope.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--aja-border)] text-[11px] text-[var(--aja-text-subtle)]">
                  <th className="px-4 py-2.5">Payout Ref</th>
                  <th className="px-4 py-2.5">Recipient / Bank</th>
                  <th className="px-4 py-2.5 text-right">Gross</th>
                  <th className="px-4 py-2.5 text-right">TDS</th>
                  <th className="px-4 py-2.5 text-right">Net Payable</th>
                  <th className="px-4 py-2.5">Status / UTR</th>
                  {caps.canApproveOrConfirmPayout && <th className="px-4 py-2.5">Treasury Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]/60">
                {scopedPayouts.map((p) => {
                  const canConfirm =
                    p.status === 'REQUESTED' || p.status === 'APPROVED' || p.status === 'DISBURSEMENT_PENDING';
                  return (
                    <tr key={p.id}>
                      <td className="px-4 py-2.5 font-mono text-[var(--aja-accent)]">{p.payoutRef}</td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[var(--aja-text)]">
                          {p.memberName} <span className="font-mono text-[11px] text-[var(--aja-text-muted)]">({p.rank})</span>
                        </div>
                        <div className="font-mono text-[11px] text-[var(--aja-text-subtle)]">{p.bankMasked}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatPaiseINR(p.grossAmountPaise, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[#D97706]">
                        {formatPaiseINR(p.tdsAmountPaise, true)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#16A34A]">
                        {formatPaiseINR(p.netPayablePaise, true)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">
                        <div
                          className={
                            p.status === 'PAID'
                              ? 'text-[#16A34A]'
                              : p.status === 'FAILED' || p.status === 'REJECTED' || p.status === 'REVERSED'
                                ? 'text-[#DC2626]'
                                : 'text-[#D97706]'
                          }
                        >
                          {p.status}
                        </div>
                        {p.utrReference && (
                          <div className="text-[10px] text-[var(--aja-text-muted)]">UTR: {p.utrReference}</div>
                        )}
                      </td>
                      {caps.canApproveOrConfirmPayout && (
                        <td className="px-4 py-2.5">
                          {canConfirm && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <input
                                type="text"
                                value={utrByPayoutId[p.id] ?? ''}
                                onChange={(e) =>
                                  setUtrByPayoutId((prev) => ({ ...prev, [p.id]: e.target.value }))
                                }
                                placeholder="Real Bank UTR"
                                className="w-32 rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1 font-mono text-[11px] text-[var(--aja-text)]"
                              />
                              <button
                                type="button"
                                onClick={() => handleAction(p.id, 'CONFIRM_PAID')}
                                className="inline-flex items-center gap-1 rounded bg-[#16A34A] px-2 py-1 text-[11px] font-semibold text-white"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Confirm Paid
                              </button>
                              <input
                                type="text"
                                value={reasonByPayoutId[p.id] ?? ''}
                                onChange={(e) =>
                                  setReasonByPayoutId((prev) => ({ ...prev, [p.id]: e.target.value }))
                                }
                                placeholder="Fail/Reject reason"
                                className="w-28 rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1 text-[11px] text-[var(--aja-text)]"
                              />
                              <button
                                type="button"
                                onClick={() => handleAction(p.id, 'REJECT')}
                                className="inline-flex items-center gap-1 rounded border border-[#DC2626]/50 px-2 py-1 text-[11px] text-[#DC2626]"
                              >
                                <XCircle className="h-3 w-3" />
                                Reject
                              </button>
                            </div>
                          )}
                          {p.status === 'PAID' && (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={reasonByPayoutId[p.id] ?? ''}
                                onChange={(e) =>
                                  setReasonByPayoutId((prev) => ({ ...prev, [p.id]: e.target.value }))
                                }
                                placeholder="Reversal reason"
                                className="w-28 rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1 text-[11px] text-[var(--aja-text)]"
                              />
                              <button
                                type="button"
                                onClick={() => handleAction(p.id, 'REVERSE')}
                                className="inline-flex items-center gap-1 rounded border border-[#DC2626]/50 px-2 py-1 text-[11px] text-[#DC2626]"
                              >
                                <RotateCcw className="h-3 w-3" />
                                Reverse
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
