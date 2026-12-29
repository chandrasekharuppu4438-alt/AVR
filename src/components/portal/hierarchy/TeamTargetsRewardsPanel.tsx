import React, { useMemo, useState } from 'react';
import { Award, Download, Plus, Target } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SalesTarget } from '../../../types/aja';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useHierarchyStore } from '../../../context/HierarchyContext';
import { formatINR } from '../../../lib/commissionEngine';
import { buildTeamPerformanceCsv } from '../../../lib/hierarchy/networkPerformanceService';

export function TeamTargetsRewardsPanel() {
  const { salesTargets, rewards } = useAjaStore();
  const {
    capabilities,
    visibleMembers,
    teamPerformanceRollups,
    assignSalesTarget,
    progressRewardWithGovernance,
  } = useHierarchyStore();

  const visibleIds = useMemo(() => new Set(visibleMembers.map((m) => m.memberId)), [visibleMembers]);
  const scopedTargets = useMemo(
    () => salesTargets.filter((t) => visibleIds.has(t.memberId)),
    [salesTargets, visibleIds]
  );
  const scopedRewards = useMemo(
    () => rewards.filter((r) => visibleIds.has(r.memberId)),
    [rewards, visibleIds]
  );

  const [showTargetForm, setShowTargetForm] = useState(false);
  const [targetMemberId, setTargetMemberId] = useState(
    visibleMembers.find((m) => m.rank !== 'CC')?.memberId ?? visibleMembers[0]?.memberId ?? ''
  );
  const [period, setPeriod] = useState<SalesTarget['period']>('QUARTERLY');
  const [label, setLabel] = useState('Q1 2027');
  const [targetPlots, setTargetPlots] = useState(4);
  const [targetValue, setTargetValue] = useState(15000000);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const chartData = useMemo(() => {
    return teamPerformanceRollups
      .filter((r) => r.rank !== 'CC')
      .slice(0, 7)
      .map((r) => ({
        name: r.memberName.split(' ')[0],
        personalLakhs: Number((r.personalVerifiedSales / 100000).toFixed(1)),
        teamLakhs: Number(
          ((r.directTeamVerifiedSales + r.indirectTeamVerifiedSales) / 100000).toFixed(1)
        ),
      }));
  }, [teamPerformanceRollups]);

  const handleAssignTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const res = assignSalesTarget({
      memberId: targetMemberId,
      period,
      label,
      targetPlots,
      targetValue,
    });
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Could not assign target.' });
      return;
    }
    setFeedback({ tone: 'ok', text: `Assigned ${period} target (${label}) for ${targetMemberId}.` });
    setShowTargetForm(false);
  };

  const handleRewardProgress = (rewardId: string) => {
    const res = progressRewardWithGovernance(rewardId);
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Reward update blocked by compliance guard.' });
      return;
    }
    setFeedback({ tone: 'ok', text: `Reward ${rewardId} progressed after KYC & governance check.` });
  };

  const handleExportRollupsCsv = () => {
    const csv = buildTeamPerformanceCsv(teamPerformanceRollups);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aja-team-performance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className={`rounded-md border px-4 py-2.5 text-xs ${
            feedback.tone === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-400'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Personal vs Downline Verified Sales Chart */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
          <div>
            <h3 className="text-sm font-semibold text-[var(--aja-text)]">
              Verified Personal vs Team Sales Roll-Up (₹ Lakhs · CC Excluded)
            </h3>
            <p className="text-xs text-[var(--aja-text-muted)]">
              Computed strictly from verified property bookings and payments — zero recruitment-only
              bonuses.
            </p>
          </div>
          {capabilities.canExportDirectoryCsv && (
            <button
              type="button"
              onClick={handleExportRollupsCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text-muted)] hover:border-[var(--aja-accent)] hover:text-[var(--aja-text)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Roll-Ups CSV
            </button>
          )}
        </div>

        {chartData.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--aja-text-muted)]">
            No non-CC agent verified sales records available in this role scope.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9ca3af' }} />
                <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#101318',
                    border: '1px solid rgba(255,255,255,0.12)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="personalLakhs" name="Personal Verified (₹L)" fill="#C9A45C" />
                <Bar dataKey="teamLakhs" name="Downline Verified (₹L)" fill="#2D8B68" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Verified Team Roll-Ups Table */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--aja-border)] px-5 py-3.5">
          <h3 className="text-sm font-semibold text-[var(--aja-text)]">
            Team Verified Sales Roll-Up Matrix ({teamPerformanceRollups.length})
          </h3>
          <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
            Personal · Direct · Indirect
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--aja-border)] font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
              <tr>
                <th className="px-4 py-2.5">Member</th>
                <th className="px-4 py-2.5 text-right">Direct / Indirect</th>
                <th className="px-4 py-2.5 text-right">Personal Verified</th>
                <th className="px-4 py-2.5 text-right">Direct Team</th>
                <th className="px-4 py-2.5 text-right">Combined Verified</th>
                <th className="px-4 py-2.5 text-right">Target Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)] font-mono tabular-nums">
              {teamPerformanceRollups.map((row) => (
                <tr key={row.memberId}>
                  <td className="px-4 py-3 font-sans">
                    <p className="font-medium text-[var(--aja-text)]">{row.memberName}</p>
                    <p className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
                      {row.memberId} · {row.rank} · {row.personalVerifiedPlots} plots
                    </p>
                  </td>
                  <td className="px-4 py-3 text-right text-[var(--aja-text)]">
                    {row.directTeamCount} / {row.indirectTeamCount}
                  </td>
                  <td className="px-4 py-3 text-right text-[var(--aja-text)]">
                    {formatINR(row.personalVerifiedSales)}
                  </td>
                  <td className="px-4 py-3 text-right text-[var(--aja-text-muted)]">
                    {formatINR(row.directTeamVerifiedSales)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-[var(--aja-accent)]">
                    {formatINR(row.combinedVerifiedTeamSales)}
                  </td>
                  <td className="px-4 py-3 text-right text-[var(--aja-text)]">
                    {row.activeTargetValue > 0 ? `${row.targetAchievementPercent}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Period Targets & Governed Rewards Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Sales Targets */}
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5">
          <div className="flex items-center justify-between border-b border-[var(--aja-border)] pb-3">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-[var(--aja-accent)]" />
              <h3 className="text-sm font-semibold text-[var(--aja-text)]">
                Sales Targets ({scopedTargets.length})
              </h3>
            </div>
            {capabilities.canManageTargets && (
              <button
                type="button"
                onClick={() => setShowTargetForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md bg-[var(--aja-accent)] px-2.5 py-1 text-xs font-semibold text-[var(--aja-accent-fg)]"
              >
                <Plus className="h-3 w-3" />
                Assign
              </button>
            )}
          </div>

          {showTargetForm && capabilities.canManageTargets && (
            <form
              onSubmit={handleAssignTarget}
              className="mt-4 grid grid-cols-2 gap-3 border-b border-[var(--aja-border)] pb-4 text-xs"
            >
              <select
                value={targetMemberId}
                onChange={(e) => setTargetMemberId(e.target.value)}
                className="col-span-2 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-[var(--aja-text)]"
              >
                {visibleMembers.map((m) => (
                  <option key={m.memberId} value={m.memberId}>
                    {m.name} ({m.memberId} · {m.rank})
                  </option>
                ))}
              </select>
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value as SalesTarget['period'])}
                className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-[var(--aja-text)]"
              >
                <option value="MONTHLY">MONTHLY</option>
                <option value="QUARTERLY">QUARTERLY</option>
                <option value="ANNUAL">ANNUAL</option>
              </select>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Q1 2027"
                className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-[var(--aja-text)]"
              />
              <input
                type="number"
                min={1}
                value={targetPlots}
                onChange={(e) => setTargetPlots(Number(e.target.value))}
                placeholder="Target plots"
                className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-[var(--aja-text)]"
              />
              <input
                type="number"
                min={100000}
                step={500000}
                value={targetValue}
                onChange={(e) => setTargetValue(Number(e.target.value))}
                placeholder="Target INR"
                className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-[var(--aja-text)]"
              />
              <button
                type="submit"
                className="col-span-2 rounded-md bg-[var(--aja-accent)] py-1.5 font-semibold text-[var(--aja-accent-fg)]"
              >
                Save Period Target
              </button>
            </form>
          )}

          <div className="mt-3 divide-y divide-[var(--aja-border)] text-xs">
            {scopedTargets.length === 0 ? (
              <p className="py-6 text-center text-[var(--aja-text-muted)]">
                No targets assigned in your scope yet.
              </p>
            ) : (
              scopedTargets.map((t) => {
                const pct = Math.min(100, Math.round((t.achievedValue / Math.max(1, t.targetValue)) * 100));
                return (
                  <div key={t.id} className="space-y-1.5 py-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-[var(--aja-text)]">
                        {t.memberId} · {t.label} ({t.period})
                      </span>
                      <span className="font-mono text-[var(--aja-accent)] tabular-nums">{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded bg-[var(--aja-bg)]">
                      <div
                        className="h-full bg-[var(--aja-accent)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="font-mono text-[11px] text-[var(--aja-text-subtle)] tabular-nums">
                      Plots: {t.achievedPlots}/{t.targetPlots} · Value: {formatINR(t.achievedValue)}{' '}
                      / {formatINR(t.targetValue)}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Governed Recognition & Incentives */}
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5">
          <div className="flex items-center justify-between border-b border-[var(--aja-border)] pb-3">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[var(--aja-accent)]" />
              <h3 className="text-sm font-semibold text-[var(--aja-text)]">
                Verified Recognition & Incentives ({scopedRewards.length})
              </h3>
            </div>
            <span className="font-mono text-[10px] text-[var(--aja-text-subtle)]">
              KYC-Gated · Anti-Self-Approval
            </span>
          </div>

          <div className="mt-3 divide-y divide-[var(--aja-border)] text-xs">
            {scopedRewards.length === 0 ? (
              <p className="py-6 text-center text-[var(--aja-text-muted)]">
                No recognition awards recorded for your scope.
              </p>
            ) : (
              scopedRewards.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="font-medium text-[var(--aja-text)]">{r.title}</p>
                    <p className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
                      {r.memberName} ({r.memberId} · {r.rank}) · {r.periodLabel} ·{' '}
                      {formatINR(r.bonusAmount)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[var(--aja-accent)]">
                      {r.status}
                    </span>
                    {capabilities.canApproveRewards && r.status !== 'AWARDED' && (
                      <button
                        type="button"
                        onClick={() => handleRewardProgress(r.rewardId)}
                        className="rounded border border-[var(--aja-accent)]/60 px-2.5 py-1 text-[11px] font-medium text-[var(--aja-accent)] hover:bg-[var(--aja-accent)] hover:text-[var(--aja-accent-fg)]"
                      >
                        {r.status === 'ELIGIBLE' ? 'Approve' : 'Mark Awarded'}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
