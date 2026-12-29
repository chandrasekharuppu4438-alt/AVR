import { Member, UserRole } from '../../types/aja';
import {
  MilestoneCategory,
  MilestoneStatus,
  OperationsActionResult,
  ProjectMilestone,
  RealEstateProject,
} from '../../types/operations';
import {
  checkExecutiveApprovalGuard,
  getOperationsCapabilities,
} from './operationsPermissions';

export interface CreateMilestoneInput {
  projectId: string;
  category: MilestoneCategory;
  title: string;
  description: string;
  responsibleMemberId: string;
  assignedVendorId?: string | null;
  plannedStart: string;
  plannedCompletion: string;
  weight: number;
  dependencyMilestoneIds?: string[];
  actorRole: UserRole;
  members: Member[];
  existingMilestones: ProjectMilestone[];
}

function hasDependencyCycle(
  startId: string,
  dependencyIds: string[],
  existingMilestones: ProjectMilestone[]
): boolean {
  const byId = new Map(existingMilestones.map((m) => [m.id, m]));
  const visited = new Set<string>();
  const stack = [...dependencyIds];

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === startId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const node = byId.get(current);
    if (node) {
      for (const dep of node.dependencyMilestoneIds) {
        stack.push(dep);
      }
    }
  }
  return false;
}

export function createProjectMilestone(
  input: CreateMilestoneInput
): OperationsActionResult<ProjectMilestone> {
  const cap = getOperationsCapabilities(input.actorRole);
  if (!cap.canManageMilestones) {
    return { ok: false, error: 'Your role is not authorized to create project milestones.' };
  }

  if (!input.title || input.title.trim().length < 4) {
    return { ok: false, error: 'Milestone title must be at least 4 characters.' };
  }

  if (!Number.isFinite(input.weight) || input.weight <= 0 || input.weight > 100) {
    return {
      ok: false,
      error: 'Milestone weight must be a positive number between 1 and 100.',
    };
  }

  if (!input.plannedStart || !input.plannedCompletion) {
    return { ok: false, error: 'Planned start and planned completion dates are required.' };
  }

  if (input.plannedCompletion < input.plannedStart) {
    return { ok: false, error: 'Planned completion date cannot precede planned start date.' };
  }

  const responsible = input.members.find((m) => m.memberId === input.responsibleMemberId);
  if (!responsible) {
    return { ok: false, error: 'Responsible team member was not found.' };
  }

  const newId = `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const deps = (input.dependencyMilestoneIds ?? []).filter(Boolean);

  for (const depId of deps) {
    const dep = input.existingMilestones.find(
      (m) => m.id === depId && m.projectId === input.projectId
    );
    if (!dep) {
      return {
        ok: false,
        error: `Dependency milestone ${depId} does not belong to this project.`,
      };
    }
  }

  if (hasDependencyCycle(newId, deps, input.existingMilestones)) {
    return { ok: false, error: 'Circular milestone dependency detected.' };
  }

  const milestone: ProjectMilestone = {
    id: newId,
    milestoneId: `MS-${String(101 + input.existingMilestones.length).padStart(4, '0')}`,
    projectId: input.projectId,
    category: input.category,
    title: input.title.trim(),
    description: input.description.trim() || `${input.title.trim()} execution workstream.`,
    responsibleMemberId: responsible.memberId,
    responsibleName: responsible.name,
    assignedVendorId: input.assignedVendorId ?? null,
    plannedStart: input.plannedStart,
    plannedCompletion: input.plannedCompletion,
    actualStart: null,
    actualCompletion: null,
    weight: Math.round(input.weight * 100) / 100,
    progressPercent: 0,
    status: 'PLANNED',
    dependencyMilestoneIds: deps,
    evidenceRefs: [],
    approvalHistory: [],
    delayReason: null,
  };

  return { ok: true, data: milestone };
}

export interface UpdateMilestoneProgressInput {
  milestone: ProjectMilestone;
  status: Exclude<MilestoneStatus, 'COMPLETED'>;
  progressPercent: number;
  delayReason?: string | null;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  note?: string;
}

export function updateMilestoneProgress(
  input: UpdateMilestoneProgressInput
): OperationsActionResult<ProjectMilestone> {
  const cap = getOperationsCapabilities(input.actorRole);
  if (!cap.canManageMilestones) {
    return { ok: false, error: 'Your role cannot update milestone progress.' };
  }

  if (input.milestone.status === 'COMPLETED') {
    return {
      ok: false,
      error: 'Completed and verified milestones cannot be reverted via progress updates.',
    };
  }

  if (!Number.isFinite(input.progressPercent) || input.progressPercent < 0 || input.progressPercent > 99) {
    return {
      ok: false,
      error:
        'Work-in-progress percentage must be between 0 and 99. Use evidence submission and executive verification to reach 100% COMPLETED.',
    };
  }

  const now = new Date().toISOString();
  const updated: ProjectMilestone = {
    ...input.milestone,
    status: input.status,
    progressPercent: Math.round(input.progressPercent),
    actualStart:
      input.status === 'IN_PROGRESS' && !input.milestone.actualStart
        ? now.slice(0, 10)
        : input.milestone.actualStart,
    delayReason:
      input.delayReason !== undefined
        ? input.delayReason?.trim() || null
        : input.milestone.delayReason,
    approvalHistory: [
      {
        id: `msa-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        action: 'STATUS_UPDATED',
        actorMemberId: input.actorMemberId,
        actorName: input.actorName,
        actorRole: input.actorRole,
        note:
          input.note?.trim() ||
          `Updated status to ${input.status} (${Math.round(input.progressPercent)}%).`,
        timestamp: now,
      },
      ...input.milestone.approvalHistory,
    ],
  };

  return { ok: true, data: updated };
}

