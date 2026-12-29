import React, { useState } from 'react';
import { Printer, X, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useBookingStore } from '../../../context/BookingContext';
import { formatINR } from '../../../lib/commissionEngine';
import { generatePrintableBookingTemplate } from '../../../lib/booking/bookingDocumentService';
import type { EnrichedBooking } from '../../../types/booking';

interface BookingDetailsModalProps {
  booking: EnrichedBooking;
  onClose: () => void;
}

export function BookingDetailsModal({ booking, onClose }: BookingDetailsModalProps) {
  const { ventures } = useAjaStore();
  const { approvals, scopedPayments, submitDraftBooking } = useBookingStore();
  const [termsConfirm, setTermsConfirm] = useState(booking.meta.termsAcknowledged);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);

  const venture = ventures.find((v) => v.id === booking.ventureId);
  const bookingApprovals = approvals.filter((a) => a.bookingId === booking.bookingId);
  const bookingPayments = scopedPayments.filter((p) => p.bookingId === booking.bookingId);

  const handleSubmitDraft = () => {
    const res = submitDraftBooking(booking.bookingId, termsConfirm);
    setActionMsg(res.ok ? 'Draft submitted for verification.' : res.error ?? 'Failed.');
  };

  const handlePreviewSummary = (type: 'BOOKING_SUMMARY' | 'ALLOTMENT_LETTER') => {
    const tpl = generatePrintableBookingTemplate({ templateType: type, booking, venture });
    setPreviewText(tpl.plainTextBody);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Booking details ${booking.bookingId}`}
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] p-6 text-[var(--aja-text)]">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--aja-border)] pb-4">
          <div>
            <p className="font-mono text-xs text-[var(--aja-accent)]">
              {booking.bookingId} · Version {booking.meta.version}
            </p>
            <h2 className="mt-1 font-display text-2xl font-medium">
              {booking.ventureName} — Plot {booking.plotNumber}
            </h2>
            <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
              Status:{' '}
              <span className="font-mono font-semibold text-[var(--aja-text)]">
                {booking.meta.extendedStatus}
              </span>{' '}
              · Booked {booking.bookedAt}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking details"
            className="rounded border border-[var(--aja-border-strong)] p-1.5 text-[var(--aja-text-muted)] hover:text-[var(--aja-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 text-xs tabular-nums sm:grid-cols-4">
          <div className="rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] p-3">
            <span className="text-[var(--aja-text-subtle)]">Published Price</span>
            <p className="mt-1 font-mono text-sm font-semibold">
              {formatINR(booking.meta.publishedPrice)}
            </p>
          </div>
          <div className="rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] p-3">
            <span className="text-[var(--aja-text-subtle)]">Agreed Price</span>
            <p className="mt-1 font-mono text-sm font-semibold text-[var(--aja-accent)]">
              {formatINR(booking.meta.agreedPrice)}
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-[var(--aja-text-subtle)]">
              {booking.meta.pricingApprovalStatus}
            </p>
          </div>
          <div className="rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] p-3">
            <span className="text-[var(--aja-text-subtle)]">Verified Paid</span>
            <p className="mt-1 font-mono text-sm font-semibold text-[#44B688]">
              {formatINR(booking.verifiedPaidAmount)}
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-[var(--aja-text-subtle)]">
              Pending: {formatINR(booking.pendingPaymentAmount)}
            </p>
          </div>
          <div className="rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] p-3">
            <span className="text-[var(--aja-text-subtle)]">Verified Balance</span>
            <p className="mt-1 font-mono text-sm font-semibold">
              {formatINR(booking.outstandingBalance)}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[var(--aja-border)] pt-4 text-xs sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="font-mono text-[10px] uppercase text-[var(--aja-accent)]">
              Customer & CRM Reference
            </p>
            <p>
              <span className="text-[var(--aja-text-subtle)]">Buyer:</span> {booking.customerName}
            </p>
            <p className="font-mono">
              <span className="font-sans text-[var(--aja-text-subtle)]">Mobile:</span>{' '}
              {booking.customerMobile}
            </p>
            <p>
              <span className="text-[var(--aja-text-subtle)]">Assigned Member:</span>{' '}
              {booking.agentName}
            </p>
            <p className="font-mono text-[11px] text-[var(--aja-text-muted)]">
              Lead: {booking.meta.leadId ?? 'Direct'} · Site Visit:{' '}
              {booking.meta.siteVisitId ?? 'None'}
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="font-mono text-[10px] uppercase text-[var(--aja-accent)]">
              Governance Safeguards
            </p>
            <p className="flex items-center gap-1.5 text-[var(--aja-text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#44B688]" />
              Commission Auto-Award: Disabled (governed separately)
            </p>
            <p className="text-[var(--aja-text-muted)]">
              Terms Acknowledged:{' '}
              <span className="font-mono text-[var(--aja-text)]">
                {booking.meta.termsAcknowledged ? 'YES' : 'NO'}
              </span>
            </p>
            {booking.meta.rejectionReason && (
              <p className="text-[#E57373]">Rejection: {booking.meta.rejectionReason}</p>
            )}
            {booking.meta.returnReason && (
              <p className="text-[#C9A45C]">Returned Note: {booking.meta.returnReason}</p>
            )}
          </div>
        </div>

        {booking.meta.extendedStatus === 'DRAFT' && (
          <div className="mt-4 rounded-md border border-[var(--aja-accent)]/40 bg-[var(--aja-bg)] p-4 space-y-3 text-xs">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={termsConfirm}
                onChange={(e) => setTermsConfirm(e.target.checked)}
              />
              <span>Confirm customer terms acknowledgement to submit this draft for verification.</span>
            </label>
            <button
              type="button"
              onClick={handleSubmitDraft}
              className="inline-flex items-center gap-1.5 rounded bg-[var(--aja-accent)] px-3.5 py-1.5 font-semibold text-[var(--aja-accent-fg)]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Submit Draft for Verification
            </button>
            {actionMsg && <p className="text-[var(--aja-accent)]">{actionMsg}</p>}
          </div>
        )}

        {/* Linked Payments */}
        <div className="mt-5 border-t border-[var(--aja-border)] pt-4">
          <p className="font-mono text-[10px] uppercase text-[var(--aja-accent)]">
            Recorded Payments ({bookingPayments.length})
          </p>
          {bookingPayments.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--aja-text-subtle)]">
              No payment ledger entries recorded under this booking yet.
            </p>
          ) : (
            <div className="mt-2 space-y-1.5 text-xs">
              {bookingPayments.map((p) => (
                <div
                  key={p.paymentId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-3 py-2"
                >
                  <span className="font-mono">
                    {p.paymentId} · {p.meta.category} · {p.meta.extendedMethod} ({p.reference})
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatINR(p.amount)} ·{' '}
                    <strong className="text-[var(--aja-accent)]">{p.meta.extendedStatus}</strong>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Status & Approval Timeline */}
        <div className="mt-5 border-t border-[var(--aja-border)] pt-4">
          <p className="font-mono text-[10px] uppercase text-[var(--aja-accent)]">
            Lifecycle & Approval History ({booking.meta.statusHistory.length} events ·{' '}
            {bookingApprovals.length} decisions)
          </p>
          <div className="mt-2 space-y-1.5 text-xs">
            {booking.meta.statusHistory.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-3 py-2"
              >
                <div>
                  <span className="font-mono text-[var(--aja-accent)]">
                    {h.fromStatus ? `${h.fromStatus} → ` : ''}
                    {h.toStatus}
                  </span>
                  {h.reason && (
                    <span className="ml-2 text-[var(--aja-text-muted)]">— {h.reason}</span>
                  )}
                </div>
                <span className="font-mono text-[10px] text-[var(--aja-text-subtle)]">
                  {h.actorName} ({h.actorRole}) · {h.timestamp.slice(0, 16).replace('T', ' ')}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Printable Summary Templates */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--aja-border)] pt-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handlePreviewSummary('BOOKING_SUMMARY')}
              className="inline-flex items-center gap-1.5 rounded border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs hover:border-[var(--aja-accent)]"
            >
              <Printer className="h-3.5 w-3.5" /> Booking Summary Template
            </button>
            <button
              type="button"
              onClick={() => handlePreviewSummary('ALLOTMENT_LETTER')}
              className="inline-flex items-center gap-1.5 rounded border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs hover:border-[var(--aja-accent)]"
            >
              <Printer className="h-3.5 w-3.5" /> Provisional Allotment Template
            </button>
          </div>
          {previewText && (
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded bg-[var(--aja-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--aja-accent-fg)]"
            >
              Print Document
            </button>
          )}
        </div>

        {previewText && (
          <pre className="mt-3 overflow-x-auto rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] p-4 font-mono text-[11px] leading-relaxed text-[var(--aja-text-muted)]">
            {previewText}
          </pre>
        )}
      </div>
    </div>
  );
}
