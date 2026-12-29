import { useMemo } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { COMMISSION_RATE_COLUMNS, formatINR, formatINRCompact } from '../../../lib/commissionEngine';
import { exportToCsv } from '../../../lib/exportUtils';

export function ReportsTab() {
  const { ventures, plots, bookings, payments, commissions, payouts } = useAjaStore();

  const inventoryMix = useMemo(() => {
    return ventures.map((v) => {
      const vp = plots.filter((p) => p.ventureId === v.id);
      return {
        name: v.name.split(' ')[0],
        Available: vp.filter((p) => p.status === 'AVAILABLE').length,
        Reserved: vp.filter((p) => p.status === 'RESERVED').length,
        Sold: vp.filter((p) => p.status === 'SOLD').length,
        Blocked: vp.filter((p) => p.status === 'BLOCKED').length,
      };
    });
  }, [ventures, plots]);

  const ratePoolSummary = useMemo(() => {
    return COMMISSION_RATE_COLUMNS.map((col) => {
      const colBookings = bookings.filter((b) => b.rateColumn === col);
      const colPlots = plots.filter((p) => p.commissionRateColumn === col);
      const totalSqYd = colBookings.reduce((s, b) => s + b.areaSqYd, 0);
      const poolGenerated = totalSqYd * col;
      return {
        rate: col,
        plotsCount: colPlots.length,
        bookingsCount: colBookings.length,
        totalSqYd,
        poolGenerated,
      };
    });
  }, [bookings, plots]);

  const finance = useMemo(() => {
    const grossAgreement = bookings.reduce((s, b) => s + b.agreementAmount, 0);
    const verifiedCollections = payments
      .filter((p) => p.status === 'VERIFIED')
      .reduce((s, p) => s + p.amount, 0);
    const pendingCollections = payments
      .filter((p) => p.status === 'PENDING')
      .reduce((s, p) => s + p.amount, 0);
    const totalCommissionApproved = commissions
      .filter((c) => c.status === 'APPROVED')
      .reduce((s, c) => s + c.commissionAmount, 0);
    const totalCommissionPending = commissions
      .filter((c) => c.status === 'PENDING')
      .reduce((s, c) => s + c.commissionAmount, 0);
    const tdsWithheld = payouts.reduce((s, p) => s + p.tdsAmount, 0);
    const settledPayouts = payouts
      .filter((p) => p.status === 'PAID')
      .reduce((s, p) => s + p.netPayable, 0);
    const netRetained = Math.max(0, verifiedCollections - totalCommissionApproved);

    return {
      grossAgreement,
      verifiedCollections,
      pendingCollections,
      totalCommissionApproved,
      totalCommissionPending,
      tdsWithheld,
      settledPayouts,
      netRetained,
    };
  }, [bookings, payments, commissions, payouts]);

  const handleExport = () => {
    exportToCsv(
      'aja-executive-reconciliation.csv',
      ['Metric', 'Amount (INR)'],
      [
        ['Gross Agreement Value', finance.grossAgreement],
        ['Verified Collections', finance.verifiedCollections],
        ['Pending Collections', finance.pendingCollections],
        ['Approved Commissions Liability', finance.totalCommissionApproved],
        ['Pending Commissions Queue', finance.totalCommissionPending],
        ['Illustrative TDS Withheld (5%)', finance.tdsWithheld],
        ['Settled Net Bank Payouts (UTR)', finance.settledPayouts],
        ['Net Retained Collection Balance', finance.netRetained],
      ]
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">
            Executive Reports &amp; Reconciliation
          </h1>
          <p className="mt-1 text-sm text-[#A9A69E]">
            Portfolio-wide inventory mix, five-column rate pool exposure, TDS withholdings, and net cash reconciliation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[#F4F1EA] hover:border-[#C9A45C] hover:text-[#C9A45C]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Summary
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          ['Gross Agreement Value', formatINRCompact(finance.grossAgreement), 'text-[#F4F1EA]'],
          ['Verified Collections', formatINRCompact(finance.verifiedCollections), 'text-[#44B688]'],
          ['Commission Liability', formatINRCompact(finance.totalCommissionApproved), 'text-[#C9A45C]'],
          ['Net Retained Balance', formatINRCompact(finance.netRetained), 'text-[#F4F1EA]'],
        ].map(([label, val, color]) => (
          <div key={label} className="rounded-lg border border-white/10 bg-[#101318] p-5">
            <p className="text-xs text-[#A9A69E]">{label}</p>
            <p className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${color}`}>{val}</p>
          </div>
        ))}
      </div>

      {/* Venture Inventory Mix Chart */}
      <div className="rounded-lg border border-white/10 bg-[#101318] p-6">
        <h2 className="font-display text-2xl text-[#F4F1EA]">Venture Inventory Mix</h2>
        <p className="mt-1 text-xs text-[#A9A69E]">
          Live plot allocation breakdown across all active and pre-launch communities.
        </p>
        <div className="mt-5 h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={inventoryMix} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="name" stroke="#A9A69E" fontSize={12} />
              <YAxis stroke="#A9A69E" fontSize={12} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0B0E12',
                  borderColor: 'rgba(201,164,92,0.35)',
                  borderRadius: 6,
                  fontSize: 12,
                  color: '#F4F1EA',
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Available" stackId="a" fill="#1E7E5A" />
              <Bar dataKey="Reserved" stackId="a" fill="#C9902A" />
              <Bar dataKey="Sold" stackId="a" fill="#A63A3A" />
              <Bar dataKey="Blocked" stackId="a" fill="#4A525D" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Five-Column Rate Pool Exposure */}
        <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318] lg:col-span-7">
          <div className="border-b border-white/10 px-5 py-4">
            <h2 className="font-display text-2xl text-[#F4F1EA]">Rate Column Pool Exposure</h2>
          </div>
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-white/10 text-[#A9A69E]">
                <th className="px-5 py-3">Rate Col.</th>
                <th className="px-5 py-3 text-right">Plots</th>
                <th className="px-5 py-3 text-right">Bookings</th>
                <th className="px-5 py-3 text-right">Booked yd²</th>
                <th className="px-5 py-3 text-right">Max Pool</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {ratePoolSummary.map((r) => (
                <tr key={r.rate} className="hover:bg-white/[0.02]">
                  <td className="px-5 py-3 font-mono font-semibold text-[#C9A45C]">
                    ₹{r.rate} / sq yd
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-[#D6D2C9]">{r.plotsCount}</td>
                  <td className="px-5 py-3 text-right font-mono text-[#D6D2C9]">{r.bookingsCount}</td>
                  <td className="px-5 py-3 text-right font-mono text-[#F4F1EA]">{r.totalSqYd}</td>
                  <td className="px-5 py-3 text-right font-mono font-semibold text-[#44B688]">
                    {formatINR(r.poolGenerated)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Reconciliation Summary */}
        <div className="rounded-lg border border-white/10 bg-[#101318] p-6 lg:col-span-5 space-y-3">
          <h2 className="font-display text-2xl text-[#F4F1EA]">TDS &amp; Cash Reconciliation</h2>
          {(
            [
              ['Verified Customer Receipts', finance.verifiedCollections, 'text-[#44B688]'],
              ['Pending Verification Receipts', finance.pendingCollections, 'text-[#E5B354]'],
              ['Approved Commission Credits', finance.totalCommissionApproved, 'text-[#C9A45C]'],
              ['Pending Commission Queue', finance.totalCommissionPending, 'text-[#E5B354]'],
              ['Illustrative TDS Withheld (5%)', finance.tdsWithheld, 'text-[#D6D2C9]'],
              ['Net Bank Payouts Settled', finance.settledPayouts, 'text-[#F4F1EA]'],
              ['Net Retained Company Balance', finance.netRetained, 'text-[#44B688]'],
            ] as const
          ).map(([label, amount, cls]) => (
            <div
              key={label}
              className="flex items-center justify-between border-t border-white/6 pt-2.5 text-xs tabular-nums"
            >
              <span className="text-[#A9A69E]">{label}</span>
              <span className={`font-mono font-semibold ${cls}`}>{formatINR(amount)}</span>
            </div>
          ))}
          <p className="pt-2 text-[11px] text-[#6D737D]">
            Chairman Club (CC) distributions are strictly locked at ₹0 across every rate column.
          </p>
        </div>
      </div>
    </div>
  );
}