export interface SubmitMilestoneEvidenceInput {
  milestone: ProjectMilestone;
  evidenceRef: string;
  note: string;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
}

export function submitMilestoneEvidence(
  input: SubmitMilestoneEvidenceInput
): OperationsActionResult<ProjectMilestone> {
  const cap = getOperationsCapabilities(input.actorRole);
  if (!cap.canManageMilestones) {
    return { ok: false, error: 'Your role cannot submit milestone verification evidence.' };
  }

  if (input.milestone.status === 'COMPLETED' || input.milestone.status === 'CANCELLED') {
    return {
      ok: false,
      error: `Cannot submit evidence for a milestone in ${input.milestone.status} status.`,
    };
  }

  if (!input.evidenceRef || input.evidenceRef.trim().length < 4) {
    return {
      ok: false,
      error: 'Supporting evidence reference (photo log, engineer sign-off, or site report ref) is required.',
    };
  }

  const now = new Date().toISOString();
  const ref = input.evidenceRef.trim();
  const existingRefs = input.milestone.evidenceRefs.includes(ref)
    ? input.milestone.evidenceRefs
    : [...input.milestone.evidenceRefs, ref];

  const updated: ProjectMilestone = {
    ...input.milestone,
    status: 'UNDER_REVIEW',
    progressPercent: Math.max(input.milestone.progressPercent, 90),
    actualStart: input.milestone.actualStart ?? now.slice(0, 10),
    evidenceRefs: existingRefs,
    approvalHistory: [
      {
        id: `msa-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        action: 'SUBMITTED_EVIDENCE',
        actorMemberId: input.actorMemberId,
        actorName: input.actorName,
        actorRole: input.actorRole,
        note: input.note.trim() || `Submitted verification evidence: ${ref}`,
        timestamp: now,
      },
      ...input.milestone.approvalHistory,
    ],
  };

  return { ok: true, data: updated };
}

export interface VerifyMilestoneCompletionInput {
  milestone: ProjectMilestone;
  allProjectMilestones: ProjectMilestone[];
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  verificationNote: string;
}

/**
 * Enforces evidence-gated, dependency-checked, executive-verified milestone completion.
 * NEVER auto-completes dependent milestones.
 */
export function verifyAndCompleteMilestone(
  input: VerifyMilestoneCompletionInput
): OperationsActionResult<ProjectMilestone> {
  const cap = getOperationsCapabilities(input.actorRole);
  const lastSubmission = input.milestone.approvalHistory.find(
    (entry) => entry.action === 'SUBMITTED_EVIDENCE'
  );

  const auth = checkExecutiveApprovalGuard({
    role: input.actorRole,
    actorMemberId: input.actorMemberId,
    submitterMemberId: lastSubmission?.actorMemberId ?? input.milestone.responsibleMemberId,
    actionLabel: 'verify and complete a project milestone',
    allowedFlag: cap.canVerifyMilestoneCompletion,
  });
  if (!auth.allowed) {
    return { ok: false, error: auth.reason };
  }

  if (input.milestone.status === 'COMPLETED') {
    return { ok: false, error: 'Milestone is already verified and completed.' };
  }
  if (input.milestone.status === 'CANCELLED') {
    return { ok: false, error: 'Cancelled milestones cannot be marked completed.' };
  }

  if (input.milestone.evidenceRefs.length === 0) {
    return {
      ok: false,
      error:
        'Evidence gate blocked completion: at least one supporting site inspection or completion evidence reference must be submitted first.',
    };
  }

  const byId = new Map(input.allProjectMilestones.map((m) => [m.id, m]));
  const incompleteDeps = input.milestone.dependencyMilestoneIds
    .map((depId) => byId.get(depId))
    .filter((dep) => !dep || dep.status !== 'COMPLETED');

  if (incompleteDeps.length > 0) {
    const names = incompleteDeps.map((d) => d?.title ?? 'Missing dependency').join(', ');
    return {
      ok: false,
      error: `Dependency gate blocked completion: prerequisite milestone(s) not yet COMPLETED (${names}).`,
    };
  }

  const now = new Date().toISOString();
  const updated: ProjectMilestone = {
    ...input.milestone,
    status: 'COMPLETED',
    progressPercent: 100,
    actualStart: input.milestone.actualStart ?? now.slice(0, 10),
    actualCompletion: now.slice(0, 10),
    approvalHistory: [
      {
        id: `msa-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        action: 'VERIFIED_COMPLETED',
        actorMemberId: input.actorMemberId,
        actorName: input.actorName,
        actorRole: input.actorRole,
        note:
          input.verificationNote.trim() ||
          `Verified completion against ${input.milestone.evidenceRefs.length} evidence reference(s).`,
        timestamp: now,
      },
      ...input.milestone.approvalHistory,
    ],
  };

  return { ok: true, data: updated };
}

