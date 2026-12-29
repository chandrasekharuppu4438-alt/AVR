import React, { useState } from 'react';
import { X } from 'lucide-react';
import { CommissionRateColumn, Plot, Venture } from '../../types/aja';
import { useAjaStore } from '../../context/AjaStoreContext';
import { COMMISSION_RATE_COLUMNS, formatINR } from '../../lib/commissionEngine';

interface PlotBookingModalProps {
  plot: Plot;
  venture: Venture;
  initialMode: 'ENQUIRY' | 'BOOKING';
  onClose: () => void;
}

export function PlotBookingModal({
  plot,
  venture,
  initialMode,
  onClose,
}: PlotBookingModalProps) {
  const { members, createBooking, submitLead } = useAjaStore();
  const [mode, setMode] = useState<'ENQUIRY' | 'BOOKING'>(initialMode);
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [agentMemberId, setAgentMemberId] = useState('AJA000009');
  const [rateColumn, setRateColumn] = useState<CommissionRateColumn>(plot.commissionRateColumn);
  const [advanceAmount, setAdvanceAmount] = useState(500000);
  const [error, setError] = useState('');

  const sellingAgents = members.filter((m) => m.rank !== 'CC');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || customerMobile.trim().length < 8) {
      setError('Please enter a valid customer name and mobile number.');
      return;
    }
    setError('');

    if (mode === 'ENQUIRY') {
      submitLead({
        customerName: customerName.trim(),
        mobile: customerMobile.trim(),
        email: customerEmail.trim() || 'not-provided@example.com',
        ventureId: venture.id,
        plotNumber: plot.plotNumber,
        budget: plot.totalPrice,
        source: '3D_MASTERPLAN',
        notes: notes.trim() || `Enquiry for Plot ${plot.plotNumber} (${plot.areaSqYd} sq yd)`,
      });
      onClose();
      return;
    }

    const booked = createBooking({
      plotId: plot.id,
      customerName,
      customerMobile,
      agentMemberId,
      advanceAmount: Math.max(50000, Math.min(plot.totalPrice, advanceAmount)),
      rateColumn,
    });
    if (booked) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plot-modal-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-white/12 bg-[#101318] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className="text-xs text-[#C9A45C] tabular-nums">
              {venture.name} · {venture.reraNumber}
            </p>
            <h3 id="plot-modal-title" className="mt-1 font-display text-2xl text-[#F4F1EA]">
              Plot {plot.plotNumber} — {plot.areaSqYd} Sq. Yd
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-[#A9A69E] transition-colors hover:bg-white/5 hover:text-[#F4F1EA]"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-1 rounded-md bg-[#090B0E] p-1">
          <button
            type="button"
            onClick={() => setMode('ENQUIRY')}
            className={`flex-1 rounded py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'ENQUIRY' ? 'bg-[#1D232B] text-[#F4F1EA]' : 'text-[#A9A69E] hover:text-[#F4F1EA]'
            }`}
          >
            Customer Enquiry
          </button>
          <button
            type="button"
            onClick={() => setMode('BOOKING')}
            disabled={plot.status !== 'AVAILABLE'}
            className={`flex-1 rounded py-2 text-xs font-medium transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 ${
              mode === 'BOOKING' ? 'bg-[#C9A45C] text-[#090B0E]' : 'text-[#A9A69E] hover:text-[#F4F1EA]'
            }`}
          >
            Reserve &amp; Book Plot
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 rounded-md border border-white/8 bg-[#090B0E] p-3 text-xs">
          <div>
            <span className="text-[#A9A69E]">Dimensions</span>
            <p className="mt-0.5 font-mono text-[#F4F1EA] tabular-nums">
              {plot.widthFt}×{plot.lengthFt} ft
            </p>
          </div>
          <div>
            <span className="text-[#A9A69E]">Facing</span>
            <p className="mt-0.5 text-[#F4F1EA]">{plot.facing}</p>
          </div>
          <div className="text-right">
            <span className="text-[#A9A69E]">Plot Value</span>
            <p className="mt-0.5 font-mono text-[#C9A45C] tabular-nums">
              {formatINR(plot.totalPrice)}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[#A9A69E]">Customer Full Name</label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Srinivas Rao M."
                className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-sm text-[#F4F1EA] placeholder:text-[#686E78] focus:border-[#C9A45C] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#A9A69E]">Mobile Number</label>
              <input
                type="tel"
                required
                value={customerMobile}
                onChange={(e) => setCustomerMobile(e.target.value)}
                placeholder="98480 XXXXX"
                className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-sm text-[#F4F1EA] placeholder:text-[#686E78] focus:border-[#C9A45C] focus:outline-none"
              />
            </div>
          </div>

          {mode === 'ENQUIRY' ? (
            <>
              <div>
                <label className="mb-1 block text-xs text-[#A9A69E]">Email (Optional)</label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="buyer@example.com"
                  className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-sm text-[#F4F1EA] placeholder:text-[#686E78] focus:border-[#C9A45C] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A9A69E]">Requirement / Visit Preference</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Preferred site visit date or installment query..."
                  className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-sm text-[#F4F1EA] placeholder:text-[#686E78] focus:border-[#C9A45C] focus:outline-none"
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[#A9A69E]">Selling Agent / Cadre</label>
                  <select
                    value={agentMemberId}
                    onChange={(e) => setAgentMemberId(e.target.value)}
                    className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-sm text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
                  >
                    {sellingAgents.map((m) => (
                      <option key={m.memberId} value={m.memberId}>
                        {m.name} ({m.rank})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#A9A69E]">Commission Rate Column</label>
                  <select
                    value={rateColumn}
                    onChange={(e) => setRateColumn(Number(e.target.value) as CommissionRateColumn)}
                    className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-sm text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
                  >
                    {COMMISSION_RATE_COLUMNS.map((r) => (
                      <option key={r} value={r}>
                        ₹{r.toLocaleString('en-IN')} / sq yd
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A9A69E]">Booking Advance Amount (₹)</label>
                <input
                  type="number"
                  min={50000}
                  max={plot.totalPrice}
                  step={25000}
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(Number(e.target.value))}
                  className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-sm text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
                />
                <p className="mt-1 text-xs text-[#A9A69E] tabular-nums">
                  Full pool: {formatINR(plot.areaSqYd * rateColumn)} · Commission releases proportionately on verified payment.
                </p>
              </div>
            </>
          )}

          {error && <p className="text-xs text-[#E06C6C]">{error}</p>}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-white/12 px-4 py-2 text-xs font-medium text-[#A9A69E] transition-colors hover:text-[#F4F1EA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#C9A45C] px-5 py-2 text-xs font-semibold text-[#090B0E] transition-colors hover:bg-[#D8B772] whitespace-nowrap"
            >
              {mode === 'ENQUIRY' ? 'Submit Enquiry' : 'Confirm Reservation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
