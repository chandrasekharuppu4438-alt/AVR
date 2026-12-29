import React, { useMemo, useState } from 'react';
import { Check, Download, Printer, Search, X } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { Lead, Payment, Plot, PlotStatus } from '../../../types/aja';
import { formatINR } from '../../../lib/commissionEngine';
import { exportToCsv } from '../../../lib/exportUtils';
import { PlotBookingModal } from '../../shared/PlotBookingModal';
import { DocumentPrintModal, PrintableDocPayload } from '../../shared/DocumentPrintModal';

export function InventoryTab() {
  const { ventures, plots, setPlotStatus } = useAjaStore();
  const [ventureFilter, setVentureFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<PlotStatus | 'ALL'>('ALL');
  const [query, setQuery] = useState('');
  const [bookingPlot, setBookingPlot] = useState<Plot | null>(null);

  const filtered = useMemo(() => {
    return plots.filter((p) => {
      if (ventureFilter !== 'ALL' && p.ventureId !== ventureFilter) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        const vName = ventures.find((v) => v.id === p.ventureId)?.name.toLowerCase() ?? '';
        return (
          p.plotNumber.toLowerCase().includes(q) ||
          vName.includes(q) ||
          (p.customerName?.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [plots, ventures, ventureFilter, statusFilter, query]);

  const activeVenture = bookingPlot
    ? ventures.find((v) => v.id === bookingPlot.ventureId) ?? ventures[0]
    : ventures[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">Plot Inventory Register</h1>
          <p className="mt-1 text-sm text-[#A9A69E]">
            Search, filter, block/unblock, and book plots across all RERA-registered ventures with conflict-free reservation locking.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            exportToCsv(
              'aja-plot-inventory.csv',
              ['Plot No.', 'Venture', 'Width (ft)', 'Length (ft)', 'Area (sq yd)', 'Facing', 'Rate Col', 'Plot Value', 'Status', 'Buyer'],
              filtered.map((p) => [
                p.plotNumber,
                ventures.find((v) => v.id === p.ventureId)?.name ?? p.ventureId,
                p.widthFt,
                p.lengthFt,
                p.areaSqYd,
                p.facing,
                p.commissionRateColumn,
                p.totalPrice,
                p.status,
                p.customerName ?? '',
              ])
            )
          }
          className="inline-flex items-center gap-2 rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[#F4F1EA] hover:border-[#C9A45C] hover:text-[#C9A45C] whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6D737D]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search plot number, venture, or buyer..."
            className="w-full rounded-md border border-white/12 bg-[#101318] py-2 pr-3 pl-9 text-sm text-[#F4F1EA] placeholder:text-[#6D737D] focus:border-[#C9A45C] focus:outline-none"
          />
        </div>

        <select
          value={ventureFilter}
          onChange={(e) => setVentureFilter(e.target.value)}
          className="rounded-md border border-white/12 bg-[#101318] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
        >
          <option value="ALL">All Ventures</option>
          {ventures.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#101318] p-1">
          {(['ALL', 'AVAILABLE', 'RESERVED', 'SOLD', 'BLOCKED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-[#C9A45C] text-[#090B0E]'
                  : 'text-[#A9A69E] hover:text-[#F4F1EA]'
              }`}
            >
              {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs text-[#A9A69E]">
              <th className="px-4 py-3">Plot No.</th>
              <th className="px-4 py-3">Venture</th>
              <th className="px-4 py-3">Dimensions</th>
              <th className="px-4 py-3 text-right">Area (yd²)</th>
              <th className="px-4 py-3">Facing</th>
              <th className="px-4 py-3 text-right">Rate Col.</th>
              <th className="px-4 py-3 text-right">Plot Value</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {filtered.slice(0, 48).map((plot) => {
              const v = ventures.find((ven) => ven.id === plot.ventureId);
              const color =
                plot.status === 'AVAILABLE'
                  ? 'text-[#44B688]'
                  : plot.status === 'RESERVED'
                  ? 'text-[#E5B354]'
                  : plot.status === 'SOLD'
                  ? 'text-[#E06C6C]'
                  : 'text-[#8D929A]';
              return (
                <tr key={plot.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[#F4F1EA]">
                    {plot.plotNumber}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#D6D2C9]">{v?.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-[#A9A69E] tabular-nums">
                    {plot.widthFt}×{plot.lengthFt} ft
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-[#F4F1EA] tabular-nums">
                    {plot.areaSqYd}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#A9A69E]">{plot.facing}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-[#C9A45C] tabular-nums">
                    ₹{plot.commissionRateColumn}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-[#F4F1EA] tabular-nums">
                    {formatINR(plot.totalPrice)}
                  </td>
                  <td className={`px-4 py-3 font-mono text-xs font-medium ${color}`}>
                    {plot.status}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {plot.status === 'AVAILABLE' ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBookingPlot(plot)}
                          className="rounded border border-[#C9A45C]/60 px-2.5 py-1 text-xs font-medium text-[#C9A45C] transition-colors hover:bg-[#C9A45C] hover:text-[#090B0E] whitespace-nowrap"
                        >
                          Book
                        </button>
                        <button
                          type="button"
                          onClick={() => setPlotStatus(plot.id, 'BLOCKED')}
                          className="rounded border border-white/12 px-2 py-1 text-[11px] text-[#A9A69E] hover:border-[#E06C6C] hover:text-[#E06C6C]"
                        >
                          Block
                        </button>
                      </div>
                    ) : plot.status === 'BLOCKED' ? (
                      <button
                        type="button"
                        onClick={() => setPlotStatus(plot.id, 'AVAILABLE')}
                        className="rounded border border-[#1E7E5A]/60 px-2.5 py-1 text-xs text-[#44B688] hover:bg-[#1E7E5A] hover:text-white"
                      >
                        Unblock
                      </button>
                    ) : (
                      <span className="text-xs text-[#6D737D]">{plot.customerName ?? '—'}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {bookingPlot && (
        <PlotBookingModal
          plot={bookingPlot}
          venture={activeVenture}
          initialMode="BOOKING"
          onClose={() => setBookingPlot(null)}
        />
      )}
    </div>
  );
}

export function CrmTab() {
  const { leads, ventures, members, updateLeadStatus } = useAjaStore();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">CRM &amp; Customer Enquiries</h1>
        <p className="mt-1 text-sm text-[#A9A69E]">
          Every website, 3D masterplan, and agent application enquiry flows directly into this tracker.
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs text-[#A9A69E]">
              <th className="px-4 py-3">Lead ID</th>
              <th className="px-4 py-3">Customer / Applicant</th>
              <th className="px-4 py-3">Venture / Plot</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3 text-right">Budget</th>
              <th className="px-4 py-3">Assigned Agent</th>
              <th className="px-4 py-3">Stage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {leads.map((lead) => {
              const v = ventures.find((ven) => ven.id === lead.ventureId);
              const agent = members.find((m) => m.memberId === lead.assignedAgentId);
              return (
                <tr key={lead.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono text-xs text-[#C9A45C]">{lead.leadId}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#F4F1EA]">{lead.customerName}</p>
                    <p className="font-mono text-[11px] text-[#A9A69E]">{lead.mobile}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#D6D2C9]">
                    {v?.name ?? '—'}
                    {lead.plotNumber ? ` · Plot ${lead.plotNumber}` : ''}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#A9A69E]">
                    {lead.source.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-[#F4F1EA] tabular-nums">
                    {lead.budget ? formatINR(lead.budget) : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#A9A69E]">{agent?.name ?? lead.assignedAgentId}</td>
                  <td className="px-4 py-3">
                    <select
                      value={lead.status}
                      onChange={(e) => updateLeadStatus(lead.leadId, e.target.value as Lead['status'])}
                      className="rounded border border-white/12 bg-[#090B0E] px-2.5 py-1 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
                    >
                      <option value="NEW">New</option>
                      <option value="CONTACTED">Contacted</option>
                      <option value="SITE_VISIT">Site Visit</option>
                      <option value="CONVERTED">Converted</option>
                      <option value="LOST">Lost</option>
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function BookingsPaymentsTab({ mode }: { mode: 'bookings' | 'payments' }) {
  const { bookings, payments, ventures, members, verifyPayment, recordPayment } = useAjaStore();
  const [selectedBookingId, setSelectedBookingId] = useState(bookings[0]?.bookingId ?? '');
  const [amount, setAmount] = useState(500000);
  const [method, setMethod] = useState<Payment['method']>('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [printDoc, setPrintDoc] = useState<PrintableDocPayload | null>(null);

  const handleRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBookingId || amount <= 0) return;
    recordPayment({ bookingId: selectedBookingId, amount, method, reference });
    setReference('');
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">
            {mode === 'bookings' ? 'Bookings & Sales Register' : 'Customer Payments & Verification'}
          </h1>
          <p className="mt-1 text-sm text-[#A9A69E]">
            {mode === 'bookings'
              ? 'Every booking locks its reporting sponsor hierarchy snapshot so future transfers never corrupt past payouts.'
              : 'Approving a pending payment automatically invokes the differential commission engine in proportion to verified collections.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (mode === 'bookings') {
              exportToCsv(
                'aja-bookings.csv',
                ['Booking ID', 'Venture', 'Plot', 'Customer', 'Mobile', 'Area (sq yd)', 'Rate Col', 'Agreement', 'Collected', 'Booked At'],
                bookings.map((b) => [
                  b.bookingId,
                  ventures.find((v) => v.id === b.ventureId)?.name ?? b.ventureId,
                  b.plotNumber,
                  b.customerName,
                  b.customerMobile,
                  b.areaSqYd,
                  b.rateColumn,
                  b.agreementAmount,
                  b.collectedAmount,
                  b.bookedAt,
                ])
              );
            } else {
              exportToCsv(
                'aja-payments.csv',
                ['Payment ID', 'Booking ID', 'Customer', 'Method', 'Reference', 'Amount', 'Status', 'Date'],
                payments.map((p) => [
                  p.paymentId,
                  p.bookingId,
                  p.customerName,
                  p.method,
                  p.reference,
                  p.amount,
                  p.status,
                  p.paidAt,
                ])
              );
            }
          }}
          className="inline-flex items-center gap-2 rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[#F4F1EA] hover:border-[#C9A45C] hover:text-[#C9A45C] whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>

      {mode === 'payments' && (
        <form
          onSubmit={handleRecord}
          className="grid grid-cols-1 items-end gap-4 rounded-lg border border-white/10 bg-[#101318] p-5 md:grid-cols-5"
        >
          <div>
            <label className="mb-1 block text-xs text-[#A9A69E]">Booking Reference</label>
            <select
              value={selectedBookingId}
              onChange={(e) => setSelectedBookingId(e.target.value)}
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            >
              {bookings.map((b) => (
                <option key={b.id} value={b.bookingId}>
                  {b.bookingId} ({b.plotNumber})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#A9A69E]">Amount (₹)</label>
            <input
              type="number"
              min={10000}
              step={25000}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-xs text-[#F4F1EA] tabular-nums focus:border-[#C9A45C] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#A9A69E]">Method</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as Payment['method'])}
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            >
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="UPI">UPI</option>
              <option value="CHEQUE">Cheque</option>
              <option value="CASH">Cash Receipt</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#A9A69E]">Bank / UPI Reference</label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="UTR / Ref No."
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] transition-colors hover:bg-[#D8B772] whitespace-nowrap"
          >
            Record Payment
          </button>
        </form>
      )}

      {mode === 'bookings' ? (
        <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-[#A9A69E]">
                <th className="px-4 py-3">Booking ID</th>
                <th className="px-4 py-3">Venture / Plot</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3 text-right">Sq. Yd</th>
                <th className="px-4 py-3 text-right">Rate Col.</th>
                <th className="px-4 py-3 text-right">Agreement</th>
                <th className="px-4 py-3 text-right">Collected</th>
                <th className="px-4 py-3 text-right">Pool Total</th>
                <th className="px-4 py-3 text-right">Letter</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {bookings.map((b) => {
                const v = ventures.find((ven) => ven.id === b.ventureId);
                const ag = members.find((m) => m.memberId === b.agentMemberId);
                return (
                  <tr key={b.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-mono text-xs text-[#C9A45C]">{b.bookingId}</td>
                    <td className="px-4 py-3 text-xs text-[#F4F1EA]">
                      {v?.name} · {b.plotNumber}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#D6D2C9]">{b.customerName}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#A9A69E] tabular-nums">
                      {b.areaSqYd}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#C9A45C] tabular-nums">
                      ₹{b.rateColumn}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#F4F1EA] tabular-nums">
                      {formatINR(b.agreementAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#44B688] tabular-nums">
                      {formatINR(b.collectedAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#F4F1EA] tabular-nums">
                      {formatINR(b.areaSqYd * b.rateColumn)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setPrintDoc({ type: 'ALLOTMENT', booking: b, venture: v, agent: ag })
                        }
                        className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-1 text-[11px] text-[#D6D2C9] hover:border-[#C9A45C] hover:text-[#C9A45C] whitespace-nowrap"
                      >
                        <Printer className="h-3 w-3" />
                        Print
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-[#A9A69E]">
                <th className="px-4 py-3">Payment ID</th>
                <th className="px-4 py-3">Booking</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Method &amp; Reference</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono text-xs text-[#C9A45C]">{p.paymentId}</td>
                  <td className="px-4 py-3 font-mono text-xs text-[#F4F1EA]">{p.bookingId}</td>
                  <td className="px-4 py-3 text-xs text-[#D6D2C9]">{p.customerName}</td>
                  <td className="px-4 py-3 font-mono text-xs text-[#A9A69E]">
                    {p.method} · {p.reference}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-medium text-[#F4F1EA] tabular-nums">
                    {formatINR(p.amount)}
                  </td>
                  <td
                    className={`px-4 py-3 font-mono text-xs font-medium ${
                      p.status === 'VERIFIED'
                        ? 'text-[#44B688]'
                        : p.status === 'PENDING'
                        ? 'text-[#E5B354]'
                        : 'text-[#E06C6C]'
                    }`}
                  >
                    {p.status}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {p.status === 'PENDING' ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => verifyPayment(p.paymentId, true)}
                          className="inline-flex items-center gap-1 rounded bg-[#1E7E5A] px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-[#25966c] whitespace-nowrap"
                        >
                          <Check className="h-3 w-3" />
                          Verify
                        </button>
                        <button
                          type="button"
                          onClick={() => verifyPayment(p.paymentId, false)}
                          className="inline-flex items-center gap-1 rounded border border-[#A63A3A]/60 px-2 py-1 text-xs text-[#E06C6C] hover:bg-[#A63A3A]/20"
                          aria-label="Reject payment"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const bk = bookings.find((b) => b.bookingId === p.bookingId);
                          const ven = bk ? ventures.find((v) => v.id === bk.ventureId) : undefined;
                          setPrintDoc({ type: 'RECEIPT', payment: p, booking: bk, venture: ven });
                        }}
                        className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-1 text-[11px] text-[#D6D2C9] hover:border-[#C9A45C] hover:text-[#C9A45C] whitespace-nowrap"
                      >
                        <Printer className="h-3 w-3" />
                        Receipt
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {printDoc && (
        <DocumentPrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
      )}
    </div>
  );
}
