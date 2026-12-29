import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Unlock, XCircle } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useBookingStore } from '../../../context/BookingContext';
import { formatINR } from '../../../lib/commissionEngine';
import { getBookingCapabilities } from '../../../lib/booking/bookingPermissions';
import type { CancellationReason, RefundRequestRecord, RefundStatus } from '../../../types/booking';

const CANCELLATION_REASONS: CancellationReason[] = [
  'CUSTOMER_REQUEST',
  'PAYMENT_FAILURE',
  'VERIFICATION_FAILURE',
  'INVENTORY_ISSUE',
  'COMPLIANCE_ISSUE',
  'MANAGEMENT_DECISION',
];

export function CancellationsRefundsPanel() {
  const { activeRole } = useAjaStore();
  const {
    scopedBookings,
    scopedCancellations,
    scopedRefunds,
    submitCancellationRequest,
    reviewCancellation,
    releaseCancelledInventory,
    progressRefundStatus,
  } = useBookingStore();

  const caps = getBookingCapabilities(activeRole);

  // Cancellation request form
  const [bookingId, setBookingId] = useState(scopedBookings[0]?.bookingId ?? '');
  const [reason, setReason] = useState<CancellationReason>('CUSTOMER_REQUEST');
  const [reasonDetails, setReasonDetails] = useState('');

  // Review inputs keyed by cancellationId
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [releaseCheck, setReleaseCheck] = useState<Record<string, boolean>>({});
  const [ruleRefByCan, setRuleRefByCan] = useState<Record<string, string>>({});
  const [deductionByCan, setDeductionByCan] = useState<Record<string, number>>({});

  // Refund progress inputs keyed by refundId
  const [payoutRefByRefund, setPayoutRefByRefund] = useState<Record<string, string>>({});
  const [refundNoteById, setRefundNoteById] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; msg: string } | null>(null);

  const cancellableBookings = scopedBookings.filter(
    (b) =>
      b.meta.extendedStatus !== 'CANCELLED' &&
      b.meta.extendedStatus !== 'REFUND_PENDING' &&
      b.meta.extendedStatus !== 'REFUNDED' &&
      b.meta.extendedStatus !== 'REJECTED'
  );

  const handleRequestCancellation = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitCancellationRequest({ bookingId, reason, reasonDetails });
    if (!res.ok || !res.data) {
      setFeedback({ tone: 'err', msg: res.error ?? 'Could not submit cancellation request.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      msg: `Cancellation request ${res.data.cancellationRef} submitted for management review. Plot inventory remains locked until cancellation is approved.`,
    });
    setReasonDetails('');
  };

  const handleReviewCancellation = (cancellationId: string, decision: 'APPROVED' | 'REJECTED') => {
    const res = reviewCancellation({
      cancellationId,
      decision,
      decisionNotes: reviewNotes[cancellationId] ?? '',
      releaseInventoryOnApproval: Boolean(releaseCheck[cancellationId]),
      contractualRuleReference: ruleRefByCan[cancellationId],
      confirmedDeductionAmount: deductionByCan[cancellationId] ?? 0,
    });
    if (!res.ok) {
      setFeedback({ tone: 'err', msg: res.error ?? 'Cancellation review failed.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      msg: `Cancellation ${decision}. ${res.data?.refund ? `Refund assessment ${res.data.refund.refundRef} created (${res.data.refund.status}).` : ''}`,
    });
  };

  const handleReleaseInventory = (cancellationId: string) => {
    const res = releaseCancelledInventory(
      cancellationId,
      'Explicit post-cancellation inventory release authorized by management'
    );
    if (!res.ok) {
      setFeedback({ tone: 'err', msg: res.error ?? 'Inventory release failed.' });
      return;
    }
    setFeedback({ tone: 'ok', msg: 'Plot inventory explicitly released back to AVAILABLE.' });
  };

  const handleRefundTransition = (refund: RefundRequestRecord, nextStatus: RefundStatus) => {
    const res = progressRefundStatus({
      refundId: refund.id,
      nextStatus,
      payoutMode: 'NEFT',
      payoutReference: payoutRefByRefund[refund.id],
      notes: refundNoteById[refund.id],
    });
    if (!res.ok) {
      setFeedback({ tone: 'err', msg: res.error ?? 'Refund update failed.' });
      return;
    }
    setFeedback({ tone: 'ok', msg: `Refund ${refund.refundRef} moved to ${nextStatus}.` });
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-md border px-4 py-2.5 text-xs ${
            feedback.tone === 'ok'
              ? 'border-[#1E7E5A]/45 bg-[#1E7E5A]/10 text-[#44B688]'
              : 'border-[#C94C4C]/45 bg-[#C94C4C]/10 text-[#E57373]'
          }`}
        >
          <span>{feedback.msg}</span>
          <button type="button" onClick={() => setFeedback(null)} className="ml-4 underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Screen 9: Submit Cancellation Request */}
      {caps.canRequestCancellation && (
        <form
          onSubmit={handleRequestCancellation}
          className="space-y-4 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5"
        >
          <div className="border-b border-[var(--aja-border)] pb-3">
            <h3 className="font-display text-lg font-medium text-[var(--aja-text)]">
              Submit Booking Cancellation Request
            </h3>
            <p className="text-xs text-[var(--aja-text-muted)]">
              Cancellations preserve full booking and payment history. Plot inventory is only released upon explicit Senior Management / Chairman approval.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Booking *</label>
              <select
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                <option value="">Select active booking...</option>
                {cancellableBookings.map((b) => (
                  <option key={b.bookingId} value={b.bookingId}>
                    {b.bookingId} · Plot {b.plotNumber} · {b.customerName} ({b.meta.extendedStatus})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Cancellation Reason *
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as CancellationReason)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
              >
                {CANCELLATION_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Detailed Reason *
              </label>
              <input
                type="text"
                required
                value={reasonDetails}
                onChange={(e) => setReasonDetails(e.target.value)}
                placeholder="Document customer request or compliance cause..."
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-accent)] px-4 py-2 text-xs font-semibold text-[var(--aja-accent-fg)]"
            >
              Submit Cancellation Request
            </button>
          </div>
        </form>
      )}

      {/* Cancellation Queue */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-4">
        <h3 className="font-display text-lg font-medium text-[var(--aja-text)]">
          Cancellation Requests & Inventory Release Control ({scopedCancellations.length})
        </h3>

        {scopedCancellations.length === 0 ? (
          <p className="rounded border border-dashed border-[var(--aja-border)] py-6 text-center text-xs text-[var(--aja-text-subtle)]">
            No cancellation requests recorded.
          </p>
        ) : (
          <div className="space-y-3">
            {scopedCancellations.map((c) => (
              <div
                key={c.id}
                className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] p-4 text-xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono font-semibold text-[var(--aja-accent)]">
                      {c.cancellationRef} · {c.bookingId} (Plot {c.plotNumber})
                    </p>
                    <p className="mt-0.5 text-[var(--aja-text)]">
                      {c.customerName} · Reason: <span className="font-mono">{c.reason}</span>
                    </p>
                    <p className="text-[var(--aja-text-muted)]">{c.reasonDetails}</p>
                  </div>
                  <div className="text-right font-mono text-[11px]">
                    <p className="text-[var(--aja-text)]">{c.workflowStatus}</p>
                    <p className="text-[var(--aja-text-subtle)]">
                      Inventory Released: {c.inventoryReleased ? 'YES' : 'NO'}
                    </p>
                  </div>
                </div>

                {c.workflowStatus === 'REQUESTED' && caps.canApproveCancellation && (
                  <div className="space-y-3 border-t border-[var(--aja-border)] pt-3">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        value={reviewNotes[c.id] ?? ''}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                        placeholder="Mandatory approval/rejection notes..."
                        className="rounded border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={ruleRefByCan[c.id] ?? ''}
                        onChange={(e) =>
                          setRuleRefByCan((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                        placeholder="Confirmed contractual clause ref (only if deducting)"
                        className="rounded border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        value={deductionByCan[c.id] ?? 0}
                        onChange={(e) =>
                          setDeductionByCan((prev) => ({
                            ...prev,
                            [c.id]: Number(e.target.value),
                          }))
                        }
                        placeholder="Confirmed deduction (₹0 default)"
                        className="rounded border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-2.5 py-1.5 font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-[11px] text-[var(--aja-text-muted)]">
                        <input
                          type="checkbox"
                          checked={Boolean(releaseCheck[c.id])}
                          onChange={(e) =>
                            setReleaseCheck((prev) => ({ ...prev, [c.id]: e.target.checked }))
                          }
                        />
                        Release plot {c.plotNumber} back to AVAILABLE upon approval
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleReviewCancellation(c.id, 'APPROVED')}
                          className="inline-flex items-center gap-1 rounded bg-[#1E7E5A] px-3 py-1.5 font-semibold text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve Cancellation
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewCancellation(c.id, 'REJECTED')}
                          className="inline-flex items-center gap-1 rounded border border-[#C94C4C]/60 px-3 py-1.5 text-[#E57373]"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {c.workflowStatus === 'APPROVED' &&
                  !c.inventoryReleased &&
                  caps.canReleaseInventoryAfterCancel && (
                    <div className="flex justify-end border-t border-[var(--aja-border)] pt-2">
                      <button
                        type="button"
                        onClick={() => handleReleaseInventory(c.id)}
                        className="inline-flex items-center gap-1 rounded border border-[var(--aja-accent)]/60 px-3 py-1.5 text-[11px] text-[var(--aja-accent)]"
                      >
                        <Unlock className="h-3.5 w-3.5" /> Explicitly Release Plot {c.plotNumber}
                      </button>
                    </div>
                  )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Screen 10: Refund Tracking & Governance */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-4">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--aja-accent)]" />
          <div>
            <h3 className="font-display text-lg font-medium text-[var(--aja-text)]">
              Refund Eligibility & Payout Tracking ({scopedRefunds.length})
            </h3>
            <p className="text-xs text-[var(--aja-text-muted)]">
              No automatic legal deductions are calculated and no refund payout dates are promised without approved policy authorization.
            </p>
          </div>
        </div>

        {scopedRefunds.length === 0 ? (
          <p className="rounded border border-dashed border-[var(--aja-border)] py-6 text-center text-xs text-[var(--aja-text-subtle)]">
            No refund records generated yet. Approved cancellations automatically create a refund eligibility record.
          </p>
        ) : (
          <div className="space-y-3">
            {scopedRefunds.map((r) => (
              <div
                key={r.id}
                className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] p-4 text-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono font-semibold text-[var(--aja-accent)]">
                      {r.refundRef} · {r.bookingId} · {r.customerName}
                    </p>
                    <p className="mt-0.5 text-[var(--aja-text-muted)] tabular-nums">
                      Verified Paid: {formatINR(r.verifiedPaidAmount)} · Confirmed Deduction:{' '}
                      {formatINR(r.confirmedDeductionAmount)}
                      {r.contractualRuleReference ? ` (${r.contractualRuleReference})` : ''} ·{' '}
                      <strong>Eligible Refund: {formatINR(r.eligibleRefundAmount)}</strong>
                    </p>
                  </div>
                  <span className="rounded border border-[var(--aja-border-strong)] px-2.5 py-1 font-mono text-[11px]">
                    {r.status}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--aja-text-subtle)]">{r.policyDisclosure}</p>

                {caps.canApproveRefund &&
                  r.status !== 'COMPLETED' &&
                  r.status !== 'REJECTED' &&
                  r.status !== 'NOT_APPLICABLE' && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-[var(--aja-border)] pt-3">
                      <input
                        type="text"
                        value={payoutRefByRefund[r.id] ?? ''}
                        onChange={(e) =>
                          setPayoutRefByRefund((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        placeholder="Payout UTR / Cheque ref (for COMPLETED)..."
                        className="w-56 rounded border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-2.5 py-1.5 font-mono text-xs"
                      />
                      <input
                        type="text"
                        value={refundNoteById[r.id] ?? ''}
                        onChange={(e) =>
                          setRefundNoteById((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        placeholder="Governance / rejection notes..."
                        className="min-w-[180px] flex-1 rounded border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-2.5 py-1.5 text-xs"
                      />
                      {r.status === 'PENDING_REVIEW' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleRefundTransition(r, 'APPROVED')}
                            className="rounded bg-[#1E7E5A] px-3 py-1.5 font-semibold text-white"
                          >
                            Approve Refund
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRefundTransition(r, 'REJECTED')}
                            className="rounded border border-[#C94C4C]/60 px-3 py-1.5 text-[#E57373]"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {r.status === 'APPROVED' && (
                        <button
                          type="button"
                          onClick={() => handleRefundTransition(r, 'PROCESSING')}
                          className="rounded border border-[var(--aja-accent)]/60 px-3 py-1.5 text-[var(--aja-accent)]"
                        >
                          Mark Processing
                        </button>
                      )}
                      {(r.status === 'APPROVED' || r.status === 'PROCESSING') && (
                        <button
                          type="button"
                          onClick={() => handleRefundTransition(r, 'COMPLETED')}
                          className="rounded bg-[var(--aja-accent)] px-3 py-1.5 font-semibold text-[var(--aja-accent-fg)]"
                        >
                          Complete Payout
                        </button>
                      )}
                    </div>
                  )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
