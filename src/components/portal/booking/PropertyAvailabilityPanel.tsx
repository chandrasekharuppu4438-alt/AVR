import React, { useMemo, useState } from 'react';
import { Clock, Lock, Unlock, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useBookingStore } from '../../../context/BookingContext';
import { useCrmStore } from '../../../context/CrmContext';
import { formatINR } from '../../../lib/commissionEngine';
import { getBookingCapabilities } from '../../../lib/booking/bookingPermissions';
import {
  DEFAULT_RESERVATION_HOLD_HOURS,
  summarizePlotAvailability,
} from '../../../lib/booking/propertyReservationService';
import type { InventoryAvailabilityState, PlotAvailabilityView } from '../../../types/booking';

interface PropertyAvailabilityPanelProps {
  onStartBookingFromPlot: (plotId: string, ventureId: string, reservationId?: string) => void;
}

const STATE_LABEL: Record<InventoryAvailabilityState, string> = {
  AVAILABLE: 'Available',
  RESERVED: 'Reserved',
  PENDING_VERIFICATION: 'Pending Verification',
  BOOKED: 'Booked / Sold',
  BLOCKED: 'Blocked',
  UNAVAILABLE: 'Unavailable',
};

const STATE_TONE: Record<InventoryAvailabilityState, string> = {
  AVAILABLE: 'border-[#1E7E5A]/40 bg-[#1E7E5A]/10 text-[#44B688]',
  RESERVED: 'border-[#C9A45C]/45 bg-[#C9A45C]/10 text-[#C9A45C]',
  PENDING_VERIFICATION: 'border-[#5B8DEF]/45 bg-[#5B8DEF]/10 text-[#7BA4F7]',
  BOOKED: 'border-white/15 bg-white/5 text-[var(--aja-text-muted)]',
  BLOCKED: 'border-[#C94C4C]/45 bg-[#C94C4C]/10 text-[#E57373]',
  UNAVAILABLE: 'border-white/10 bg-white/5 text-[var(--aja-text-subtle)]',
};

