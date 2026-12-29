import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  HardDriveDownload,
  Printer,
  ShieldAlert,
  AlertTriangle,
} from 'lucide-react';
import { useReadinessStore } from '../../../context/ReadinessContext';
import { buildLaunchReadinessCsv } from '../../../lib/readiness/qaDeploymentService';

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export const DeploymentBackupPanel: React.FC = () => {
  const {
    envReport,
    firebaseStatus,
    quotaAudit,
    goLiveReport,
    maintenanceRunbook,
    lastBackupAt,
    lastBackupChecksum,
    signOffNotes,
    generateChecksummedBackup,
    addSignOffNote,
  } = useReadinessStore();

  const [noteInput, setNoteInput] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const handleBackupDownload = () => {
    const payload = generateChecksummedBackup();
    if (!payload) {
      setFeedback({ tone: 'err', text: 'Backup export restricted to Chairman / Senior Management.' });
      return;
    }
    downloadTextFile(
      `aja-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8;'
    );
    setFeedback({
      tone: 'ok',
      text: `Exported verified backup (${payload.checksum}) containing ${payload.recordCounts.bookings} bookings and ${payload.recordCounts.auditLogs} audit rows.`,
    });
  };

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addSignOffNote(noteInput);
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Failed to add sign-off note.' });
      return;
    }
    setNoteInput('');
    setFeedback({ tone: 'ok', text: 'Release sign-off note appended to immutable audit trail.' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[var(--aja-text-primary)]">
            Deployment, Backup, Quota Efficiency &amp; Go-Live Sign-Off (12.5 – 12.9)
          </h3>
          <p className="text-xs text-[var(--aja-text-secondary)]">
            Honest production launch readiness tracking with open DEC-01 / DEC-02 / DEC-03 counsel
            and CA gates clearly surfaced.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleBackupDownload}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
          >
            <HardDriveDownload className="h-3.5 w-3.5" />
            Export Checksummed JSON Backup
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `aja-golive-readiness-${new Date().toISOString().slice(0, 10)}.csv`,
                buildLaunchReadinessCsv(goLiveReport),
                'text/csv;charset=utf-8;'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-card)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text-primary)] hover:bg-[var(--aja-surface-hover)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Readiness CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-card)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text-primary)] hover:bg-[var(--aja-surface-hover)]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Go-Live Dossier
          </button>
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
          {feedback.tone === 'ok' ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <ShieldAlert className="h-4 w-4" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Production Go-Live Status
          </div>
          <div
            className={`mt-2 font-mono text-lg font-semibold ${
              goLiveReport.productionLaunchApproved
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {goLiveReport.productionLaunchApproved ? 'APPROVED' : 'HOLD · GATES OPEN'}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            {goLiveReport.readyCount} ready · {goLiveReport.blockedCount} blocked ·{' '}
            {goLiveReport.actionRequiredCount} infra actions
          </div>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Firebase Provisioning (12.5)
          </div>
          <div className="mt-2 font-mono text-lg font-semibold text-emerald-600 dark:text-emerald-400">
            {firebaseStatus.valid ? 'CONFIGURED' : 'INCOMPLETE'}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Preview ready: {String(envReport.readyForPreview)} · Prod env:{' '}
            {String(envReport.readyForProduction)}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Firestore Quota Efficiency (12.7)
          </div>
          <div className="mt-2 font-mono text-lg font-semibold tabular-nums text-[var(--aja-text-primary)]">
            {quotaAudit.readsUtilizationPercent}% R / {quotaAudit.writesUtilizationPercent}% W
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Est. {quotaAudit.estimatedDailyReads.toLocaleString('en-IN')}/50k daily reads ·{' '}
            {quotaAudit.totalTrackedDocuments} docs
          </div>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Last Verified Backup (12.6)
          </div>
          <div className="mt-2 font-mono text-sm font-semibold text-[var(--aja-text-primary)]">
            {lastBackupChecksum ?? 'NOT EXPORTED YET'}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            {lastBackupAt ? lastBackupAt.slice(0, 16).replace('T', ' ') : 'RPO 24h · RTO 4h'}
          </div>
        </div>
      </div>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3.5">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Go-Live Sign-Off Checklist &amp; Hard Launch Blockers (12.8)
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] uppercase text-[var(--aja-text-muted)]">
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Launch Gate</th>
                <th className="px-4 py-2.5">Owner</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {goLiveReport.blockers.map((item) => (
                <tr key={item.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[var(--aja-text-secondary)]">
                    {item.category}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-[var(--aja-text-primary)]">
                    {item.title}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-[var(--aja-text-secondary)]">
                    {item.owner}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold">
                    <span
                      className={
                        item.status === 'READY'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : item.status === 'BLOCKED'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }
                    >
                      {item.status}
                    </span>
                  </td>
                  <td className="max-w-md px-4 py-2.5 text-[var(--aja-text-secondary)]">
                    {item.detail}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-5">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
            <Database className="h-4 w-4 text-[var(--aja-accent)]" />
            Post-Launch Maintenance Cadence (12.9)
          </h4>
          <ul className="mt-3 divide-y divide-[var(--aja-border)] text-xs">
            {maintenanceRunbook.map((item) => (
              <li key={item.cadence} className="py-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-[var(--aja-text-primary)]">
                    {item.cadence}
                  </span>
                  <span className="text-[11px] text-[var(--aja-text-muted)]">{item.ownerRole}</span>
                </div>
                <p className="mt-1 text-[var(--aja-text-secondary)]">{item.task}</p>
                <div className="mt-1 font-mono text-[11px] text-[var(--aja-text-muted)]">
                  Artifact: {item.verificationArtifact}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-5">
          <h4 className="text-sm font-semibold text-[var(--aja-text-primary)]">
            Executive Release Sign-Off Notes
          </h4>
          <form onSubmit={handleNoteSubmit} className="mt-3 flex gap-2">
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Record counsel confirmation, DR drill result, or release note..."
              className="flex-1 rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-3 py-1.5 text-xs text-[var(--aja-text-primary)]"
            />
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-accent)] px-3 py-1.5 text-xs font-medium text-white"
            >
              Log Note
            </button>
          </form>

          <div className="mt-4 space-y-2 text-xs">
            {signOffNotes.length === 0 ? (
              <p className="text-[var(--aja-text-muted)]">
                No release sign-off notes recorded yet. Notes are mirrored to the immutable
                workspace audit trail.
              </p>
            ) : (
              signOffNotes.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] p-2.5"
                >
                  <div className="flex items-center justify-between text-[11px] text-[var(--aja-text-muted)]">
                    <span className="font-medium text-[var(--aja-text-primary)]">
                      {entry.author}
                    </span>
                    <span className="font-mono">{entry.timestamp}</span>
                  </div>
                  <p className="mt-1 text-[var(--aja-text-secondary)]">{entry.note}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
