import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, FolderKanban, Plus, ShieldAlert } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useOperationsStore } from '../../../context/OperationsContext';
import { ALLOWED_PROJECT_TRANSITIONS } from '../../../lib/operations/projectLifecycleService';
import { calculateWeightedProjectCompletion } from '../../../lib/operations/milestoneTrackingService';
import { PROJECT_LIFECYCLE_STAGES } from '../../../lib/operations/operationsFirestoreConfig';
import {
  ProjectCategory,
  ProjectLifecycleStage,
  ProjectPriority,
} from '../../../types/operations';

export const ProjectPortfolioPanel: React.FC = () => {
  const { ventures, members } = useAjaStore();
  const {
    capabilities,
    projects,
    milestones,
    createProject,
    transitionProjectStage,
  } = useOperationsStore();

  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id ?? '');
  const [showCreate, setShowCreate] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Create form state
  const [name, setName] = useState('');
  const [ventureId, setVentureId] = useState(ventures[0]?.id ?? '');
  const [category, setCategory] = useState<ProjectCategory>('PLOTTED_DEVELOPMENT');
  const [priority, setPriority] = useState<ProjectPriority>('HIGH');
  const [projectManagerMemberId, setProjectManagerMemberId] = useState(
    members.find((m) => m.role === 'MANAGER')?.memberId ?? members[0]?.memberId ?? ''
  );
  const [plannedStartDate, setPlannedStartDate] = useState('2026-07-01');
  const [targetCompletionDate, setTargetCompletionDate] = useState('2027-06-30');
  const [description, setDescription] = useState('');

  // Transition form state
  const [nextStage, setNextStage] = useState<ProjectLifecycleStage | ''>('');
  const [transitionReason, setTransitionReason] = useState('');
  const [supportingRef, setSupportingRef] = useState('');

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (stageFilter !== 'ALL' && p.status !== stageFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.projectId.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q)
      );
    });
  }, [projects, stageFilter, search]);

  const activeProject =
    projects.find((p) => p.id === selectedProjectId) ?? filteredProjects[0] ?? projects[0] ?? null;

  const allowedTransitions = activeProject
    ? ALLOWED_PROJECT_TRANSITIONS[activeProject.status] ?? []
    : [];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createProject({
      name,
      ventureId,
      category,
      description,
      location: ventures.find((v) => v.id === ventureId)?.location ?? '',
      siteAddress: '',
      projectManagerMemberId,
      department: 'Venture Engineering & Operations',
      plannedStartDate,
      targetCompletionDate,
      priority,
      objectives: [description || 'Execute governed land, layout, and infrastructure lifecycle.'],
    });
    if (res.ok && res.data) {
      setFeedback({ tone: 'ok', text: `Created project ${res.data.projectId} in INITIATION stage.` });
      setSelectedProjectId(res.data.id);
      setName('');
      setDescription('');
      setShowCreate(false);
    } else {
      setFeedback({ tone: 'err', text: res.error ?? 'Unable to create project.' });
    }
  };

  const handleTransition = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !nextStage) return;
    const res = transitionProjectStage({
      projectId: activeProject.id,
      requestedStage: nextStage,
      reason: transitionReason,
      supportingRef,
    });
    if (res.ok && res.data) {
      setFeedback({
        tone: 'ok',
        text: `${res.data.projectId} transitioned to ${res.data.status}. Venture, plot, and booking statuses remain untouched.`,
      });
      setNextStage('');
      setTransitionReason('');
      setSupportingRef('');
    } else {
      setFeedback({ tone: 'err', text: res.error ?? 'Transition rejected.' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] pb-4">
        <div>
          <h3 className="text-base font-semibold text-[var(--aja-text)]">
            10.1 Real Estate Project Portfolio & 12-Stage Lifecycle
          </h3>
          <p className="text-xs text-[var(--aja-text-muted)]">
            Governed operational lifecycle separated cleanly from venture discovery status, plot inventory, and customer bookings.
          </p>
        </div>
        {capabilities.canCreateProject && (
          <button
            type="button"
            onClick={() => setShowCreate((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-primary)] px-3 py-2 text-xs font-medium text-white hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            {showCreate ? 'Close Form' : 'Initiate Project'}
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

      {showCreate && capabilities.canCreateProject && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 md:grid-cols-3"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Project Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Amaravati Crest — Phase 2 Infrastructure"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Parent Venture
            </label>
            <select
              value={ventureId}
              onChange={(e) => setVentureId(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
            >
              {ventures.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.ventureCode} — {v.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Project Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ProjectCategory)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
            >
              <option value="PLOTTED_DEVELOPMENT">Plotted Development</option>
              <option value="VILLA_COMMUNITY">Villa Community</option>
              <option value="MIXED_USE_LAYOUT">Mixed-Use Layout</option>
              <option value="INFRASTRUCTURE_UPGRADE">Infrastructure Upgrade</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Project Manager
            </label>
            <select
              value={projectManagerMemberId}
              onChange={(e) => setProjectManagerMemberId(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
            >
              {members.map((m) => (
                <option key={m.memberId} value={m.memberId}>
                  {m.name} ({m.memberId})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Planned Start
            </label>
            <input
              type="date"
              required
              value={plannedStartDate}
              onChange={(e) => setPlannedStartDate(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Target Completion
            </label>
            <input
              type="date"
              required
              value={targetCompletionDate}
              onChange={(e) => setTargetCompletionDate(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as ProjectPriority)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
            >
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Operational Scope & Objective
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Primary infrastructure deliverables and engineering charter"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
            />
          </div>
          <div className="flex justify-end md:col-span-3">
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-primary)] px-4 py-1.5 text-xs font-medium text-white hover:opacity-90"
            >
              Create Project Record
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search project ID, name, or location..."
          className="w-64 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs text-[var(--aja-text)]"
        />
        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
        >
          <option value="ALL">All 12 Lifecycle Stages</option>
          {PROJECT_LIFECYCLE_STAGES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <span className="ml-auto font-mono text-xs tabular-nums text-[var(--aja-text-muted)]">
          Showing {filteredProjects.length} of {projects.length} projects
        </span>
      </div>

      {/* Portfolio Table */}
      <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-muted)] text-[11px] uppercase tracking-wide text-[var(--aja-text-muted)]">
            <tr>
              <th className="px-3 py-2.5">Project</th>
              <th className="px-3 py-2.5">Lifecycle Stage</th>
              <th className="px-3 py-2.5">Manager</th>
              <th className="px-3 py-2.5">Schedule</th>
              <th className="px-3 py-2.5 text-right">Weighted Progress</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--aja-border)]">
            {filteredProjects.map((p) => {
              const pMs = milestones.filter((m) => m.projectId === p.id);
              const pct = calculateWeightedProjectCompletion(pMs);
              const selected = activeProject?.id === p.id;
              return (
                <tr
                  key={p.id}
                  onClick={() => {
                    setSelectedProjectId(p.id);
                    setNextStage('');
                  }}
                  className={`cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[var(--aja-primary)]/10'
                      : 'hover:bg-[var(--aja-surface-muted)]/60'
                  }`}
                >
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <FolderKanban className="h-3.5 w-3.5 text-[var(--aja-primary)]" />
                      <div>
                        <div className="font-medium text-[var(--aja-text)]">{p.name}</div>
                        <div className="font-mono text-[11px] text-[var(--aja-text-muted)]">
                          {p.projectId} · {p.location}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="font-mono text-[11px] font-medium text-[var(--aja-text)]">
                      {p.status}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-[var(--aja-text-muted)]">
                    {p.projectManagerName}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-[var(--aja-text-muted)]">
                    {p.plannedStartDate} → {p.targetCompletionDate}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[var(--aja-text)]">
                    {pct}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Selected Project Lifecycle Governance Panel */}
      {activeProject && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
            <h4 className="text-sm font-semibold text-[var(--aja-text)]">
              Governed Stage Transition — {activeProject.projectId}
            </h4>
            <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
              Current Stage:{' '}
              <span className="font-mono font-semibold text-[var(--aja-text)]">
                {activeProject.status}
              </span>{' '}
              · Approval:{' '}
              <span className="font-mono text-[var(--aja-text)]">
                {activeProject.approvalStatus}
              </span>
            </p>

            {capabilities.canTransitionProjectStage ? (
              allowedTransitions.length > 0 ? (
                <form onSubmit={handleTransition} className="mt-3 space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
                      Target Stage (Authoritative Matrix)
                    </label>
                    <select
                      required
                      value={nextStage}
                      onChange={(e) => setNextStage(e.target.value as ProjectLifecycleStage)}
                      className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)]"
                    >
                      <option value="">Select allowed next stage...</option>
                      {allowedTransitions.map((st) => (
                        <option key={st} value={st}>
                          {activeProject.status} → {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
                      Supporting Governance / Document Ref
                    </label>
                    <input
                      type="text"
                      required
                      value={supportingRef}
                      onChange={(e) => setSupportingRef(e.target.value)}
                      placeholder="e.g., BOARD-MIN-2026-09 or RERA-AP-FILE-14"
                      className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
                      Audit Reason (min 8 characters)
                    </label>
                    <input
                      type="text"
                      required
                      value={transitionReason}
                      onChange={(e) => setTransitionReason(e.target.value)}
                      placeholder="Explain operational readiness or executive sign-off basis"
                      className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-primary)] px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90"
                  >
                    Execute Stage Transition <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </form>
              ) : (
                <p className="mt-3 text-xs text-[var(--aja-text-muted)]">
                  This project is in a terminal lifecycle state ({activeProject.status}).
                </p>
              )
            ) : (
              <p className="mt-3 text-xs text-[var(--aja-text-muted)]">
                Read-only role: lifecycle transitions require Manager, Senior Management, or Chairman authority.
              </p>
            )}
          </div>

          <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
            <h4 className="text-sm font-semibold text-[var(--aja-text)]">
              Stage Transition Audit History ({activeProject.stageHistory.length})
            </h4>
            <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
              {activeProject.stageHistory.map((log) => (
                <div
                  key={log.id}
                  className="border-b border-[var(--aja-border)] pb-2 text-xs last:border-b-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-medium text-[var(--aja-text)]">
                      {log.fromStage} → {log.toStage}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--aja-text-muted)]">
                      {log.timestamp.slice(0, 10)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[var(--aja-text-muted)]">{log.reason}</p>
                  <p className="font-mono text-[10px] text-[var(--aja-text-muted)]">
                    Ref: {log.supportingRef} · Actor: {log.actorName} ({log.actorRole})
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
