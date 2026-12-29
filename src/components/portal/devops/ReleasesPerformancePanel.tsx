import React, { useState } from 'react';
import { Gauge, GitCommit, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useDevOpsStore } from '../../../context/DevOpsContext';
import { evaluateRollbackSafety } from '../../../lib/devops/continuityIncidentReleaseService';
import { AppEnvironment, ReleaseStatus } from '../../../types/devops';

export const ReleasesPerformancePanel: React.FC = () => {
  const { performanceReport, releases, capabilities, createRelease, updateRelease } =
    useDevOpsStore();

  const [version, setVersion] = useState('1.13.1');
  const [commitSha, setCommitSha] = useState('f4e5d6c');
  const [env, setEnv] = useState<AppEnvironment>('STAGING');
  const [summary, setSummary] = useState('');
  const [rollbackPlan, setRollbackPlan] = useState(
    'Revert frontend hosting alias to prior immutable artifact; keep Firestore schema additive.'
  );
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const handleCreateRelease = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createRelease({
      version,
      commitSha,
      environment: env,
      changeSummary: summary,
      businessJustification: 'Governed enterprise release tracking.',
      rollbackPlan,
    });
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Failed to create release.' });
      return;
    }
    setFeedback({ tone: 'ok', text: `Created ${res.data?.releaseId} (v${res.data?.version}) in DRAFT.` });
    setSummary('');
  };

  const handleAdvance = (releaseId: string, nextStatus: ReleaseStatus) => {
    const res = updateRelease(releaseId, nextStatus);
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Release transition blocked.' });
      return;
    }
    setFeedback({ tone: 'ok', text: `${releaseId} advanced to ${res.data?.status}.` });
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-xs ${
            feedback.tone === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.tone === 'ok' ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <ShieldAlert className="h-4 w-4" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3.5">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
            <Gauge className="h-4 w-4 text-[var(--aja-accent)]" />
            Measured Bundle Optimization &amp; Scalability Assessment (13.5)
          </h4>
          <p className="mt-0.5 text-xs text-[var(--aja-text-secondary)]">
            {performanceReport.measurementSource} · Lighthouse:{' '}
            <span className="font-mono">{performanceReport.lighthouseStatus}</span>
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 border-b border-[var(--aja-border)] p-4 sm:grid-cols-3 text-xs">
          <div>
            <div className="text-[var(--aja-text-muted)]">Pre-Ch.13 Initial JS Baseline</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--aja-text-primary)]">
              {performanceReport.baselineInitialJsKb} kB
            </div>
          </div>
          <div>
            <div className="text-[var(--aja-text-muted)]">Rolldown Vendor Split Strategy</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              4 Isolated Vendor Chunks
            </div>
          </div>
          <div>
            <div className="text-[var(--aja-text-muted)]">Firestore Bounded Queries</div>
            <div className="mt-1 font-mono text-lg font-semibold text-emerald-600 dark:text-emerald-400">
              ENFORCED (limit 50)
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] uppercase text-[var(--aja-text-muted)]">
                <th className="px-4 py-2.5">Domain</th>
                <th className="px-4 py-2.5">Growth Driver</th>
                <th className="px-4 py-2.5">Current Strategy</th>
                <th className="px-4 py-2.5">Enterprise Scalability Path</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {performanceReport.scalabilityItems.map((item) => (
                <tr key={item.domain}>
                  <td className="whitespace-nowrap px-4 py-2.5 font-medium text-[var(--aja-text-primary)]">
                    {item.domain}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--aja-text-secondary)]">
                    {item.growthDriver}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--aja-text-secondary)]">
                    {item.currentStrategy}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--aja-text-secondary)]">
                    {item.enterpriseRecommendation}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-5">
        <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
          <GitCommit className="h-4 w-4 text-[var(--aja-accent)]" />
          Release Management, Change Governance &amp; Rollback Controls (13.8)
        </h4>
        <p className="mt-1 text-xs text-[var(--aja-text-secondary)]">
          Production transitions are strictly blocked while DEC-01, DEC-02, or DEC-03 remain
          unresolved. Frontend rollbacks never alter Firestore database state.
        </p>

        {capabilities.canApproveReleases && (
          <form onSubmit={handleCreateRelease} className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              required
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder="SemVer (e.g. 1.13.1)"
              className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 font-mono text-[var(--aja-text-primary)]"
            />
            <input
              type="text"
              value={commitSha}
              onChange={(e) => setCommitSha(e.target.value)}
              placeholder="Commit SHA"
              className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 font-mono text-[var(--aja-text-primary)]"
            />
            <select
              value={env}
              onChange={(e) => setEnv(e.target.value as AppEnvironment)}
              className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 font-mono text-[var(--aja-text-primary)]"
            >
              <option value="DEVELOPMENT">DEVELOPMENT</option>
              <option value="STAGING">STAGING</option>
              <option value="PRODUCTION">PRODUCTION</option>
            </select>
            <input
              type="text"
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Change summary..."
              className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 text-[var(--aja-text-primary)]"
            />
            <input
              type="text"
              required
              value={rollbackPlan}
              onChange={(e) => setRollbackPlan(e.target.value)}
              placeholder="Documented rollback plan..."
              className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 text-[var(--aja-text-primary)] sm:col-span-2 lg:col-span-3"
            />
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-accent)] px-3 py-1.5 font-medium text-white"
            >
              Draft Release
            </button>
          </form>
        )}

        <div className="mt-4 space-y-3 text-xs">
          {releases.map((rel) => {
            const rollback = evaluateRollbackSafety(rel);
            return (
              <div
                key={rel.id}
                className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-mono font-semibold text-[var(--aja-text-primary)]">
                    {rel.releaseId} · v{rel.version} ({rel.environment}) · {rel.status}
                  </div>
                  {capabilities.canApproveReleases && (
                    <div className="flex flex-wrap gap-1.5">
                      {rel.status === 'DRAFT' && (
                        <button
                          type="button"
                          onClick={() => handleAdvance(rel.releaseId, 'UNDER_REVIEW')}
                          className="rounded border border-[var(--aja-border)] px-2 py-0.5 text-[11px] text-[var(--aja-text-primary)]"
                        >
                          Submit Review
                        </button>
                      )}
                      {rel.status === 'PRODUCTION_APPROVAL_PENDING' && (
                        <button
                          type="button"
                          onClick={() => handleAdvance(rel.releaseId, 'DEPLOYED_TO_PRODUCTION')}
                          className="rounded border border-[var(--aja-border)] px-2 py-0.5 text-[11px] text-[var(--aja-text-primary)]"
                        >
                          Test Production Gate
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <p className="mt-1 text-[var(--aja-text-secondary)]">{rel.changeSummary}</p>
                <div className="mt-1.5 text-[11px] text-[var(--aja-text-muted)]">
                  Rollback Policy: {rollback.warnings[0]}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
