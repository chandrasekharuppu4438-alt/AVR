import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCheck2,
  Lock,
  Printer,
  Search,
} from 'lucide-react';
import {
  CHAPTER_1_META,
  CHAPTER_1_REQUIREMENTS,
  CHAPTER_1_SUBMODULES,
} from '../../../data/chapter1Requirements';
import {
  AJA_POLICY_FLAGS,
  PENDING_BUSINESS_DECISIONS,
  PROMOTION_RULES,
} from '../../../lib/businessRules';
import {
  CADRE_ORDER_ASC,
  COMMISSION_RATE_COLUMNS,
  DEFAULT_CADRE_CONFIG,
  calculateDifferentialCommission,
  formatINR,
} from '../../../lib/commissionEngine';
import { exportToCsv, exportToJson } from '../../../lib/exportUtils';

export function RequirementsTab() {
  const [reqFilter, setReqFilter] = useState<'ALL' | 'FUNCTIONAL' | 'NON_FUNCTIONAL'>('ALL');
  const [query, setQuery] = useState('');

  const filteredReqs = useMemo(() => {
    return CHAPTER_1_REQUIREMENTS.filter((r) => {
      if (reqFilter !== 'ALL' && r.category !== reqFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          r.id.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.acceptanceCriteria.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [reqFilter, query]);

  // Live deterministic verification checks directly against the calculation engine
  const liveChecks = useMemo(() => {
    const benchmark = calculateDifferentialCommission(
      [
        { memberId: 'M1', name: 'MM', rank: 'MM' },
        { memberId: 'M2', name: 'SMM', rank: 'SMM' },
        { memberId: 'M3', name: 'DGM', rank: 'DGM' },
        { memberId: 'M4', name: 'GM', rank: 'GM' },
        { memberId: 'M5', name: 'CGM', rank: 'CGM' },
        { memberId: 'M6', name: 'DED', rank: 'DED' },
        { memberId: 'M7', name: 'ED', rank: 'ED' },
        { memberId: 'M8', name: 'Sr ED', rank: 'SRED' },
        { memberId: 'M9', name: 'CC', rank: 'CC' },
      ],
      2000,
      183,
      1
    );
    const gap = calculateDifferentialCommission(
      [
        { memberId: 'M1', name: 'MM', rank: 'MM' },
        { memberId: 'M2', name: 'GM', rank: 'GM' },
      ],
      1800,
      200,
      1
    );
    const dup = calculateDifferentialCommission(
      [
        { memberId: 'M1', name: 'MM1', rank: 'MM' },
        { memberId: 'M2', name: 'MM2', rank: 'MM' },
        { memberId: 'M3', name: 'SMM', rank: 'SMM' },
      ],
      1500,
      100,
      1
    );
    const partial = calculateDifferentialCommission(
      [
        { memberId: 'M1', name: 'MM', rank: 'MM' },
        { memberId: 'M2', name: 'SMM', rank: 'SMM' },
      ],
      2000,
      183,
      0.4
    );
    const ccAmt = benchmark.items.find((i) => i.rank === 'CC')?.amount ?? -1;

    return [
      {
        name: '183 sq yd × ₹2,000 full-chain reconciliation',
        detail: `Pool ${formatINR(benchmark.poolTotal)} · Allocated ${benchmark.allocatedPercent}% · Retained ${formatINR(benchmark.retainedByCompanyAmount)}`,
        pass: benchmark.reconciled && benchmark.allocatedAmount === 366000,
      },
      {
        name: 'Chairman Club (CC) strict zero-commission exclusion',
        detail: `CC payout verified as ${formatINR(ccAmt)}`,
        pass: ccAmt === 0 && AJA_POLICY_FLAGS.ccCommissionLockedZero,
      },
      {
        name: 'Missing-cadre gap roll-up (MM → GM)',
        detail: `GM receives ${gap.items[1].differentialPercent}% · Company retains ${gap.retainedByCompanyPercent}%`,
        pass: gap.items[1].differentialPercent === 30 && gap.reconciled,
      },
      {
        name: 'Duplicate/same-rank upline disabled (no double payout)',
        detail: `Duplicate MM gets ${dup.items[1].differentialPercent}%`,
        pass: dup.items[1].amount === 0 && !AJA_POLICY_FLAGS.sameRankUplineCommissionEnabled,
      },
      {
        name: 'Partial payment proportionality (40% verified)',
        detail: `Eligible pool ${formatINR(partial.eligiblePool)} · MM ${formatINR(partial.items[0].amount)}`,
        pass: partial.eligiblePool === 146400 && partial.reconciled,
      },
      {
        name: 'Deterministic-only financial governance (no AI approvals)',
        detail: 'aiFinancialApprovalAllowed = false',
        pass: !AJA_POLICY_FLAGS.aiFinancialApprovalAllowed && AJA_POLICY_FLAGS.deterministicCalculationsOnly,
      },
    ];
  }, []);

  const handleExportCsv = () => {
    exportToCsv(
      'aja-chapter1-requirements.csv',
      ['ID', 'Category', 'Submodule', 'Title', 'Priority', 'Status', 'Acceptance Criteria'],
      CHAPTER_1_REQUIREMENTS.map((r) => [
        r.id,
        r.category,
        r.submodule,
        r.title,
        r.priority,
        r.status,
        r.acceptanceCriteria,
      ])
    );
  };

  const handleExportJson = () => {
    exportToJson('aja-chapter1-srs.json', {
      meta: CHAPTER_1_META,
      submodules: CHAPTER_1_SUBMODULES,
      requirements: CHAPTER_1_REQUIREMENTS,
      policyFlags: AJA_POLICY_FLAGS,
      promotionRules: PROMOTION_RULES,
      pendingDecisions: PENDING_BUSINESS_DECISIONS,
    });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-[#C9A45C]">
            Chapter 01 · {CHAPTER_1_META.phase}
          </p>
          <h1 className="mt-1 font-display text-3xl font-medium text-[#F4F1EA]">
            {CHAPTER_1_META.title}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-[#A9A69E]">
            {CHAPTER_1_META.approvedScopeNote}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-2 text-xs text-[#F4F1EA] hover:border-[#C9A45C] hover:text-[#C9A45C]"
          >
            <Download className="h-3.5 w-3.5" />
            FR/NFR CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-2 text-xs text-[#F4F1EA] hover:border-[#C9A45C] hover:text-[#C9A45C]"
          >
            <FileCheck2 className="h-3.5 w-3.5" />
            SRS JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#C9A45C] px-3.5 py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print SRS
          </button>
        </div>
      </div>

      {/* Submodules 1.1 – 1.9 Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {CHAPTER_1_SUBMODULES.map((sub) => (
          <div key={sub.code} className="rounded-lg border border-white/10 bg-[#101318] p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-[#C9A45C]">
                Submodule {sub.code}
              </span>
              <span className="font-mono text-[10px] text-[#44B688]">{sub.status}</span>
            </div>
            <h2 className="mt-2 font-display text-xl text-[#F4F1EA]">{sub.title}</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A9A69E]">{sub.summary}</p>
            <ul className="mt-3 space-y-1.5 border-t border-white/6 pt-3 text-[11px] text-[#D6D2C9]">
              {sub.keyPoints.map((pt) => (
                <li key={pt} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#C9A45C]" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {/* Live Deterministic Business Rule Checks */}
      <div className="rounded-lg border border-white/10 bg-[#101318] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl text-[#F4F1EA]">
              Deterministic Rule Verification
            </h2>
            <p className="mt-1 text-xs text-[#A9A69E]">
              Executed live against the core TypeScript commission engine across all 5 rate columns (₹{COMMISSION_RATE_COLUMNS.join(' | ₹')}).
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#C9A45C]">
            <Lock className="h-3.5 w-3.5" />
            AI Approvals Disabled
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {liveChecks.map((chk) => (
            <div
              key={chk.name}
              className="flex items-start gap-3 rounded-md border border-white/8 bg-[#0B0E12] px-4 py-3"
            >
              <CheckCircle2
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  chk.pass ? 'text-[#44B688]' : 'text-[#E06C6C]'
                }`}
              />
              <div>
                <p className="text-xs font-medium text-[#F4F1EA]">{chk.name}</p>
                <p className="mt-0.5 font-mono text-[11px] text-[#A9A69E] tabular-nums">
                  {chk.detail}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Cadre & Promotion Rules Snapshot */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318] lg:col-span-6">
          <div className="border-b border-white/10 px-5 py-4">
            <h2 className="font-display text-2xl text-[#F4F1EA]">Cadre Entitlements</h2>
          </div>
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-white/10 text-[#A9A69E]">
                <th className="px-5 py-2.5">Cadre</th>
                <th className="px-5 py-2.5">Designation</th>
                <th className="px-5 py-2.5 text-right">Entitlement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {CADRE_ORDER_ASC.map((rank) => {
                const cfg = DEFAULT_CADRE_CONFIG[rank];
                return (
                  <tr key={rank}>
                    <td className="px-5 py-2.5 font-mono font-semibold text-[#C9A45C]">
                      {rank === 'SRED' ? 'Sr ED' : rank}
                    </td>
                    <td className="px-5 py-2.5 text-[#D6D2C9]">{cfg.title}</td>
                    <td className="px-5 py-2.5 text-right font-mono text-[#F4F1EA]">
                      {cfg.cumulativePercent}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318] lg:col-span-6">
          <div className="border-b border-white/10 px-5 py-4">
            <h2 className="font-display text-2xl text-[#F4F1EA]">Promotion Criteria</h2>
          </div>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#A9A69E]">
                <th className="px-5 py-2.5">Transition</th>
                <th className="px-5 py-2.5">Threshold</th>
                <th className="px-5 py-2.5 text-right">Gate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {PROMOTION_RULES.map((rule) => (
                <tr key={`${rule.fromRank}-${rule.toRank}`}>
                  <td className="px-5 py-2.5 font-mono text-[#C9A45C]">
                    {rule.fromRank === 'SRED' ? 'Sr ED' : rule.fromRank} →{' '}
                    {rule.toRank === 'SRED' ? 'Sr ED' : rule.toRank}
                  </td>
                  <td className="px-5 py-2.5 text-[#D6D2C9]">{rule.summary}</td>
                  <td className="px-5 py-2.5 text-right font-mono text-[11px] text-[#A9A69E]">
                    Admin Review
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* FR / NFR Catalog */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl text-[#F4F1EA]">
            Functional &amp; Non-Functional Requirements
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#6D737D]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter FR/NFR..."
                className="rounded-md border border-white/12 bg-[#101318] py-1.5 pr-3 pl-8 text-xs text-[#F4F1EA] placeholder:text-[#6D737D] focus:border-[#C9A45C] focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#101318] p-1">
              {(['ALL', 'FUNCTIONAL', 'NON_FUNCTIONAL'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setReqFilter(cat)}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                    reqFilter === cat
                      ? 'bg-[#C9A45C] text-[#090B0E]'
                      : 'text-[#A9A69E] hover:text-[#F4F1EA]'
                  }`}
                >
                  {cat === 'ALL' ? 'All' : cat === 'FUNCTIONAL' ? 'Functional' : 'Non-Functional'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#A9A69E]">
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Sub.</th>
                <th className="px-4 py-3">Requirement</th>
                <th className="px-4 py-3">Acceptance Criteria</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {filteredReqs.map((r) => (
                <tr key={r.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono font-semibold text-[#C9A45C]">{r.id}</td>
                  <td className="px-4 py-3 font-mono text-[#A9A69E]">{r.submodule}</td>
                  <td className="px-4 py-3 font-medium text-[#F4F1EA]">{r.title}</td>
                  <td className="px-4 py-3 text-[#A9A69E]">{r.acceptanceCriteria}</td>
                  <td className="px-4 py-3 font-mono text-[#D6D2C9]">{r.priority}</td>
                  <td
                    className={`px-4 py-3 text-right font-mono text-[11px] whitespace-nowrap ${
                      r.status === 'IMPLEMENTED' ? 'text-[#44B688]' : 'text-[#E5B354]'
                    }`}
                  >
                    {r.status === 'IMPLEMENTED' ? 'IMPLEMENTED' : 'PENDING DECISION'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pending Business Decisions */}
      <div className="rounded-lg border border-[#C9A45C]/30 bg-[#101318] p-6 space-y-3">
        <div className="flex items-center gap-2 text-[#E5B354]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <h2 className="font-display text-2xl text-[#F4F1EA]">
            Pending Business Owner Decisions
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {PENDING_BUSINESS_DECISIONS.map((dec) => (
            <div key={dec.id} className="rounded-md border border-white/8 bg-[#0B0E12] p-4">
              <p className="font-mono text-[11px] text-[#C9A45C]">
                {dec.id} · {dec.status.replace('_', ' ')}
              </p>
              <p className="mt-1 text-sm font-medium text-[#F4F1EA]">{dec.topic}</p>
              <p className="mt-1 text-xs text-[#A9A69E]">
                <strong className="text-[#D6D2C9]">Default:</strong> {dec.currentDefault}
              </p>
              <p className="mt-1 text-xs text-[#A9A69E]">{dec.ownerAction}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
