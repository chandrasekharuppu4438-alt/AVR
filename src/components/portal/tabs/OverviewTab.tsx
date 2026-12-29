import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { MONTHLY_ANALYTICS } from '../../../data/seedData';
import { formatINR, formatINRCompact } from '../../../lib/commissionEngine';
import { PortalTab } from '../../../types/aja';

interface OverviewTabProps {
  onNavigate: (tab: PortalTab) => void;
}

export function OverviewTab({ onNavigate }: OverviewTabProps) {
  const {
    activeRole,
    activeMemberId,
    ventures,
    plots,
    members,
    bookings,
    payments,
    commissions,
    payouts,
    leads,
  } = useAjaStore();

  const currentMember = members.find((m) => m.memberId === activeMemberId) ?? members[0];
  const totalSales = bookings.reduce((s, b) => s + b.agreementAmount, 0);
  const verifiedCollections = payments
    .filter((p) => p.status === 'VERIFIED')
    .reduce((s, p) => s + p.amount, 0);
  const pendingCommAmount = commissions
    .filter((c) => c.status === 'PENDING')
    .reduce((s, c) => s + c.commissionAmount, 0);
  const availablePlots = plots.filter((p) => p.status === 'AVAILABLE').length;
  const pendingPayments = payments.filter((p) => p.status === 'PENDING').length;
  const openPayouts = payouts.filter((p) => p.status !== 'PAID').length;

  const myBookings = bookings.filter((b) => b.agentMemberId === currentMember.memberId);

  const kpis =
    activeRole === 'AGENT' || activeRole === 'CUSTOMER'
      ? [
          { label: 'My Rank / Cadre', value: currentMember.rank === 'SRED' ? 'Sr ED' : currentMember.rank, note: activeRole === 'CUSTOMER' ? 'Buyer Portal' : '50% Base Share' },
          { label: 'Plots Sold', value: `${currentMember.directPlotsSold} / 3`, note: 'Target for SMM promotion' },
          { label: 'Available Wallet', value: formatINR(currentMember.walletAvailable), note: 'Eligible for withdrawal' },
          { label: 'Pending Commission', value: formatINR(currentMember.walletPending), note: `${myBookings.length} linked bookings` },
        ]
      : [
          { label: 'Total Confirmed Sales', value: formatINRCompact(totalSales), note: `${bookings.length} bookings across ${ventures.length} ventures` },
          { label: 'Verified Collections', value: formatINRCompact(verifiedCollections), note: `${pendingPayments} payments awaiting review` },
          { label: 'Commission Liability', value: formatINR(pendingCommAmount), note: 'Pending approval · CC excluded (₹0)' },
          { label: 'Available Plots', value: `${availablePlots} / ${plots.length}`, note: `${members.length} registered network members` },
        ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#C9A45C]">
            {activeRole.replace('_', ' ')} Workspace · {currentMember.memberId}
          </p>
          <h1 className="mt-1 font-display text-3xl font-medium text-[#F4F1EA]">
            Welcome, {currentMember.name}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('masterplan')}
          className="inline-flex items-center gap-2 rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] transition-colors hover:bg-[#D8B772] whitespace-nowrap"
        >
          Open 3D Masterplan
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-lg border border-white/10 bg-[#101318] p-5"
          >
            <p className="text-xs text-[#A9A69E]">{kpi.label}</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#F4F1EA] tabular-nums">
              {kpi.value}
            </p>
            <p className="mt-1.5 text-xs text-[#8D929A]">{kpi.note}</p>
          </div>
        ))}
      </div>

      {/* Chart + Action Queue */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-white/10 bg-[#101318] p-6 lg:col-span-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl text-[#F4F1EA]">Sales vs Verified Collections</h2>
              <p className="text-xs text-[#A9A69E]">Six-month trend (₹ Crores)</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#A9A69E]">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-xs bg-[#C9A45C]" /> Sales
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-xs bg-[#1E7E5A]" /> Collections
              </span>
            </div>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={MONTHLY_ANALYTICS} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="goldFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C9A45C" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#C9A45C" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="emeraldFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1E7E5A" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#1E7E5A" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="month" stroke="#6D737D" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#6D737D" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${v}Cr`} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#090B0E',
                    borderColor: 'rgba(255,255,255,0.12)',
                    borderRadius: '6px',
                    color: '#F4F1EA',
                    fontSize: '12px',
                  }}
                  formatter={(v: unknown) => [`₹${v} Cr`, '']}
                />
                <Area type="monotone" dataKey="sales" stroke="#C9A45C" strokeWidth={2} fill="url(#goldFill)" />
                <Area type="monotone" dataKey="collections" stroke="#1E7E5A" strokeWidth={2} fill="url(#emeraldFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#101318] p-6 lg:col-span-4">
          <div>
            <h2 className="font-display text-xl text-[#F4F1EA]">Pending Approvals</h2>
            <p className="mt-1 text-xs text-[#A9A69E]">Live operational queues</p>

            <div className="mt-5 divide-y divide-white/8 text-sm">
              <button
                type="button"
                onClick={() => onNavigate('payments')}
                className="flex w-full items-center justify-between py-3.5 text-left transition-colors hover:text-[#C9A45C]"
              >
                <div>
                  <p className="font-medium text-[#F4F1EA]">Payment Verification</p>
                  <p className="text-xs text-[#A9A69E]">Triggers differential commission</p>
                </div>
                <span className="font-mono text-sm font-semibold text-[#E5B354] tabular-nums">
                  {pendingPayments}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('commissions')}
                className="flex w-full items-center justify-between py-3.5 text-left transition-colors hover:text-[#C9A45C]"
              >
                <div>
                  <p className="font-medium text-[#F4F1EA]">Commission Entries</p>
                  <p className="text-xs text-[#A9A69E]">Ready to credit wallets</p>
                </div>
                <span className="font-mono text-sm font-semibold text-[#C9A45C] tabular-nums">
                  {commissions.filter((c) => c.status === 'PENDING').length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('wallets')}
                className="flex w-full items-center justify-between py-3.5 text-left transition-colors hover:text-[#C9A45C]"
              >
                <div>
                  <p className="font-medium text-[#F4F1EA]">Payout Settlements</p>
                  <p className="text-xs text-[#A9A69E]">Bank UTR confirmation pending</p>
                </div>
                <span className="font-mono text-sm font-semibold text-[#F4F1EA] tabular-nums">
                  {openPayouts}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('crm')}
                className="flex w-full items-center justify-between py-3.5 text-left transition-colors hover:text-[#C9A45C]"
              >
                <div>
                  <p className="font-medium text-[#F4F1EA]">Active CRM Leads</p>
                  <p className="text-xs text-[#A9A69E]">Website &amp; 3D layout enquiries</p>
                </div>
                <span className="font-mono text-sm font-semibold text-[#44B688] tabular-nums">
                  {leads.filter((l) => l.status !== 'CONVERTED' && l.status !== 'LOST').length}
                </span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('blueprint')}
            className="mt-4 w-full rounded-md border border-white/12 py-2.5 text-xs font-medium text-[#A9A69E] transition-colors hover:border-[#C9A45C] hover:text-[#F4F1EA]"
          >
            Inspect 30-Chapter Blueprint
          </button>
        </div>
      </div>

      {/* Recent Bookings Table */}
      <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h2 className="font-display text-xl text-[#F4F1EA]">Recent Bookings</h2>
          <button
            type="button"
            onClick={() => onNavigate('bookings')}
            className="text-xs font-medium text-[#C9A45C] hover:underline"
          >
            View All
          </button>
        </div>
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/8 text-xs text-[#A9A69E]">
              <th className="px-5 py-3">Booking ID</th>
              <th className="px-5 py-3">Plot</th>
              <th className="px-5 py-3">Customer</th>
              <th className="px-5 py-3 text-right">Area</th>
              <th className="px-5 py-3 text-right">Rate Col.</th>
              <th className="px-5 py-3 text-right">Agreement</th>
              <th className="px-5 py-3 text-right">Collected</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {bookings.slice(0, 5).map((b) => (
              <tr key={b.id} className="hover:bg-white/[0.02]">
                <td className="px-5 py-3 font-mono text-xs text-[#C9A45C]">{b.bookingId}</td>
                <td className="px-5 py-3 font-mono text-xs text-[#F4F1EA]">{b.plotNumber}</td>
                <td className="px-5 py-3 text-[#F4F1EA]">{b.customerName}</td>
                <td className="px-5 py-3 text-right font-mono text-xs text-[#A9A69E] tabular-nums">
                  {b.areaSqYd} yd²
                </td>
                <td className="px-5 py-3 text-right font-mono text-xs text-[#A9A69E] tabular-nums">
                  ₹{b.rateColumn}
                </td>
                <td className="px-5 py-3 text-right font-mono text-xs text-[#F4F1EA] tabular-nums">
                  {formatINR(b.agreementAmount)}
                </td>
                <td className="px-5 py-3 text-right font-mono text-xs text-[#44B688] tabular-nums">
                  {formatINR(b.collectedAmount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
