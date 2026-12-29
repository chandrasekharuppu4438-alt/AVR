import { Printer, X } from 'lucide-react';
import { Booking, CommissionEntry, Member, Payment, Venture } from '../../types/aja';
import { formatINR } from '../../lib/commissionEngine';

export type PrintableDocPayload =
  | { type: 'ALLOTMENT'; booking: Booking; venture?: Venture; agent?: Member }
  | { type: 'RECEIPT'; payment: Payment; booking?: Booking; venture?: Venture }
  | { type: 'COMMISSION_STATEMENT'; member: Member; entries: CommissionEntry[] };

interface DocumentPrintModalProps {
  doc: PrintableDocPayload;
  onClose: () => void;
}

export function DocumentPrintModal({ doc, onClose }: DocumentPrintModalProps) {
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
      <div className="relative w-full max-w-3xl rounded-lg border border-white/15 bg-[#101318] shadow-2xl">
        {/* Toolbar hidden when printing */}
        <div className="no-print flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <p className="font-mono text-xs text-[#C9A45C]">Official Printable Document</p>
            <h2 className="font-display text-2xl font-medium text-[#F4F1EA]">
              {doc.type === 'ALLOTMENT'
                ? 'Provisional Plot Allotment Letter'
                : doc.type === 'RECEIPT'
                ? 'Customer Payment Receipt'
                : 'Differential Commission Statement'}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-white/15 p-2 text-[#A9A69E] hover:text-[#F4F1EA]"
              aria-label="Close document preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Crisp Paper Sheet */}
        <div className="p-6 max-h-[75vh] overflow-y-auto">
          <div
            id="aja-printable-doc"
            className="mx-auto rounded-md bg-[#FAF9F6] p-8 text-[#14171C] shadow-inner"
          >
            {/* Letterhead */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#C9A45C] pb-5">
              <div>
                <p className="font-display text-3xl font-semibold tracking-tight text-[#090B0E]">
                  AJA Real Estate
                </p>
                <p className="mt-0.5 text-xs text-[#555B64]">
                  AJA Estates &amp; Infra Pvt. Ltd. · Andhra Pradesh, India
                </p>
              </div>
              <div className="text-right font-mono text-[11px] text-[#555B64]">
                <p className="font-semibold text-[#090B0E]">
                  {doc.type === 'ALLOTMENT'
                    ? doc.booking.bookingId
                    : doc.type === 'RECEIPT'
                    ? doc.payment.paymentId
                    : doc.member.memberId}
                </p>
                <p>Issued: {new Date().toISOString().slice(0, 10)}</p>
                <p>Illustrative Sample Record</p>
              </div>
            </div>

            {doc.type === 'ALLOTMENT' && (
              <div className="mt-6 space-y-5 text-sm">
                <h3 className="font-display text-2xl font-medium text-[#090B0E]">
                  Provisional Allotment &amp; Booking Summary
                </h3>
                <p className="text-xs leading-relaxed text-[#454A52]">
                  This provisional summary records the reservation of the plot described below,
                  subject to final verification of remittances, registered sale deed execution,
                  and applicable AP RERA terms.
                </p>

                <div className="grid grid-cols-2 gap-4 rounded border border-[#E2DFD7] bg-white p-4 text-xs">
                  <div>
                    <p className="text-[#6B7078]">Allottee Name</p>
                    <p className="mt-0.5 font-semibold text-[#090B0E]">{doc.booking.customerName}</p>
                  </div>
                  <div>
                    <p className="text-[#6B7078]">Registered Mobile</p>
                    <p className="mt-0.5 font-mono text-[#090B0E]">{doc.booking.customerMobile}</p>
                  </div>
                  <div>
                    <p className="text-[#6B7078]">Venture &amp; RERA Ref</p>
                    <p className="mt-0.5 font-medium text-[#090B0E]">
                      {doc.venture?.name ?? doc.booking.ventureId} ({doc.venture?.reraNumber ?? 'RERA-REF'})
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6B7078]">Plot Number &amp; Area</p>
                    <p className="mt-0.5 font-mono font-semibold text-[#090B0E]">
                      {doc.booking.plotNumber} · {doc.booking.areaSqYd} sq yd
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6B7078]">Agreement Value</p>
                    <p className="mt-0.5 font-mono font-semibold text-[#090B0E] tabular-nums">
                      {formatINR(doc.booking.agreementAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6B7078]">Verified Collections</p>
                    <p className="mt-0.5 font-mono font-semibold text-[#1E7E5A] tabular-nums">
                      {formatINR(doc.booking.collectedAmount)}
                    </p>
                  </div>
                </div>

                <div className="rounded border border-[#E2DFD7] bg-white p-4 text-xs">
                  <p className="font-semibold text-[#090B0E]">Locked Sponsor Chain Snapshot</p>
                  <p className="mt-1 font-mono text-[11px] text-[#555B64]">
                    Direct Advisor: {doc.agent?.name ?? doc.booking.agentMemberId} ({doc.booking.agentMemberId})
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#555B64]">
                    Hierarchy IDs: {doc.booking.sponsorChainIds.join(' → ')}
                  </p>
                </div>
              </div>
            )}

            {doc.type === 'RECEIPT' && (
              <div className="mt-6 space-y-5 text-sm">
                <h3 className="font-display text-2xl font-medium text-[#090B0E]">
                  Official Payment Receipt
                </h3>
                <div className="grid grid-cols-2 gap-4 rounded border border-[#E2DFD7] bg-white p-4 text-xs">
                  <div>
                    <p className="text-[#6B7078]">Received From</p>
                    <p className="mt-0.5 font-semibold text-[#090B0E]">{doc.payment.customerName}</p>
                  </div>
                  <div>
                    <p className="text-[#6B7078]">Payment Status</p>
                    <p className="mt-0.5 font-mono font-semibold text-[#1E7E5A]">{doc.payment.status}</p>
                  </div>
                  <div>
                    <p className="text-[#6B7078]">Booking Reference</p>
                    <p className="mt-0.5 font-mono text-[#090B0E]">
                      {doc.payment.bookingId} ({doc.booking?.plotNumber ?? 'Plot'})
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6B7078]">Venture</p>
                    <p className="mt-0.5 text-[#090B0E]">{doc.venture?.name ?? 'AJA Venture'}</p>
                  </div>
                  <div>
                    <p className="text-[#6B7078]">Payment Mode &amp; Reference</p>
                    <p className="mt-0.5 font-mono text-[#090B0E]">
                      {doc.payment.method} · {doc.payment.reference}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6B7078]">Payment Date</p>
                    <p className="mt-0.5 font-mono text-[#090B0E]">{doc.payment.paidAt}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded border-2 border-[#090B0E] bg-white px-5 py-4">
                  <span className="text-xs font-medium uppercase tracking-wider text-[#555B64]">
                    Amount Received
                  </span>
                  <span className="font-mono text-2xl font-bold text-[#090B0E] tabular-nums">
                    {formatINR(doc.payment.amount)}
                  </span>
                </div>
                {doc.booking && (
                  <p className="text-right font-mono text-xs text-[#555B64] tabular-nums">
                    Remaining Agreement Balance:{' '}
                    {formatINR(Math.max(0, doc.booking.agreementAmount - doc.booking.collectedAmount))}
                  </p>
                )}
              </div>
            )}

            {doc.type === 'COMMISSION_STATEMENT' && (
              <div className="mt-6 space-y-5 text-sm">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h3 className="font-display text-2xl font-medium text-[#090B0E]">
                      Advisor Commission Statement
                    </h3>
                    <p className="text-xs text-[#555B64]">
                      {doc.member.name} · {doc.member.memberId} · Cadre{' '}
                      {doc.member.rank === 'SRED' ? 'Sr ED' : doc.member.rank}
                    </p>
                  </div>
                  <p className="font-mono text-xs text-[#555B64]">
                    Bank: {doc.member.bankMasked}
                  </p>
                </div>

                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b-2 border-[#090B0E] text-[#555B64]">
                      <th className="py-2 pr-3">Comm ID</th>
                      <th className="py-2 pr-3">Booking / Payment</th>
                      <th className="py-2 pr-3 text-right">Gap %</th>
                      <th className="py-2 pr-3 text-right">Amount</th>
                      <th className="py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2DFD7]">
                    {doc.entries.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-[#6B7078]">
                          No differential commission entries recorded for this member.
                        </td>
                      </tr>
                    ) : (
                      doc.entries.map((e) => (
                        <tr key={e.id}>
                          <td className="py-2 pr-3 font-mono">{e.commissionId}</td>
                          <td className="py-2 pr-3 font-mono">
                            {e.bookingId} / {e.paymentId}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums">
                            {e.differentialPercent}%
                          </td>
                          <td className="py-2 pr-3 text-right font-mono font-semibold tabular-nums">
                            {formatINR(e.commissionAmount)}
                          </td>
                          <td className="py-2 text-right font-mono">{e.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                <div className="flex items-center justify-between border-t-2 border-[#090B0E] pt-3 text-sm">
                  <span className="font-medium text-[#555B64]">Total Statement Value</span>
                  <span className="font-mono text-lg font-bold text-[#090B0E] tabular-nums">
                    {formatINR(doc.entries.reduce((s, e) => s + e.commissionAmount, 0))}
                  </span>
                </div>
                {doc.member.rank === 'CC' && (
                  <p className="rounded border border-[#A63A3A]/40 bg-[#A63A3A]/5 px-3 py-2 text-xs text-[#7D2424]">
                    Compliance notice: Chairman Club (CC) is strictly excluded from commission distributions (0%).
                  </p>
                )}
              </div>
            )}

            {/* Signatory Footer */}
            <div className="mt-10 flex items-end justify-between border-t border-[#E2DFD7] pt-5 text-[11px] text-[#6B7078]">
              <p>Computer-generated preview document — verify legally before official issuance.</p>
              <div className="text-right">
                <div className="mb-1 h-8 w-36 border-b border-[#090B0E]/40" />
                <p className="font-medium text-[#090B0E]">Authorized Signatory</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