/**
 * Deterministic weighted project completion formula.
 * Uses explicit numeric milestone weights; excludes CANCELLED milestones.
 * Returns 0 cleanly when no active milestones exist (never fabricates completion).
 */
export function calculateWeightedProjectCompletion(milestones: ProjectMilestone[]): number {
  const active = milestones.filter((m) => m.status !== 'CANCELLED' && m.weight > 0);
  if (active.length === 0) return 0;

  let totalWeight = 0;
  let weightedSum = 0;
  for (const m of active) {
    const effective = m.status === 'COMPLETED' ? 100 : Math.min(99, Math.max(0, m.progressPercent));
    totalWeight += m.weight;
    weightedSum += m.weight * effective;
  }

  if (totalWeight <= 0) return 0;
  return Math.round((weightedSum / totalWeight) * 10) / 10;
}

export function getDelayedAndUpcomingMilestones(
  milestones: ProjectMilestone[],
  asOfDate: string = new Date().toISOString().slice(0, 10),
  upcomingWindowDays: number = 45
): { delayed: ProjectMilestone[]; upcoming: ProjectMilestone[] } {
  const baseMs = new Date(`${asOfDate}T00:00:00.000Z`).getTime();
  const windowEnd = new Date(baseMs + upcomingWindowDays * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const delayed: ProjectMilestone[] = [];
  const upcoming: ProjectMilestone[] = [];

  for (const m of milestones) {
    if (m.status === 'COMPLETED' || m.status === 'CANCELLED') continue;
    if (m.plannedCompletion < asOfDate) {
      delayed.push(m);
    } else if (m.plannedCompletion >= asOfDate && m.plannedCompletion <= windowEnd) {
      upcoming.push(m);
    }
  }

  delayed.sort((a, b) => a.plannedCompletion.localeCompare(b.plannedCompletion));
  upcoming.sort((a, b) => a.plannedCompletion.localeCompare(b.plannedCompletion));

  return { delayed, upcoming };
}

/**
 * Hydrates realistic baseline infrastructure milestones for baseline venture projects
 * using explicit weights and verified dependencies. Never fabricates completion on unstarted projects.
 */
export function buildBaselineMilestones(
  projects: RealEstateProject[],
  members: Member[]
): ProjectMilestone[] {
  const manager = members.find((m) => m.role === 'MANAGER') ?? members[0];
  const respId = manager?.memberId ?? 'AJA000006';
  const respName = manager?.name ?? 'Operations Manager';
  const result: ProjectMilestone[] = [];
  let seq = 101;

  for (const prj of projects) {
    const isExecuting =
      prj.status === 'INFRASTRUCTURE_EXECUTION' ||
      prj.status === 'QUALITY_INSPECTION' ||
      prj.status === 'READY_FOR_HANDOVER';
    const isDeveloping = isExecuting || prj.status === 'DEVELOPMENT';

    const prepId = `ms-base-${prj.id}-prep`;
    const roadId = `ms-base-${prj.id}-roads`;
    const drainId = `ms-base-${prj.id}-drain`;
    const utilId = `ms-base-${prj.id}-util`;
    const finalId = `ms-base-${prj.id}-final`;

    result.push(
      {
        id: prepId,
        milestoneId: `MS-${String(seq++).padStart(4, '0')}`,
        projectId: prj.id,
        category: 'SITE_PREPARATION',
        title: 'Site Clearing, Levelling & Survey Pegging',
        description: 'Topographic levelling, corner boundary stones, and survey peg verification.',
        responsibleMemberId: respId,
        responsibleName: respName,
        assignedVendorId: null,
        plannedStart: prj.plannedStartDate,
        plannedCompletion: '2026-08-30',
        actualStart: isDeveloping ? prj.plannedStartDate : null,
        actualCompletion: isExecuting ? '2026-08-24' : null,
        weight: 15,
        progressPercent: isExecuting ? 100 : isDeveloping ? 65 : 0,
        status: isExecuting ? 'COMPLETED' : isDeveloping ? 'IN_PROGRESS' : 'PLANNED',
        dependencyMilestoneIds: [],
        evidenceRefs: isExecuting
          ? [`site-logs/${prj.projectId}/survey-pegging-signoff.pdf`]
          : [],
        approvalHistory: isExecuting
          ? [
              {
                id: `msa-base-${prj.id}-1`,
                action: 'VERIFIED_COMPLETED',
                actorMemberId: 'AJA000001',
                actorName: 'Chairman Office',
                actorRole: 'CHAIRMAN',
                note: 'Baseline site levelling verified against survey peg report.',
                timestamp: '2026-08-24T11:00:00.000Z',
              },
            ]
          : [],
        delayReason: null,
      },
      {
        id: roadId,
        milestoneId: `MS-${String(seq++).padStart(4, '0')}`,
        projectId: prj.id,
        category: 'INTERNAL_ROADS',
        title: '40ft & 33ft Internal BT Road Formation',
        description: 'Sub-base compaction, WMM laying, curbing, and bitumen top coat.',
        responsibleMemberId: respId,
        responsibleName: respName,
        assignedVendorId: null,
        plannedStart: '2026-09-01',
        plannedCompletion: '2026-12-15',
        actualStart: isExecuting ? '2026-09-05' : null,
        actualCompletion: null,
        weight: 30,
        progressPercent: isExecuting ? 60 : 0,
        status: isExecuting ? 'IN_PROGRESS' : 'PLANNED',
        dependencyMilestoneIds: [prepId],
        evidenceRefs: [],
        approvalHistory: [],
        delayReason: isExecuting ? 'Monsoon compaction curing hold on Sector B avenue.' : null,
      },
      {
        id: drainId,
        milestoneId: `MS-${String(seq++).padStart(4, '0')}`,
        projectId: prj.id,
        category: 'DRAINAGE',
        title: 'Stormwater & Culvert Drainage Network',
        description: 'RCC roadside stormwater drains connected to perimeter recharge pits.',
        responsibleMemberId: respId,
        responsibleName: respName,
        assignedVendorId: null,
        plannedStart: '2026-10-01',
        plannedCompletion: '2027-01-30',
        actualStart: isExecuting ? '2026-10-08' : null,
        actualCompletion: null,
        weight: 20,
        progressPercent: isExecuting ? 40 : 0,
        status: isExecuting ? 'IN_PROGRESS' : 'PLANNED',
        dependencyMilestoneIds: [prepId],
        evidenceRefs: [],
        approvalHistory: [],
        delayReason: null,
      },
      {
        id: utilId,
        milestoneId: `MS-${String(seq++).padStart(4, '0')}`,
        projectId: prj.id,
        category: 'ELECTRICITY_INFRASTRUCTURE',
        title: 'Underground Power, Transformers & Water Lines',
        description: 'LT/HT cable trenching, distribution transformer plinths, and HDPE water lines.',
        responsibleMemberId: respId,
        responsibleName: respName,
        assignedVendorId: null,
        plannedStart: '2027-01-15',
        plannedCompletion: '2027-04-30',
        actualStart: null,
        actualCompletion: null,
        weight: 20,
        progressPercent: 0,
        status: 'PLANNED',
        dependencyMilestoneIds: [roadId, drainId],
        evidenceRefs: [],
        approvalHistory: [],
        delayReason: null,
      },
      {
        id: finalId,
        milestoneId: `MS-${String(seq++).padStart(4, '0')}`,
        projectId: prj.id,
        category: 'FINAL_DEVELOPMENT_INSPECTION',
        title: 'Final Development Walk-Through & Snag Closure',
        description: 'End-to-end engineering walkthrough prior to handover readiness sign-off.',
        responsibleMemberId: respId,
        responsibleName: respName,
        assignedVendorId: null,
        plannedStart: '2027-05-01',
        plannedCompletion: '2027-06-15',
        actualStart: null,
        actualCompletion: null,
        weight: 15,
        progressPercent: 0,
        status: 'NOT_STARTED',
        dependencyMilestoneIds: [utilId],
        evidenceRefs: [],
        approvalHistory: [],
        delayReason: null,
      }
    );
  }

  return result;
}
