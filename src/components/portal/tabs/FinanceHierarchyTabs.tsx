import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Download, Lock, RotateCcw, Upload } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import {
  CADRE_ORDER_ASC,
  DEFAULT_CADRE_CONFIG,
  formatINR,
  formatINRCompact,
} from '../../../lib/commissionEngine';
import { exportToCsv, exportToJson } from '../../../lib/exportUtils';
import { CadreRank, Member } from '../../../types/aja';
import { DifferentialSimulator } from '../../commission/DifferentialSimulator';
import { CloudSyncCard } from '../CloudSyncCard';

export function CommissionsTab() {
  const { commissions, approveCommission, approveAllPendingCommissions } = useAjaStore();
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'APPROVED'>('ALL');
  const [showSim, setShowSim] = useState(false);

  const visible = commissions.filter((c) => filter === 'ALL' || c.status === filter);
  const pendingCount = commissions.filter((c) => c.status === 'PENDING').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">
            Differential Commission Ledger
          </h1>
          <p className="mt-1 text-sm text-[#A9A69E]">
            Immutable entries generated upon verified customer payments. Chairman Club is always excluded (₹0).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              exportToCsv(
                'aja-commission-ledger.csv',
                ['Commission ID', 'Recipient', 'Cadre', 'Booking ID', 'Payment ID', 'Gap %', 'Eligible Pool', 'Amount', 'Status', 'Created At'],
                commissions.map((c) => [
                  c.commissionId,
                  c.recipientName,
                  c.rank,
                  c.bookingId,
                  c.paymentId,
                  c.differentialPercent,
                  c.eligiblePoolAmount,
                  c.commissionAmount,
                  c.status,
                  c.createdAt,
                ])
              )
            }
            className="inline-flex items-center gap-2 rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[#F4F1EA] hover:border-[#C9A45C] hover:text-[#C9A45C] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowSim((v) => !v)}
            className="rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[#F4F1EA] hover:border-[#C9A45C] hover:text-[#C9A45C] whitespace-nowrap"
          >
            {showSim ? 'Hide Simulator' : 'Open Engine Simulator'}
          </button>
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={approveAllPendingCommissions}
              className="rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772] whitespace-nowrap"
            >
              Approve All Pending ({pendingCount})
            </button>
          )}
        </div>
      </div>

      {showSim && (
        <div className="rounded-lg border border-white/10 bg-[#101318] p-6">
          <DifferentialSimulator />
        </div>
      )}

      <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#101318] p-1 w-fit">
        {(['ALL', 'PENDING', 'APPROVED'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              filter === st ? 'bg-[#C9A45C] text-[#090B0E]' : 'text-[#A9A69E] hover:text-[#F4F1EA]'
            }`}
          >
            {st === 'ALL' ? 'All Entries' : st.charAt(0) + st.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs text-[#A9A69E]">
              <th className="px-4 py-3">Commission ID</th>
              <th className="px-4 py-3">Recipient</th>
              <th className="px-4 py-3">Cadre</th>
              <th className="px-4 py-3">Booking / Payment</th>
              <th className="px-4 py-3 text-right">Gap %</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {visible.map((c) => (
              <tr key={c.id} className="hover:bg-white/[0.02]">
                <td className="px-4 py-3 font-mono text-xs text-[#C9A45C]">{c.commissionId}</td>
                <td className="px-4 py-3 text-xs text-[#F4F1EA]">{c.recipientName}</td>
                <td className="px-4 py-3 font-mono text-xs text-[#D6D2C9]">
                  {c.rank === 'SRED' ? 'Sr ED' : c.rank}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[#A9A69E]">
                  {c.bookingId} · {c.paymentId}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-[#F4F1EA] tabular-nums">
                  {c.differentialPercent}%
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#F4F1EA] tabular-nums">
                  {formatINR(c.commissionAmount)}
                </td>
                <td
                  className={`px-4 py-3 font-mono text-xs font-medium ${
                    c.status === 'APPROVED' ? 'text-[#44B688]' : 'text-[#E5B354]'
                  }`}
                >
                  {c.status}
                </td>
                <td className="px-4 py-3 text-right">
                  {c.status === 'PENDING' ? (
                    <button
                      type="button"
                      onClick={() => approveCommission(c.commissionId)}
                      className="rounded border border-[#1E7E5A]/70 px-2.5 py-1 text-xs font-medium text-[#44B688] transition-colors hover:bg-[#1E7E5A] hover:text-white whitespace-nowrap"
                    >
                      Approve &amp; Credit
                    </button>
                  ) : (
                    <span className="text-xs text-[#6D737D]">{c.approvedAt ?? '—'}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function WalletsTab() {
  const { members, payouts, transactions, activeMemberId, requestPayout, settlePayout } = useAjaStore();
  const [withdrawAmount, setWithdrawAmount] = useState(15000);
  const [utrInputs, setUtrInputs] = useState<Record<string, string>>({});

  const activeMember = members.find((m) => m.memberId === activeMemberId) ?? members[8];

  const handleRequest = (e: React.FormEvent) => {
    e.preventDefault();
    requestPayout(activeMember.memberId, withdrawAmount);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">Wallets &amp; Payout Settlements</h1>
        <p className="mt-1 text-sm text-[#A9A69E]">
          Approved commissions credit member wallets automatically. Withdrawals apply 5% illustrative TDS and reserve funds prior to bank settlement.
        </p>
      </div>

      {/* Member Wallet Summary + Withdrawal Request */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7">
          <div className="rounded-lg border border-white/10 bg-[#101318] p-5">
            <p className="text-xs text-[#A9A69E]">Available ({activeMember.rank})</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#44B688] tabular-nums">
              {formatINR(activeMember.walletAvailable)}
            </p>
            <p className="mt-1 text-xs text-[#6D737D]">{activeMember.name}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#101318] p-5">
            <p className="text-xs text-[#A9A69E]">Pending Approval</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#E5B354] tabular-nums">
              {formatINR(activeMember.walletPending)}
            </p>
            <p className="mt-1 text-xs text-[#6D737D]">Locked until verified</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#101318] p-5">
            <p className="text-xs text-[#A9A69E]">Reserved Payouts</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#F4F1EA] tabular-nums">
              {formatINR(activeMember.walletReserved)}
            </p>
            <p className="mt-1 text-xs text-[#6D737D]">{activeMember.bankMasked}</p>
          </div>
        </div>

        <form
          onSubmit={handleRequest}
          className="rounded-lg border border-white/10 bg-[#101318] p-5 lg:col-span-5"
        >
          <p className="text-sm font-medium text-[#F4F1EA]">Request Withdrawal</p>
          <p className="mt-0.5 text-xs text-[#A9A69E]">
            {activeMember.rank === 'CC'
              ? 'Chairman Club members are excluded from commission withdrawals.'
              : `Transferring to verified ${activeMember.bankMasked}`}
          </p>
          <div className="mt-4 flex gap-3">
            <input
              type="number"
              min={1000}
              step={1000}
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(Number(e.target.value))}
              className="flex-1 rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-sm text-[#F4F1EA] tabular-nums focus:border-[#C9A45C] focus:outline-none"
            />
            <button
              type="submit"
              disabled={activeMember.rank === 'CC' || activeMember.walletAvailable <= 0}
              className="rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              Request
            </button>
          </div>
        </form>
      </div>

      {/* Payout Queue */}
      <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
        <div className="border-b border-white/10 px-5 py-4">
          <h2 className="font-display text-xl text-[#F4F1EA]">Payout Settlement Queue</h2>
        </div>
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/8 text-xs text-[#A9A69E]">
              <th className="px-4 py-3">Payout ID</th>
              <th className="px-4 py-3">Member</th>
              <th className="px-4 py-3 text-right">Gross</th>
              <th className="px-4 py-3 text-right">TDS (5%)</th>
              <th className="px-4 py-3 text-right">Net Payable</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">UTR Settlement</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {payouts.map((po) => (
              <tr key={po.id} className="hover:bg-white/[0.02]">
                <td className="px-4 py-3 font-mono text-xs text-[#C9A45C]">{po.payoutId}</td>
                <td className="px-4 py-3 text-xs text-[#F4F1EA]">
                  {po.memberName} ({po.rank})
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-[#A9A69E] tabular-nums">
                  {formatINR(po.amount)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-[#A9A69E] tabular-nums">
                  {formatINR(po.tdsAmount)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#F4F1EA] tabular-nums">
                  {formatINR(po.netPayable)}
                </td>
                <td
                  className={`px-4 py-3 font-mono text-xs font-medium ${
                    po.status === 'PAID' ? 'text-[#44B688]' : 'text-[#E5B354]'
                  }`}
                >
                  {po.status}
                </td>
                <td className="px-4 py-3 text-right">
                  {po.status === 'PAID' ? (
                    <span className="font-mono text-xs text-[#A9A69E]">{po.utrReference}</span>
                  ) : (
                    <div className="inline-flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Bank UTR"
                        value={utrInputs[po.payoutId] ?? ''}
                        onChange={(e) =>
                          setUtrInputs((prev) => ({ ...prev, [po.payoutId]: e.target.value }))
                        }
                        className="w-28 rounded border border-white/12 bg-[#090B0E] px-2 py-1 font-mono text-xs text-[#F4F1EA]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          settlePayout(
                            po.payoutId,
                            utrInputs[po.payoutId] || `UTR${Date.now().toString().slice(-8)}`
                          )
                        }
                        className="rounded bg-[#1E7E5A] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#25966c] whitespace-nowrap"
                      >
                        Mark Paid
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Immutable Transaction Ledger */}
      <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
        <div className="border-b border-white/10 px-5 py-4">
          <h2 className="font-display text-xl text-[#F4F1EA]">Immutable Wallet Ledger</h2>
        </div>
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/8 text-xs text-[#A9A69E]">
              <th className="px-4 py-3">Txn ID</th>
              <th className="px-4 py-3">Member ID</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3 text-right">Balance After</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {transactions.slice(0, 12).map((tx) => (
              <tr key={tx.id}>
                <td className="px-4 py-3 font-mono text-xs text-[#C9A45C]">{tx.transactionId}</td>
                <td className="px-4 py-3 font-mono text-xs text-[#A9A69E]">{tx.memberId}</td>
                <td className="px-4 py-3 font-mono text-xs text-[#F4F1EA]">{tx.type}</td>
                <td className="px-4 py-3 text-xs text-[#A9A69E]">{tx.description}</td>
                <td
                  className={`px-4 py-3 text-right font-mono text-xs font-medium tabular-nums ${
                    tx.amount >= 0 ? 'text-[#44B688]' : 'text-[#E5B354]'
                  }`}
                >
                  {tx.amount >= 0 ? '+' : ''}
                  {formatINR(tx.amount)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-[#F4F1EA] tabular-nums">
                  {formatINR(tx.balanceAfter)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function HierarchyTab() {
  const { members, cadrePercentages } = useAjaStore();
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(members.map((m) => m.memberId))
  );

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderNode = (member: Member, depth: number) => {
    const children = members.filter((m) => m.parentMemberId === member.memberId);
    const isOpen = expanded.has(member.memberId);
    const isCC = member.rank === 'CC';
    return (
      <div key={member.memberId} className="select-none">
        <div
          style={{ marginLeft: `${Math.min(depth * 24, 144)}px` }}
          className="mb-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#101318] px-4 py-3 transition-colors hover:border-[#C9A45C]/40"
        >
          <div className="flex items-center gap-3">
            {children.length > 0 ? (
              <button
                type="button"
                onClick={() => toggle(member.memberId)}
                className="rounded p-0.5 text-[#A9A69E] hover:text-[#F4F1EA]"
                aria-label="Toggle downline"
              >
                {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
            ) : (
              <span className="inline-block w-5" />
            )}
            <div>
              <div className="flex items-center gap-2 text-xs text-[#A9A69E]">
                <span className="font-mono font-semibold text-[#C9A45C]">
                  {member.rank === 'SRED' ? 'Sr ED' : member.rank}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{member.memberId}</span>
                <span aria-hidden="true">·</span>
                <span>{isCC ? '0% (Excluded)' : `${cadrePercentages[member.rank]}% Cumul.`}</span>
              </div>
              <p className="mt-0.5 text-sm font-medium text-[#F4F1EA]">{member.name}</p>
            </div>
          </div>

          <div className="flex items-center gap-6 text-right text-xs tabular-nums">
            <div>
              <span className="text-[#6D737D]">Team Sales</span>
              <p className="font-mono text-[#F4F1EA]">{formatINRCompact(member.teamSalesValue)}</p>
            </div>
            <div>
              <span className="text-[#6D737D]">Plots</span>
              <p className="font-mono text-[#F4F1EA]">{member.directPlotsSold}</p>
            </div>
            <div>
              <span className="text-[#6D737D]">KYC</span>
              <p className={member.kycStatus === 'VERIFIED' ? 'text-[#44B688]' : 'text-[#E5B354]'}>
                {member.kycStatus}
              </p>
            </div>
          </div>
        </div>

        {isOpen && children.map((child) => renderNode(child, depth + 1))}
      </div>
    );
  };

  const roots = members.filter((m) => !m.parentMemberId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">
          Organizational Hierarchy Tree
        </h1>
        <p className="mt-1 text-sm text-[#A9A69E]">
          Notice how Sravani Reddy (AJA000010, MM) reports directly under GM Subba Rao — skipping DGM and SMM so missing cadre gaps automatically roll up to GM on her sales.
        </p>
      </div>

      <div>{roots.map((root) => renderNode(root, 0))}</div>
    </div>
  );
}

export function PromotionsTab() {
  const { members, promoteMember } = useAjaStore();

  const candidates = useMemo(() => {
    return members
      .filter((m) => m.rank !== 'CC')
      .map((m) => {
        const idx = CADRE_ORDER_ASC.indexOf(m.rank);
        const nextRank = CADRE_ORDER_ASC[idx + 1] as CadreRank;
        const downline = members.filter((d) => d.parentMemberId === m.memberId);
        let eligible = false;
        let progressText = '';

        if (m.rank === 'MM') {
          eligible = m.directPlotsSold >= 3;
          progressText = `${m.directPlotsSold} / 3 verified plots`;
        } else if (m.rank === 'SMM') {
          const count = downline.filter((d) => d.rank === 'MM').length;
          eligible = count >= 3;
          progressText = `${count} / 3 direct MMs`;
        } else if (m.rank === 'DGM') {
          const count = downline.filter((d) => d.rank === 'SMM').length;
          eligible = count >= 3;
          progressText = `${count} / 3 direct SMMs`;
        } else if (m.rank === 'GM') {
          const count = downline.filter((d) => d.rank === 'GM').length;
          eligible = count >= 2;
          progressText = `${count} / 2 GMs in downline`;
        } else if (m.rank === 'CGM') {
          const count = downline.filter((d) => d.rank === 'CGM').length;
          eligible = count >= 2;
          progressText = `${count} / 2 CGMs`;
        } else if (m.rank === 'DED') {
          const count = downline.filter((d) => d.rank === 'DED').length;
          eligible = count >= 2;
          progressText = `${count} / 2 DEDs`;
        } else if (m.rank === 'ED') {
          const count = downline.filter((d) => d.rank === 'ED').length;
          eligible = count >= 1;
          progressText = `${count} / 1 ED`;
        } else if (m.rank === 'SRED') {
          const count = downline.filter((d) => d.rank === 'SRED').length;
          eligible = count >= 1;
          progressText = `${count} / 1 Sr ED`;
        }

        return { member: m, nextRank, eligible, progressText };
      });
  }, [members]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">
          Promotion &amp; Rank Upgrade Engine
        </h1>
        <p className="mt-1 text-sm text-[#A9A69E]">
          Evaluates confirmed progression requirements before Chairman approval. Upgrades to Chairman Club explicitly remove commission eligibility.
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs text-[#A9A69E]">
              <th className="px-4 py-3">Member</th>
              <th className="px-4 py-3">Current</th>
              <th className="px-4 py-3">Next Cadre</th>
              <th className="px-4 py-3">Requirement Progress</th>
              <th className="px-4 py-3">Eligibility</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {candidates.map(({ member, nextRank, eligible, progressText }) => (
              <tr key={member.id} className="hover:bg-white/[0.02]">
                <td className="px-4 py-3">
                  <p className="text-xs font-medium text-[#F4F1EA]">{member.name}</p>
                  <p className="font-mono text-[11px] text-[#A9A69E]">{member.memberId}</p>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[#D6D2C9]">
                  {member.rank === 'SRED' ? 'Sr ED' : member.rank}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[#C9A45C]">
                  {nextRank === 'SRED' ? 'Sr ED' : nextRank}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[#A9A69E] tabular-nums">
                  {progressText}
                </td>
                <td
                  className={`px-4 py-3 text-xs font-medium ${
                    eligible ? 'text-[#44B688]' : 'text-[#8D929A]'
                  }`}
                >
                  {eligible ? 'Qualified' : 'In Progress'}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    disabled={!eligible}
                    onClick={() => promoteMember(member.memberId, nextRank)}
                    className="rounded border border-[#C9A45C]/60 px-3 py-1 text-xs font-medium text-[#C9A45C] transition-colors hover:bg-[#C9A45C] hover:text-[#090B0E] disabled:cursor-not-allowed disabled:opacity-30 whitespace-nowrap"
                  >
                    Approve Upgrade
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SettingsAuditTab({ mode }: { mode: 'settings' | 'audit' | 'blueprint' }) {
  const store = useAjaStore();
  const {
    cadrePercentages,
    updateCadrePercentage,
    auditLogs,
    blueprintChapters,
    toggleChapterStatus,
    importBackupJson,
    resetDemoData,
  } = store;
  const [expandedCh, setExpandedCh] = useState<number | null>(18);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDownloadBackup = () => {
    exportToJson(`aja-backup-${new Date().toISOString().slice(0, 10)}.json`, {
      ventures: store.ventures,
      plots: store.plots,
      members: store.members,
      leads: store.leads,
      bookings: store.bookings,
      payments: store.payments,
      commissions: store.commissions,
      transactions: store.transactions,
      payouts: store.payouts,
      auditLogs: store.auditLogs,
      cadrePercentages: store.cadrePercentages,
      blueprintChapters: store.blueprintChapters,
      salesTargets: store.salesTargets,
      rewards: store.rewards,
      notifications: store.notifications,
      channelPrefs: store.channelPrefs,
    });
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importBackupJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  if (mode === 'audit') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">System Audit Logs</h1>
            <p className="mt-1 text-sm text-[#A9A69E]">
              Immutable trail of bookings, payment verifications, commission approvals, rule updates, and promotions.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportToCsv(
                'aja-audit-logs.csv',
                ['Timestamp', 'Actor', 'Role', 'Action', 'Entity Ref', 'Details'],
                auditLogs.map((l) => [l.timestamp, l.actorName, l.actorRole, l.action, l.entityRef, l.details])
              )
            }
            className="inline-flex items-center gap-2 rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[#F4F1EA] hover:border-[#C9A45C] hover:text-[#C9A45C] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>

        <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-[#A9A69E]">
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono text-xs text-[#A9A69E] whitespace-nowrap">
                    {log.timestamp}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#F4F1EA]">
                    {log.actorName} ({log.actorRole})
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#C9A45C]">{log.action}</td>
                  <td className="px-4 py-3 font-mono text-xs text-[#D6D2C9]">{log.entityRef}</td>
                  <td className="px-4 py-3 text-xs text-[#A9A69E]">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (mode === 'blueprint') {
    const completed = blueprintChapters.filter((c) => c.status === 'COMPLETE').length;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">
              30-Chapter Architecture Blueprint
            </h1>
            <p className="mt-1 text-sm text-[#A9A69E]">
              All 30 chapters × 9 submodules (270 deliverables) mapped cleanly across 6 phases. Click any status to cycle progress.
            </p>
          </div>
          <p className="font-mono text-sm text-[#C9A45C] tabular-nums">
            {completed} / {blueprintChapters.length} Chapters Complete
          </p>
        </div>

        <div className="space-y-2.5">
          {blueprintChapters.map((ch) => {
            const isOpen = expandedCh === ch.chapter;
            return (
              <div
                key={ch.chapter}
                className="rounded-lg border border-white/10 bg-[#101318] overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setExpandedCh(isOpen ? null : ch.chapter)}
                    className="flex flex-1 items-center gap-3 text-left"
                  >
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#C9A45C]" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#A9A69E]" />
                    )}
                    <div>
                      <p className="text-[11px] text-[#A9A69E]">
                        Chapter {String(ch.chapter).padStart(2, '0')} · {ch.phase}
                      </p>
                      <p className="text-sm font-medium text-[#F4F1EA]">{ch.title}</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleChapterStatus(ch.chapter)}
                    className={`rounded border px-2.5 py-1 font-mono text-[11px] font-medium whitespace-nowrap ${
                      ch.status === 'COMPLETE'
                        ? 'border-[#1E7E5A]/60 text-[#44B688]'
                        : ch.status === 'IN_PROGRESS'
                        ? 'border-[#C9A45C]/60 text-[#C9A45C]'
                        : 'border-white/15 text-[#A9A69E]'
                    }`}
                  >
                    {ch.status.replace('_', ' ')}
                  </button>
                </div>

                {isOpen && (
                  <div className="border-t border-white/8 bg-[#0B0E12] px-5 py-4">
                    <p className="text-xs text-[#A9A69E]">{ch.objective}</p>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {ch.submodules.map((sub) => (
                        <p key={sub} className="font-mono text-[11px] text-[#D6D2C9]">
                          {sub}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">
            Cadre &amp; Governance Settings
          </h1>
          <p className="mt-1 text-sm text-[#A9A69E]">
            Configure cumulative cadre entitlements. Historical bookings preserve their original transaction snapshots.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-2 rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[#F4F1EA] hover:border-[#C9A45C] hover:text-[#C9A45C]"
          >
            <Download className="h-3.5 w-3.5" />
            Backup JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[#F4F1EA] hover:border-[#C9A45C] hover:text-[#C9A45C]"
          >
            <Upload className="h-3.5 w-3.5" />
            Restore JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleRestoreFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={resetDemoData}
            className="inline-flex items-center gap-2 rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[#A9A69E] hover:border-[#C9A45C] hover:text-[#F4F1EA]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Data
          </button>
        </div>
      </div>

      <CloudSyncCard />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CADRE_ORDER_ASC.map((rank) => {
          const cfg = DEFAULT_CADRE_CONFIG[rank];
          const isCC = rank === 'CC';
          return (
            <div key={rank} className="rounded-lg border border-white/10 bg-[#101318] p-5">
              <div className="flex items-center justify-between">
                <p className="font-mono text-sm font-semibold text-[#C9A45C]">
                  {rank === 'SRED' ? 'Sr ED' : rank}
                </p>
                {isCC && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#E06C6C]">
                    <Lock className="h-3 w-3" /> Locked 0%
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[#A9A69E]">{cfg.title}</p>
              <div className="mt-4 flex items-center gap-3">
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={isCC}
                  value={isCC ? 0 : cadrePercentages[rank]}
                  onChange={(e) => updateCadrePercentage(rank, Number(e.target.value))}
                  className="w-24 rounded-md border border-white/12 bg-[#090B0E] px-3 py-1.5 font-mono text-sm text-[#F4F1EA] tabular-nums disabled:opacity-50"
                />
                <span className="text-xs text-[#A9A69E]">% Cumulative Entitlement</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
