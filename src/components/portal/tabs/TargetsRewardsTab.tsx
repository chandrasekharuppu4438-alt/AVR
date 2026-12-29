import React, { useMemo, useState } from 'react';
import { Award, Plus, Target } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { formatINR, formatINRCompact } from '../../../lib/commissionEngine';
import { SalesTarget } from '../../../types/aja';

export function TargetsRewardsTab() {
  const {
    members,
    salesTargets,
    rewards,
    addSalesTarget,
    updateSalesTarget,
    advanceRewardStatus,
  } = useAjaStore();

  const [periodFilter, setPeriodFilter] = useState<'ALL' | SalesTarget['period']>('ALL');
  const [showAdd, setShowAdd] = useState(false);
  const [memberId, setMemberId] = useState(members[8]?.memberId ?? members[0].memberId);
  const [period, setPeriod] = useState<SalesTarget['period']>('QUARTERLY');
  const [label, setLabel] = useState('Q1 2027');
  const [targetPlots, setTargetPlots] = useState(5);
  const [targetValue, setTargetValue] = useState(22000000);

  const visibleTargets = salesTargets.filter(
    (t) => periodFilter === 'ALL' || t.period === periodFilter
  );

  const leaderboard = useMemo(() => {
    return [...members]
      .filter((m) => m.rank !== 'CC')
      .sort((a, b) => b.personalSalesValue + b.teamSalesValue - (a.personalSalesValue + a.teamSalesValue))
      .slice(0, 6)
      .map((m) => ({
        name: m.name.split(' ')[0],
        rank: m.rank === 'SRED' ? 'Sr ED' : m.rank,
        personalLakhs: Math.round(m.personalSalesValue / 100000),
        teamLakhs: Math.round(m.teamSalesValue / 100000),
        plots: m.directPlotsSold,
      }));
  }, [members]);

  const handleAddTarget = (e: React.FormEvent) => {
    e.preventDefault();
    addSalesTarget({ memberId, period, label, targetPlots, targetValue });
    setShowAdd(false);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">
            Targets, Incentives &amp; Recognition
          </h1>
          <p className="mt-1 text-sm text-[#A9A69E]">
            Track monthly, quarterly, and annual sales benchmarks alongside verified top-performer honours.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-2 rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772]"
        >
          <Plus className="h-3.5 w-3.5" />
          Assign Target
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAddTarget}
          className="grid grid-cols-1 items-end gap-4 rounded-lg border border-[#C9A45C]/30 bg-[#101318] p-5 sm:grid-cols-2 lg:grid-cols-6"
        >
          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs text-[#A9A69E]">Member</label>
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            >
              {members.filter((m) => m.rank !== 'CC').map((m) => (
                <option key={m.memberId} value={m.memberId}>
                  {m.name} ({m.rank === 'SRED' ? 'Sr ED' : m.rank})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#A9A69E]">Period</label>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as SalesTarget['period'])}
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            >
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly</option>
              <option value="ANNUAL">Annual</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#A9A69E]">Label</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#A9A69E]">Target Plots</label>
            <input
              type="number"
              min={1}
              value={targetPlots}
              onChange={(e) => setTargetPlots(Number(e.target.value))}
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-xs text-[#F4F1EA] tabular-nums focus:border-[#C9A45C] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772]"
          >
            Save Target
          </button>
          <div className="sm:col-span-2 lg:col-span-6">
            <label className="mb-1 block text-xs text-[#A9A69E]">
              Target Value (₹): <span className="font-mono text-[#C9A45C]">{formatINR(targetValue)}</span>
            </label>
            <input
              type="range"
              min={5000000}
              max={150000000}
              step={1000000}
              value={targetValue}
              onChange={(e) => setTargetValue(Number(e.target.value))}
              className="w-full accent-[#C9A45C]"
            />
          </div>
        </form>
      )}

      {/* Sales Targets */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-[#C9A45C]" />
            <h2 className="font-display text-2xl text-[#F4F1EA]">Performance Targets</h2>
          </div>
          <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#101318] p-1">
            {(['ALL', 'MONTHLY', 'QUARTERLY', 'ANNUAL'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriodFilter(p)}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  periodFilter === p
                    ? 'bg-[#C9A45C] text-[#090B0E]'
                    : 'text-[#A9A69E] hover:text-[#F4F1EA]'
                }`}
              >
                {p === 'ALL' ? 'All' : p.charAt(0) + p.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleTargets.map((t) => {
            const member = members.find((m) => m.memberId === t.memberId);
            const pct = Math.min(100, Math.round((t.achievedValue / t.targetValue) * 100));
            return (
              <div key={t.id} className="rounded-lg border border-white/10 bg-[#101318] p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[11px] text-[#C9A45C]">
                      {t.period} · {t.label}
                    </p>
                    <p className="mt-1 text-sm font-medium text-[#F4F1EA]">
                      {member?.name ?? t.memberId}{' '}
                      <span className="font-mono text-xs text-[#A9A69E]">
                        ({member?.rank === 'SRED' ? 'Sr ED' : member?.rank})
                      </span>
                    </p>
                  </div>
                  <p className="font-mono text-lg font-semibold text-[#F4F1EA] tabular-nums">
                    {pct}%
                  </p>
                </div>

                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/8">
                  <div
                    className="h-full rounded-full bg-[#C9A45C] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#A9A69E] tabular-nums">
                  <span>
                    Plots: <strong className="font-mono text-[#F4F1EA]">{t.achievedPlots}</strong> /{' '}
                    <button
                      type="button"
                      onClick={() => updateSalesTarget(t.id, t.targetPlots + 1, t.targetValue)}
                      className="font-mono text-[#C9A45C] underline-offset-2 hover:underline"
                      title="Click to increase target plots by 1"
                    >
                      {t.targetPlots}
                    </button>
                  </span>
                  <span className="font-mono">
                    {formatINRCompact(t.achievedValue)} / {formatINRCompact(t.targetValue)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Leaderboard Chart */}
      <div className="rounded-lg border border-white/10 bg-[#101318] p-6">
        <h2 className="font-display text-2xl text-[#F4F1EA]">Top Performing Leadership (₹ Lakhs)</h2>
        <p className="mt-1 text-xs text-[#A9A69E]">
          Verified personal and team sales volume excluding Chairman Club.
        </p>
        <div className="mt-5 h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={leaderboard} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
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
              <Bar dataKey="personalLakhs" name="Personal Sales (₹L)" fill="#C9A45C" radius={[4, 4, 0, 0]} />
              <Bar dataKey="teamLakhs" name="Team Volume (₹L)" fill="#1E7E5A" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Rewards Ledger */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-[#C9A45C]" />
          <h2 className="font-display text-2xl text-[#F4F1EA]">Incentives &amp; Honours Ledger</h2>
        </div>

        <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-[#A9A69E]">
                <th className="px-4 py-3">Reward ID</th>
                <th className="px-4 py-3">Recipient</th>
                <th className="px-4 py-3">Milestone / Recognition</th>
                <th className="px-4 py-3">Tier</th>
                <th className="px-4 py-3 text-right">Bonus</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {rewards.map((r) => (
                <tr key={r.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono text-xs text-[#C9A45C]">{r.rewardId}</td>
                  <td className="px-4 py-3 text-xs text-[#F4F1EA]">
                    {r.memberName}{' '}
                    <span className="font-mono text-[#A9A69E]">
                      ({r.rank === 'SRED' ? 'Sr ED' : r.rank})
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#D6D2C9]">
                    {r.title} <span className="text-[#6D737D]">· {r.periodLabel}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#C9A45C]">
                    {r.tier.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-[#F4F1EA] tabular-nums">
                    {formatINR(r.bonusAmount)}
                  </td>
                  <td
                    className={`px-4 py-3 font-mono text-xs font-medium ${
                      r.status === 'AWARDED'
                        ? 'text-[#44B688]'
                        : r.status === 'APPROVED'
                        ? 'text-[#C9A45C]'
                        : 'text-[#E5B354]'
                    }`}
                  >
                    {r.status}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {r.status !== 'AWARDED' ? (
                      <button
                        type="button"
                        onClick={() => advanceRewardStatus(r.rewardId)}
                        className="rounded border border-[#C9A45C]/60 px-2.5 py-1 text-xs font-medium text-[#C9A45C] hover:bg-[#C9A45C] hover:text-[#090B0E] whitespace-nowrap"
                      >
                        {r.status === 'ELIGIBLE' ? 'Approve' : 'Mark Awarded'}
                      </button>
                    ) : (
                      <span className="font-mono text-xs text-[#6D737D]">{r.awardedAt ?? '—'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
