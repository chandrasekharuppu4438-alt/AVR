import React, { useState } from 'react';
import { Download, Scale, ShieldAlert, CheckCircle2, FileText } from 'lucide-react';
import { useGovernanceStore } from '../../../context/GovernanceContext';
import { AJA_POLICY_FLAGS, PENDING_BUSINESS_DECISIONS } from '../../../lib/businessRules';
import { buildLegalRegisterCsv } from '../../../lib/governance/executiveBiService';
import { StatutoryFilingStatus } from '../../../types/governance';

function downloadCsv(filename: string, csvText: string) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

const STATUS_STYLE: Record<StatutoryFilingStatus, string> = {
  VERIFIED: 'text-emerald-600 dark:text-emerald-400',
  IN_REVIEW: 'text-amber-600 dark:text-amber-400',
  PENDING_COUNSEL: 'text-rose-600 dark:text-rose-400',
  EXPIRED: 'text-rose-700 dark:text-rose-400',
  NOT_APPLICABLE: 'text-[var(--aja-text-muted)]',
};

export const LegalCompliancePanel: React.FC = () => {
  const { legalRecords, capabilities, updateComplianceFiling } = useGovernanceStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState<StatutoryFilingStatus>('IN_REVIEW');
  const [reviewNotes, setReviewNotes] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const pendingCount = legalRecords.filter((r) => r.status !== 'VERIFIED').length;
  const verifiedCount = legalRecords.filter((r) => r.status === 'VERIFIED').length;

  const handleSave = (recordId: string) => {
    const res = updateComplianceFiling({
      recordId,
      newStatus: nextStatus,
      notes: reviewNotes,
    });
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Failed to update record.' });
      return;
    }
    setFeedback({ tone: 'ok', text: `Updated ${res.data?.recordCode} to ${nextStatus}.` });
    setEditingId(null);
    setReviewNotes('');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--aja-text-muted)]">
            Tracked Legal &amp; RERA Filings
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--aja-text-primary)]">
            {legalRecords.length}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Live venture RERA records + DEC-01/02/03 gates
          </div>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--aja-text-muted)]">
            Pending Counsel / Review
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
            {pendingCount}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Zero fabricated statutory certificates
          </div>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--aja-text-muted)]">
            Executive Sign-Offs Verified
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {verifiedCount}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Requires Chairman or Senior Management authority
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
            feedback.tone === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.tone === 'ok' ? <CheckCircle2 className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] px-5 py-4">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--aja-text-primary)]">
              <Scale className="h-4 w-4 text-[var(--aja-accent)]" />
              AP RERA, Legal Filings &amp; Direct-Selling Register (11.3)
            </h3>
            <p className="mt-0.5 text-xs text-[var(--aja-text-secondary)]">
              Every record reflects actual workspace ventures or pending counsel/CA gates.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `aja-legal-compliance-${new Date().toISOString().slice(0, 10)}.csv`,
                buildLegalRegisterCsv(legalRecords)
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text-primary)] transition hover:bg-[var(--aja-surface-hover)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Register CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] text-xs font-medium uppercase tracking-wider text-[var(--aja-text-muted)]">
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Venture / Scope</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Authority &amp; Notes</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {legalRecords.map((rec) => {
                const isEditing = editingId === rec.id;
                return (
                  <tr key={rec.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[var(--aja-text-primary)]">
                      {rec.recordCode}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[var(--aja-text-primary)]">{rec.ventureName}</div>
                      <div className="text-xs text-[var(--aja-text-muted)]">{rec.category.replace(/_/g, ' ')}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[var(--aja-text-secondary)]">
                      {rec.referenceNumber}
                    </td>
                    <td className="max-w-md px-4 py-3 text-xs text-[var(--aja-text-secondary)]">
                      <div className="font-medium text-[var(--aja-text-primary)]">{rec.authority}</div>
                      <p className="mt-0.5 leading-relaxed">{rec.notes}</p>
                      <div className="mt-1 text-[11px] text-[var(--aja-text-muted)]">
                        Last reviewed by {rec.lastReviewedBy} on {rec.lastReviewedAt}
                      </div>
                      {isEditing && (
                        <div className="mt-3 space-y-2 border-t border-[var(--aja-border)] pt-3">
                          <div className="flex flex-wrap gap-2">
                            <select
                              value={nextStatus}
                              onChange={(e) => setNextStatus(e.target.value as StatutoryFilingStatus)}
                              className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 text-xs text-[var(--aja-text-primary)]"
                            >
                              <option value="PENDING_COUNSEL">PENDING_COUNSEL</option>
                              <option value="IN_REVIEW">IN_REVIEW</option>
                              <option value="VERIFIED">VERIFIED</option>
                              <option value="EXPIRED">EXPIRED</option>
                            </select>
                            <input
                              type="text"
                              value={reviewNotes}
                              onChange={(e) => setReviewNotes(e.target.value)}
                              placeholder="Enter counsel verification reference / audit note..."
                              className="min-w-[220px] flex-1 rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 text-xs text-[var(--aja-text-primary)]"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleSave(rec.id)}
                              className="rounded-md bg-[var(--aja-accent)] px-3 py-1 text-xs font-medium text-white"
                            >
                              Save Audit Update
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setReviewNotes('');
                              }}
                              className="rounded-md border border-[var(--aja-border)] px-3 py-1 text-xs text-[var(--aja-text-secondary)]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold">
                      <span className={STATUS_STYLE[rec.status]}>{rec.status}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {capabilities.canSignOffLegalCompliance ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(rec.id);
                            setNextStatus(rec.status);
                            setReviewNotes(rec.notes);
                          }}
                          className="rounded-md border border-[var(--aja-border)] px-2.5 py-1 text-xs font-medium text-[var(--aja-text-primary)] hover:bg-[var(--aja-surface-hover)]"
                        >
                          Update
                        </button>
                      ) : (
                        <span className="text-xs text-[var(--aja-text-muted)]">Read-only</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-5">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
            <FileText className="h-4 w-4 text-[var(--aja-accent)]" />
            Immutable Business Policy Flags (11.7)
          </h4>
          <dl className="mt-4 divide-y divide-[var(--aja-border)] text-xs">
            <div className="flex justify-between py-2">
              <dt className="text-[var(--aja-text-secondary)]">Chairman Club (CC) Commission Locked 0%</dt>
              <dd className="font-mono text-emerald-600 dark:text-emerald-400">
                {String(AJA_POLICY_FLAGS.ccCommissionLockedZero)}
              </dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-[var(--aja-text-secondary)]">Same-Rank Upline Commission Enabled</dt>
              <dd className="font-mono text-emerald-600 dark:text-emerald-400">
                {String(AJA_POLICY_FLAGS.sameRankUplineCommissionEnabled)}
              </dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-[var(--aja-text-secondary)]">Max Pool Distribution Cap</dt>
              <dd className="font-mono text-[var(--aja-text-primary)]">
                {AJA_POLICY_FLAGS.maxPoolDistributionPercent}%
              </dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-[var(--aja-text-secondary)]">Partial Payment Proportional Scaling</dt>
              <dd className="font-mono text-[var(--aja-text-primary)]">
                {String(AJA_POLICY_FLAGS.partialPaymentProportional)}
              </dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-[var(--aja-text-secondary)]">AI Financial Approval Authority</dt>
              <dd className="font-mono text-emerald-600 dark:text-emerald-400">
                {String(AJA_POLICY_FLAGS.aiFinancialApprovalAllowed)}
              </dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-[var(--aja-text-secondary)]">Deterministic Calculations &amp; Legal Review</dt>
              <dd className="font-mono text-amber-600 dark:text-amber-400">
                {String(AJA_POLICY_FLAGS.deterministicCalculationsOnly)} /{' '}
                {String(AJA_POLICY_FLAGS.legalComplianceReviewRequired)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-5">
          <h4 className="text-sm font-semibold text-[var(--aja-text-primary)]">
            Pending Business Decisions Register
          </h4>
          <ul className="mt-3 divide-y divide-[var(--aja-border)] text-xs">
            {PENDING_BUSINESS_DECISIONS.map((dec) => (
              <li key={dec.id} className="py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[var(--aja-text-primary)]">
                    {dec.id} · {dec.topic}
                  </span>
                  <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
                    {dec.status}
                  </span>
                </div>
                <p className="mt-1 text-[var(--aja-text-secondary)]">{dec.ownerAction}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
};
