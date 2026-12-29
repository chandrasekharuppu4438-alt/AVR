import { Member, UserRole, Venture } from '../../types/aja';
import {
  OperationsActionResult,
  ProjectCategory,
  ProjectLifecycleStage,
  ProjectPriority,
  RealEstateProject,
} from '../../types/operations';
import {
  checkExecutiveApprovalGuard,
  getOperationsCapabilities,
} from './operationsPermissions';

/**
 * Authoritative 12-stage Real Estate Project Lifecycle Transition Matrix.
 * Preserves strict separation from venture status, plot availability, and booking status.
 */
export const ALLOWED_PROJECT_TRANSITIONS: Record<ProjectLifecycleStage, ProjectLifecycleStage[]> = {
  INITIATION: ['LAND_DUE_DILIGENCE', 'ON_HOLD', 'CANCELLED'],
  LAND_DUE_DILIGENCE: ['PLANNING', 'ON_HOLD', 'CANCELLED'],
  PLANNING: ['APPROVAL_PENDING', 'ON_HOLD', 'CANCELLED'],
  APPROVAL_PENDING: ['APPROVED', 'PLANNING', 'ON_HOLD', 'CANCELLED'],
  APPROVED: ['DEVELOPMENT', 'ON_HOLD', 'CANCELLED'],
  DEVELOPMENT: ['INFRASTRUCTURE_EXECUTION', 'ON_HOLD', 'CANCELLED'],
  INFRASTRUCTURE_EXECUTION: ['QUALITY_INSPECTION', 'ON_HOLD', 'CANCELLED'],
  QUALITY_INSPECTION: ['READY_FOR_HANDOVER', 'INFRASTRUCTURE_EXECUTION', 'ON_HOLD'],
  READY_FOR_HANDOVER: ['COMPLETED', 'QUALITY_INSPECTION', 'ON_HOLD'],
  COMPLETED: [],
  ON_HOLD: [
    'INITIATION',
    'LAND_DUE_DILIGENCE',
    'PLANNING',
    'APPROVAL_PENDING',
    'APPROVED',
    'DEVELOPMENT',
    'INFRASTRUCTURE_EXECUTION',
    'QUALITY_INSPECTION',
    'READY_FOR_HANDOVER',
    'CANCELLED',
  ],
  CANCELLED: [],
};

const EXECUTIVE_ONLY_TARGET_STAGES: ProjectLifecycleStage[] = [
  'APPROVED',
  'COMPLETED',
  'CANCELLED',
];

export interface CreateProjectInput {
  name: string;
  ventureId: string;
  category: ProjectCategory;
  description: string;
  location: string;
  siteAddress: string;
  projectManagerMemberId: string;
  department: string;
  plannedStartDate: string;
  targetCompletionDate: string;
  priority: ProjectPriority;
  objectives: string[];
  actorMemberId: string;
  actorRole: UserRole;
  ventures: Venture[];
  members: Member[];
  existingProjects: RealEstateProject[];
}

