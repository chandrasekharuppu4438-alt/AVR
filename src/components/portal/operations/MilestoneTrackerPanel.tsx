import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Plus, ShieldAlert } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useOperationsStore } from '../../../context/OperationsContext';
import {
  calculateWeightedProjectCompletion,
  getDelayedAndUpcomingMilestones,
} from '../../../lib/operations/milestoneTrackingService';
import { MILESTONE_CATEGORIES } from '../../../lib/operations/operationsFirestoreConfig';
import { MilestoneCategory } from '../../../types/operations';

export const MilestoneTrackerPanel: React.FC = () => {
  const { members } = useAjaStore();
  const {
    capabilities,
    projects,
    milestones,
    addMilestone,
    updateMilestone,
    submitEvidenceForMilestone,
    verifyMilestone,
  } = useOperationsStore();

  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id ?? '');
  const [filterMode, setFilterMode] = useState<'ALL' | 'DELAYED' | 'UPCOMING'>('ALL');
  const [showAdd, setShowAdd] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [evidenceDrafts, setEvidenceDrafts] = useState<Record<string, string>>({});

  // Create milestone form
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<MilestoneCategory>('STREET_LIGHTING');
  const [weight, setWeight] = useState('15');
  const [plannedStart, setPlannedStart] = useState('2026-11-01');
  const [plannedCompletion, setPlannedCompletion] = useState('2027-02-28');
  const [dependencyId, setDependencyId] = useState('');
  const [responsibleMemberId, setResponsibleMemberId] = useState(
    members.find((m) => m.role === 'MANAGER')?.memberId ?? members[0]?.memberId ?? ''
  );

  const projectMilestones = useMemo(
    () => milestones.filter((m) => m.projectId === selectedProjectId),
    [milestones, selectedProjectId]
  );

  const weightedPct = useMemo(
    () => calculateWeightedProjectCompletion(projectMilestones),
    [projectMilestones]
  );

  const { delayed, upcoming } = useMemo(
    () => getDelayedAndUpcomingMilestones(projectMilestones),
    [projectMilestones]
  );

  const displayedMilestones =
    filterMode === 'DELAYED'
      ? delayed
      : filterMode === 'UPCOMING'
      ? upcoming
      : projectMilestones;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addMilestone({
      projectId: selectedProjectId,
      category,
      title,
      description: `${title} engineering execution milestone.`,
      responsibleMemberId,
      plannedStart,
      plannedCompletion,
      weight: Number(weight),
      dependencyMilestoneIds: dependencyId ? [dependencyId] : [],
    });
    if (res.ok && res.data) {
      setFeedback({
        tone: 'ok',
        text: `Added milestone ${res.data.milestoneId} with explicit weight ${res.data.weight}.`,
      });
      setTitle('');
      setDependencyId('');
      setShowAdd(false);
    } else {
      setFeedback({ tone: 'err', text: res.error ?? 'Could not add milestone.' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] pb-4">
        <div>
          <h3 className="text-base font-semibold text-[var(--aja-text)]">
            10.4 Project Development & Infrastructure Milestone Tracking
          </h3>
          <p className="text-xs text-[var(--aja-text-muted)]">
            Weighted completion math across 12 infrastructure categories. Milestones require evidence, satisfied dependencies, and executive verification before COMPLETED.
          </p>
        </div>
        {capabilities.canManageMilestones && (
          <button
            type="button"
            onClick={() => setShowAdd((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-primary)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            {showAdd ? 'Close Form' : 'Add Milestone'}
          </button>
        )}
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

      {/* Project Selector + Weighted Completion Bar */}
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
            Select Project
          </label>
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.projectId} — {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--aja-text)]">
              Weighted Project Completion (Explicit Weight Formula)
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums text-[var(--aja-primary)]">
              {weightedPct}%
            </span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[var(--aja-surface-muted)]">
            <div
              className="h-full rounded-full bg-[var(--aja-primary)] transition-all"
              style={{ width: `${Math.min(100, weightedPct)}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-4 font-mono text-[11px] tabular-nums text-[var(--aja-text-muted)]">
            <span>Total: {projectMilestones.length}</span>
            <span>Completed: {projectMilestones.filter((m) => m.status === 'COMPLETED').length}</span>
            <span>Delayed: {delayed.length}</span>
            <span>Upcoming (45d): {upcoming.length}</span>
          </div>
        </div>
      </div>

      {showAdd && capabilities.canManageMilestones && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 md:grid-cols-3"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Milestone Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Avenue Solar Streetlight Poles"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Infrastructure Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as MilestoneCategory)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            >
              {MILESTONE_CATEGORIES.map((c) => (
                <option key={c.category} value={c.category}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Explicit Weight (1–100)
            </label>
            <input
              type="number"
              min="1"
              max="100"
              required
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Planned Start
            </label>
            <input
              type="date"
              required
              value={plannedStart}
              onChange={(e) => setPlannedStart(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Planned Completion
            </label>
            <input
              type="date"
              required
              value={plannedCompletion}
              onChange={(e) => setPlannedCompletion(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Prerequisite Dependency (Optional)
            </label>
            <select
              value={dependencyId}
              onChange={(e) => setDependencyId(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            >
              <option value="">None</option>
              {projectMilestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.milestoneId} — {m.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Responsible Engineer
            </label>
            <select
              value={responsibleMemberId}
              onChange={(e) => setResponsibleMemberId(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            >
              {members.map((m) => (
                <option key={m.memberId} value={m.memberId}>
                  {m.name} ({m.memberId})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end justify-end md:col-span-2">
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-primary)] px-4 py-1.5 text-xs font-medium text-white"
            >
              Save Milestone
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2">
        {(['ALL', 'DELAYED', 'UPCOMING'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setFilterMode(mode)}
            className={`rounded-md border px-3 py-1 text-xs font-medium ${
              filterMode === mode
                ? 'border-[var(--aja-primary)] bg-[var(--aja-primary)] text-white'
                : 'border-[var(--aja-border)] bg-[var(--aja-surface)] text-[var(--aja-text)]'
            }`}
          >
            {mode === 'ALL'
              ? `All (${projectMilestones.length})`
              : mode === 'DELAYED'
              ? `Delayed (${delayed.length})`
              : `Upcoming (${upcoming.length})`}
          </button>
        ))}
      </div>

      {/* Gantt-Style Timeline & Action Rows */}
      <div className="space-y-3">
        {displayedMilestones.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--aja-border)] bg-[var(--aja-surface)] p-6 text-center text-xs text-[var(--aja-text-muted)]">
            No milestones match the selected filter for this project.
          </div>
        ) : (
          displayedMilestones.map((m) => {
            const depLabels = m.dependencyMilestoneIds
              .map((depId) => projectMilestones.find((x) => x.id === depId)?.milestoneId ?? depId)
              .join(', ');

            return (
              <div
                key={m.id}
                className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--aja-text)]">
                      <span className="font-mono text-[var(--aja-primary)]">{m.milestoneId}</span>
                      <span>{m.title}</span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-[var(--aja-text-muted)]">
                      {m.category} · Weight: {m.weight} · {m.plannedStart} → {m.plannedCompletion}
                      {depLabels ? ` · Depends on: ${depLabels}` : ''}
                    </div>
                    {m.delayReason && (
                      <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300">
                        <Clock className="h-3 w-3" /> Delay note: {m.delayReason}
                      </div>
                    )}
                  </div>
                  <div className="text-right font-mono text-xs">
                    <div className="font-semibold text-[var(--aja-text)]">
                      {m.status} ({m.progressPercent}%)
                    </div>
                    <div className="text-[11px] text-[var(--aja-text-muted)]">
                      Evidence refs: {m.evidenceRefs.length}
                    </div>
                  </div>
                </div>

                {/* Gantt Progress Bar */}
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--aja-surface-muted)]">
                  <div
                    className={`h-full rounded-full ${
                      m.status === 'COMPLETED'
                        ? 'bg-emerald-500'
                        : m.status === 'BLOCKED'
                        ? 'bg-rose-500'
                        : 'bg-[var(--aja-primary)]'
                    }`}
                    style={{ width: `${m.progressPercent}%` }}
                  />
                </div>

                {/* Operational Controls */}
                {m.status !== 'COMPLETED' && m.status !== 'CANCELLED' && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--aja-border)] pt-3">
                    {capabilities.canManageMilestones && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const nextPct = Math.min(90, m.progressPercent + 25);
                            const res = updateMilestone({
                              milestoneId: m.id,
                              status: 'IN_PROGRESS',
                              progressPercent: nextPct,
                            });
                            setFeedback(
                              res.ok
                                ? { tone: 'ok', text: `${m.milestoneId} updated to ${nextPct}% IN_PROGRESS.` }
                                : { tone: 'err', text: res.error ?? 'Update failed.' }
                            );
                          }}
                          className="rounded border border-[var(--aja-border)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--aja-surface-muted)]"
                        >
                          +25% Progress
                        </button>
                        <input
                          type="text"
                          value={evidenceDrafts[m.id] ?? ''}
                          onChange={(e) =>
                            setEvidenceDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))
                          }
                          placeholder="Evidence ref (e.g., site-photo-log-12.pdf)"
                          className="w-56 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1 font-mono text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const res = submitEvidenceForMilestone({
                              milestoneId: m.id,
                              evidenceRef: evidenceDrafts[m.id] ?? '',
                              note: 'Submitted site completion evidence for executive verification.',
                            });
                            setFeedback(
                              res.ok
                                ? { tone: 'ok', text: `Evidence submitted for ${m.milestoneId}; awaiting executive verification.` }
                                : { tone: 'err', text: res.error ?? 'Submission blocked.' }
                            );
                          }}
                          className="rounded border border-[var(--aja-border)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--aja-surface-muted)]"
                        >
                          Submit Evidence
                        </button>
                      </>
                    )}
                    {capabilities.canVerifyMilestoneCompletion && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = verifyMilestone({
                            milestoneId: m.id,
                            verificationNote: 'Verified site evidence and prerequisite milestones.',
                          });
                          setFeedback(
                            res.ok
                              ? { tone: 'ok', text: `${m.milestoneId} verified COMPLETED.` }
                              : { tone: 'err', text: res.error ?? 'Verification blocked.' }
                          );
                        }}
                        className="ml-auto rounded bg-emerald-600 px-3 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                      >
                        Verify & Complete
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
