import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileText, ShieldAlert } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useBookingStore } from '../../../context/BookingContext';
import { useCrmStore } from '../../../context/CrmContext';
import { formatINR } from '../../../lib/commissionEngine';
import { getBookingCapabilities } from '../../../lib/booking/bookingPermissions';
import type { ExtendedPaymentMethod } from '../../../types/booking';

interface NewBookingPanelProps {
  preselectedPlotId?: string;
  preselectedVentureId?: string;
  preselectedReservationId?: string;
  onBookingCreated: (bookingId: string) => void;
}

const PAYMENT_METHODS: ExtendedPaymentMethod[] = [
  'BANK_TRANSFER',
  'NEFT',
  'RTGS',
  'IMPS',
  'UPI',
  'CHEQUE',
  'DD',
  'CASH',
];

export function NewBookingPanel({
  preselectedPlotId,
  preselectedVentureId,
  preselectedReservationId,
  onBookingCreated,
}: NewBookingPanelProps) {
  const { ventures, members, activeRole, activeMemberId } = useAjaStore();
  const { availabilityViews, reservations, createBookingWorkflow } = useBookingStore();
  const { customers, enrichedLeads, siteVisits } = useCrmStore();

  const caps = getBookingCapabilities(activeRole);

  const [ventureId, setVentureId] = useState(preselectedVentureId || ventures[0]?.id || '');
  const [plotId, setPlotId] = useState(preselectedPlotId || '');
  const [reservationId, setReservationId] = useState(preselectedReservationId || '');
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedSiteVisitId, setSelectedSiteVisitId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [agentMemberId, setAgentMemberId] = useState(activeMemberId);
  const [useNegotiatedPrice, setUseNegotiatedPrice] = useState(false);
  const [proposedPrice, setProposedPrice] = useState<number>(0);
  const [negotiatedReason, setNegotiatedReason] = useState('');
  const [advanceAmount, setAdvanceAmount] = useState<number>(100000);
  const [preferredMethod, setPreferredMethod] = useState<ExtendedPaymentMethod>('BANK_TRANSFER');
  const [customerRemarks, setCustomerRemarks] = useState('');
  const [termsAcknowledged, setTermsAcknowledged] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedVentureId) setVentureId(preselectedVentureId);
    if (preselectedPlotId) setPlotId(preselectedPlotId);
    if (preselectedReservationId) {
      setReservationId(preselectedReservationId);
      const res = reservations.find((r) => r.id === preselectedReservationId);
      if (res) {
        setCustomerName(res.customerName);
        setCustomerMobile(res.customerMobile);
        if (res.customerId) setSelectedCustomerId(res.customerId);
        if (res.leadId) setSelectedLeadId(res.leadId);
        setAgentMemberId(res.assignedAgentId);
      }
    }
  }, [preselectedPlotId, preselectedVentureId, preselectedReservationId, reservations]);

  const selectablePlots = useMemo(
    () =>
      availabilityViews.filter(
        (v) =>
          v.ventureId === ventureId &&
          (v.availabilityState === 'AVAILABLE' ||
            (v.availabilityState === 'RESERVED' &&
              v.activeReservation?.reservedByActorId === activeMemberId))
      ),
    [availabilityViews, ventureId, activeMemberId]
  );

  const selectedPlotView = useMemo(
    () => availabilityViews.find((v) => v.plotId === plotId),
    [availabilityViews, plotId]
  );

  useEffect(() => {
    if (selectedPlotView && !useNegotiatedPrice) {
      setProposedPrice(selectedPlotView.publishedPrice);
    }
  }, [selectedPlotView, useNegotiatedPrice]);

  const eligibleLeads = useMemo(
    () =>
      enrichedLeads.filter(
        (l) => l.meta.crmStage !== 'LOST' && l.meta.crmStage !== 'CONVERTED'
      ),
    [enrichedLeads]
  );

  const linkedVisits = useMemo(
    () =>
      siteVisits.filter(
        (sv) =>
          (selectedCustomerId && sv.customerId === selectedCustomerId) ||
          (selectedLeadId && sv.leadId === selectedLeadId)
      ),
    [siteVisits, selectedCustomerId, selectedLeadId]
  );

  const handleChooseLead = (leadIdVal: string) => {
    setSelectedLeadId(leadIdVal);
    const lead = eligibleLeads.find((l) => l.leadId === leadIdVal);
    if (lead) {
      setCustomerName(lead.customerName);
      setCustomerMobile(lead.mobile);
      setCustomerEmail(lead.email);
      setVentureId(lead.ventureId);
      if (lead.meta.customerId) setSelectedCustomerId(lead.meta.customerId);
      if (lead.assignedAgentId) setAgentMemberId(lead.assignedAgentId);
    }
  };

  const handleChooseCustomer = (custIdVal: string) => {
    setSelectedCustomerId(custIdVal);
    const cust = customers.find((c) => c.id === custIdVal);
    if (cust) {
      setCustomerName(cust.fullName);
      setCustomerMobile(cust.mobile);
      setCustomerEmail(cust.email);
    }
  };

  const handleSubmit = (saveAsDraft: boolean) => {
    setErrorMsg(null);
    const result = createBookingWorkflow({
      ventureId,
      plotId,
      customerId: selectedCustomerId || undefined,
      leadId: selectedLeadId || undefined,
      siteVisitId: selectedSiteVisitId || undefined,
      reservationId: reservationId || undefined,
      customerName,
      customerMobile,
      customerEmail: customerEmail || undefined,
      agentMemberId,
      proposedPrice: useNegotiatedPrice ? proposedPrice : undefined,
      negotiatedDiscountReason: useNegotiatedPrice ? negotiatedReason : undefined,
      advanceAmount,
      preferredPaymentMethod: preferredMethod,
      customerRemarks,
      termsAcknowledged,
      saveAsDraft,
    });

    if (!result.ok || !result.data) {
      setErrorMsg(result.error ?? 'Booking creation failed.');
      return;
    }

    onBookingCreated(result.data.bookingId);
  };

  if (!caps.canCreateBooking) {
    return (
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-6 text-sm text-[var(--aja-text-muted)]">
        Customer role is read-only for booking creation. Please contact your assigned sales advisor to initiate a plot booking request.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-5">
        <div className="border-b border-[var(--aja-border)] pb-3">
          <h2 className="font-display text-xl font-medium text-[var(--aja-text)]">
            New Property Booking Workflow
          </h2>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            Select an eligible CRM lead or customer, verify plot availability, confirm pricing governance, and save as Draft or submit for Verification.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-[#C94C4C]/50 bg-[#C94C4C]/10 p-3 text-xs text-[#E57373]"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Step 1: CRM Lead & Customer Linkage */}
        <div className="space-y-3">
          <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--aja-accent)]">
            1. CRM Lead & Customer Linkage
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Convert Eligible CRM Lead
              </label>
              <select
                value={selectedLeadId}
                onChange={(e) => handleChooseLead(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                <option value="">Direct booking (no lead)</option>
                {eligibleLeads.map((l) => (
                  <option key={l.leadId} value={l.leadId}>
                    {l.leadId} · {l.customerName} ({l.meta.crmStage})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                CRM Customer Profile
              </label>
              <select
                value={selectedCustomerId}
                onChange={(e) => handleChooseCustomer(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                <option value="">Select registered customer...</option>
                {customers
                  .filter((c) => !c.archived)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} · {c.mobile}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Linked Site Visit
              </label>
              <select
                value={selectedSiteVisitId}
                onChange={(e) => setSelectedSiteVisitId(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                <option value="">No site visit linked</option>
                {linkedVisits.map((sv) => (
                  <option key={sv.id} value={sv.id}>
                    {sv.visitId} · {sv.visitDate} ({sv.status})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Customer Name *
              </label>
              <input
                type="text"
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
                value={customerMobile}
                onChange={(e) => setCustomerMobile(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Customer Email
              </label>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Assigned Sales Member *
              </label>
              <select
                value={agentMemberId}
                onChange={(e) => setAgentMemberId(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                {members
                  .filter((m) => m.role !== 'CUSTOMER')
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.rank})
                    </option>
                  ))}
              </select>
            </div>
          </div>
        </div>

        {/* Step 2: Venture & Plot Selection */}
        <div className="space-y-3 border-t border-[var(--aja-border)] pt-4">
          <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--aja-accent)]">
            2. Venture & Plot Selection
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Venture *</label>
              <select
                value={ventureId}
                onChange={(e) => {
                  setVentureId(e.target.value);
                  setPlotId('');
                }}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                {ventures.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.location})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Available / Self-Reserved Plot *
              </label>
              <select
                value={plotId}
                onChange={(e) => setPlotId(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
              >
                <option value="">Select plot ({selectablePlots.length} eligible)...</option>
                {selectablePlots.map((p) => (
                  <option key={p.plotId} value={p.plotId}>
                    {p.plotNumber} · {p.areaSqYd} sq yd · {p.facing} · {formatINR(p.publishedPrice)}{' '}
                    [{p.availabilityState}]
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedPlotView && (
            <div className="grid grid-cols-2 gap-3 rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] p-4 text-xs tabular-nums sm:grid-cols-4">
              <div>
                <span className="text-[var(--aja-text-subtle)]">Plot / Area</span>
                <p className="font-mono font-semibold text-[var(--aja-text)]">
                  {selectedPlotView.plotNumber} · {selectedPlotView.areaSqYd} sq yd
                </p>
              </div>
              <div>
                <span className="text-[var(--aja-text-subtle)]">Facing</span>
                <p className="font-mono text-[var(--aja-text)]">{selectedPlotView.facing}</p>
              </div>
              <div>
                <span className="text-[var(--aja-text-subtle)]">Published Plot Price</span>
                <p className="font-mono font-semibold text-[var(--aja-accent)]">
                  {formatINR(selectedPlotView.publishedPrice)}
                </p>
              </div>
              <div>
                <span className="text-[var(--aja-text-subtle)]">Inventory State</span>
                <p className="font-mono text-[#44B688]">{selectedPlotView.availabilityState}</p>
              </div>
            </div>
          )}
        </div>

        {/* Step 3: Pricing Governance & Booking Terms */}
        <div className="space-y-3 border-t border-[var(--aja-border)] pt-4">
          <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--aja-accent)]">
            3. Pricing Governance & Initial Payment Plan
          </p>

          <label className="inline-flex items-center gap-2 text-xs text-[var(--aja-text)]">
            <input
              type="checkbox"
              checked={useNegotiatedPrice}
              onChange={(e) => {
                setUseNegotiatedPrice(e.target.checked);
                if (!e.target.checked && selectedPlotView) {
                  setProposedPrice(selectedPlotView.publishedPrice);
                }
              }}
            />
            Request negotiated plot price (requires explicit Senior Management / Chairman pricing approval; published price is preserved)
          </label>

          {useNegotiatedPrice && (
            <div className="grid grid-cols-1 gap-3 rounded-md border border-[#C9A45C]/40 bg-[#C9A45C]/5 p-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                  Proposed Negotiated Price (₹) *
                </label>
                <input
                  type="number"
                  min={1}
                  value={proposedPrice}
                  onChange={(e) => setProposedPrice(Number(e.target.value))}
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)] tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                  Negotiation Justification *
                </label>
                <input
                  type="text"
                  value={negotiatedReason}
                  onChange={(e) => setNegotiatedReason(e.target.value)}
                  placeholder="e.g. Full single-tranche settlement proposal"
                  className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Planned Booking / Advance Amount (₹)
              </label>
              <input
                type="number"
                min={0}
                value={advanceAmount}
                onChange={(e) => setAdvanceAmount(Number(e.target.value))}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)] tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Preferred Payment Method
              </label>
              <select
                value={preferredMethod}
                onChange={(e) => setPreferredMethod(e.target.value as ExtendedPaymentMethod)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Customer Remarks
              </label>
              <input
                type="text"
                value={customerRemarks}
                onChange={(e) => setCustomerRemarks(e.target.value)}
                placeholder="Installment schedule note or preference"
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              />
            </div>
          </div>

          <label className="flex items-start gap-2 rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] p-3 text-xs text-[var(--aja-text-muted)]">
            <input
              type="checkbox"
              checked={termsAcknowledged}
              onChange={(e) => setTermsAcknowledged(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              Customer acknowledges that submitting a booking initiates verification and management approval. Plot allotment is provisional until officially confirmed, payments require finance verification before official receipts are issued, and no commission is automatically awarded on booking creation.
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--aja-border)] pt-4">
          <button
            type="button"
            onClick={() => handleSubmit(true)}
            className="inline-flex items-center gap-2 rounded-md border border-[var(--aja-border-strong)] px-4 py-2 text-xs font-medium text-[var(--aja-text)] hover:border-[var(--aja-accent)]"
          >
            <FileText className="h-3.5 w-3.5" />
            Save as Draft
          </button>
          <button
            type="button"
            onClick={() => handleSubmit(false)}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--aja-accent)] px-5 py-2 text-xs font-semibold text-[var(--aja-accent-fg)]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Submit for Verification
          </button>
        </div>
      </div>
    </div>
  );
}
