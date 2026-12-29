import React, { useState } from 'react';
import { GitBranch, Server, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useDevOpsStore } from '../../../context/DevOpsContext';
import { AppEnvironment } from '../../../types/devops';

export const InfraCicdPanel: React.FC = () => {
  const {
    activeEnvironment,
    setActiveEnvironment,
    environmentBoundaries,
    envHealth,
    ciStages,
    deployments,
    capabilities,
    assessDeployment,
    logDeploymentAttempt,
  } = useDevOpsStore();

  const [targetEnv, setTargetEnv] = useState<AppEnvironment>('STAGING');
  const [branch, setBranch] = useState('release/1.13.0');
  const [commitSha, setCommitSha] = useState('a1b2c3d');
  const [execApproved, setExecApproved] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const previewEligibility = assessDeployment({
    targetEnvironment: targetEnv,
    branch,
    executiveApproved: execApproved,
  });

  const handleEvaluateDeploy = (e: React.FormEvent) => {
    e.preventDefault();
    const res = logDeploymentAttempt({
      commitSha,
      branch,
      environment: targetEnv,
      releaseRef: envHealth.releaseRef,
      executiveApproved: execApproved,
    });
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Failed to record deployment assessment.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      text: `Recorded ${res.data?.deploymentId} (${res.data?.environment}) with honest provider status ${res.data?.result}.`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[var(--aja-text-primary)]">
            Infrastructure Boundaries &amp; 11-Stage CI/CD Governance (13.1 &amp; 13.2)
          </h3>
          <p className="text-xs text-[var(--aja-text-secondary)]">
            Inspect active environment isolation without exposing secrets and validate branch,
            approval, and statutory deployment gates.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-[var(--aja-text-muted)]">Inspect Environment:</span>
          <select
            value={activeEnvironment}
            onChange={(e) => setActiveEnvironment(e.target.value as AppEnvironment)}
            className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-card)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text-primary)]"
          >
            {environmentBoundaries.map((b) => (
              <option key={b.env} value={b.env}>
                {b.env}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Firebase Project
          </div>
          <div className="mt-2 font-mono text-sm font-semibold text-[var(--aja-text-primary)]">
            {envHealth.firebaseProjectId}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Mixing detected: {String(envHealth.environmentMixingDetected)}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Env Vars (Values Hidden)
          </div>
          <div className="mt-2 font-mono text-sm font-semibold tabular-nums text-[var(--aja-text-primary)]">
            {envHealth.configuredVarsCount} Set · {envHealth.missingVarsCount} Missing
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Placeholders: {envHealth.placeholderVarsCount} · Prod ready:{' '}
            {String(envHealth.readyForProduction)}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Hosting &amp; Backend
          </div>
          <div className="mt-2 font-mono text-sm font-semibold text-amber-600 dark:text-amber-400">
            {envHealth.hostingProviderStatus}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Trusted backend: {envHealth.trustedBackendStatus}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Release Baseline
          </div>
          <div className="mt-2 font-mono text-sm font-semibold text-[var(--aja-text-primary)]">
            v{envHealth.appVersion}
          </div>
          <div className="mt-1 font-mono text-xs text-[var(--aja-text-secondary)]">
            {envHealth.releaseRef}
          </div>
        </div>
      </div>

      {envHealth.mixingWarnings.length > 0 && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300">
          <div className="font-semibold">Environment Isolation Warning</div>
          <ul className="mt-1 list-disc pl-5">
            {envHealth.mixingWarnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3.5">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
            <Server className="h-4 w-4 text-[var(--aja-accent)]" />
            Separated Five-Environment Architecture Matrix (13.1)
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] uppercase text-[var(--aja-text-muted)]">
                <th className="px-4 py-2.5">Env</th>
                <th className="px-4 py-2.5">Purpose</th>
                <th className="px-4 py-2.5">Firebase Boundary</th>
                <th className="px-4 py-2.5">Allowed Branches</th>
                <th className="px-4 py-2.5 text-right">Approval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {environmentBoundaries.map((b) => (
                <tr key={b.env}>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-[var(--aja-text-primary)]">
                    {b.env}
                  </td>
                  <td className="max-w-xs px-4 py-2.5 text-[var(--aja-text-secondary)]">
                    {b.purpose}
                  </td>
                  <td className="max-w-xs px-4 py-2.5 text-[var(--aja-text-secondary)]">
                    {b.firebaseProjectBoundary}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[var(--aja-text-secondary)]">
                    {b.allowedBranches.join(', ')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-[11px] text-[var(--aja-text-primary)]">
                    {b.manualApprovalRequired ? 'REQUIRED' : 'AUTO_CI'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
          <div className="border-b border-[var(--aja-border)] px-5 py-3.5">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
              <GitBranch className="h-4 w-4 text-[var(--aja-accent)]" />
              CI Pipeline Stages (.github/workflows/ci-cd.yml)
            </h4>
          </div>
          <ol className="divide-y divide-[var(--aja-border)] text-xs">
            {ciStages.map((stage) => (
              <li key={stage.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                <div>
                  <span className="font-mono text-[var(--aja-text-muted)]">
                    {String(stage.order).padStart(2, '0')}.
                  </span>{' '}
                  <span className="font-medium text-[var(--aja-text-primary)]">{stage.name}</span>
                  <div className="mt-0.5 font-mono text-[11px] text-[var(--aja-text-muted)]">
                    {stage.command}
                  </div>
                </div>
                <span className="whitespace-nowrap font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  {stage.requiredForProduction ? 'REQUIRED' : 'OPTIONAL'}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-5">
          <h4 className="text-sm font-semibold text-[var(--aja-text-primary)]">
            Deployment Eligibility Evaluator &amp; Report Logger (13.2)
          </h4>
          <p className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Enforces branch protection, executive approval, and statutory DEC-01/02/03 gates.
            Reports <span className="font-mono">NOT_CONFIGURED</span> honestly when hosting
            credentials are absent.
          </p>

          {feedback && (
            <div
              className={`mt-3 flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
                feedback.tone === 'ok'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              }`}
            >
              {feedback.tone === 'ok' ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <form onSubmit={handleEvaluateDeploy} className="mt-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block font-medium text-[var(--aja-text-secondary)]">
                  Target Env
                </label>
                <select
                  value={targetEnv}
                  onChange={(e) => setTargetEnv(e.target.value as AppEnvironment)}
                  className="mt-1 w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 font-mono text-[var(--aja-text-primary)]"
                >
                  <option value="DEVELOPMENT">DEVELOPMENT</option>
                  <option value="STAGING">STAGING</option>
                  <option value="PRODUCTION">PRODUCTION</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-[var(--aja-text-secondary)]">
                  Git Branch
                </label>
                <input
                  type="text"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 font-mono text-[var(--aja-text-primary)]"
                />
              </div>
              <div>
                <label className="block font-medium text-[var(--aja-text-secondary)]">
                  Commit SHA
                </label>
                <input
                  type="text"
                  value={commitSha}
                  onChange={(e) => setCommitSha(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 font-mono text-[var(--aja-text-primary)]"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-[var(--aja-text-secondary)]">
              <input
                type="checkbox"
                checked={execApproved}
                onChange={(e) => setExecApproved(e.target.checked)}
                className="h-4 w-4 accent-[var(--aja-accent)]"
              />
              Executive deployment approval recorded
            </label>

            <div className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] p-3">
              <div className="font-mono font-semibold text-[var(--aja-text-primary)]">
                Live Gate Preview: {previewEligibility.eligible ? 'ELIGIBLE' : 'BLOCKED / NOT_CONFIGURED'}
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[var(--aja-text-secondary)]">
                {previewEligibility.blockingReasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>

            {capabilities.canManageDeployments ? (
              <button
                type="submit"
                className="rounded-md bg-[var(--aja-accent)] px-4 py-2 font-medium text-white hover:opacity-90"
              >
                Record Deployment Eligibility Report
              </button>
            ) : (
              <p className="text-[var(--aja-text-muted)]">
                Deployment logging is restricted to Chairman &amp; Senior Management.
              </p>
            )}
          </form>

          {deployments.length > 0 && (
            <div className="mt-5 border-t border-[var(--aja-border)] pt-4">
              <div className="text-xs font-semibold text-[var(--aja-text-primary)]">
                Recent Deployment Reports ({deployments.length})
              </div>
              <div className="mt-2 space-y-2 text-xs">
                {deployments.slice(0, 5).map((dep) => (
                  <div
                    key={dep.id}
                    className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                      <span className="font-semibold text-[var(--aja-text-primary)]">
                        {dep.deploymentId} · {dep.environment} · {dep.branch}@{dep.commitSha}
                      </span>
                      <span className="text-amber-600 dark:text-amber-400">{dep.result}</span>
                    </div>
                    <p className="mt-1 text-[var(--aja-text-secondary)]">{dep.notes}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