export function createRealEstateProject(
  input: CreateProjectInput
): OperationsActionResult<RealEstateProject> {
  const cap = getOperationsCapabilities(input.actorRole);
  if (!cap.canCreateProject) {
    return { ok: false, error: 'Your role is not authorized to create development projects.' };
  }

  if (!input.name || input.name.trim().length < 4) {
    return { ok: false, error: 'Project name must be at least 4 characters.' };
  }

  const venture = input.ventures.find((v) => v.id === input.ventureId);
  if (!venture) {
    return { ok: false, error: 'Selected parent venture reference does not exist.' };
  }

  const manager = input.members.find((m) => m.memberId === input.projectManagerMemberId);
  if (!manager) {
    return { ok: false, error: 'Assigned project manager was not found in the directory.' };
  }

  if (!input.plannedStartDate || !input.targetCompletionDate) {
    return { ok: false, error: 'Planned start and target completion dates are required.' };
  }
  if (input.targetCompletionDate < input.plannedStartDate) {
    return { ok: false, error: 'Target completion date cannot precede planned start date.' };
  }

  const now = new Date().toISOString();
  const projectId = `PRJ-${String(101 + input.existingProjects.length).padStart(4, '0')}`;

  const project: RealEstateProject = {
    id: `prj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    projectId,
    name: input.name.trim(),
    ventureId: venture.id,
    category: input.category,
    description: input.description.trim() || `${venture.name} operational development program.`,
    location: input.location.trim() || venture.location,
    siteAddress: input.siteAddress.trim() || `${venture.location}, ${venture.district}`,
    projectManagerMemberId: manager.memberId,
    projectManagerName: manager.name,
    department: input.department.trim() || 'Project Engineering & Operations',
    assignedTeamMemberIds: [manager.memberId],
    plannedStartDate: input.plannedStartDate,
    targetCompletionDate: input.targetCompletionDate,
    actualCompletionDate: null,
    status: 'INITIATION',
    priority: input.priority,
    objectives:
      input.objectives.filter((o) => o.trim().length > 0).length > 0
        ? input.objectives.map((o) => o.trim()).filter(Boolean)
        : ['Complete site due diligence, approved layout registration, and infrastructure execution.'],
    documents: [],
    approvalStatus: 'NOT_SUBMITTED',
    risks: [],
    stageHistory: [
      {
        id: `pst-${Date.now()}`,
        fromStage: 'INITIATION',
        toStage: 'INITIATION',
        reason: 'Project initiated in AJA Property Operations portfolio.',
        supportingRef: venture.ventureCode,
        actorMemberId: input.actorMemberId,
        actorName: manager.name,
        actorRole: input.actorRole,
        timestamp: now,
      },
    ],
    createdByMemberId: input.actorMemberId,
    createdAt: now,
    updatedAt: now,
  };

  return { ok: true, data: project };
}

export interface TransitionProjectStageInput {
  project: RealEstateProject;
  requestedStage: ProjectLifecycleStage;
  reason: string;
  supportingRef: string;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  /** Operational readiness signals checked for gated transitions */
  dueDiligenceApproved?: boolean;
  hasApprovedLayout?: boolean;
  openCriticalSnagsCount?: number;
}

/**
 * Authoritative 12-stage transition validator.
 * Validates current state, requested state, actor permission, required approvals,
 * mandatory supporting info, and transition reason.
 * NEVER mutates venture status, plot availability, or customer bookings.
 */
export function transitionProjectLifecycleStage(
  input: TransitionProjectStageInput
): OperationsActionResult<RealEstateProject> {
  const { project, requestedStage, reason, supportingRef, actorMemberId, actorName, actorRole } =
    input;
  const cap = getOperationsCapabilities(actorRole);

  if (!cap.canTransitionProjectStage) {
    return { ok: false, error: 'Your role cannot transition project lifecycle stages.' };
  }

  const allowedNext = ALLOWED_PROJECT_TRANSITIONS[project.status] ?? [];
  if (!allowedNext.includes(requestedStage)) {
    return {
      ok: false,
      error: `Invalid lifecycle transition: ${project.status} → ${requestedStage} is not permitted.`,
    };
  }

  if (!reason || reason.trim().length < 8) {
    return {
      ok: false,
      error: 'Transition reason is mandatory (at least 8 characters) for audit traceability.',
    };
  }

  if (!supportingRef || supportingRef.trim().length < 3) {
    return {
      ok: false,
      error: 'A supporting document or governance reference is required for lifecycle transitions.',
    };
  }

  if (EXECUTIVE_ONLY_TARGET_STAGES.includes(requestedStage)) {
    const auth = checkExecutiveApprovalGuard({
      role: actorRole,
      actorMemberId,
      submitterMemberId: project.createdByMemberId,
      actionLabel: `transition project to ${requestedStage}`,
      allowedFlag: cap.canApproveProjectStage,
    });
    if (!auth.allowed) {
      return { ok: false, error: auth.reason };
    }
  }

  if (requestedStage === 'APPROVED' && input.dueDiligenceApproved === false) {
    return {
      ok: false,
      error:
        'Cannot move project to APPROVED before authorized due-diligence completion review is recorded.',
    };
  }

  if (requestedStage === 'DEVELOPMENT' && input.hasApprovedLayout === false) {
    return {
      ok: false,
      error: 'Cannot begin DEVELOPMENT without at least one APPROVED layout version on record.',
    };
  }

  if (
    (requestedStage === 'READY_FOR_HANDOVER' || requestedStage === 'COMPLETED') &&
    (input.openCriticalSnagsCount ?? 0) > 0
  ) {
    return {
      ok: false,
      error: `Cannot move to ${requestedStage}: ${input.openCriticalSnagsCount} open CRITICAL quality snag(s) must be closed first.`,
    };
  }

  const now = new Date().toISOString();
  const nextApprovalStatus =
    requestedStage === 'APPROVAL_PENDING'
      ? 'PENDING_APPROVAL'
      : requestedStage === 'APPROVED'
      ? 'APPROVED'
      : requestedStage === 'CANCELLED'
      ? 'REJECTED'
      : project.approvalStatus;

  const updated: RealEstateProject = {
    ...project,
    status: requestedStage,
    approvalStatus: nextApprovalStatus,
    approvedByMemberId: requestedStage === 'APPROVED' ? actorMemberId : project.approvedByMemberId,
    approvedAt: requestedStage === 'APPROVED' ? now : project.approvedAt,
    actualCompletionDate:
      requestedStage === 'COMPLETED' ? now.slice(0, 10) : project.actualCompletionDate,
    stageHistory: [
      {
        id: `pst-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        fromStage: project.status,
        toStage: requestedStage,
        reason: reason.trim(),
        supportingRef: supportingRef.trim(),
        actorMemberId,
        actorName,
        actorRole,
        timestamp: now,
      },
      ...project.stageHistory,
    ],
    updatedAt: now,
  };

  return { ok: true, data: updated };
}

