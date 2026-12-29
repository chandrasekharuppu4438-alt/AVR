import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CheckSquare,
  ClipboardList,
  Eye,
  FileText,
  Layers,
  Plus,
  Receipt,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useBookingStore } from '../../../context/BookingContext';
import { formatINR } from '../../../lib/commissionEngine';
import { getBookingCapabilities } from '../../../lib/booking/bookingPermissions';
import { PropertyAvailabilityPanel } from './PropertyAvailabilityPanel';
import { NewBookingPanel } from './NewBookingPanel';
import { BookingDetailsModal } from './BookingDetailsModal';
import { BookingApprovalQueuePanel } from './BookingApprovalQueuePanel';
import { BookingPaymentsPanel } from './BookingPaymentsPanel';
import { CancellationsRefundsPanel } from './CancellationsRefundsPanel';
import { BookingDocumentsPanel } from './BookingDocumentsPanel';
import { BookingAnalyticsPanel } from './BookingAnalyticsPanel';
import type { EnrichedBooking } from '../../../types/booking';

export type BookingHubView =
  | 'overview'
  | 'availability'
  | 'new-booking'
  | 'approvals'
  | 'payments'
  | 'cancellations'
  | 'documents'
  | 'analytics';

interface BookingSalesHubTabProps {
  initialView?: BookingHubView;
}

