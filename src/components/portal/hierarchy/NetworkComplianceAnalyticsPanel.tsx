import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Printer,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useHierarchyStore } from '../../../context/HierarchyContext';
import { formatINR } from '../../../lib/commissionEngine';
import { buildMemberDirectoryCsv } from '../../../lib/hierarchy/networkPerformanceService';
import {
  CHAPTER_9_SUBMODULES,
  FIRESTORE_HIERARCHY_COLLECTIONS,
} from '../../../lib/hierarchy/hierarchyFirestoreConfig';

export function NetworkComplianceAnalyticsPanel() {
  const {
    capabilities,
    visibleMembers,
    analyticsSnapshot,
    complianceChecks,
    audits,
    executeComplianceAudit,
  } = useHierarchyStore();

  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const latestAudit = complianceChecks[0] ?? null;

  const handleRunAudit = () => {
    const res = executeComplianceAudit();
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Compliance audit blocked.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      text: `Compliance Audit ${res.data?.auditId}: ${res.data?.passCount}/${res.data?.totalChecks} safeguards passed.`,
    });
  };

  const handleExportCsv = () => {
    const csv = buildMemberDirectoryCsv(visibleMembers);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aja-network-analytics-directory-${new Date().toISOString().slice(0, 10)}.csv`;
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

      {/* Executive KPI Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
            KYC Verified Ratio
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-emerald-500 tabular-nums">
            {analyticsSnapshot.kycVerificationRatePercent}%
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
            {analyticsSnapshot.kycVerifiedCount} of {analyticsSnapshot.visibleMemberCount} members
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
            Active Accounts
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-text)] tabular-nums">
            {analyticsSnapshot.activeRatioPercent}%
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
            Avg span of control: {analyticsSnapshot.averageSpanOfControl}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
            Verified Network Sales
          </p>
          <p className="mt-1 font-mono text-xl font-semibold text-[var(--aja-accent)] tabular-nums">
            {formatINR(analyticsSnapshot.totalVerifiedSales)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
            Scope: {analyticsSnapshot.scopeLabel}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
            Pending Governance
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-text)] tabular-nums">
            {analyticsSnapshot.pendingTransfersCount + analyticsSnapshot.pendingPromotionsCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
            {analyticsSnapshot.pendingTransfersCount} transfers ·{' '}
            {analyticsSnapshot.pendingPromotionsCount} promotions
          </p>
        </div>
      </div>

      {/* Compliance Safeguards Audit Runner */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] pb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--aja-accent)]" />
            <div>
              <h3 className="text-sm font-semibold text-[var(--aja-text)]">
                Direct-Selling & Hierarchy Integrity Compliance Audit
              </h3>
              <p className="text-xs text-[var(--aja-text-muted)]">
                Deterministic runtime verification — zero recruitment-only payouts, CC 0% lock,
                acyclic sponsor graph, and KYC reward gating.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {capabilities.canRunComplianceAudit && (
              <button
                type="button"
                onClick={handleRunAudit}
                className="rounded-md bg-[var(--aja-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--aja-accent-fg)]"
              >
                Run Compliance Audit
              </button>
            )}
            {capabilities.canExportDirectoryCsv && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs text-[var(--aja-text-muted)] hover:border-[var(--aja-accent)] hover:text-[var(--aja-text)]"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs text-[var(--aja-text-muted)] hover:border-[var(--aja-accent)] hover:text-[var(--aja-text)]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
          </div>
        </div>

        {latestAudit ? (
          <div className="mt-4 space-y-2.5">
            <p className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
              Latest Run: {latestAudit.auditId} · Executed by {latestAudit.executedBy} ·{' '}
              {latestAudit.passCount}/{latestAudit.totalChecks} Passed
            </p>
            <div className="divide-y divide-[var(--aja-border)] rounded-md border border-[var(--aja-border)]">
              {latestAudit.checks.map((chk) => (
                <div key={chk.code} className="flex items-start justify-between gap-3 p-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    {chk.passed ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                    )}
                    <div>
                      <p className="font-medium text-[var(--aja-text)]">{chk.title}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
                        {chk.detail}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[10px] font-semibold ${
                      chk.passed ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    {chk.passed ? 'PASS' : chk.severity}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-xs text-[var(--aja-text-muted)]">
            No compliance audit executed in this session yet. Click &ldquo;Run Compliance
            Audit&rdquo; to inspect live network invariants.
          </p>
        )}
      </div>

      {/* Cadre Distribution Table */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--aja-border)] px-5 py-3.5">
          <h3 className="text-sm font-semibold text-[var(--aja-text)]">
            9-Tier Cadre Distribution & Entitlement Mix
          </h3>
          <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
            Firestore Workspace Collections: {Object.keys(FIRESTORE_HIERARCHY_COLLECTIONS).length}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--aja-border)] font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
              <tr>
                <th className="px-4 py-2.5">Cadre</th>
                <th className="px-4 py-2.5">Title</th>
                <th className="px-4 py-2.5 text-right">Members</th>
                <th className="px-4 py-2.5 text-right">Active</th>
                <th className="px-4 py-2.5 text-right">KYC Verified</th>
                <th className="px-4 py-2.5 text-right">Entitlement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)] font-mono tabular-nums">
              {analyticsSnapshot.cadreDistribution.map((row) => (
                <tr key={row.rank}>
                  <td className="px-4 py-2.5 font-semibold text-[var(--aja-accent)]">{row.rank}</td>
                  <td className="px-4 py-2.5 font-sans text-[var(--aja-text)]">{row.title}</td>
                  <td className="px-4 py-2.5 text-right text-[var(--aja-text)]">{row.count}</td>
                  <td className="px-4 py-2.5 text-right text-[var(--aja-text-muted)]">
                    {row.activeCount}
                  </td>
                  <td className="px-4 py-2.5 text-right text-emerald-500">
                    {row.kycVerifiedCount}
                  </td>
                  <td className="px-4 py-2.5 text-right text-[var(--aja-text)]">
                    {row.commissionEligible ? `${row.cumulativePercent}%` : '0% (Excluded)'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Immutable Governance Audit Trail & Chapter 9 Submodule Architecture */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5">
          <h3 className="border-b border-[var(--aja-border)] pb-3 text-sm font-semibold text-[var(--aja-text)]">
            Network Governance Audit Log ({audits.length})
          </h3>
          {audits.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--aja-text-muted)]">
              Governance actions (onboarding, KYC reviews, sponsor transfers, promotions) log here
              automatically and mirror to AJA enterprise audit logs.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--aja-border)] text-xs">
              {audits.slice(0, 8).map((a) => (
                <li key={a.id} className="py-2.5">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-semibold text-[var(--aja-accent)]">{a.action}</span>
                    <span className="text-[var(--aja-text-subtle)]">{a.entityRef}</span>
                  </div>
                  <p className="mt-0.5 text-[var(--aja-text-muted)]">{a.details}</p>
                  <p className="mt-0.5 text-[10px] text-[var(--aja-text-subtle)]">
                    {a.actorName} ({a.actorRole})
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5">
          <h3 className="border-b border-[var(--aja-border)] pb-3 text-sm font-semibold text-[var(--aja-text)]">
            Chapter 9 Module Architecture ({CHAPTER_9_SUBMODULES.length} Submodules)
          </h3>
          <ul className="mt-3 divide-y divide-[var(--aja-border)] text-xs">
            {CHAPTER_9_SUBMODULES.map((sub) => (
              <li key={sub.id} className="py-2">
                <p className="font-medium text-[var(--aja-text)]">
                  <span className="mr-2 font-mono text-[var(--aja-accent)]">{sub.id}</span>
                  {sub.title}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">{sub.summary}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
