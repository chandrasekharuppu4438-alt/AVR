import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useBookingStore } from '../../../context/BookingContext';
import { formatINR } from '../../../lib/commissionEngine';
import { getBookingCapabilities } from '../../../lib/booking/bookingPermissions';
import { getPaymentGatewayAdapterStatus } from '../../../lib/booking/bookingPaymentService';
import type {
  ExtendedPaymentMethod,
  PaymentCategory,
  PaymentReceiptRecord,
} from '../../../types/booking';

const CATEGORIES: PaymentCategory[] = [
  'BOOKING_AMOUNT',
  'ADVANCE_PAYMENT',
  'INSTALLMENT',
  'BALANCE_PAYMENT',
  'OTHER_APPROVED',
];

const METHODS: ExtendedPaymentMethod[] = [
  'BANK_TRANSFER',
  'NEFT',
  'RTGS',
  'IMPS',
  'UPI',
  'CHEQUE',
  'DD',
  'CASH',
  'ONLINE_GATEWAY',
];

export function BookingPaymentsPanel() {
  const { activeRole } = useAjaStore();
  const {
    scopedBookings,
    scopedPayments,
    scopedReceipts,
    recordBookingPayment,
    verifyBookingPayment,
    reissueVerifiedReceipt,
  } = useBookingStore();

  const caps = getBookingCapabilities(activeRole);
  const gatewayStatus = useMemo(() => getPaymentGatewayAdapterStatus(), []);

  // Record payment form state
  const [bookingId, setBookingId] = useState(scopedBookings[0]?.bookingId ?? '');
  const [amount, setAmount] = useState<number>(100000);
  const [category, setCategory] = useState<PaymentCategory>('BOOKING_AMOUNT');
  const [method, setMethod] = useState<ExtendedPaymentMethod>('NEFT');
  const [reference, setReference] = useState('');
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [notes, setNotes] = useState('');

  // Verification / Reissue state
  const [evidenceChecks, setEvidenceChecks] = useState<Record<string, boolean>>({});
  const [reasonByPayment, setReasonByPayment] = useState<Record<string, string>>({});
  const [reissueReason, setReissueReason] = useState('');
  const [selectedReceipt, setSelectedReceipt] = useState<PaymentReceiptRecord | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; msg: string } | null>(null);

  const selectedBooking = useMemo(
    () => scopedBookings.find((b) => b.bookingId === bookingId),
    [scopedBookings, bookingId]
  );

  const summary = useMemo(() => {
    let verified = 0;
    let pending = 0;
    let backlogCount = 0;
    for (const p of scopedPayments) {
      if (p.meta.extendedStatus === 'VERIFIED') verified += p.amount;
      else if (
        p.meta.extendedStatus === 'PENDING' ||
        p.meta.extendedStatus === 'SUBMITTED' ||
        p.meta.extendedStatus === 'INITIATED'
      ) {
        pending += p.amount;
        backlogCount += 1;
      }
    }
    return { verified, pending, backlogCount };
  }, [scopedPayments]);

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordBookingPayment({
      bookingId,
      amount,
      category,
      method,
      transactionReference: reference,
      evidenceSummary,
      notes,
    });
    if (!res.ok || !res.data) {
      setFeedback({ tone: 'err', msg: res.error ?? 'Payment entry failed.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      msg: `Payment ${res.data.payment.paymentId} recorded as ${res.data.payment.meta.extendedStatus}. Provisional acknowledgement ${res.data.provisionalAck?.receiptNumber ?? ''} issued. Awaiting finance verification.`,
    });
    setReference('');
    setEvidenceSummary('');
    setNotes('');
  };

  const handleVerifyAction = (
    paymentId: string,
    decision: 'VERIFIED' | 'REJECTED' | 'REVERSED'
  ) => {
    const res = verifyBookingPayment({
      paymentId,
      decision,
      evidenceChecked: Boolean(evidenceChecks[paymentId]),
      reason: reasonByPayment[paymentId],
    });
    if (!res.ok) {
      setFeedback({ tone: 'err', msg: res.error ?? 'Verification action failed.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      msg:
        decision === 'VERIFIED'
          ? `Payment ${paymentId} VERIFIED. Official receipt ${res.data?.receipt?.receiptNumber ?? ''} issued. Commission ledger untouched.`
          : `Payment ${paymentId} marked ${decision}.`,
    });
  };

  const handleReissue = (receiptId: string) => {
    const res = reissueVerifiedReceipt({
      receiptId,
      reason: reissueReason.trim() || 'Customer requested duplicate verified receipt copy',
    });
    if (!res.ok || !res.data) {
      setFeedback({ tone: 'err', msg: res.error ?? 'Reissue failed.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      msg: `Tracked receipt reissue ${res.data.receiptNumber} created (original preserved immutable).`,
    });
    setReissueReason('');
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip — Verified strictly separated from Pending */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#44B688]">
            Verified Payments Total
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#44B688] tabular-nums">
            {formatINR(summary.verified)}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#C9A45C]">
            Pending Verification (Unverified)
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#C9A45C] tabular-nums">
            {formatINR(summary.pending)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--aja-text-subtle)]">
            {summary.backlogCount} item(s) — excluded from verified balances & receipts
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--aja-text-subtle)]">
            Online Gateway Adapter
          </p>
          <p className="mt-1 font-mono text-xs font-semibold text-[#C9A45C]">
            {gatewayStatus.status}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--aja-text-subtle)]">
            Manual bank/UPI/cheque verification active; no simulated gateway charges.
          </p>
        </div>
      </div>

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

      {/* Record New Booking Payment Form (Staff only) */}
      {caps.canRecordPayment && (
        <form
          onSubmit={handleRecordPayment}
          className="space-y-4 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--aja-border)] pb-3">
            <div>
              <h3 className="font-display text-lg font-medium text-[var(--aja-text)]">
                Record Booking Payment Submission
              </h3>
              <p className="text-xs text-[var(--aja-text-muted)]">
                Creates a PENDING / SUBMITTED entry with idempotency protection. Never marks verified or triggers commissions automatically.
              </p>
            </div>
            {selectedBooking && (
              <span className="font-mono text-xs text-[var(--aja-accent)] tabular-nums">
                Verified Balance: {formatINR(selectedBooking.outstandingBalance)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Booking *</label>
              <select
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                <option value="">Select booking...</option>
                {scopedBookings.map((b) => (
                  <option key={b.bookingId} value={b.bookingId}>
                    {b.bookingId} · Plot {b.plotNumber} · {b.customerName} (Bal:{' '}
                    {formatINR(b.outstandingBalance)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PaymentCategory)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Method</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as ExtendedPaymentMethod)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Amount (₹) *</label>
              <input
                type="number"
                min={1}
                required
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)] tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                UTR / Bank Ref / Cheque # *
              </label>
              <input
                type="text"
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. UTR402918273645"
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Verification Evidence Summary
              </label>
              <input
                type="text"
                value={evidenceSummary}
                onChange={(e) => setEvidenceSummary(e.target.value)}
                placeholder="Bank credit statement ref / cheque scan ref"
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full rounded-md bg-[var(--aja-accent)] py-2 text-xs font-semibold text-[var(--aja-accent-fg)]"
              >
                Submit Payment for Verification
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Payment Ledger & Finance Verification Queue (Screen 7) */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-medium text-[var(--aja-text)]">
            Booking Payment Transaction History ({scopedPayments.length})
          </h3>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--aja-text-subtle)]">
            <ShieldAlert className="h-3.5 w-3.5 text-[var(--aja-accent)]" />
            Commission Auto-Award: OFF (verified transactions governed separately)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                <th className="py-2 pr-3">Payment ID</th>
                <th className="py-2 pr-3">Booking / Plot</th>
                <th className="py-2 pr-3">Category / Method</th>
                <th className="py-2 pr-3">Reference</th>
                <th className="py-2 pr-3 text-right">Amount</th>
                <th className="py-2 pr-3">Status</th>
                {caps.canVerifyPayment && <th className="py-2 text-right">Finance Verification</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {scopedPayments.map((p) => {
                const isPending =
                  p.meta.extendedStatus === 'PENDING' ||
                  p.meta.extendedStatus === 'SUBMITTED' ||
                  p.meta.extendedStatus === 'INITIATED';
                return (
                  <tr key={p.paymentId}>
                    <td className="py-3 pr-3 font-mono text-[var(--aja-accent)]">{p.paymentId}</td>
                    <td className="py-3 pr-3">
                      <span className="font-mono text-[var(--aja-text)]">{p.bookingId}</span>
                      <span className="ml-1.5 text-[var(--aja-text-subtle)]">
                        Plot {p.plotNumber} · {p.customerName}
                      </span>
                    </td>
                    <td className="py-3 pr-3 font-mono text-[11px] text-[var(--aja-text-muted)]">
                      {p.meta.category} · {p.meta.extendedMethod}
                    </td>
                    <td className="py-3 pr-3 font-mono text-[11px] text-[var(--aja-text)]">
                      {p.reference}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono font-semibold tabular-nums">
                      {formatINR(p.amount)}
                    </td>
                    <td className="py-3 pr-3 font-mono text-[11px]">
                      <span
                        className={
                          p.meta.extendedStatus === 'VERIFIED'
                            ? 'text-[#44B688]'
                            : p.meta.extendedStatus === 'REJECTED' ||
                                p.meta.extendedStatus === 'REVERSED'
                              ? 'text-[#E57373]'
                              : 'text-[#C9A45C]'
                        }
                      >
                        {p.meta.extendedStatus}
                      </span>
                    </td>
                    {caps.canVerifyPayment && (
                      <td className="py-3 text-right">
                        {isPending && (
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <label className="inline-flex items-center gap-1 text-[11px] text-[var(--aja-text-muted)]">
                              <input
                                type="checkbox"
                                checked={Boolean(evidenceChecks[p.paymentId])}
                                onChange={(e) =>
                                  setEvidenceChecks((prev) => ({
                                    ...prev,
                                    [p.paymentId]: e.target.checked,
                                  }))
                                }
                              />
                              Bank proof checked
                            </label>
                            <input
                              type="text"
                              value={reasonByPayment[p.paymentId] ?? ''}
                              onChange={(e) =>
                                setReasonByPayment((prev) => ({
                                  ...prev,
                                  [p.paymentId]: e.target.value,
                                }))
                              }
                              placeholder="Reject reason..."
                              className="w-32 rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => handleVerifyAction(p.paymentId, 'VERIFIED')}
                              className="inline-flex items-center gap-1 rounded bg-[#1E7E5A] px-2.5 py-1 text-[11px] font-semibold text-white"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Verify
                            </button>
                            <button
                              type="button"
                              onClick={() => handleVerifyAction(p.paymentId, 'REJECTED')}
                              className="inline-flex items-center gap-1 rounded border border-[#C94C4C]/60 px-2 py-1 text-[11px] text-[#E57373]"
                            >
                              <XCircle className="h-3 w-3" /> Reject
                            </button>
                          </div>
                        )}
                        {p.meta.extendedStatus === 'VERIFIED' && caps.canReversePayment && (
                          <div className="flex items-center justify-end gap-1.5">
                            <input
                              type="text"
                              value={reasonByPayment[p.paymentId] ?? ''}
                              onChange={(e) =>
                                setReasonByPayment((prev) => ({
                                  ...prev,
                                  [p.paymentId]: e.target.value,
                                }))
                              }
                              placeholder="Reversal reason..."
                              className="w-32 rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => handleVerifyAction(p.paymentId, 'REVERSED')}
                              className="inline-flex items-center gap-1 rounded border border-[#C94C4C]/60 px-2 py-1 text-[11px] text-[#E57373]"
                            >
                              <RotateCcw className="h-3 w-3" /> Reverse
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
      </div>

      {/* Screen 8: Payment Receipts & Provisional Acknowledgements */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-medium text-[var(--aja-text)]">
              Verified Payment Receipts & Provisional Acknowledgements ({scopedReceipts.length})
            </h3>
            <p className="text-xs text-[var(--aja-text-muted)]">
              Official receipts (RCPT-*) are generated strictly upon VERIFIED status. Original receipts are immutable; reissues create tracked copies. Zero fabricated GSTIN.
            </p>
          </div>
          <input
            type="text"
            value={reissueReason}
            onChange={(e) => setReissueReason(e.target.value)}
            placeholder="Receipt reissue reason..."
            className="w-60 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-1.5 text-xs text-[var(--aja-text)]"
          />
        </div>

        {scopedReceipts.length === 0 ? (
          <p className="rounded border border-dashed border-[var(--aja-border)] py-6 text-center text-xs text-[var(--aja-text-subtle)]">
            No receipts generated yet. Record a payment for a provisional acknowledgement or verify a pending payment to issue an official RCPT receipt.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {scopedReceipts.map((r) => (
              <div
                key={r.id}
                className="flex flex-col justify-between gap-3 rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] p-4 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono font-semibold text-[var(--aja-accent)]">
                      <Receipt className="mr-1 inline h-3.5 w-3.5" />
                      {r.receiptNumber}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                      {r.receiptType === 'VERIFIED_RECEIPT'
                        ? 'Official Verified Receipt'
                        : 'Provisional Acknowledgement (Unverified)'}
                      {r.reissueNumber > 0 ? ` · Reissue #${r.reissueNumber}` : ''}
                      {r.isReversed ? ' · REVERSED' : ''}
                    </p>
                  </div>
                  <p className="font-mono text-sm font-semibold tabular-nums text-[var(--aja-text)]">
                    {formatINR(r.amount)}
                  </p>
                </div>

                <div className="space-y-0.5 text-[11px] text-[var(--aja-text-muted)]">
                  <p>
                    {r.bookingId} · Plot {r.plotNumber} · {r.customerName}
                  </p>
                  <p className="font-mono">
                    {r.paymentMethod} · Ref: {r.transactionReference} · Issued:{' '}
                    {r.issuedAt.slice(0, 10)}
                  </p>
                  <p className="text-[10px] text-[var(--aja-text-subtle)]">{r.complianceNotice}</p>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--aja-border)] pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedReceipt(r)}
                    className="inline-flex items-center gap-1 rounded border border-[var(--aja-border-strong)] px-2.5 py-1 text-[11px] hover:border-[var(--aja-accent)]"
                  >
                    <Printer className="h-3 w-3" /> View / Print
                  </button>
                  {r.receiptType === 'VERIFIED_RECEIPT' && !r.isReversed && caps.canVerifyPayment && (
                    <button
                      type="button"
                      onClick={() => handleReissue(r.id)}
                      className="inline-flex items-center gap-1 rounded border border-[var(--aja-accent)]/50 px-2.5 py-1 text-[11px] text-[var(--aja-accent)]"
                    >
                      <RefreshCw className="h-3 w-3" /> Reissue Copy
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {selectedReceipt && (
          <div className="rounded-md border border-[var(--aja-accent)]/50 bg-[var(--aja-bg)] p-5 text-xs space-y-2">
            <div className="flex items-center justify-between border-b border-[var(--aja-border)] pb-2">
              <p className="font-mono font-semibold text-[var(--aja-accent)]">
                PRINTABLE {selectedReceipt.receiptType} — {selectedReceipt.receiptNumber}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded bg-[var(--aja-accent)] px-3 py-1 font-semibold text-[var(--aja-accent-fg)]"
                >
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedReceipt(null)}
                  className="rounded border border-[var(--aja-border-strong)] px-2.5 py-1"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <p>Booking: {selectedReceipt.bookingId}</p>
              <p>Payment ID: {selectedReceipt.paymentId}</p>
              <p>Plot: {selectedReceipt.plotNumber}</p>
              <p>Venture: {selectedReceipt.ventureName}</p>
              <p>Customer: {selectedReceipt.customerName}</p>
              <p className="font-mono font-semibold">Amount: {formatINR(selectedReceipt.amount)}</p>
              <p>Method: {selectedReceipt.paymentMethod}</p>
              <p className="font-mono">Ref: {selectedReceipt.transactionReference}</p>
              <p>Verified By: {selectedReceipt.verifiedByActorName ?? 'Pending Verification'}</p>
            </div>
            <p className="pt-2 font-mono text-[10px] text-[var(--aja-text-subtle)]">
              {selectedReceipt.complianceNotice}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
