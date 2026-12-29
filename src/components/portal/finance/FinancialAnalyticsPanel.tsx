import React from 'react';
import { Download, Printer } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useFinancialStore } from '../../../context/FinancialContext';
import { buildFinancialSummaryCsv } from '../../../lib/finance/financialAnalyticsService';
import { getFinanceCapabilities } from '../../../lib/finance/financePermissions';
import { formatPaiseINR } from '../../../lib/finance/moneyMath';

export function FinancialAnalyticsPanel() {
  const { activeRole } = useAjaStore();
  const { analyticsSnapshot } = useFinancialStore();
  const caps = getFinanceCapabilities(activeRole);

  const handleExportSummaryCsv = () => {
    const csv = buildFinancialSummaryCsv(analyticsSnapshot);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aja-financial-statement-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-medium text-[var(--aja-text)]">
            Financial Analytics & Executive Statements (8.9)
          </h2>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            Strictly computed from actual stored verified collections, commission ledgers, tax deductions, and payouts for role scope <span className="font-mono">{analyticsSnapshot.scopeRole}</span>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {caps.canExportFinancialCsv && (
            <button
              type="button"
              onClick={handleExportSummaryCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text)] hover:border-[var(--aja-accent)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Statement CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text)] hover:border-[var(--aja-accent)]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Statement
          </button>
        </div>
      </div>

      {/* KPI Strip (Single-Elevation, Tabular Numerals) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <span className="text-[11px] text-[var(--aja-text-subtle)]">Verified Collections</span>
          <p className="mt-1 font-mono text-lg font-semibold text-[var(--aja-text)]">
            {formatPaiseINR(analyticsSnapshot.verifiedCollectionsPaise)}
          </p>
          <span className="text-[11px] text-[var(--aja-text-muted)]">
            Agreement Book: {formatPaiseINR(analyticsSnapshot.grossAgreementValuePaise)}
          </span>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <span className="text-[11px] text-[var(--aja-text-subtle)]">Commission Earned (Net)</span>
          <p className="mt-1 font-mono text-lg font-semibold text-[var(--aja-accent)]">
            {formatPaiseINR(analyticsSnapshot.totalCommissionEarnedPaise, true)}
          </p>
          <span className="text-[11px] text-[var(--aja-text-muted)]">
            Pending: {formatPaiseINR(analyticsSnapshot.pendingCommissionPaise)} · Settled:{' '}
            {formatPaiseINR(analyticsSnapshot.settledCommissionPaise)}
          </span>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <span className="text-[11px] text-[var(--aja-text-subtle)]">Company Retained Margin</span>
          <p className="mt-1 font-mono text-lg font-semibold text-[#16A34A]">
            {formatPaiseINR(analyticsSnapshot.companyRetainedMarginPaise, true)}
          </p>
          <span className="text-[11px] text-[var(--aja-text-muted)]">
            Includes {analyticsSnapshot.roundingRemainderPaise} paise rounding remainder
          </span>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <span className="text-[11px] text-[var(--aja-text-subtle)]">Confirmed Payouts &amp; TDS</span>
          <p className="mt-1 font-mono text-lg font-semibold text-[var(--aja-text)]">
            {formatPaiseINR(analyticsSnapshot.confirmedPayoutsNetPaise, true)}
          </p>
          <span className="text-[11px] text-[var(--aja-text-muted)]">
            Completion: {analyticsSnapshot.payoutCompletionRatePercent}% · TDS:{' '}
            {formatPaiseINR(analyticsSnapshot.totalTdsWithheldPaise)}
          </span>
        </div>
      </div>

      {/* 5-Column Commission Rate Pool Exposure */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
            Five-Column Commission Pool Exposure &amp; Company Retention
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[var(--aja-border)] text-[11px] text-[var(--aja-text-subtle)]">
                <th className="px-4 py-2.5">Rate Column</th>
                <th className="px-4 py-2.5 text-right">Bookings</th>
                <th className="px-4 py-2.5 text-right">Total Sq Yd</th>
                <th className="px-4 py-2.5 text-right">Gross Pool</th>
                <th className="px-4 py-2.5 text-right">Allocated Commission</th>
                <th className="px-4 py-2.5 text-right">Company Retained</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]/60">
              {analyticsSnapshot.rateColumnExposure.map((col) => (
                <tr key={col.rateColumnInr}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-[var(--aja-accent)]">
                    ₹{col.rateColumnInr} / sq yd
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">{col.bookingCount}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{col.totalSqYd}</td>
                  <td className="px-4 py-2.5 text-right font-mono">
                    {formatPaiseINR(col.grossPoolPaise, true)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[var(--aja-text)]">
                    {formatPaiseINR(col.allocatedCommissionPaise, true)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#16A34A]">
                    {formatPaiseINR(col.companyRetainedPaise, true)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tax Classification Breakdown */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
          Tax Governance Summary (Estimate vs CA-Approved)
        </h3>
        <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-3 tabular-nums">
          <div>
            <span className="text-[11px] text-[var(--aja-text-subtle)]">Provisional Estimate TDS (DEC-03)</span>
            <p className="font-mono font-semibold text-[#D97706]">
              {formatPaiseINR(analyticsSnapshot.tdsEstimatedPaise, true)}
            </p>
          </div>
          <div>
            <span className="text-[11px] text-[var(--aja-text-subtle)]">CA-Approved Statutory TDS</span>
            <p className="font-mono font-semibold text-[#16A34A]">
              {formatPaiseINR(analyticsSnapshot.tdsCaApprovedPaise, true)}
            </p>
          </div>
          <div>
            <span className="text-[11px] text-[var(--aja-text-subtle)]">GST Metadata Tracked</span>
            <p className="font-mono font-semibold text-[var(--aja-text)]">
              {formatPaiseINR(analyticsSnapshot.totalGstTrackedPaise, true)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
