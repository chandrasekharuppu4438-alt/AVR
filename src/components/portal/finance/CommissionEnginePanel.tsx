import React, { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useBookingStore } from '../../../context/BookingContext';
import { useFinancialStore } from '../../../context/FinancialContext';
import { getFinanceCapabilities } from '../../../lib/finance/financePermissions';
import { formatPaiseINR } from '../../../lib/finance/moneyMath';
import { DifferentialSimulator } from '../../commission/DifferentialSimulator';

export function CommissionEnginePanel() {
  const { activeRole } = useAjaStore();
  const { allBookings, allPayments } = useBookingStore();
  const { scopedCalculations, runCommissionForVerifiedPayment } = useFinancialStore();
  const caps = getFinanceCapabilities(activeRole);

  const [selectedBookingId, setSelectedBookingId] = useState<string>(allBookings[0]?.id ?? '');
  const [selectedPaymentId, setSelectedPaymentId] = useState<string>('');
  const [recalcReason, setRecalcReason] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [showSimulator, setShowSimulator] = useState(false);

  const verifiedPaymentsForSelectedBooking = useMemo(() => {
    const list = allPayments.filter(
      (p) => p.bookingId === selectedBookingId && p.status === 'VERIFIED'
    );
    return list;
  }, [allPayments, selectedBookingId]);

  const effectivePaymentId =
    selectedPaymentId && verifiedPaymentsForSelectedBooking.some((p) => p.id === selectedPaymentId)
      ? selectedPaymentId
      : verifiedPaymentsForSelectedBooking[0]?.id ?? '';

  const handleRunCalculation = (isRecalculation = false) => {
    if (!selectedBookingId || !effectivePaymentId) {
      setFeedback({
        tone: 'error',
        text: 'Select a confirmed booking and a VERIFIED customer payment to run deterministic commission calculation.',
      });
      return;
    }
    const latestForBooking = scopedCalculations.find((c) => c.bookingId === selectedBookingId);
    if (isRecalculation && !recalcReason.trim()) {
      setFeedback({
        tone: 'error',
        text: 'Provide an explicit audit reason before running a governed recalculation.',
      });
      return;
    }

    const res = runCommissionForVerifiedPayment({
      bookingId: selectedBookingId,
      paymentId: effectivePaymentId,
      recalculationReason: isRecalculation ? recalcReason.trim() : undefined,
      supersedesCalculationId: isRecalculation ? latestForBooking?.id : undefined,
    });

    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Commission calculation blocked.' });
    } else if (res.data) {
      setFeedback({
        tone: 'success',
        text: `Calculation ${res.data.calculation.calculationRef} recorded ${res.data.createdEntries.length} immutable ledger entry(s) (${formatPaiseINR(res.data.calculation.totalAllocatedPaise, true)} delta).`,
      });
      setRecalcReason('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-medium text-[var(--aja-text)]">
            Differential Commission Calculation Engine (8.2)
          </h2>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            Exact integer-paise calculation on verified bookings and verified customer receipts only. CC locked at 0%; same-rank upline disabled; rounding remainder attributed to company margin.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSimulator((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text)] hover:border-[var(--aja-accent)] whitespace-nowrap"
        >
          <Calculator className="h-3.5 w-3.5 text-[var(--aja-accent)]" />
          {showSimulator ? 'Hide Policy Simulator' : 'Open Policy Simulator'}
        </button>
      </div>

      {showSimulator && (
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5">
          <DifferentialSimulator />
        </div>
      )}

      {/* Calculation Runner */}
      {caps.canRunCommissionCalculation ? (
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
                Verified Booking
              </label>
              <select
                value={selectedBookingId}
                onChange={(e) => {
                  setSelectedBookingId(e.target.value);
                  setSelectedPaymentId('');
                }}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)] focus:border-[var(--aja-accent)] focus:outline-none"
              >
                {allBookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bookingId} · Plot {b.plotNumber} · {b.customerName} ({b.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
                Verified Customer Payment
              </label>
              <select
                value={effectivePaymentId}
                onChange={(e) => setSelectedPaymentId(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)] focus:border-[var(--aja-accent)] focus:outline-none"
              >
                {verifiedPaymentsForSelectedBooking.length === 0 ? (
                  <option value="">No VERIFIED payments for this booking</option>
                ) : (
                  verifiedPaymentsForSelectedBooking.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.paymentId} · {formatPaiseINR(Math.round(p.amount * 100))} ({p.method})
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
                Recalculation Audit Reason (optional)
              </label>
              <input
                type="text"
                value={recalcReason}
                onChange={(e) => setRecalcReason(e.target.value)}
                placeholder="Required only for recalculation adjustment"
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)] focus:border-[var(--aja-accent)] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => handleRunCalculation(false)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-accent)] px-4 py-2 text-xs font-semibold text-[var(--aja-accent-fg)] hover:opacity-90 whitespace-nowrap"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Calculate Incremental Commission
            </button>
            <button
              type="button"
              onClick={() => handleRunCalculation(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-4 py-2 text-xs font-medium text-[var(--aja-text)] hover:border-[var(--aja-accent)] whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Run Governed Recalculation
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
        </div>
      ) : (
        <div className="flex items-start gap-2 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 text-xs text-[var(--aja-text-muted)]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--aja-accent)]" />
          <span>
            Commission execution is restricted to Senior Management and Chairman roles. Your view displays scoped transparent calculation breakdowns only.
          </span>
        </div>
      )}

      {/* Calculation Transparency Ledger */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
            Recorded Commission Calculations ({scopedCalculations.length})
          </h3>
          <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
            Policy: FLOOR_TO_PAISE_REMAINDER_TO_COMPANY · AI_INVOLVED=false
          </span>
        </div>

        {scopedCalculations.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--aja-text-muted)]">
            No Chapter 8 calculation snapshots recorded yet. Run a calculation against any confirmed booking with a verified payment above to inspect full paise-level transparency.
          </div>
        ) : (
          <div className="divide-y divide-[var(--aja-border)]">
            {scopedCalculations.map((calc) => (
              <div key={calc.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono font-semibold text-[var(--aja-accent)]">
                      {calc.calculationRef}
                    </span>
                    <span className="text-[var(--aja-text)] font-medium">
                      {calc.bookingRef} · Plot {calc.plotNumber}
                    </span>
                    <span className="font-mono text-[var(--aja-text-muted)]">
                      {calc.areaSqYd} sq yd × ₹{calc.rateColumnInr}/sq yd
                    </span>
                    <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
                      {calc.trigger}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#16A34A] tabular-nums">
                    {calc.reconciled ? 'RECONCILED (EXACT PAISE)' : 'UNRECONCILED'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 border-y border-[var(--aja-border)] py-3 text-xs sm:grid-cols-5 tabular-nums">
                  <div>
                    <span className="text-[11px] text-[var(--aja-text-subtle)]">Gross Pool</span>
                    <p className="font-mono font-medium text-[var(--aja-text)]">
                      {formatPaiseINR(calc.grossPoolTotalPaise, true)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-[var(--aja-text-subtle)]">Verified Ratio</span>
                    <p className="font-mono font-medium text-[var(--aja-text)]">
                      {(calc.collectionRatioBps / 100).toFixed(2)}%
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-[var(--aja-text-subtle)]">Eligible Pool</span>
                    <p className="font-mono font-medium text-[var(--aja-text)]">
                      {formatPaiseINR(calc.cumulativeEligiblePoolPaise, true)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-[var(--aja-text-subtle)]">Delta Allocated</span>
                    <p className="font-mono font-medium text-[var(--aja-accent)]">
                      {formatPaiseINR(calc.totalAllocatedPaise, true)} ({calc.totalAllocatedPercent}%)
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-[var(--aja-text-subtle)]">Company Retained + Rem</span>
                    <p className="font-mono font-medium text-[#16A34A]">
                      {formatPaiseINR(calc.companyRetainedTotalPaise, true)} (+{calc.roundingRemainderPaise}p)
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--aja-border)] text-[11px] text-[var(--aja-text-subtle)]">
                        <th className="py-1.5 pr-3">Recipient</th>
                        <th className="py-1.5 pr-3">Cadre</th>
                        <th className="py-1.5 pr-3 text-right">Cum %</th>
                        <th className="py-1.5 pr-3 text-right">Diff %</th>
                        <th className="py-1.5 pr-3 text-right">Prior Paid</th>
                        <th className="py-1.5 pr-3 text-right">Delta Allocation</th>
                        <th className="py-1.5">Rule Explanation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--aja-border)]/60 tabular-nums">
                      {calc.allocations.map((a) => (
                        <tr key={a.id}>
                          <td className="py-1.5 pr-3 font-medium text-[var(--aja-text)]">{a.recipientName}</td>
                          <td className="py-1.5 pr-3 font-mono text-[var(--aja-text-muted)]">{a.rank}</td>
                          <td className="py-1.5 pr-3 text-right font-mono">{a.cumulativePercent}%</td>
                          <td className="py-1.5 pr-3 text-right font-mono text-[var(--aja-accent)]">
                            {a.differentialPercent}%
                          </td>
                          <td className="py-1.5 pr-3 text-right font-mono text-[var(--aja-text-muted)]">
                            {formatPaiseINR(a.previouslyAllocatedPaise, true)}
                          </td>
                          <td className="py-1.5 pr-3 text-right font-mono font-semibold text-[var(--aja-text)]">
                            {formatPaiseINR(a.deltaAllocatedPaise, true)}
                          </td>
                          <td className="py-1.5 text-[11px] text-[var(--aja-text-muted)]">{a.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