export function PropertyAvailabilityPanel({
  onStartBookingFromPlot,
}: PropertyAvailabilityPanelProps) {
  const { ventures, activeRole, members, activeMemberId } = useAjaStore();
  const { availabilityViews, reservations, reservePlot, releaseReservation } = useBookingStore();
  const { customers, enrichedLeads } = useCrmStore();

  const caps = getBookingCapabilities(activeRole);
  const [ventureFilter, setVentureFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<InventoryAvailabilityState | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [selectedPlot, setSelectedPlot] = useState<PlotAvailabilityView | null>(null);

  // Reservation lock form state
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [leadId, setLeadId] = useState('');
  const [holdHours, setHoldHours] = useState<number>(DEFAULT_RESERVATION_HOLD_HOURS);
  const [notes, setNotes] = useState('');
  const [releaseReason, setReleaseReason] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; msg: string } | null>(null);

  const filteredViews = useMemo(() => {
    const q = search.trim().toLowerCase();
    return availabilityViews.filter((v) => {
      if (ventureFilter !== 'ALL' && v.ventureId !== ventureFilter) return false;
      if (statusFilter !== 'ALL' && v.availabilityState !== statusFilter) return false;
      if (
        q &&
        !v.plotNumber.toLowerCase().includes(q) &&
        !v.ventureName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [availabilityViews, ventureFilter, statusFilter, search]);

  const summary = useMemo(() => summarizePlotAvailability(filteredViews), [filteredViews]);

  const handleSelectCustomer = (cid: string) => {
    setCustomerId(cid);
    const match = customers.find((c) => c.id === cid);
    if (match) {
      setCustomerName(match.fullName);
      setCustomerMobile(match.mobile);
      const linkedLead = enrichedLeads.find((l) => l.meta.customerId === cid);
      if (linkedLead) setLeadId(linkedLead.leadId);
    }
  };

  const handleCreateReservation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlot) return;
    const res = reservePlot({
      plotId: selectedPlot.plotId,
      customerId: customerId || undefined,
      customerName,
      customerMobile,
      leadId: leadId || undefined,
      assignedAgentId: activeMemberId,
      holdDurationHours: holdHours,
      notes,
    });
    if (!res.ok) {
      setFeedback({ tone: 'err', msg: res.error ?? 'Reservation failed.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      msg: `Plot ${selectedPlot.plotNumber} locked under ${res.data?.reservationRef}.`,
    });
    setSelectedPlot(null);
    setCustomerId('');
    setCustomerName('');
    setCustomerMobile('');
    setLeadId('');
    setNotes('');
  };

  const handleRelease = (reservationId: string, mode: 'RELEASE' | 'EXPIRE') => {
    const reasonText =
      releaseReason.trim() ||
      (mode === 'EXPIRE'
        ? 'Reservation hold window elapsed; explicitly released by authorized user'
        : 'Customer released temporary plot hold');
    const res = releaseReservation({ reservationId, reason: reasonText, mode });
    if (!res.ok) {
      setFeedback({ tone: 'err', msg: res.error ?? 'Could not release reservation.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      msg: `Reservation ${res.data?.reservationRef} marked ${res.data?.status}.`,
    });
    setReleaseReason('');
  };

  const activeReservations = useMemo(
    () => reservations.filter((r) => r.status === 'ACTIVE'),
    [reservations]
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--aja-text-subtle)]">
            Total Plots
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-text)] tabular-nums">
            {summary.totalPlots}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#44B688]">
            Available
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#44B688] tabular-nums">
            {summary.available}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#C9A45C]">
            Reserved
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#C9A45C] tabular-nums">
            {summary.reserved}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#7BA4F7]">
            Pending Verify
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#7BA4F7] tabular-nums">
            {summary.pendingVerification}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--aja-text-subtle)]">
            Booked / Sold
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-text)] tabular-nums">
            {summary.booked}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#E57373]">
            Blocked / Exp.
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#E57373] tabular-nums">
            {summary.blocked} / {summary.expiredActiveReservations}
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
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-4 underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
        <select
          aria-label="Filter by venture"
          value={ventureFilter}
          onChange={(e) => setVentureFilter(e.target.value)}
          className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-1.5 text-xs text-[var(--aja-text)]"
        >
          <option value="ALL">All Ventures ({ventures.length})</option>
          {ventures.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by availability state"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as InventoryAvailabilityState | 'ALL')}
          className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-1.5 text-xs text-[var(--aja-text)]"
        >
          <option value="ALL">All Availability States</option>
          <option value="AVAILABLE">Available</option>
          <option value="RESERVED">Reserved</option>
          <option value="PENDING_VERIFICATION">Pending Verification</option>
          <option value="BOOKED">Booked / Sold</option>
          <option value="BLOCKED">Blocked</option>
        </select>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search plot # or venture..."
          className="min-w-[200px] flex-1 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-1.5 text-xs text-[var(--aja-text)]"
        />
      </div>

      {/* Reservation Lock Form Drawer (when an AVAILABLE plot is chosen) */}
      {selectedPlot && caps.canReservePlot && (
        <form
          onSubmit={handleCreateReservation}
          className="space-y-4 rounded-lg border border-[var(--aja-accent)]/50 bg-[var(--aja-surface)] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--aja-border)] pb-3">
            <div>
              <h3 className="font-display text-lg font-medium text-[var(--aja-text)]">
                Lock Plot {selectedPlot.plotNumber} — {selectedPlot.ventureName}
              </h3>
              <p className="text-xs text-[var(--aja-text-muted)] tabular-nums">
                {selectedPlot.areaSqYd} sq yd · {selectedPlot.facing} · Published Price{' '}
                {formatINR(selectedPlot.publishedPrice)} · Inventory Lock v{selectedPlot.version}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPlot(null)}
              className="rounded border border-[var(--aja-border-strong)] px-2.5 py-1 text-xs text-[var(--aja-text-muted)]"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Link CRM Customer (Optional)
              </label>
              <select
                value={customerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                <option value="">Manual entry / new buyer</option>
                {customers
                  .filter((c) => !c.archived)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.mobile})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Customer Name *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Customer Mobile *
              </label>
              <input
                type="tel"
                required
                value={customerMobile}
                onChange={(e) => setCustomerMobile(e.target.value)}
                placeholder="10-digit mobile"
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Hold Duration (Hours, max 168)
              </label>
              <input
                type="number"
                min={1}
                max={168}
                value={holdHours}
                onChange={(e) => setHoldHours(Number(e.target.value))}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)] tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Reservation notes / site visit confirmation reference..."
              className="min-w-[260px] flex-1 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-md bg-[var(--aja-accent)] px-4 py-2 text-xs font-semibold text-[var(--aja-accent-fg)]"
            >
              <Lock className="h-3.5 w-3.5" />
              Confirm Plot Reservation Hold
            </button>
          </div>
        </form>
      )}

      {/* Plot Availability Matrix */}
      <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--aja-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--aja-text-subtle)]">
              <th className="px-4 py-3">Plot</th>
              <th className="px-4 py-3">Venture</th>
              <th className="px-4 py-3">Area / Facing</th>
              <th className="px-4 py-3 text-right">Published Price</th>
              <th className="px-4 py-3">Availability</th>
              <th className="px-4 py-3">Active Lock / Booking</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--aja-border)]">
            {filteredViews.slice(0, 60).map((view) => (
              <tr key={view.plotId} className="hover:bg-[var(--aja-surface-elevated)]/50">
                <td className="px-4 py-3 font-mono font-semibold text-[var(--aja-text)]">
                  {view.plotNumber}
                  <span className="ml-1.5 text-[10px] font-normal text-[var(--aja-text-subtle)]">
                    v{view.version}
                  </span>
                </td>
                <td className="px-4 py-3 text-[var(--aja-text-muted)]">{view.ventureName}</td>
                <td className="px-4 py-3 font-mono tabular-nums text-[var(--aja-text-muted)]">
                  {view.areaSqYd} sq yd · {view.facing}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--aja-text)]">
                  {formatINR(view.publishedPrice)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] uppercase ${STATE_TONE[view.availabilityState]}`}
                  >
                    {STATE_LABEL[view.availabilityState]}
                  </span>
                  {view.isReservationExpired && (
                    <span className="ml-1.5 inline-flex items-center gap-1 font-mono text-[10px] text-[#E57373]">
                      <AlertTriangle className="h-3 w-3" /> Hold Expired
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-[var(--aja-text-muted)]">
                  {view.activeBookingId ? (
                    <span className="font-mono text-[11px] text-[var(--aja-text)]">
                      {view.activeBookingId} ({view.activeBookingStatus})
                    </span>
                  ) : view.activeReservation ? (
                    <div className="space-y-0.5">
                      <p className="font-mono text-[11px] text-[var(--aja-accent)]">
                        {view.activeReservation.reservationRef} · {view.activeReservation.customerName}
                      </p>
                      <p className="text-[10px] text-[var(--aja-text-subtle)]">
                        Expires: {view.activeReservation.expiresAt.slice(0, 16).replace('T', ' ')} UTC
                      </p>
                    </div>
                  ) : (
                    <span className="text-[var(--aja-text-subtle)]">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    {view.availabilityState === 'AVAILABLE' && caps.canReservePlot && (
                      <button
                        type="button"
                        onClick={() => setSelectedPlot(view)}
                        className="rounded border border-[var(--aja-border-strong)] px-2.5 py-1 text-[11px] text-[var(--aja-text)] hover:border-[var(--aja-accent)]"
                      >
                        Hold Lock
                      </button>
                    )}
                    {view.availabilityState === 'AVAILABLE' && caps.canCreateBooking && (
                      <button
                        type="button"
                        onClick={() => onStartBookingFromPlot(view.plotId, view.ventureId)}
                        className="rounded bg-[var(--aja-accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--aja-accent-fg)]"
                      >
                        Book Plot
                      </button>
                    )}
                    {view.activeReservation && caps.canCreateBooking && (
                      <button
                        type="button"
                        onClick={() =>
                          onStartBookingFromPlot(
                            view.plotId,
                            view.ventureId,
                            view.activeReservation?.id
                          )
                        }
                        className="rounded bg-[var(--aja-accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--aja-accent-fg)]"
                      >
                        Convert to Booking
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filteredViews.length > 60 && (
          <p className="border-t border-[var(--aja-border)] px-4 py-2 text-[11px] text-[var(--aja-text-subtle)]">
            Showing first 60 matching plots of {filteredViews.length}. Refine filters to narrow results.
          </p>
        )}
      </div>

      {/* Active & Historical Reservations Panel (Screen 3) */}
      <div className="space-y-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-medium text-[var(--aja-text)]">
              Property Reservation Ledger ({reservations.length})
            </h3>
            <p className="text-xs text-[var(--aja-text-muted)]">
              Active holds ({activeReservations.length}). Expired holds remain locked until explicitly released with actor attribution.
            </p>
          </div>
          <input
            type="text"
            value={releaseReason}
            onChange={(e) => setReleaseReason(e.target.value)}
            placeholder="Release / expiry audit reason..."
            className="w-64 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-1.5 text-xs text-[var(--aja-text)]"
          />
        </div>

        {reservations.length === 0 ? (
          <p className="rounded border border-dashed border-[var(--aja-border)] py-6 text-center text-xs text-[var(--aja-text-subtle)]">
            No plot reservations recorded yet. Click &ldquo;Hold Lock&rdquo; on any available plot above to create an atomic reservation hold.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--aja-border)] font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                  <th className="py-2 pr-3">Ref</th>
                  <th className="py-2 pr-3">Plot</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Locked By</th>
                  <th className="py-2 pr-3">Expiry</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]">
                {reservations.map((res) => {
                  const agentName =
                    members.find((m) => m.id === res.assignedAgentId)?.name ??
                    res.reservedByActorName;
                  const expired =
                    res.status === 'ACTIVE' &&
                    new Date(res.expiresAt).getTime() <= Date.now();
                  return (
                    <tr key={res.id}>
                      <td className="py-2.5 pr-3 font-mono text-[var(--aja-accent)]">
                        {res.reservationRef}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[var(--aja-text)]">
                        {res.plotNumber}
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--aja-text)]">
                        {res.customerName}{' '}
                        <span className="text-[var(--aja-text-subtle)]">({res.customerMobile})</span>
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--aja-text-muted)]">
                        {agentName} ({res.reservedByRole})
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-[var(--aja-text-muted)]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {res.expiresAt.slice(0, 16).replace('T', ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px]">
                        {res.status}
                        {res.convertedBookingId ? ` → ${res.convertedBookingId}` : ''}
                      </td>
                      <td className="py-2.5 text-right">
                        {res.status === 'ACTIVE' && (
                          <div className="inline-flex gap-1.5">
                            {expired && (
                              <button
                                type="button"
                                onClick={() => handleRelease(res.id, 'EXPIRE')}
                                className="inline-flex items-center gap-1 rounded border border-[#C94C4C]/50 px-2 py-1 text-[11px] text-[#E57373]"
                              >
                                <Unlock className="h-3 w-3" /> Release Expired
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRelease(res.id, 'RELEASE')}
                              className="inline-flex items-center gap-1 rounded border border-[var(--aja-border-strong)] px-2 py-1 text-[11px] text-[var(--aja-text-muted)] hover:text-[var(--aja-text)]"
                            >
                              <Unlock className="h-3 w-3" /> Release Hold
                            </button>
                          </div>
                        )}
                        {res.status === 'CONVERTED' && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#44B688]">
                            <CheckCircle2 className="h-3 w-3" /> Converted
                          </span>
                        )}
                      </td>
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
