import React, { useState } from 'react';
import { HardDrive, Siren, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useDevOpsStore } from '../../../context/DevOpsContext';
import {
  AppEnvironment,
  IncidentCategory,
  IncidentSeverity,
} from '../../../types/devops';

export const ContinuityIncidentsPanel: React.FC = () => {
  const {
    backupSchedules,
    backupJobs,
    restoreRequests,
    recoveryRunbooks,
    incidents,
    capabilities,
    runVerifiedBackupJob,
    requestBackupRestore,
    approveBackupRestore,
    logIncident,
    updateIncident,
  } = useDevOpsStore();

  const [restoreTargetEnv, setRestoreTargetEnv] = useState<AppEnvironment>('STAGING');
  const [restoreReason, setRestoreReason] = useState('');
  const [incTitle, setIncTitle] = useState('');
  const [incCategory, setIncCategory] = useState<IncidentCategory>('DATABASE');
  const [incSeverity, setIncSeverity] = useState<IncidentSeverity>('SEV-2');
  const [incService, setIncService] = useState('Firestore Sync');
  const [incDesc, setIncDesc] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const handleRunBackup = () => {
    const res = runVerifiedBackupJob();
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Backup verification failed.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      text: `Verified backup ${res.data?.jobId} (${res.data?.checksum}) recorded with ${res.data?.totalRecords} workspace records.`,
    });
  };

  const handleRequestRestore = (backupJobId: string) => {
    const res = requestBackupRestore({
      backupJobId,
      targetEnvironment: restoreTargetEnv,
      reason: restoreReason || 'Isolated disaster recovery verification drill.',
    });
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Restore request blocked.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      text: `Logged ${res.data?.requestId} (${res.data?.status}). Production restores are blocked on frontend.`,
    });
    setRestoreReason('');
  };

  const handleApproveRestore = (requestId: string) => {
    const res = approveBackupRestore(requestId);
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Could not approve restore request.' });
      return;
    }
    setFeedback({ tone: 'ok', text: `Approved ${requestId} for controlled backend execution only.` });
  };

  const handleCreateIncident = (e: React.FormEvent) => {
    e.preventDefault();
    const res = logIncident({
      title: incTitle,
      category: incCategory,
      severity: incSeverity,
      affectedService: incService,
      responsibleTeam: 'Platform SRE',
      description: incDesc,
      supportingEvidence: 'Captured via Enterprise Operations Command Centre',
    });
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Failed to log incident.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      text: `Logged ${res.data?.incidentId} [${res.data?.severity}]. Evidence is immutable; zero automatic financial mutations.`,
    });
    setIncTitle('');
    setIncDesc('');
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] px-5 py-3.5">
          <div>
            <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
              <HardDrive className="h-4 w-4 text-[var(--aja-accent)]" />
              Backup Governance, Checksum Verification &amp; Restore Controls (13.6)
            </h4>
            <p className="text-xs text-[var(--aja-text-secondary)]">
              RPO/RTO values are proposals awaiting management approval. Production restoration is
              strictly prohibited from the frontend.
            </p>
          </div>
          {capabilities.canApproveRestoreRequest && (
            <button
              type="button"
              onClick={handleRunBackup}
              className="rounded-md bg-[var(--aja-accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
            >
              Run Checksummed Backup Verification
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] uppercase text-[var(--aja-text-muted)]">
                <th className="px-4 py-2.5">Proposed Schedule</th>
                <th className="px-4 py-2.5">Proposed RPO / RTO</th>
                <th className="px-4 py-2.5">Management Approval</th>
                <th className="px-4 py-2.5">Cloud Export Provider</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {backupSchedules.map((sched) => (
                <tr key={sched.id}>
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-[var(--aja-text-primary)]">{sched.name}</div>
                    <div className="text-[11px] text-[var(--aja-text-muted)]">{sched.scope}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[var(--aja-text-primary)]">
                    RPO {sched.rpoProposalHours}h / RTO {sched.rtoProposalHours}h
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-amber-600 dark:text-amber-400">
                    {sched.managementApprovalStatus}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-amber-600 dark:text-amber-400">
                    {sched.cloudExportProviderStatus}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {backupJobs.length > 0 && (
          <div className="border-t border-[var(--aja-border)] p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[var(--aja-text-primary)]">
                Verified Backup Jobs ({backupJobs.length})
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={restoreTargetEnv}
                  onChange={(e) => setRestoreTargetEnv(e.target.value as AppEnvironment)}
                  className="rounded border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2 py-1 font-mono text-[var(--aja-text-primary)]"
                >
                  <option value="STAGING">Restore Target: STAGING</option>
                  <option value="PRODUCTION">Restore Target: PRODUCTION (Frontend Blocked)</option>
                </select>
                <input
                  type="text"
                  value={restoreReason}
                  onChange={(e) => setRestoreReason(e.target.value)}
                  placeholder="Restore justification..."
                  className="rounded border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2 py-1 text-[var(--aja-text-primary)]"
                />
              </div>
            </div>
            <div className="mt-3 space-y-2">
              {backupJobs.slice(0, 5).map((job) => (
                <div
                  key={job.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] p-2.5"
                >
                  <div className="font-mono">
                    <span className="font-semibold text-[var(--aja-text-primary)]">{job.jobId}</span>{' '}
                    · {job.checksum} · {job.totalRecords} recs ·{' '}
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {job.verificationResult}
                    </span>
                  </div>
                  {capabilities.canApproveRestoreRequest && (
                    <button
                      type="button"
                      onClick={() => handleRequestRestore(job.jobId)}
                      className="rounded border border-[var(--aja-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--aja-text-primary)] hover:bg-[var(--aja-surface-hover)]"
                    >
                      Request Controlled Restore
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {restoreRequests.length > 0 && (
          <div className="border-t border-[var(--aja-border)] p-4 text-xs">
            <div className="font-semibold text-[var(--aja-text-primary)]">
              Restore Requests ({restoreRequests.length})
            </div>
            <div className="mt-2 space-y-2">
              {restoreRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--aja-border)] p-2.5"
                >
                  <div>
                    <span className="font-mono font-semibold text-[var(--aja-text-primary)]">
                      {req.requestId} · {req.backupJobId} → {req.targetEnvironment}
                    </span>{' '}
                    <span className="font-mono text-amber-600 dark:text-amber-400">
                      [{req.status}]
                    </span>
                    <div className="mt-0.5 text-[var(--aja-text-secondary)]">{req.notes}</div>
                  </div>
                  {capabilities.canApproveRestoreRequest && req.status === 'CHECKSUM_VERIFIED' && (
                    <button
                      type="button"
                      onClick={() => handleApproveRestore(req.requestId)}
                      className="rounded border border-[var(--aja-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--aja-text-primary)]"
                    >
                      Approve Isolated Backend
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-5">
        <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
          <Siren className="h-4 w-4 text-[var(--aja-accent)]" />
          Incident Management &amp; Operational Response (13.7)
        </h4>
        <p className="mt-1 text-xs text-[var(--aja-text-secondary)]">
          Evidence is immutable (ordinary admins cannot delete incident records). Financial
          incidents never auto-mutate commissions, wallets, or payouts.
        </p>

        {capabilities.canManageIncidents && (
          <form onSubmit={handleCreateIncident} className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              required
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              placeholder="Incident title..."
              className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 text-[var(--aja-text-primary)]"
            />
            <select
              value={incCategory}
              onChange={(e) => setIncCategory(e.target.value as IncidentCategory)}
              className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 font-mono text-[var(--aja-text-primary)]"
            >
              <option value="SECURITY">SECURITY</option>
              <option value="AUTHENTICATION">AUTHENTICATION</option>
              <option value="DATABASE">DATABASE</option>
              <option value="APPLICATION_OUTAGE">APPLICATION_OUTAGE</option>
              <option value="DEPLOYMENT">DEPLOYMENT</option>
              <option value="DATA_INTEGRITY">DATA_INTEGRITY</option>
              <option value="FINANCIAL_PROCESSING">FINANCIAL_PROCESSING</option>
              <option value="PRIVACY">PRIVACY</option>
              <option value="EXTERNAL_PROVIDER">EXTERNAL_PROVIDER</option>
              <option value="PERFORMANCE">PERFORMANCE</option>
            </select>
            <select
              value={incSeverity}
              onChange={(e) => setIncSeverity(e.target.value as IncidentSeverity)}
              className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 font-mono text-[var(--aja-text-primary)]"
            >
              <option value="SEV-1">SEV-1 Critical</option>
              <option value="SEV-2">SEV-2 High</option>
              <option value="SEV-3">SEV-3 Medium</option>
              <option value="SEV-4">SEV-4 Low</option>
            </select>
            <input
              type="text"
              value={incService}
              onChange={(e) => setIncService(e.target.value)}
              placeholder="Affected service"
              className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 text-[var(--aja-text-primary)]"
            />
            <input
              type="text"
              required
              value={incDesc}
              onChange={(e) => setIncDesc(e.target.value)}
              placeholder="Operational description & observed signal..."
              className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 text-[var(--aja-text-primary)] sm:col-span-2 lg:col-span-3"
            />
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-accent)] px-3 py-1.5 font-medium text-white"
            >
              Log Incident
            </button>
          </form>
        )}

        <div className="mt-4 space-y-2 text-xs">
          {incidents.length === 0 ? (
            <p className="text-[var(--aja-text-muted)]">
              No operational incidents logged. Use the form above to verify 7-stage lifecycle
              tracking and immutable forensic evidence preservation.
            </p>
          ) : (
            incidents.map((inc) => (
              <div
                key={inc.id}
                className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-mono font-semibold text-[var(--aja-text-primary)]">
                    {inc.incidentId} · [{inc.severity}] {inc.title} · {inc.status}
                  </div>
                  <div className="flex gap-1.5">
                    {inc.status === 'DETECTED' && (
                      <button
                        type="button"
                        onClick={() =>
                          updateIncident({
                            incidentId: inc.incidentId,
                            nextStatus: 'ACKNOWLEDGED',
                            note: 'Acknowledged by operations desk.',
                          })
                        }
                        className="rounded border border-[var(--aja-border)] px-2 py-0.5 text-[11px] text-[var(--aja-text-primary)]"
                      >
                        Acknowledge
                      </button>
                    )}
                    {(inc.status === 'ACKNOWLEDGED' || inc.status === 'INVESTIGATING') && (
                      <button
                        type="button"
                        onClick={() =>
                          updateIncident({
                            incidentId: inc.incidentId,
                            nextStatus: 'RESOLVED',
                            note: 'Root cause isolated and mitigated without ledger mutation.',
                            rootCause: 'Verified configuration/transient alert isolated in triage.',
                            correctiveAction: 'Documented preventive runbook verification step.',
                          })
                        }
                        className="rounded border border-[var(--aja-border)] px-2 py-0.5 text-[11px] text-[var(--aja-text-primary)]"
                      >
                        Resolve w/ RCA
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-[var(--aja-text-secondary)]">
                  {inc.category} · {inc.affectedService} — {inc.description}
                </p>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3.5">
          <h4 className="text-sm font-semibold text-[var(--aja-text-primary)]">
            Disaster Recovery &amp; Continuity Runbooks
          </h4>
        </div>
        <div className="divide-y divide-[var(--aja-border)] text-xs">
          {recoveryRunbooks.map((rb) => (
            <div key={rb.scenarioId} className="p-4">
              <div className="font-mono font-semibold text-[var(--aja-text-primary)]">
                {rb.scenarioId} · {rb.scenario}
              </div>
              <p className="mt-1 text-[var(--aja-text-secondary)]">
                <span className="font-medium text-[var(--aja-text-primary)]">Containment:</span>{' '}
                {rb.immediateContainment}
              </p>
              <p className="mt-0.5 text-[var(--aja-text-secondary)]">
                <span className="font-medium text-[var(--aja-text-primary)]">Recovery:</span>{' '}
                {rb.recoverySteps}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
