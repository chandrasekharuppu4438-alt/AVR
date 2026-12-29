import React, { useMemo, useState } from 'react';
import { CheckCircle2, Layers, Send, ShieldCheck, XCircle } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useFinancialStore } from '../../../context/FinancialContext';
import { getFinanceCapabilities } from '../../../lib/finance/financePermissions';
import { formatPaiseINR } from '../../../lib/finance/moneyMath';

export function SettlementApprovalPanel() {
  const { activeRole, members } = useAjaStore();
  const {
    scopedLedgerEntries,
    scopedSettlements,
    scopedBatches,
    approvals,
    transitionLedgerApproval,
    createSettlementForMember,
    createBatchSettlement,
    submitAgentPayoutRequest,
  } = useFinancialStore();
  const caps = getFinanceCapabilities(activeRole);

  const [reviewNotes, setReviewNotes] = useState('');
  const [batchTitle, setBatchTitle] = useState('Monthly Differential Commission Batch');
  const [batchPeriod, setBatchPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const reviewQueue = useMemo(
    () =>
      scopedLedgerEntries.filter(
        (e) =>
          e.status === 'PENDING' ||
          e.status === 'MANAGER_REVIEWED' ||
          e.status === 'RETURNED_FOR_CORRECTION'
      ),
    [scopedLedgerEntries]
  );

  const membersWithApprovedUnsettled = useMemo(() => {
    const map = new Map<string, { memberId: string; name: string; rank: string; count: number; totalPaise: number }>();
    for (const e of scopedLedgerEntries) {
      if ((e.status === 'APPROVED' || e.status === 'SETTLEMENT_ELIGIBLE') && !e.settlementId && e.amountPaise > 0) {
        const cur = map.get(e.recipientMemberId) ?? {
          memberId: e.recipientMemberId,
          name: e.recipientName,
          rank: e.rank,
          count: 0,
          totalPaise: 0,
        };
        cur.count += 1;
        cur.totalPaise += e.amountPaise;
        map.set(e.recipientMemberId, cur);
      }
    }
    return Array.from(map.values());
  }, [scopedLedgerEntries]);

  const handleTransition = (
    entryId: string,
    targetStatus: 'MANAGER_REVIEWED' | 'APPROVED' | 'RETURNED_FOR_CORRECTION' | 'REJECTED'
  ) => {
    const res = transitionLedgerApproval({
      entryId,
      targetStatus,
      notes: reviewNotes || `Reviewed and marked ${targetStatus}`,
    });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Transition blocked.' });
    } else if (res.data) {
      setFeedback({
        tone: 'success',
        text: `${res.data.ledgerRef} updated to ${res.data.status}.`,
      });
      setReviewNotes('');
    }
  };

  const handleCreateSingleSettlement = (memberId: string) => {
    const res = createSettlementForMember({ memberId, notes: reviewNotes });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Settlement creation blocked.' });
    } else if (res.data) {
      setFeedback({
        tone: 'success',
        text: `Settlement ${res.data.settlementRef} approved for payout (${formatPaiseINR(res.data.netPayablePaise, true)} net).`,
      });
    }
  };

  const handleCreateBatch = () => {
    const res = createBatchSettlement({
      title: batchTitle,
      periodLabel: batchPeriod,
      notes: reviewNotes,
    });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Batch creation blocked.' });
    } else if (res.data) {
      setFeedback({
        tone: 'success',
        text: `Batch ${res.data.batchRef} created with ${res.data.memberCount} member settlement(s) (${formatPaiseINR(res.data.totalNetPayablePaise, true)} net).`,
      });
    }
  };

  const handleQueuePayoutFromSettlement = (settlementId: string, memberId: string) => {
    const m = members.find((x) => x.id === memberId);
    if (!m) return;
    const res = submitAgentPayoutRequest({
      memberId,
      amountInr: 0, // Derived from settlement record
      settlementId,
    });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Could not queue payout.' });
    } else if (res.data) {
      setFeedback({
        tone: 'success',
        text: `Payout ${res.data.payoutRef} queued for treasury UTR confirmation.`,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-medium text-[var(--aja-text)]">
          Commission Approval & Settlement Governance (8.5)
        </h2>
        <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
          Multi-stage review with strict anti-self-approval and manager downline scoping. Settlements never simulate bank payout completion; treasury UTR confirmation is required in Payouts.
        </p>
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

      {/* Multi-stage Review Queue */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] px-5 py-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
            Commission Review Queue ({reviewQueue.length})
          </h3>
          <input
            type="text"
            value={reviewNotes}
            onChange={(e) => setReviewNotes(e.target.value)}
            placeholder="Review / rejection notes (required for reject or return)"
            className="w-full max-w-sm rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-1.5 text-xs text-[var(--aja-text)]"
          />
        </div>

        {reviewQueue.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--aja-text-muted)]">
            No pending commission ledger items awaiting review in your scope.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--aja-border)] text-[11px] text-[var(--aja-text-subtle)]">
                  <th className="px-4 py-2.5">Ledger Ref</th>
                  <th className="px-4 py-2.5">Booking</th>
                  <th className="px-4 py-2.5">Recipient</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5">Stage</th>
                  <th className="px-4 py-2.5 text-right">Governance Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]/60 tabular-nums">
                {reviewQueue.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2.5 font-mono text-[var(--aja-accent)]">{e.ledgerRef}</td>
                    <td className="px-4 py-2.5 font-mono">{e.bookingRef}</td>
                    <td className="px-4 py-2.5">
                      {e.recipientName}{' '}
                      <span className="font-mono text-[11px] text-[var(--aja-text-muted)]">({e.rank})</span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold">
                      {formatPaiseINR(e.amountPaise, true)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-[#D97706]">{e.status}</td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {caps.canManagerReviewCommission && e.status === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() => handleTransition(e.id, 'MANAGER_REVIEWED')}
                            className="inline-flex items-center gap-1 rounded border border-[var(--aja-border-strong)] px-2 py-1 text-[11px] text-[var(--aja-text)] hover:border-[var(--aja-accent)]"
                          >
                            <ShieldCheck className="h-3 w-3" />
                            Mgr Review
                          </button>
                        )}
                        {caps.canFinalApproveCommission && (
                          <button
                            type="button"
                            onClick={() => handleTransition(e.id, 'APPROVED')}
                            className="inline-flex items-center gap-1 rounded bg-[#16A34A] px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Approve
                          </button>
                        )}
                        {(caps.canManagerReviewCommission || caps.canFinalApproveCommission) && (
                          <button
                            type="button"
                            onClick={() => handleTransition(e.id, 'RETURNED_FOR_CORRECTION')}
                            className="rounded border border-[#D97706]/50 px-2 py-1 text-[11px] text-[#D97706]"
                          >
                            Return
                          </button>
                        )}
                        {caps.canFinalApproveCommission && (
                          <button
                            type="button"
                            onClick={() => handleTransition(e.id, 'REJECTED')}
                            className="inline-flex items-center gap-1 rounded border border-[#DC2626]/50 px-2 py-1 text-[11px] text-[#DC2626]"
                          >
                            <XCircle className="h-3 w-3" />
                            Reject
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Individual & Batch Settlement Creation */}
      {caps.canCreateSettlement && (
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
              <Layers className="h-3.5 w-3.5 text-[var(--aja-accent)]" />
              Ready for Settlement ({membersWithApprovedUnsettled.length} Members)
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={batchTitle}
                onChange={(e) => setBatchTitle(e.target.value)}
                className="rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
                placeholder="Batch title"
              />
              <input
                type="month"
                value={batchPeriod}
                onChange={(e) => setBatchPeriod(e.target.value)}
                className="rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)]"
              />
              <button
                type="button"
                onClick={handleCreateBatch}
                className="rounded-md bg-[var(--aja-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--aja-accent-fg)] whitespace-nowrap"
              >
                Create Settlement Batch
              </button>
            </div>
          </div>

          {membersWithApprovedUnsettled.length === 0 ? (
            <p className="text-xs text-[var(--aja-text-muted)]">
              Approve pending commissions above to make them eligible for individual or batch settlement.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--aja-border)] text-[11px] text-[var(--aja-text-subtle)]">
                    <th className="py-2 pr-3">Member</th>
                    <th className="py-2 pr-3">Cadre</th>
                    <th className="py-2 pr-3 text-right">Approved Entries</th>
                    <th className="py-2 pr-3 text-right">Gross Eligible</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--aja-border)]/60">
                  {membersWithApprovedUnsettled.map((m) => (
                    <tr key={m.memberId}>
                      <td className="py-2 pr-3 font-medium text-[var(--aja-text)]">{m.name}</td>
                      <td className="py-2 pr-3 font-mono text-[var(--aja-accent)]">{m.rank}</td>
                      <td className="py-2 pr-3 text-right font-mono">{m.count}</td>
                      <td className="py-2 pr-3 text-right font-mono font-semibold">
                        {formatPaiseINR(m.totalPaise, true)}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleCreateSingleSettlement(m.memberId)}
                          className="rounded border border-[var(--aja-accent)]/60 px-2.5 py-1 text-[11px] font-medium text-[var(--aja-accent)] hover:bg-[var(--aja-accent)] hover:text-[var(--aja-accent-fg)]"
                        >
                          Settle Member
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Settlements & Batches Table */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
            Settlement Records ({scopedSettlements.length}) · Batches ({scopedBatches.length})
          </h3>
        </div>
        {scopedSettlements.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--aja-text-muted)]">
            No settlement records created yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--aja-border)] text-[11px] text-[var(--aja-text-subtle)]">
                  <th className="px-4 py-2.5">Settlement Ref</th>
                  <th className="px-4 py-2.5">Member</th>
                  <th className="px-4 py-2.5 text-right">Gross</th>
                  <th className="px-4 py-2.5 text-right">TDS</th>
                  <th className="px-4 py-2.5 text-right">Net Payable</th>
                  <th className="px-4 py-2.5">Status</th>
                  {caps.canApproveOrConfirmPayout && <th className="px-4 py-2.5 text-right">Payout</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]/60">
                {scopedSettlements.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 font-mono text-[var(--aja-accent)]">{s.settlementRef}</td>
                    <td className="px-4 py-2.5 font-medium">{s.memberName}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{formatPaiseINR(s.grossAmountPaise, true)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#D97706]">
                      {formatPaiseINR(s.tdsAmountPaise, true)}
                      {s.taxIsEstimate && <span className="ml-1 text-[10px]">(Est)</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#16A34A]">
                      {formatPaiseINR(s.netPayablePaise, true)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px]">{s.status}</td>
                    {caps.canApproveOrConfirmPayout && (
                      <td className="px-4 py-2.5 text-right">
                        {!s.payoutId && s.status === 'APPROVED_FOR_PAYOUT' ? (
                          <button
                            type="button"
                            onClick={() => handleQueuePayoutFromSettlement(s.id, s.memberId)}
                            className="inline-flex items-center gap-1 rounded bg-[var(--aja-accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--aja-accent-fg)]"
                          >
                            <Send className="h-3 w-3" />
                            Queue Payout
                          </button>
                        ) : (
                          <span className="font-mono text-[11px] text-[var(--aja-text-muted)]">
                            {s.bankConfirmationRef ?? (s.payoutId ? 'QUEUED' : '—')}
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Approval Audit Log */}
      {approvals.length > 0 && (
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
            Recent Financial Approval Decisions ({approvals.length})
          </h3>
          <div className="space-y-1.5 text-xs">
            {approvals.slice(0, 8).map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--aja-border)]/50 pb-1.5"
              >
                <div>
                  <span className="font-mono text-[var(--aja-accent)]">{a.approvalRef}</span>
                  <span className="mx-2 text-[var(--aja-text-muted)]">
                    {a.previousStatus} → {a.nextStatus}
                  </span>
                  <span className="text-[var(--aja-text)]">{a.notes}</span>
                </div>
                <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
                  {a.actorName} ({a.actorRole})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