export function BookingSalesHubTab({ initialView = 'overview' }: BookingSalesHubTabProps) {
  const { activeRole } = useAjaStore();
  const {
    scopedBookings,
    scopedPayments,
    scopedCancellations,
    scopedAudits,
    availabilityViews,
    reservations,
  } = useBookingStore();

  const caps = getBookingCapabilities(activeRole);
  const [view, setView] = useState<BookingHubView>(initialView);
  const [selectedBooking, setSelectedBooking] = useState<EnrichedBooking | null>(null);
  const [statusSearch, setStatusSearch] = useState('');

  // Pre-selection state when transitioning from Availability -> New Booking
  const [prePlotId, setPrePlotId] = useState<string | undefined>();
  const [preVentureId, setPreVentureId] = useState<string | undefined>();
  const [preReservationId, setPreReservationId] = useState<string | undefined>();

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  const navItems: {
    id: BookingHubView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
  }[] = [
    { id: 'overview', label: 'Bookings Overview', icon: ClipboardList, visible: true },
    {
      id: 'availability',
      label: 'Availability & Locks',
      icon: Layers,
      visible: activeRole !== 'CUSTOMER',
    },
    {
      id: 'new-booking',
      label: 'New Booking',
      icon: Plus,
      visible: caps.canCreateBooking,
    },
    {
      id: 'approvals',
      label: 'Verification & Approvals',
      icon: CheckSquare,
      visible: activeRole !== 'CUSTOMER',
    },
    { id: 'payments', label: 'Payments & Receipts', icon: Receipt, visible: true },
    { id: 'cancellations', label: 'Cancellations & Refunds', icon: RotateCcw, visible: true },
    { id: 'documents', label: 'Documents & Templates', icon: FileText, visible: true },
    {
      id: 'analytics',
      label: 'Booking Analytics',
      icon: BarChart3,
      visible: activeRole !== 'CUSTOMER',
    },
  ];

  const visibleNav = navItems.filter((n) => n.visible);

  // If role switches to CUSTOMER while on a staff-only sub-view, return to overview
  useEffect(() => {
    if (!visibleNav.some((n) => n.id === view)) {
      setView('overview');
    }
  }, [activeRole, view, visibleNav]);

  const kpis = useMemo(() => {
    const activeLocks = reservations.filter((r) => r.status === 'ACTIVE').length;
    const pendingQueue = scopedBookings.filter((b) =>
      ['PENDING_VERIFICATION', 'PENDING_APPROVAL', 'APPROVED'].includes(b.meta.extendedStatus)
    ).length;
    const confirmedCount = scopedBookings.filter((b) =>
      ['CONFIRMED', 'PAYMENT_PENDING', 'PARTIALLY_PAID', 'FULLY_PAID'].includes(
        b.meta.extendedStatus
      )
    ).length;
    const verifiedCollected = scopedPayments
      .filter((p) => p.meta.extendedStatus === 'VERIFIED')
      .reduce((sum, p) => sum + p.amount, 0);
    const pendingVerificationAmt = scopedPayments
      .filter((p) => ['PENDING', 'SUBMITTED', 'INITIATED'].includes(p.meta.extendedStatus))
      .reduce((sum, p) => sum + p.amount, 0);
    const availablePlots = availabilityViews.filter((v) => v.availabilityState === 'AVAILABLE').length;
    return {
      activeLocks,
      pendingQueue,
      confirmedCount,
      verifiedCollected,
      pendingVerificationAmt,
      availablePlots,
    };
  }, [reservations, scopedBookings, scopedPayments, availabilityViews]);

  const filteredBookings = useMemo(() => {
    const q = statusSearch.trim().toLowerCase();
    if (!q) return scopedBookings;
    return scopedBookings.filter(
      (b) =>
        b.bookingId.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        b.plotNumber.toLowerCase().includes(q) ||
        b.ventureName.toLowerCase().includes(q) ||
        b.meta.extendedStatus.toLowerCase().includes(q)
    );
  }, [scopedBookings, statusSearch]);

  const handleStartBookingFromPlot = (
    plotId: string,
    ventureId: string,
    reservationId?: string
  ) => {
    setPrePlotId(plotId);
    setPreVentureId(ventureId);
    setPreReservationId(reservationId);
    setView('new-booking');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--aja-accent)]">
            Chapter 7 · Property Booking & Sales Management
          </p>
          <h1 className="mt-1 font-display text-3xl font-medium text-[var(--aja-text)]">
            {activeRole === 'CUSTOMER'
              ? 'My Property Bookings, Receipts & Documents'
              : 'Booking & Sales Management Hub'}
          </h1>
          <p className="mt-1 text-sm text-[var(--aja-text-muted)]">
            {activeRole === 'CUSTOMER'
              ? 'Customer-isolated view of your plot bookings, official verified receipts, documents, and cancellation/refund requests.'
              : 'End-to-end inventory locks, plot booking lifecycle, multi-stage approvals, payment verification, receipts, cancellations, documents, and analytics.'}
          </p>
        </div>

        {caps.canCreateBooking && view !== 'new-booking' && (
          <button
            type="button"
            onClick={() => {
              setPrePlotId(undefined);
              setPreVentureId(undefined);
              setPreReservationId(undefined);
              setView('new-booking');
            }}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--aja-accent)] px-4 py-2 text-xs font-semibold text-[var(--aja-accent-fg)]"
          >
            <Plus className="h-3.5 w-3.5" /> New Property Booking
          </button>
        )}
      </div>

      {/* Sub-Navigation Bar */}
      <div
        role="tablist"
        aria-label="Booking management sections"
        className="flex flex-wrap gap-1 border-b border-[var(--aja-border)] pb-3"
      >
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setView(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[var(--aja-accent)]/15 text-[var(--aja-accent)] border border-[var(--aja-accent)]/40'
                  : 'border border-transparent text-[var(--aja-text-muted)] hover:bg-[var(--aja-surface-elevated)] hover:text-[var(--aja-text)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Screen 1: Overview Dashboard */}
      {view === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                Scoped Bookings
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                {scopedBookings.length}
              </p>
              <p className="mt-1 text-[11px] text-[#44B688] tabular-nums">
                {kpis.confirmedCount} Confirmed · {kpis.pendingQueue} In Approval Queue
              </p>
            </div>
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="font-mono text-[10px] uppercase text-[#44B688]">
                Verified Payments
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#44B688] tabular-nums">
                {formatINR(kpis.verifiedCollected)}
              </p>
              <p className="mt-1 text-[11px] text-[#C9A45C] tabular-nums">
                Pending Verification: {formatINR(kpis.pendingVerificationAmt)}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                Available / Active Locks
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                {activeRole === 'CUSTOMER'
                  ? scopedCancellations.length
                  : `${kpis.availablePlots} / ${kpis.activeLocks}`}
              </p>
              <p className="mt-1 text-[11px] text-[var(--aja-text-muted)]">
                {activeRole === 'CUSTOMER'
                  ? 'Active cancellation requests'
                  : 'Open plots / active reservation holds'}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
              <p className="font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                Governance Guard
              </p>
              <p className="mt-1 flex items-center gap-1.5 font-mono text-xs font-semibold text-[#44B688]">
                <ShieldCheck className="h-4 w-4" /> RBAC & No Auto-Commission
              </p>
              <p className="mt-1 text-[11px] text-[var(--aja-text-muted)]">
                Role: {activeRole} · CC = 0% preserved
              </p>
            </div>
          </div>

          {/* Bookings Register Table */}
          <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-medium text-[var(--aja-text)]">
                Property Booking Register ({filteredBookings.length})
              </h2>
              <input
                type="text"
                value={statusSearch}
                onChange={(e) => setStatusSearch(e.target.value)}
                placeholder="Search booking ref, plot, customer, status..."
                className="w-64 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-1.5 text-xs text-[var(--aja-text)]"
              />
            </div>

            {filteredBookings.length === 0 ? (
              <p className="rounded border border-dashed border-[var(--aja-border)] py-8 text-center text-xs text-[var(--aja-text-subtle)]">
                No property bookings found in your role scope.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--aja-border)] font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                      <th className="py-2 pr-3">Booking Ref</th>
                      <th className="py-2 pr-3">Venture / Plot</th>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3 text-right">Agreed Price</th>
                      <th className="py-2 pr-3 text-right">Verified Paid</th>
                      <th className="py-2 pr-3 text-right">Balance</th>
                      <th className="py-2 pr-3">Lifecycle Status</th>
                      <th className="py-2 text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--aja-border)] tabular-nums">
                    {filteredBookings.map((b) => (
                      <tr key={b.bookingId} className="hover:bg-[var(--aja-surface-elevated)]/40">
                        <td className="py-3 pr-3 font-mono font-semibold text-[var(--aja-accent)]">
                          {b.bookingId}
                        </td>
                        <td className="py-3 pr-3">
                          <span className="text-[var(--aja-text)]">{b.ventureName}</span>
                          <span className="ml-1.5 font-mono text-[var(--aja-text-subtle)]">
                            Plot {b.plotNumber}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <p className="text-[var(--aja-text)]">{b.customerName}</p>
                          <p className="font-mono text-[10px] text-[var(--aja-text-subtle)]">
                            {b.customerMobile}
                          </p>
                        </td>
                        <td className="py-3 pr-3 text-right font-mono">
                          {formatINR(b.meta.agreedPrice)}
                          {b.meta.pricingApprovalStatus !== 'PUBLISHED_PRICE' && (
                            <span className="block text-[10px] text-[#C9A45C]">
                              {b.meta.pricingApprovalStatus}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-right font-mono text-[#44B688]">
                          {formatINR(b.verifiedPaidAmount)}
                        </td>
                        <td className="py-3 pr-3 text-right font-mono">
                          {formatINR(b.outstandingBalance)}
                        </td>
                        <td className="py-3 pr-3 font-mono text-[11px] text-[var(--aja-text)]">
                          {b.meta.extendedStatus}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedBooking(b)}
                            className="inline-flex items-center gap-1 rounded border border-[var(--aja-border-strong)] px-2.5 py-1 text-[11px] hover:border-[var(--aja-accent)]"
                          >
                            <Eye className="h-3 w-3" /> Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent Booking Audit Log (Authorized Management/Managers only) */}
          {caps.canViewAuditTrail && scopedAudits.length > 0 && (
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-2">
              <h3 className="font-display text-lg font-medium text-[var(--aja-text)]">
                Recent Booking Audit Trail ({scopedAudits.length})
              </h3>
              <div className="space-y-1.5 text-xs">
                {scopedAudits.slice(0, 8).map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-3 py-2"
                  >
                    <div>
                      <span className="font-mono text-[var(--aja-accent)]">{a.action}</span>
                      <span className="ml-2 text-[var(--aja-text-muted)]">{a.details}</span>
                    </div>
                    <span className="font-mono text-[10px] text-[var(--aja-text-subtle)]">
                      {a.actorName} ({a.actorRole}) · {a.timestamp.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {view === 'availability' && (
        <PropertyAvailabilityPanel onStartBookingFromPlot={handleStartBookingFromPlot} />
      )}

      {view === 'new-booking' && (
        <NewBookingPanel
          preselectedPlotId={prePlotId}
          preselectedVentureId={preVentureId}
          preselectedReservationId={preReservationId}
          onBookingCreated={() => setView('overview')}
        />
      )}

      {view === 'approvals' && <BookingApprovalQueuePanel />}
      {view === 'payments' && <BookingPaymentsPanel />}
      {view === 'cancellations' && <CancellationsRefundsPanel />}
      {view === 'documents' && <BookingDocumentsPanel />}
      {view === 'analytics' && <BookingAnalyticsPanel />}

      {selectedBooking && (
        <BookingDetailsModal
          booking={selectedBooking}
          onClose={() => setSelectedBooking(null)}
        />
      )}
    </div>
  );
}
