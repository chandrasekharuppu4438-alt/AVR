import React, { useState } from 'react';
import { CheckCircle2, ClipboardCheck, ShieldAlert, Wrench } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useOperationsStore } from '../../../context/OperationsContext';
import {
  ALLOWED_MAINTENANCE_TRANSITIONS,
  ALLOWED_SNAG_TRANSITIONS,
} from '../../../lib/operations/qualityHandoverAnalyticsService';
import { MaintenanceTicket, SnagDefectRecord } from '../../../types/operations';

interface QualityHandoverPanelProps {
  mode: 'quality' | 'handover';
}

export const QualityHandoverPanel: React.FC<QualityHandoverPanelProps> = ({ mode }) => {
  const { plots, bookings } = useAjaStore();
  const {
    capabilities,
    projects,
    qualityInspections,
    snagDefects,
    maintenanceTickets,
    handoverRecords,
    scheduleInspection,
    signOffInspection,
    addSnagDefect,
    advanceSnag,
    logMaintenance,
    advanceMaintenance,
    createHandover,
    saveHandoverChecklist,
    signOffHandover,
  } = useOperationsStore();

  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // 10.7 Inspection & Snag state
  const [qaProjectId, setQaProjectId] = useState(projects[0]?.id ?? '');
  const [qaTitle, setQaTitle] = useState('');
  const [qaArea, setQaArea] = useState('Internal Roads & Drainage');
  const [qaDate, setQaDate] = useState('2026-10-20');
  const [signOffEvidence, setSignOffEvidence] = useState<Record<string, string>>({});
  const [snagInspectionId, setSnagInspectionId] = useState('');
  const [snagDesc, setSnagDesc] = useState('');
  const [snagSeverity, setSnagSeverity] = useState<SnagDefectRecord['severity']>('HIGH');
  const [snagEvidence, setSnagEvidence] = useState<Record<string, string>>({});

  // 10.8 Maintenance & Handover state
  const [mntProjectId, setMntProjectId] = useState(projects[0]?.id ?? '');
  const [mntCategory, setMntCategory] = useState<MaintenanceTicket['category']>('ROADS');
  const [mntPriority, setMntPriority] = useState<MaintenanceTicket['priority']>('MEDIUM');
  const [mntSummary, setMntSummary] = useState('');
  const [hndProjectId, setHndProjectId] = useState(projects[0]?.id ?? '');
  const [hndBookingId, setHndBookingId] = useState('');
  const [hndRemarks, setHndRemarks] = useState('');

  if (mode === 'quality') {
    return (
      <div className="space-y-5">
        <div className="border-b border-[var(--aja-border)] pb-4">
          <h3 className="text-base font-semibold text-[var(--aja-text)]">
            10.7 Quality Inspections, Snag Lists & Compliance Sign-Off
          </h3>
          <p className="text-xs text-[var(--aja-text-muted)]">
            Internal QA inspections require evidence and executive sign-off (anti-self-approval). Internal QA records never claim statutory occupancy certification.
          </p>
        </div>

        {feedback && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
              feedback.tone === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
            }`}
          >
            {feedback.tone === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {capabilities.canManageQualityInspections && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = scheduleInspection({
                  projectId: qaProjectId,
                  title: qaTitle,
                  inspectionArea: qaArea,
                  scheduledDate: qaDate,
                });
                if (res.ok && res.data) {
                  setFeedback({ tone: 'ok', text: `Scheduled QA inspection ${res.data.inspectionRef}.` });
                  setQaTitle('');
                  setSnagInspectionId(res.data.id);
                } else {
                  setFeedback({ tone: 'err', text: res.error ?? 'Failed to schedule inspection.' });
                }
              }}
              className="space-y-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--aja-text)]">
                <ClipboardCheck className="h-4 w-4 text-[var(--aja-primary)]" />
                Schedule Quality Inspection
              </div>
              <select
                value={qaProjectId}
                onChange={(e) => setQaProjectId(e.target.value)}
                className="w-full rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectId} — {p.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={qaTitle}
                onChange={(e) => setQaTitle(e.target.value)}
                placeholder="Inspection title (e.g., Sector A Curb & Drain Gradient Audit)"
                className="w-full rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={qaArea}
                  onChange={(e) => setQaArea(e.target.value)}
                  className="flex-1 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
                />
                <input
                  type="date"
                  required
                  value={qaDate}
                  onChange={(e) => setQaDate(e.target.value)}
                  className="rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 font-mono text-xs"
                />
              </div>
              <button
                type="submit"
                className="rounded-md bg-[var(--aja-primary)] px-3.5 py-1.5 text-xs font-medium text-white"
              >
                Schedule Inspection
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const insp =
                  qualityInspections.find((i) => i.id === snagInspectionId) ?? qualityInspections[0];
                if (!insp) {
                  setFeedback({ tone: 'err', text: 'Schedule an inspection first before logging snags.' });
                  return;
                }
                const res = addSnagDefect({
                  inspectionId: insp.id,
                  projectId: insp.projectId,
                  description: snagDesc,
                  severity: snagSeverity,
                });
                if (res.ok && res.data) {
                  setFeedback({ tone: 'ok', text: `Logged ${res.data.severity} snag ${res.data.snagRef}.` });
                  setSnagDesc('');
                } else {
                  setFeedback({ tone: 'err', text: res.error ?? 'Snag logging failed.' });
                }
              }}
              className="space-y-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4"
            >
              <div className="text-xs font-semibold text-[var(--aja-text)]">
                Log Quality Snag / Defect
              </div>
              <select
                value={snagInspectionId || qualityInspections[0]?.id || ''}
                onChange={(e) => setSnagInspectionId(e.target.value)}
                className="w-full rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
              >
                {qualityInspections.length === 0 ? (
                  <option value="">No inspections scheduled yet</option>
                ) : (
                  qualityInspections.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.inspectionRef} — {i.title}
                    </option>
                  ))
                )}
              </select>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={snagDesc}
                  onChange={(e) => setSnagDesc(e.target.value)}
                  placeholder="Describe defect (e.g., Drainage culvert joint cracking at Plot B-104)"
                  className="flex-1 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
                />
                <select
                  value={snagSeverity}
                  onChange={(e) => setSnagSeverity(e.target.value as SnagDefectRecord['severity'])}
                  className="rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 font-mono text-xs"
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
              <button
                type="submit"
                className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-muted)] px-3.5 py-1.5 text-xs font-medium text-[var(--aja-text)]"
              >
                Log Snag Defect
              </button>
            </form>
          </div>
        )}

        {/* Inspections Register */}
        <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
          <div className="border-b border-[var(--aja-border)] px-3 py-2 text-xs font-semibold text-[var(--aja-text)]">
            Quality Inspections ({qualityInspections.length})
          </div>
          {qualityInspections.length === 0 ? (
            <div className="p-4 text-xs text-[var(--aja-text-muted)]">
              No QA inspections logged yet.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-muted)] text-[11px] uppercase tracking-wide text-[var(--aja-text-muted)]">
                <tr>
                  <th className="px-3 py-2">Inspection</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Sign-Off</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]">
                {qualityInspections.map((i) => (
                  <tr key={i.id}>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[var(--aja-text)]">{i.title}</div>
                      <div className="font-mono text-[11px] text-[var(--aja-text-muted)]">
                        {i.inspectionRef} · {i.inspectionArea} · {i.scheduledDate}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] font-semibold">{i.status}</td>
                    <td className="px-3 py-2.5">
                      {i.status === 'SCHEDULED' && capabilities.canSignOffQualityAndHandover ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            type="text"
                            value={signOffEvidence[i.id] ?? ''}
                            onChange={(e) =>
                              setSignOffEvidence((prev) => ({ ...prev, [i.id]: e.target.value }))
                            }
                            placeholder="QA report ref"
                            className="w-36 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1 font-mono text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const res = signOffInspection({
                                inspectionId: i.id,
                                outcome: 'PASSED',
                                evidenceRef: signOffEvidence[i.id] ?? '',
                                findingsSummary: 'Internal engineering QA passed with documented evidence.',
                              });
                              setFeedback(
                                res.ok
                                  ? { tone: 'ok', text: `${i.inspectionRef} signed off PASSED.` }
                                  : { tone: 'err', text: res.error ?? 'Sign-off blocked.' }
                              );
                            }}
                            className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white"
                          >
                            Pass
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const res = signOffInspection({
                                inspectionId: i.id,
                                outcome: 'FAILED_WITH_SNAGS',
                                evidenceRef: signOffEvidence[i.id] ?? '',
                                findingsSummary: 'Snags identified requiring remediation before closure.',
                              });
                              setFeedback(
                                res.ok
                                  ? { tone: 'ok', text: `${i.inspectionRef} marked FAILED_WITH_SNAGS.` }
                                  : { tone: 'err', text: res.error ?? 'Sign-off blocked.' }
                              );
                            }}
                            className="rounded border border-rose-500/40 px-2.5 py-1 text-[11px] text-rose-600 dark:text-rose-300"
                          >
                            Fail w/ Snags
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] text-[var(--aja-text-muted)]">
                          {i.signedOffByMemberId ? `Signed by ${i.signedOffByMemberId}` : 'Awaiting Executive Sign-Off'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Snags Register */}
        {snagDefects.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
            <div className="border-b border-[var(--aja-border)] px-3 py-2 text-xs font-semibold text-[var(--aja-text)]">
              Snag Remediation Tracker ({snagDefects.length})
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-muted)] text-[11px] uppercase tracking-wide text-[var(--aja-text-muted)]">
                <tr>
                  <th className="px-3 py-2">Snag</th>
                  <th className="px-3 py-2">Severity</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Remediation Steps</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]">
                {snagDefects.map((s) => {
                  const next = ALLOWED_SNAG_TRANSITIONS[s.status] ?? [];
                  return (
                    <tr key={s.id}>
                      <td className="px-3 py-2">
                        <span className="font-mono font-medium">{s.snagRef}</span> · {s.description}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px]">{s.severity}</td>
                      <td className="px-3 py-2 font-mono text-[11px] font-semibold">{s.status}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {next.includes('CLOSED') && (
                            <input
                              type="text"
                              value={snagEvidence[s.id] ?? ''}
                              onChange={(e) =>
                                setSnagEvidence((prev) => ({ ...prev, [s.id]: e.target.value }))
                              }
                              placeholder="Fix evidence ref"
                              className="w-32 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1 font-mono text-[11px]"
                            />
                          )}
                          {next.map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => {
                                const res = advanceSnag({
                                  snagId: s.id,
                                  targetStatus: st,
                                  remediationEvidenceRef: snagEvidence[s.id],
                                });
                                setFeedback(
                                  res.ok
                                    ? { tone: 'ok', text: `${s.snagRef} moved to ${st}.` }
                                    : { tone: 'err', text: res.error ?? 'Transition blocked.' }
                                );
                              }}
                              className="rounded border border-[var(--aja-border)] px-2 py-1 text-[11px] hover:bg-[var(--aja-surface-muted)]"
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // Mode: 'handover' (10.8 Maintenance & Handover Readiness)
  return (
    <div className="space-y-5">
      <div className="border-b border-[var(--aja-border)] pb-4">
        <h3 className="text-base font-semibold text-[var(--aja-text)]">
          10.8 Facility Maintenance, Handover Readiness & Possession Operations
        </h3>
        <p className="text-xs text-[var(--aja-text-muted)]">
          Site maintenance dispatch and prerequisite-checked handover readiness sign-off. Strictly isolated from mutating Chapter 7 bookings or Chapter 8 financial ledgers.
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
            feedback.tone === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.tone === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <ShieldAlert className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {capabilities.canLogMaintenance && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = logMaintenance({
                projectId: mntProjectId,
                category: mntCategory,
                priority: mntPriority,
                summary: mntSummary,
              });
              if (res.ok && res.data) {
                setFeedback({ tone: 'ok', text: `Logged maintenance ticket ${res.data.ticketRef}.` });
                setMntSummary('');
              } else {
                setFeedback({ tone: 'err', text: res.error ?? 'Ticket creation failed.' });
              }
            }}
            className="space-y-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--aja-text)]">
              <Wrench className="h-4 w-4 text-[var(--aja-primary)]" />
              Log Facility Maintenance Ticket
            </div>
            <div className="flex gap-2">
              <select
                value={mntProjectId}
                onChange={(e) => setMntProjectId(e.target.value)}
                className="flex-1 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 text-xs"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectId}
                  </option>
                ))}
              </select>
              <select
                value={mntCategory}
                onChange={(e) => setMntCategory(e.target.value as MaintenanceTicket['category'])}
                className="rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 text-xs"
              >
                <option value="ROADS">ROADS</option>
                <option value="WATER">WATER</option>
                <option value="ELECTRICAL">ELECTRICAL</option>
                <option value="LANDSCAPING">LANDSCAPING</option>
                <option value="SECURITY">SECURITY</option>
                <option value="GENERAL">GENERAL</option>
              </select>
              <select
                value={mntPriority}
                onChange={(e) => setMntPriority(e.target.value as MaintenanceTicket['priority'])}
                className="rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 font-mono text-xs"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={mntSummary}
              onChange={(e) => setMntSummary(e.target.value)}
              placeholder="Describe site maintenance issue (min 6 chars)"
              className="w-full rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-primary)] px-3.5 py-1.5 text-xs font-medium text-white"
            >
              Create Maintenance Ticket
            </button>
          </form>
        )}

        {capabilities.canManageQualityInspections && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const booking = bookings.find((b) => b.id === hndBookingId) ?? null;
              const plot = booking ? plots.find((p) => p.id === booking.plotId) ?? null : null;
              const res = createHandover({
                projectId: hndProjectId,
                plotId: plot?.id ?? null,
                bookingId: booking?.id ?? null,
                remarks: hndRemarks,
              });
              if (res.ok && res.data) {
                setFeedback({
                  tone: 'ok',
                  text: `Initialized handover checklist ${res.data.handoverRef} (isolated from Chapter 7/8 mutations).`,
                });
                setHndRemarks('');
              } else {
                setFeedback({ tone: 'err', text: res.error ?? 'Could not create handover record.' });
              }
            }}
            className="space-y-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4"
          >
            <div className="text-xs font-semibold text-[var(--aja-text)]">
              Initiate Handover Readiness Checklist
            </div>
            <div className="flex gap-2">
              <select
                value={hndProjectId}
                onChange={(e) => setHndProjectId(e.target.value)}
                className="flex-1 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 text-xs"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectId} — {p.name}
                  </option>
                ))}
              </select>
              <select
                value={hndBookingId}
                onChange={(e) => setHndBookingId(e.target.value)}
                className="flex-1 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 text-xs"
              >
                <option value="">Project-level readiness</option>
                {bookings
                  .filter((b) => b.status === 'CONFIRMED')
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bookingId} · Plot {b.plotNumber} ({b.customerName})
                    </option>
                  ))}
              </select>
            </div>
            <input
              type="text"
              value={hndRemarks}
              onChange={(e) => setHndRemarks(e.target.value)}
              placeholder="Possession readiness verification notes"
              className="w-full rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-muted)] px-3.5 py-1.5 text-xs font-medium text-[var(--aja-text)]"
            >
              Initialize Handover Record
            </button>
          </form>
        )}
      </div>

      {/* Maintenance Tickets Table */}
      <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="border-b border-[var(--aja-border)] px-3 py-2 text-xs font-semibold text-[var(--aja-text)]">
          Maintenance Tickets ({maintenanceTickets.length})
        </div>
        {maintenanceTickets.length === 0 ? (
          <div className="p-4 text-xs text-[var(--aja-text-muted)]">
            No maintenance tickets open.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-muted)] text-[11px] uppercase tracking-wide text-[var(--aja-text-muted)]">
              <tr>
                <th className="px-3 py-2">Ticket</th>
                <th className="px-3 py-2">Priority</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {maintenanceTickets.map((t) => {
                const next = ALLOWED_MAINTENANCE_TRANSITIONS[t.status] ?? [];
                return (
                  <tr key={t.id}>
                    <td className="px-3 py-2">
                      <span className="font-mono font-medium">{t.ticketRef}</span> · [{t.category}]{' '}
                      {t.summary}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px]">{t.priority}</td>
                    <td className="px-3 py-2 font-mono text-[11px] font-semibold">{t.status}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-1.5">
                        {capabilities.canManageMilestones &&
                          next.map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => advanceMaintenance({ ticketId: t.id, targetStatus: st })}
                              className="rounded border border-[var(--aja-border)] px-2 py-1 text-[11px]"
                            >
                              {st}
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Handover Readiness Records */}
      <div className="space-y-3">
        {handoverRecords.map((h) => (
          <div
            key={h.id}
            className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono font-semibold text-[var(--aja-primary)]">
                  {h.handoverRef}
                </span>{' '}
                {h.plotNumber ? `· Plot ${h.plotNumber} (${h.customerName})` : '· Project Readiness'}
              </div>
              <span className="font-mono font-semibold">{h.status}</span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  ['infrastructureVerified', 'Infrastructure Verified'],
                  ['openCriticalSnagsZero', 'Zero Critical Snags'],
                  ['documentsPackReady', 'Handover Pack Ready'],
                  ['siteBoundaryDemarcated', 'Boundary Demarcated'],
                ] as const
              ).map(([field, label]) => (
                <label
                  key={field}
                  className="flex items-center gap-2 rounded border border-[var(--aja-border)] px-2.5 py-2"
                >
                  <input
                    type="checkbox"
                    disabled={h.status === 'HANDED_OVER' || !capabilities.canManageQualityInspections}
                    checked={h[field]}
                    onChange={(e) =>
                      saveHandoverChecklist({
                        handoverId: h.id,
                        infrastructureVerified:
                          field === 'infrastructureVerified'
                            ? e.target.checked
                            : h.infrastructureVerified,
                        openCriticalSnagsZero:
                          field === 'openCriticalSnagsZero'
                            ? e.target.checked
                            : h.openCriticalSnagsZero,
                        documentsPackReady:
                          field === 'documentsPackReady' ? e.target.checked : h.documentsPackReady,
                        siteBoundaryDemarcated:
                          field === 'siteBoundaryDemarcated'
                            ? e.target.checked
                            : h.siteBoundaryDemarcated,
                      })
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            {h.status !== 'HANDED_OVER' && capabilities.canSignOffQualityAndHandover && (
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    const res = signOffHandover(h.id);
                    setFeedback(
                      res.ok
                        ? {
                            tone: 'ok',
                            text: `${h.handoverRef} signed off HANDED_OVER without mutating booking or financial ledgers.`,
                          }
                        : { tone: 'err', text: res.error ?? 'Handover sign-off blocked.' }
                    );
                  }}
                  className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  Executive Handover Sign-Off
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
