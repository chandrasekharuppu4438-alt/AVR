import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useBookingStore } from '../../../context/BookingContext';
import { formatINR } from '../../../lib/commissionEngine';
import { getBookingCapabilities } from '../../../lib/booking/bookingPermissions';
import {
  buildBookingAnalyticsCsv,
  computeBookingAnalytics,
  filterAnalyticsBookings,
} from '../../../lib/booking/bookingAnalyticsService';
import type { ExtendedBookingStatus, ExtendedPaymentStatus } from '../../../types/booking';

export function BookingAnalyticsPanel() {
  const { ventures, members, activeRole } = useAjaStore();
  const {
    scopedBookings,
    scopedPayments,
    availabilityViews,
    scopedCancellations,
    scopedRefunds,
  } = useBookingStore();

  const caps = getBookingCapabilities(activeRole);
  const [ventureId, setVentureId] = useState('ALL');
  const [agentMemberId, setAgentMemberId] = useState('ALL');
  const [bookingStatus, setBookingStatus] = useState<ExtendedBookingStatus | 'ALL'>('ALL');
  const [paymentStatus, setPaymentStatus] = useState<ExtendedPaymentStatus | 'ALL'>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const filter = useMemo(
    () => ({
      ventureId,
      agentMemberId,
      bookingStatus,
      paymentStatus,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    }),
    [ventureId, agentMemberId, bookingStatus, paymentStatus, dateFrom, dateTo]
  );

  const snapshot = useMemo(
    () =>
      computeBookingAnalytics({
        bookings: scopedBookings,
        payments: scopedPayments,
        availabilityViews,
        cancellations: scopedCancellations,
        refunds: scopedRefunds,
        ventures,
        members,
        filter,
      }),
    [
      scopedBookings,
      scopedPayments,
      availabilityViews,
      scopedCancellations,
      scopedRefunds,
      ventures,
      members,
      filter,
    ]
  );

  const handleExportCsv = () => {
    const filtered = filterAnalyticsBookings(scopedBookings, filter);
    const csv = buildBookingAnalyticsCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aja-booking-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Filter & Export Toolbar */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Analytics venture filter"
            value={ventureId}
            onChange={(e) => setVentureId(e.target.value)}
            className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
          >
            <option value="ALL">All Ventures</option>
            {ventures.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Analytics agent filter"
            value={agentMemberId}
            onChange={(e) => setAgentMemberId(e.target.value)}
            className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
          >
            <option value="ALL">All Assigned Members</option>
            {members
              .filter((m) => m.role !== 'CUSTOMER')
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.rank})
                </option>
              ))}
          </select>
          <select
            aria-label="Analytics booking status filter"
            value={bookingStatus}
            onChange={(e) => setBookingStatus(e.target.value as ExtendedBookingStatus | 'ALL')}
            className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)]"
          >
            <option value="ALL">All Booking Statuses</option>
            <option value="DRAFT">DRAFT</option>
            <option value="PENDING_VERIFICATION">PENDING_VERIFICATION</option>
            <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
            <option value="APPROVED">APPROVED</option>
            <option value="CONFIRMED">CONFIRMED</option>
            <option value="PARTIALLY_PAID">PARTIALLY_PAID</option>
            <option value="FULLY_PAID">FULLY_PAID</option>
            <option value="CANCELLED">CANCELLED</option>
            <option value="REFUNDED">REFUNDED</option>
          </select>
          <select
            aria-label="Analytics payment status filter"
            value={paymentStatus}
            onChange={(e) => setPaymentStatus(e.target.value as ExtendedPaymentStatus | 'ALL')}
            className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)]"
          >
            <option value="ALL">All Payment Statuses</option>
            <option value="VERIFIED">VERIFIED</option>
            <option value="PENDING">PENDING</option>
            <option value="SUBMITTED">SUBMITTED</option>
            <option value="REJECTED">REJECTED</option>
            <option value="REVERSED">REVERSED</option>
          </select>
          <input
            type="date"
            aria-label="Date from"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1.5 font-mono text-xs text-[var(--aja-text)]"
          />
          <input
            type="date"
            aria-label="Date to"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1.5 font-mono text-xs text-[var(--aja-text)]"
          />
        </div>

        <div className="flex gap-2">
          {caps.canExportAnalytics && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs hover:border-[var(--aja-accent)]"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs hover:border-[var(--aja-accent)]"
          >
            <Printer className="h-3.5 w-3.5" /> Print Report
          </button>
        </div>
      </div>

      <p className="text-[11px] text-[var(--aja-text-subtle)]">
        Scope: {activeRole} · Computed strictly from actual stored booking and payment records. Separated from Executive Commission & TDS Reconciliation reports.
      </p>

      {snapshot.isEmpty ? (
        <div className="rounded-lg border border-dashed border-[var(--aja-border)] bg-[var(--aja-surface)] p-10 text-center text-xs text-[var(--aja-text-subtle)]">
          {snapshot.emptyStateMessage}
        </div>
      ) : (
        <>
          {/* Primary Metric Grid */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                Total Bookings (Scope)
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                {snapshot.bookingMetrics.totalBookings}
              </p>
              <p className="mt-1 text-[11px] text-[var(--aja-text-muted)] tabular-nums">
                Confirmed/Paid:{' '}
                {snapshot.bookingMetrics.confirmedCount +
                  snapshot.bookingMetrics.partiallyPaidCount +
                  snapshot.bookingMetrics.fullyPaidCount}{' '}
                · Pending:{' '}
                {snapshot.bookingMetrics.draftCount +
                  snapshot.bookingMetrics.pendingVerificationCount +
                  snapshot.bookingMetrics.pendingApprovalCount +
                  snapshot.bookingMetrics.approvedCount}
              </p>
            </div>

            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="font-mono text-[10px] uppercase text-[#44B688]">
                Verified Payments Collected
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#44B688] tabular-nums">
                {formatINR(snapshot.paymentMetrics.totalVerifiedPaymentAmount)}
              </p>
              <p className="mt-1 text-[11px] text-[#C9A45C] tabular-nums">
                Pending Verification: {formatINR(snapshot.paymentMetrics.totalPendingPaymentAmount)} (
                {snapshot.paymentMetrics.verificationBacklogCount})
              </p>
            </div>

            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                Confirmed Booking Value
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-accent)] tabular-nums">
                {formatINR(snapshot.salesMetrics.confirmedBookingValueTotal)}
              </p>
              <p className="mt-1 text-[11px] text-[var(--aja-text-muted)] tabular-nums">
                Avg:{' '}
                {snapshot.salesMetrics.averageConfirmedBookingValue !== null
                  ? formatINR(snapshot.salesMetrics.averageConfirmedBookingValue)
                  : 'N/A'}
              </p>
            </div>

            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                Outstanding Verified Balance
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                {formatINR(snapshot.paymentMetrics.totalOutstandingVerifiedBalance)}
              </p>
              <p className="mt-1 text-[11px] text-[var(--aja-text-muted)] tabular-nums">
                Cancel Rate:{' '}
                {snapshot.salesMetrics.cancellationRatePercent !== null
                  ? `${snapshot.salesMetrics.cancellationRatePercent}%`
                  : '0%'}
              </p>
            </div>
          </div>

          {/* Venture Breakdown & Inventory Distribution */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-3">
              <h3 className="font-display text-lg font-medium text-[var(--aja-text)]">
                Venture Booking & Verified Collection Breakdown
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--aja-border)] font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                      <th className="py-2 pr-3">Venture</th>
                      <th className="py-2 pr-3 text-right">Total</th>
                      <th className="py-2 pr-3 text-right">Confirmed</th>
                      <th className="py-2 pr-3 text-right">Confirmed Value</th>
                      <th className="py-2 text-right">Verified Paid</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--aja-border)] tabular-nums">
                    {snapshot.salesMetrics.ventureBreakdown.map((v) => (
                      <tr key={v.ventureId}>
                        <td className="py-2 pr-3 text-[var(--aja-text)]">{v.ventureName}</td>
                        <td className="py-2 pr-3 text-right font-mono">{v.totalBookings}</td>
                        <td className="py-2 pr-3 text-right font-mono text-[#44B688]">
                          {v.confirmedBookings}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono">
                          {formatINR(v.confirmedValue)}
                        </td>
                        <td className="py-2 text-right font-mono text-[var(--aja-accent)]">
                          {formatINR(v.verifiedCollected)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-3">
              <h3 className="font-display text-lg font-medium text-[var(--aja-text)]">
                Agent / Member Sales Attribution & Monthly Trend
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--aja-border)] font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                      <th className="py-2 pr-3">Member</th>
                      <th className="py-2 pr-3 text-right">Total</th>
                      <th className="py-2 pr-3 text-right">Confirmed</th>
                      <th className="py-2 text-right">Confirmed Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--aja-border)] tabular-nums">
                    {snapshot.salesMetrics.agentBreakdown.map((a) => (
                      <tr key={a.agentMemberId}>
                        <td className="py-2 pr-3 text-[var(--aja-text)]">{a.agentName}</td>
                        <td className="py-2 pr-3 text-right font-mono">{a.totalBookings}</td>
                        <td className="py-2 pr-3 text-right font-mono text-[#44B688]">
                          {a.confirmedBookings}
                        </td>
                        <td className="py-2 text-right font-mono">{formatINR(a.confirmedValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {snapshot.salesMetrics.monthlyTrends.length > 0 && (
                <div className="border-t border-[var(--aja-border)] pt-3">
                  <p className="mb-2 font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                    Recorded Monthly Volume
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs tabular-nums">
                    {snapshot.salesMetrics.monthlyTrends.map((m) => (
                      <div
                        key={m.monthKey}
                        className="rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-3 py-1.5 font-mono"
                      >
                        <span className="text-[var(--aja-accent)]">{m.monthKey}</span>:{' '}
                        {m.confirmedBookings}/{m.totalBookings} confirmed ·{' '}
                        {formatINR(m.verifiedCollected)}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
