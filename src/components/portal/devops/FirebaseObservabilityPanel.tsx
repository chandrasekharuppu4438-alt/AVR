import React, { useMemo, useState } from 'react';
import { Activity, Database, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useDevOpsStore } from '../../../context/DevOpsContext';
import { LogSeverity, OperationalLogCategory } from '../../../types/devops';

export const FirebaseObservabilityPanel: React.FC = () => {
  const {
    migrations,
    operationalLogs,
    observabilitySummary,
    capabilities,
    registerMigration,
    updateMigrationStatus,
    recordOperationalEvent,
  } = useDevOpsStore();

  const [migId, setMigId] = useState('MIG-2026-003');
  const [migDesc, setMigDesc] = useState('');
  const [migRollback, setMigRollback] = useState('');
  const [migDestructive, setMigDestructive] = useState(false);
  const [migFeedback, setMigFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [logSev, setLogSev] = useState<LogSeverity>('WARNING');
  const [logCat, setLogCat] = useState<OperationalLogCategory>('DATABASE');
  const [logMsg, setLogMsg] = useState(
    'Sync timeout for ravi@ajarealestate.in with Bearer eyJhbGciOiJIUzI1NiJ9 and +91 9848012345'
  );
  const [severityFilter, setSeverityFilter] = useState<'ALL' | LogSeverity>('ALL');

  const filteredLogs = useMemo(
    () =>
      severityFilter === 'ALL'
        ? operationalLogs
        : operationalLogs.filter((l) => l.severity === severityFilter),
    [operationalLogs, severityFilter]
  );

  const handleRegisterMigration = (e: React.FormEvent) => {
    e.preventDefault();
    const res = registerMigration({
      migrationId: migId,
      description: migDesc,
      previousVersion: '1.13.0',
      targetVersion: '1.14.0',
      destructive: migDestructive,
      rollbackStrategy: migRollback,
    });
    if (!res.ok) {
      setMigFeedback({ tone: 'err', text: res.error ?? 'Migration validation failed.' });
      return;
    }
    setMigFeedback({ tone: 'ok', text: `Registered ${res.data?.migrationId} in DRAFT state.` });
    setMigDesc('');
    setMigRollback('');
  };

  const handleRecordLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!logMsg.trim()) return;
    recordOperationalEvent({
      service: 'aja-observability-console',
      severity: logSev,
      category: logCat,
      operationRef: 'MANUAL-OBS-PROBE',
      message: logMsg,
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Structured Events Logged
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--aja-text-primary)]">
            {observabilitySummary.totalEvents}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            ERROR/CRITICAL: {observabilitySummary.recentErrorCount}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Uptime Telemetry
          </div>
          <div className="mt-2 font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
            {observabilitySummary.uptimeTelemetryStatus}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Never fabricates 99.99% uptime without live monitor
          </div>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Latency / APM Telemetry
          </div>
          <div className="mt-2 font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
            {observabilitySummary.latencyTelemetryStatus}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Wire Cloud Trace / APM in production
          </div>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Governed Schema Migrations
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--aja-text-primary)]">
            {migrations.length}
          </div>
          <div className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Auto destructive production runs: BLOCKED
          </div>
        </div>
      </div>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3.5">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
            <Database className="h-4 w-4 text-[var(--aja-accent)]" />
            Firestore Schema Migration Governance Register (13.3)
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] uppercase text-[var(--aja-text-muted)]">
                <th className="px-4 py-2.5">Migration ID</th>
                <th className="px-4 py-2.5">Version Path</th>
                <th className="px-4 py-2.5">Description &amp; Rollback Plan</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Governance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {migrations.map((mig) => (
                <tr key={mig.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-[var(--aja-text-primary)]">
                    {mig.migrationId}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[var(--aja-text-secondary)]">
                    {mig.previousVersion} → {mig.targetVersion}
                  </td>
                  <td className="max-w-md px-4 py-2.5 text-[var(--aja-text-secondary)]">
                    <div className="text-[var(--aja-text-primary)]">{mig.description}</div>
                    <div className="mt-1 text-[11px] text-[var(--aja-text-muted)]">
                      Rollback: {mig.rollbackStrategy}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-[var(--aja-text-primary)]">
                    {mig.status}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right">
                    {capabilities.canManageMigrations && mig.status === 'DRAFT' ? (
                      <button
                        type="button"
                        onClick={() => updateMigrationStatus(mig.migrationId, 'APPROVED_FOR_STAGING')}
                        className="rounded border border-[var(--aja-border)] px-2 py-1 text-[11px] text-[var(--aja-text-primary)] hover:bg-[var(--aja-surface-hover)]"
                      >
                        Approve Staging
                      </button>
                    ) : (
                      <span className="text-[11px] text-[var(--aja-text-muted)]">
                        {mig.approvedBy ?? 'Awaiting Sign-Off'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {capabilities.canManageMigrations && (
          <form
            onSubmit={handleRegisterMigration}
            className="space-y-3 border-t border-[var(--aja-border)] p-4 text-xs"
          >
            <div className="font-semibold text-[var(--aja-text-primary)]">
              Register New Additive Schema Migration Proposal
            </div>
            {migFeedback && (
              <div
                className={`flex items-center gap-2 rounded-md border px-3 py-2 ${
                  migFeedback.tone === 'ok'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                }`}
              >
                {migFeedback.tone === 'ok' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5" />
                )}
                <span>{migFeedback.text}</span>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={migId}
                onChange={(e) => setMigId(e.target.value)}
                placeholder="MIG-2026-003"
                className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 font-mono text-[var(--aja-text-primary)]"
              />
              <input
                type="text"
                value={migDesc}
                onChange={(e) => setMigDesc(e.target.value)}
                placeholder="Migration description (min 12 chars)..."
                className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 text-[var(--aja-text-primary)]"
              />
              <input
                type="text"
                value={migRollback}
                onChange={(e) => setMigRollback(e.target.value)}
                placeholder="Documented rollback strategy..."
                className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 text-[var(--aja-text-primary)]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-[var(--aja-text-secondary)]">
                <input
                  type="checkbox"
                  checked={migDestructive}
                  onChange={(e) => setMigDestructive(e.target.checked)}
                  className="h-4 w-4 accent-[var(--aja-accent)]"
                />
                Mark destructive (policy automatically blocks destructive proposals)
              </label>
              <button
                type="submit"
                className="rounded-md bg-[var(--aja-accent)] px-3 py-1.5 font-medium text-white"
              >
                Register Migration
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] px-5 py-3.5">
          <div>
            <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
              <Activity className="h-4 w-4 text-[var(--aja-accent)]" />
              PII &amp; Secret-Redacted Structured Operational Log Stream (13.4)
            </h4>
            <p className="text-xs text-[var(--aja-text-secondary)]">
              Automatically strips passwords, Bearer tokens, API keys, emails, mobiles, PAN, and
              Aadhaar before persisting logs.
            </p>
          </div>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'ALL' | LogSeverity)}
            className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1 text-xs font-mono text-[var(--aja-text-primary)]"
          >
            <option value="ALL">All Severities</option>
            <option value="DEBUG">DEBUG</option>
            <option value="INFO">INFO</option>
            <option value="WARNING">WARNING</option>
            <option value="ERROR">ERROR</option>
            <option value="CRITICAL">CRITICAL</option>
          </select>
        </div>

        <form
          onSubmit={handleRecordLog}
          className="flex flex-wrap items-center gap-2 border-b border-[var(--aja-border)] p-4 text-xs"
        >
          <select
            value={logSev}
            onChange={(e) => setLogSev(e.target.value as LogSeverity)}
            className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2 py-1.5 font-mono text-[var(--aja-text-primary)]"
          >
            <option value="INFO">INFO</option>
            <option value="WARNING">WARNING</option>
            <option value="ERROR">ERROR</option>
            <option value="CRITICAL">CRITICAL</option>
          </select>
          <select
            value={logCat}
            onChange={(e) => setLogCat(e.target.value as OperationalLogCategory)}
            className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2 py-1.5 font-mono text-[var(--aja-text-primary)]"
          >
            <option value="DATABASE">DATABASE</option>
            <option value="AUTH">AUTH</option>
            <option value="RUNTIME">RUNTIME</option>
            <option value="INTEGRATION">INTEGRATION</option>
          </select>
          <input
            type="text"
            value={logMsg}
            onChange={(e) => setLogMsg(e.target.value)}
            className="min-w-[260px] flex-1 rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-2.5 py-1.5 font-mono text-[var(--aja-text-primary)]"
          />
          <button
            type="submit"
            className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] px-3 py-1.5 font-medium text-[var(--aja-text-primary)] hover:bg-[var(--aja-surface-hover)]"
          >
            Log &amp; Verify Redaction
          </button>
        </form>

        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] uppercase text-[var(--aja-text-muted)]">
                <th className="px-4 py-2">Timestamp</th>
                <th className="px-4 py-2">Severity</th>
                <th className="px-4 py-2">Category</th>
                <th className="px-4 py-2">Correlation ID</th>
                <th className="px-4 py-2">Redacted Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {filteredLogs.slice(0, 40).map((log) => (
                <tr key={log.eventId}>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] text-[var(--aja-text-muted)]">
                    {log.timestamp.slice(0, 19).replace('T', ' ')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 font-mono font-semibold text-[var(--aja-text-primary)]">
                    {log.severity}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] text-[var(--aja-text-secondary)]">
                    {log.category}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] text-[var(--aja-text-muted)]">
                    {log.correlationId}
                  </td>
                  <td className="px-4 py-2 font-mono text-[11px] text-[var(--aja-text-secondary)]">
                    {log.message}
                    {log.redactionsApplied > 0 && (
                      <span className="ml-2 text-emerald-600 dark:text-emerald-400">
                        ({log.redactionsApplied} redacted)
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