/**
 * Deterministically derives baseline operational projects from existing AJA ventures
 * without modifying venture status, plot inventory, or customer bookings.
 */
export function buildBaselineProjectsFromVentures(
  ventures: Venture[],
  members: Member[]
): RealEstateProject[] {
  const defaultMgr = members.find((m) => m.role === 'MANAGER') ?? members[0];
  return ventures.map((v, idx) => {
    const stage: ProjectLifecycleStage =
      v.status === 'PRE_LAUNCH'
        ? 'PLANNING'
        : v.status === 'COMPLETED'
        ? 'READY_FOR_HANDOVER'
        : idx === 0
        ? 'INFRASTRUCTURE_EXECUTION'
        : 'DEVELOPMENT';

    return {
      id: `prj-base-${v.id}`,
      projectId: `PRJ-${String(101 + idx).padStart(4, '0')}`,
      name: `${v.name} — Phase 1 Development`,
      ventureId: v.id,
      category: 'PLOTTED_DEVELOPMENT',
      description: v.description,
      location: v.location,
      siteAddress: `${v.location}, ${v.district}, ${v.state}`,
      projectManagerMemberId: defaultMgr?.memberId ?? 'AJA000006',
      projectManagerName: defaultMgr?.name ?? 'Operations Manager',
      department: 'Venture Engineering & Site Operations',
      assignedTeamMemberIds: [defaultMgr?.memberId ?? 'AJA000006'],
      plannedStartDate: v.launchDate,
      targetCompletionDate: '2027-06-30',
      actualCompletionDate: null,
      status: stage,
      priority: idx === 0 ? 'HIGH' : 'MEDIUM',
      objectives: [
        `Deliver ${v.totalAcres}-acre masterplan utilities, BT roads, and stormwater network`,
        `Maintain AP RERA (${v.reraNumber}) aligned operational documentation`,
      ],
      documents: [
        {
          id: `doc-base-${v.id}`,
          title: `${v.ventureCode} Operational Charter`,
          category: 'PROJECT_CHARTER',
          storageRef: `private/workspaces/default/projects/${v.id}/charter.pdf`,
          restrictedToLeadership: false,
          uploadedBy: defaultMgr?.name ?? 'Operations Desk',
          uploadedAt: `${v.launchDate}T09:00:00.000Z`,
        },
      ],
      approvalStatus: stage === 'PLANNING' ? 'NOT_SUBMITTED' : 'APPROVED',
      approvedByMemberId: stage === 'PLANNING' ? undefined : 'AJA000001',
      approvedAt: stage === 'PLANNING' ? undefined : `${v.launchDate}T12:00:00.000Z`,
      risks: [],
      stageHistory: [
        {
          id: `pst-base-${v.id}`,
          fromStage: 'INITIATION',
          toStage: stage,
          reason: 'Baseline operational lifecycle hydrated from existing venture portfolio.',
          supportingRef: v.reraNumber,
          actorMemberId: 'AJA000001',
          actorName: 'Chairman Office',
          actorRole: 'CHAIRMAN',
          timestamp: `${v.launchDate}T09:00:00.000Z`,
        },
      ],
      createdByMemberId: 'AJA000001',
      createdAt: `${v.launchDate}T09:00:00.000Z`,
      updatedAt: `${v.launchDate}T09:00:00.000Z`,
    };
  });
}
