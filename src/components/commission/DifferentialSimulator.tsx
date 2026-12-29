import { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { CadreRank, CommissionRateColumn } from '../../types/aja';
import {
  CADRE_ORDER_ASC,
  COMMISSION_RATE_COLUMNS,
  DEFAULT_CADRE_CONFIG,
  calculateDifferentialCommission,
  formatINR,
} from '../../lib/commissionEngine';
import { useAjaStore } from '../../context/AjaStoreContext';

const SCENARIO_PRESETS = {
  full: {
    label: 'Full Chain (All 9 Cadres)',
    ranks: ['MM', 'SMM', 'DGM', 'GM', 'CGM', 'DED', 'ED', 'SRED', 'CC'] as CadreRank[],
  },
  missing: {
    label: 'Missing Cadres (Gap Roll-Up)',
    ranks: ['MM', 'SMM', 'GM', 'SRED', 'CC'] as CadreRank[],
  },
  duplicate: {
    label: 'Duplicate Rank Check',
    ranks: ['MM', 'SMM', 'SMM', 'GM', 'SRED', 'CC'] as CadreRank[],
  },
};

export function DifferentialSimulator() {
  const { cadrePercentages } = useAjaStore();
  const [rate, setRate] = useState<CommissionRateColumn>(2000);
  const [areaSqYd, setAreaSqYd] = useState<number>(183);
  const [collectionPct, setCollectionPct] = useState<number>(100);
  const [activeRanks, setActiveRanks] = useState<CadreRank[]>(SCENARIO_PRESETS.full.ranks);
  const [customDuplicate, setCustomDuplicate] = useState(false);

  const chainMembers = useMemo(() => {
    const list = customDuplicate
      ? (['MM', 'SMM', 'SMM', 'GM', 'SRED', 'CC'] as CadreRank[])
      : activeRanks;
    return list.map((rank, idx) => ({
      memberId: `SIM-${rank}-${idx + 1}`,
      name:
        rank === 'CC'
          ? 'Chairman Club Member'
          : `${DEFAULT_CADRE_CONFIG[rank].title}${customDuplicate && idx === 2 ? ' (Duplicate)' : ''}`,
      rank,
    }));
  }, [activeRanks, customDuplicate]);

  const result = useMemo(
    () =>
      calculateDifferentialCommission(
        chainMembers,
        rate,
        Math.max(1, areaSqYd || 1),
        collectionPct / 100,
        cadrePercentages
      ),
    [chainMembers, rate, areaSqYd, collectionPct, cadrePercentages]
  );

  const toggleRank = (rank: CadreRank) => {
    setCustomDuplicate(false);
    if (rank === 'MM') return; // Direct seller stays anchored
    setActiveRanks((prev) => {
      if (prev.includes(rank)) return prev.filter((r) => r !== rank);
      const next = [...prev, rank];
      return CADRE_ORDER_ASC.filter((r) => next.includes(r));
    });
  };

  const applyPreset = (key: keyof typeof SCENARIO_PRESETS) => {
    if (key === 'duplicate') {
      setCustomDuplicate(true);
      setActiveRanks(SCENARIO_PRESETS.missing.ranks);
    } else {
      setCustomDuplicate(false);
      setActiveRanks(SCENARIO_PRESETS[key].ranks);
    }
  };

  const chartData = result.items.map((item) => ({
    label: item.rank === 'SRED' ? 'Sr ED' : item.rank,
    percent: item.differentialPercent,
    amount: item.amount,
    excluded: item.status !== 'ELIGIBLE',
  }));

  return (
    <div className="space-y-8">
      {/* Controls Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-5">
          <div>
            <label className="mb-2 block text-xs text-[#A9A69E]">
              Commission Rate Column (per Sq. Yard / Gajjam)
            </label>
            <div className="flex flex-wrap gap-1.5 rounded-lg bg-[#090B0E] p-1 border border-white/10">
              {COMMISSION_RATE_COLUMNS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setRate(col)}
                  className={`flex-1 min-w-[68px] rounded-md px-2 py-2 font-mono text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                    rate === col
                      ? 'bg-[#C9A45C] text-[#090B0E]'
                      : 'text-[#A9A69E] hover:bg-white/5 hover:text-[#F4F1EA]'
                  }`}
                >
                  ₹{col.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sim-area" className="mb-1.5 block text-xs text-[#A9A69E]">
                Plot Area (Sq. Yards)
              </label>
              <input
                id="sim-area"
                type="number"
                min={50}
                max={2000}
                value={areaSqYd}
                onChange={(e) => setAreaSqYd(Number(e.target.value))}
                className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-sm text-[#F4F1EA] tabular-nums focus:border-[#C9A45C] focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label htmlFor="sim-collection" className="text-[#A9A69E]">
                  Verified Collection
                </label>
                <span className="font-mono text-[#C9A45C] tabular-nums">{collectionPct}%</span>
              </div>
              <input
                id="sim-collection"
                type="range"
                min={10}
                max={100}
                step={5}
                value={collectionPct}
                onChange={(e) => setCollectionPct(Number(e.target.value))}
                className="mt-2.5 w-full accent-[#C9A45C]"
              />
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs text-[#A9A69E]">Hierarchy Scenario Presets</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(SCENARIO_PRESETS) as (keyof typeof SCENARIO_PRESETS)[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => applyPreset(k)}
                  className="rounded-md border border-white/12 bg-[#090B0E] px-3 py-1.5 text-xs font-medium text-[#F4F1EA] transition-colors hover:border-[#C9A45C] hover:text-[#C9A45C] whitespace-nowrap"
                >
                  {SCENARIO_PRESETS[k].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs text-[#A9A69E]">
              Active Upline Chain (toggle missing cadres to watch gap roll-up)
            </p>
            <div className="grid grid-cols-3 gap-2">
              {CADRE_ORDER_ASC.map((rank) => {
                const selected = customDuplicate
                  ? SCENARIO_PRESETS.duplicate.ranks.includes(rank)
                  : activeRanks.includes(rank);
                const isCC = rank === 'CC';
                return (
                  <button
                    key={rank}
                    type="button"
                    onClick={() => toggleRank(rank)}
                    className={`rounded-md border px-2.5 py-2 text-left transition-colors ${
                      selected
                        ? isCC
                          ? 'border-[#8F3434]/70 bg-[#8F3434]/15 text-[#F4F1EA]'
                          : 'border-[#C9A45C] bg-[#C9A45C]/12 text-[#F4F1EA]'
                        : 'border-white/8 bg-[#090B0E] text-[#6D737D] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold">
                        {rank === 'SRED' ? 'Sr ED' : rank}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums opacity-80">
                        {isCC ? '0%' : `${cadrePercentages[rank]}%`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Chart & Summary */}
        <div className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#090B0E] p-5 lg:col-span-7">
          <div className="grid grid-cols-2 gap-4 border-b border-white/10 pb-4 sm:grid-cols-4">
            <div>
              <p className="text-xs text-[#A9A69E]">Full Pool</p>
              <p className="mt-1 font-mono text-base font-medium text-[#F4F1EA] tabular-nums">
                {formatINR(result.poolTotal)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#A9A69E]">Eligible Pool</p>
              <p className="mt-1 font-mono text-base font-medium text-[#C9A45C] tabular-nums">
                {formatINR(result.eligiblePool)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#A9A69E]">Allocated ({result.allocatedPercent}%)</p>
              <p className="mt-1 font-mono text-base font-medium text-[#44B688] tabular-nums">
                {formatINR(result.allocatedAmount)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#A9A69E]">Retained ({result.retainedByCompanyPercent}%)</p>
              <p className="mt-1 font-mono text-base font-medium text-[#F4F1EA] tabular-nums">
                {formatINR(result.retainedByCompanyAmount)}
              </p>
            </div>
          </div>

          <div className="mt-5 h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <XAxis
                  dataKey="label"
                  stroke="#6D737D"
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: '#232832' }}
                />
                <YAxis
                  stroke="#6D737D"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(201, 164, 92, 0.08)' }}
                  contentStyle={{
                    backgroundColor: '#101318',
                    borderColor: 'rgba(255,255,255,0.12)',
                    borderRadius: '6px',
                    color: '#F4F1EA',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown, name: unknown) => {
                    if (name === 'percent') return [`${value}% differential`, 'Share'];
                    return [formatINR(Number(value)), 'Payout'];
                  }}
                />
                <Bar dataKey="percent" radius={[3, 3, 0, 0]} maxBarSize={44}>
                  {chartData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.excluded ? '#48505B' : index === 0 ? '#C9A45C' : '#1E7E5A'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <p className="mt-3 text-xs text-[#A9A69E]">
            Reconciliation check: Allocated ({formatINR(result.allocatedAmount)}) + Retained ({formatINR(result.retainedByCompanyAmount)}) = {formatINR(result.eligiblePool)}. Chairman Club receives ₹0 regardless of position in the reporting chain.
          </p>
        </div>
      </div>

      {/* Distribution Breakdown Table */}
      <div className="overflow-x-auto rounded-lg border border-white/10">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 bg-[#0D1015] text-xs font-medium text-[#A9A69E]">
              <th className="px-4 py-3">Cadre</th>
              <th className="px-4 py-3">Member / Role</th>
              <th className="px-4 py-3 text-right">Cumulative %</th>
              <th className="px-4 py-3 text-right">Differential %</th>
              <th className="px-4 py-3 text-right">Per Sq. Yd</th>
              <th className="px-4 py-3 text-right">Total Payout</th>
              <th className="px-4 py-3">Calculation Rule</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6 bg-[#090B0E]">
            {result.items.map((item, idx) => (
              <tr
                key={`${item.memberId}-${idx}`}
                className={item.status === 'ELIGIBLE' ? 'hover:bg-white/[0.02]' : 'opacity-65'}
              >
                <td className="px-4 py-3 font-mono text-xs font-semibold text-[#C9A45C]">
                  {item.rank === 'SRED' ? 'Sr ED' : item.rank}
                </td>
                <td className="px-4 py-3 text-[#F4F1EA]">{item.memberName}</td>
                <td className="px-4 py-3 text-right font-mono text-xs text-[#A9A69E] tabular-nums">
                  {item.cumulativePercent}%
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs font-medium text-[#F4F1EA] tabular-nums">
                  {item.differentialPercent}%
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-[#A9A69E] tabular-nums">
                  {formatINR(item.perSqYdAmount)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#F4F1EA] tabular-nums">
                  {formatINR(item.amount)}
                </td>
                <td className="px-4 py-3 text-xs text-[#A9A69E]">{item.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
