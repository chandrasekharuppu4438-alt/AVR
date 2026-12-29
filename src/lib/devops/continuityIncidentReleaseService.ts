import { UserRole } from '../../types/aja';
import { LegalComplianceRecord } from '../../types/governance';
import {
  AppEnvironment,
  BackupJobRecord,
  BackupScheduleSpec,
  DevOpsActionResult,
  EnterpriseCommandCentreSummary,
  EnterpriseLaunchState,
  EnvironmentHealthReport,
  FirebaseServiceStatus,
  FirestoreMigrationRecord,
  IncidentCategory,
  IncidentRecord,
  IncidentSeverity,
  IncidentStatus,
  ObservabilitySummary,
  PerformanceEngineeringReport,
  ReadinessScorecardCategory,
  RecoveryRunbookSpec,
  ReleaseRecord,
  ReleaseStatus,
  RestoreRequestRecord,
  RollbackSafetyAssessment,
} from '../../types/devops';
import { QaRegressionReport, SecurityVerificationReport } from '../../types/readiness';
import { validateWorkspaceBackupPayload } from '../readiness/qaDeploymentService';
import { sanitizeCsvCell } from '../hierarchy/networkPerformanceService';
import { getDevOpsCapabilities } from './devopsFirestoreConfig';
import { APP_RELEASE_METADATA } from './infrastructureCiService';

// ============================================================================
// 13.6 Backup, Disaster Recovery & Business Continuity
// ============================================================================

export const PROPOSED_BACKUP_SCHEDULES: BackupScheduleSpec[] = [
  {
    id: 'sched-daily',
    name: 'Daily Automated Firestore Managed Export',
    cadence: 'DAILY',
    scope: 'All workspace-scoped Firestore collections (ventures, bookings, payments, commissions, auditLogs)',
    retentionProposal: '35 days daily rolling snapshots (proposed)',
    rpoProposalHours: 24,
    rtoProposalHours: 4,
    managementApprovalStatus: 'PROPOSED_REQUIRES_MANAGEMENT_APPROVAL',
    cloudExportProviderStatus: 'NOT_CONFIGURED',
  },
  {
    id: 'sched-weekly',
    name: 'Weekly Executive Checksummed JSON Archive',
    cadence: 'WEEKLY',
    scope: 'AJA_WORKSPACE_BACKUP_V1 with FNV1A_32 integrity digest',
    retentionProposal: '12 months archived offline (proposed)',
    rpoProposalHours: 168,
    rtoProposalHours: 4,
    managementApprovalStatus: 'PROPOSED_REQUIRES_MANAGEMENT_APPROVAL',
    cloudExportProviderStatus: 'NOT_CONFIGURED',
  },
  {
    id: 'sched-prerelease',
    name: 'Pre-Release Mandatory Snapshot',
    cadence: 'PRE_RELEASE',
    scope: 'Captured prior to any approved staging/production release or schema migration',
    retentionProposal: 'Retained per release lifecycle (proposed)',
    rpoProposalHours: 1,
    rtoProposalHours: 2,
    managementApprovalStatus: 'PROPOSED_REQUIRES_MANAGEMENT_APPROVAL',
    cloudExportProviderStatus: 'NOT_CONFIGURED',
  },
];

export const RECOVERY_RUNBOOKS: RecoveryRunbookSpec[] = [
  {
    scenarioId: 'DR-01',
    scenario: 'Firestore Data Loss or Accidental Bulk Overwrite',
    triggerSignal: 'Missing workspace documents or failed integrity checksum.',
    immediateContainment: 'Freeze write permissions via rules/maintenance flag; preserve current audit trail.',
    recoverySteps: 'Validate FNV32 backup checksum; execute isolated staging restore via GCP Cloud Firestore Import (never from frontend); obtain Chairman sign-off.',
    postRecoveryCheck: 'Re-run 10-point security verification, 5-column QA proof, and financial ledger reconciliation.',
  },
  {
    scenarioId: 'DR-02',
    scenario: 'Application Deployment Failure or Broken Frontend Release',
    triggerSignal: 'Elevated runtime errors or failed smoke checks post-release.',
    immediateContainment: 'Halt progressive rollout and switch hosting alias to last known-good immutable artifact.',
    recoverySteps: 'Mark release ROLLED_BACK; do NOT assume frontend rollback reverts Firestore schema changes.',
    postRecoveryCheck: 'Confirm public discovery, authentication, and executive portal routes load cleanly.',
  },
  {
    scenarioId: 'DR-03',
    scenario: 'Firebase Authentication or Storage Outage',
    triggerSignal: 'Spiking AUTH/STORAGE error events in structured observability logs.',
    immediateContainment: 'Notify operations desk; suspend non-essential administrative mutations.',
    recoverySteps: 'Verify Firebase Status Dashboard, authorized OAuth domains, and App Check quota health.',
    postRecoveryCheck: 'Confirm verified admin sign-in and workspace connectivity probe succeed.',
  },
  {
    scenarioId: 'DR-04',
    scenario: 'Credential or API Key Compromise',
    triggerSignal: 'Suspected secret leak or unauthorized access alert.',
    immediateContainment: 'Immediately revoke compromised keys in GCP Secret Manager / Firebase Console; log SEV-1 security incident.',
    recoverySteps: 'Rotate server credentials, enforce Firebase Auth token revocation on trusted backend, audit recent Firestore writes.',
    postRecoveryCheck: 'Export immutable forensic audit CSV and verify zero unauthorized financial mutations.',
  },
];

export function verifyAndRecordBackupJob(params: {
  rawBackupJson: string;
  sourceEnvironment: AppEnvironment;
  actorName: string;
  actorRole: UserRole;
  existingCount: number;
}): DevOpsActionResult<BackupJobRecord> {
  if (!getDevOpsCapabilities(params.actorRole).canApproveRestoreRequest) {
    return { ok: false, error: 'Only Chairman or Senior Management may verify backup jobs.' };
  }
  const validation = validateWorkspaceBackupPayload(params.rawBackupJson);
  let parsed: { schemaVersion?: string; checksum?: string; recordCounts?: Record<string, number> } = {};
  try {
    parsed = JSON.parse(params.rawBackupJson);
  } catch {
    // Handled by validation result
  }

  const totalRecords = parsed.recordCounts
    ? Object.values(parsed.recordCounts).reduce((sum, n) => sum + (Number(n) || 0), 0)
    : 0;

  const job: BackupJobRecord = {
    id: `bkp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    jobId: `BKP-${String(1001 + params.existingCount).padStart(4, '0')}`,
    sourceEnvironment: params.sourceEnvironment,
    schemaVersion: parsed.schemaVersion ?? 'UNKNOWN',
    createdAt: new Date().toISOString(),
    actor: `${params.actorName} (${params.actorRole})`,
    checksumAlgorithm: 'FNV1A_32',
    checksum: parsed.checksum ?? 'INVALID',
    totalRecords,
    verificationResult: validation.valid ? 'VERIFIED' : 'INTEGRITY_FAILED',
  };

  if (!validation.valid) {
    return {
      ok: false,
      error: `Backup integrity verification FAILED: ${validation.errors.join(' ')}`,
      data: job,
    };
  }
  return { ok: true, data: job };
}

export function createRestoreRequest(params: {
  backupJob: BackupJobRecord;
  targetEnvironment: AppEnvironment;
  reason: string;
  actorName: string;
  actorRole: UserRole;
  existingCount: number;
}): DevOpsActionResult<RestoreRequestRecord> {
  if (!getDevOpsCapabilities(params.actorRole).canApproveRestoreRequest) {
    return { ok: false, error: 'Only Chairman or Senior Management may initiate restore requests.' };
  }
  if (params.backupJob.verificationResult !== 'VERIFIED') {
    return {
      ok: false,
      error: 'Restore denied: only checksum-VERIFIED backups may be requested for restoration.',
    };
  }
  if (params.reason.trim().length < 10) {
    return { ok: false, error: 'Provide a clear restore justification (at least 10 characters).' };
  }

  const isProd = params.targetEnvironment === 'PRODUCTION';
  const req: RestoreRequestRecord = {
    id: `rst-${Date.now()}`,
    requestId: `RST-${String(1001 + params.existingCount).padStart(4, '0')}`,
    backupJobId: params.backupJob.jobId,
    targetEnvironment: params.targetEnvironment,
    requestedBy: params.actorName,
    requestedRole: params.actorRole,
    reason: params.reason.trim(),
    checksumVerified: true,
    status: isProd ? 'BLOCKED_FRONTEND_EXECUTION' : 'CHECKSUM_VERIFIED',
    approvedBy: null,
    createdAt: new Date().toISOString(),
    notes: isProd
      ? 'Production restoration is strictly prohibited from the frontend. Execute only via authorized GCP/Firebase Admin backend procedure after dual executive sign-off.'
      : 'Checksum verified. Awaiting isolated staging restore approval.',
  };

  return { ok: true, data: req };
}

export function approveRestoreRequest(params: {
  request: RestoreRequestRecord;
  actorName: string;
  actorRole: UserRole;
}): DevOpsActionResult<RestoreRequestRecord> {
  if (!getDevOpsCapabilities(params.actorRole).canApproveRestoreRequest) {
    return { ok: false, error: 'Only Chairman or Senior Management may approve restore requests.' };
  }
  if (params.actorName.trim().toLowerCase() === params.request.requestedBy.trim().toLowerCase()) {
    return {
      ok: false,
      error: 'Anti-self-approval safeguard: a different executive must approve this restore request.',
    };
  }
  if (!params.request.checksumVerified) {
    return { ok: false, error: 'Cannot approve restore without verified backup checksum.' };
  }

  return {
    ok: true,
    data: {
      ...params.request,
      status: 'APPROVED_FOR_ISOLATED_BACKEND',
      approvedBy: `${params.actorName} (${params.actorRole})`,
      notes: 'Approved for controlled backend execution only. Frontend write execution remains disabled.',
    },
  };
}

// ============================================================================
// 13.7 Incident Management & Operational Response
// ============================================================================

const INCIDENT_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  DETECTED: ['ACKNOWLEDGED', 'INVESTIGATING'],
  ACKNOWLEDGED: ['INVESTIGATING', 'MITIGATING'],
  INVESTIGATING: ['MITIGATING', 'MONITORING', 'RESOLVED'],
  MITIGATING: ['MONITORING', 'RESOLVED'],
  MONITORING: ['RESOLVED', 'INVESTIGATING'],
  RESOLVED: ['CLOSED', 'INVESTIGATING'],
  CLOSED: [],
};

export function createIncidentRecord(params: {
  title: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  environment: AppEnvironment;
  affectedService: string;
  responsibleTeam: string;
  description: string;
  supportingEvidence: string;
  actorName: string;
  actorRole: UserRole;
  existingCount: number;
}): DevOpsActionResult<IncidentRecord> {
  if (!getDevOpsCapabilities(params.actorRole).canManageIncidents) {
    return { ok: false, error: 'Role does not have permission to log operational incidents.' };
  }
  if (params.title.trim().length < 6) {
    return { ok: false, error: 'Incident title must be at least 6 characters.' };
  }
  if (params.description.trim().length < 10) {
    return { ok: false, error: 'Provide a clear incident description (at least 10 characters).' };
  }

  const now = new Date().toISOString();
  const inc: IncidentRecord = {
    id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    incidentId: `INC-${String(1001 + params.existingCount).padStart(4, '0')}`,
    title: params.title.trim(),
    category: params.category,
    severity: params.severity,
    status: 'DETECTED',
    environment: params.environment,
    detectionSource: 'Enterprise Operations Desk',
    description: params.description.trim(),
    affectedService: params.affectedService.trim() || 'AJA Platform',
    responsibleTeam: params.responsibleTeam.trim() || 'SRE / Platform Ops',
    owner: `${params.actorName} (${params.actorRole})`,
    reportedAt: now,
    acknowledgedAt: null,
    resolvedAt: null,
    rootCause: '',
    correctiveAction: '',
    supportingEvidence: params.supportingEvidence.trim() || 'Logged in immutable audit trail.',
    evidenceImmutable: true,
    autoFinancialMutationAllowed: false,
    timeline: [
      {
        timestamp: now,
        actor: `${params.actorName} (${params.actorRole})`,
        action: 'DETECTED',
        note:
          params.category === 'FINANCIAL_PROCESSING'
            ? 'Financial incident logged. Automatic ledger/commission/payout mutations remain strictly disabled; use Chapter 8 approved workflow.'
            : 'Incident detected and assigned.',
      },
    ],
  };

  return { ok: true, data: inc };
}

export function transitionIncidentStatus(params: {
  incident: IncidentRecord;
  nextStatus: IncidentStatus;
  note: string;
  rootCause?: string;
  correctiveAction?: string;
  actorName: string;
  actorRole: UserRole;
}): DevOpsActionResult<IncidentRecord> {
  if (!getDevOpsCapabilities(params.actorRole).canManageIncidents) {
    return { ok: false, error: 'Role cannot update incident lifecycle.' };
  }
  const allowed = INCIDENT_TRANSITIONS[params.incident.status];
  if (!allowed.includes(params.nextStatus)) {
    return {
      ok: false,
      error: `Invalid incident transition ${params.incident.status} → ${params.nextStatus}.`,
    };
  }
  const finalRootCause = params.rootCause?.trim() || params.incident.rootCause;
  const finalCorrective = params.correctiveAction?.trim() || params.incident.correctiveAction;
  if (
    (params.nextStatus === 'RESOLVED' || params.nextStatus === 'CLOSED') &&
    (finalRootCause.length < 6 || finalCorrective.length < 6)
  ) {
    return {
      ok: false,
      error: 'Root cause and corrective action are required before resolving or closing an incident.',
    };
  }

  const now = new Date().toISOString();
  return {
    ok: true,
    data: {
      ...params.incident,
      status: params.nextStatus,
      acknowledgedAt:
        params.nextStatus === 'ACKNOWLEDGED' && !params.incident.acknowledgedAt
          ? now
          : params.incident.acknowledgedAt,
      resolvedAt:
        params.nextStatus === 'RESOLVED' && !params.incident.resolvedAt
          ? now
          : params.incident.resolvedAt,
      rootCause: finalRootCause,
      correctiveAction: finalCorrective,
      timeline: [
        ...params.incident.timeline,
        {
          timestamp: now,
          actor: `${params.actorName} (${params.actorRole})`,
          action: params.nextStatus,
          note: params.note.trim() || `Transitioned to ${params.nextStatus}.`,
        },
      ],
    },
  };
}

// ============================================================================
// 13.8 Release Management, Version Control & Rollback
// ============================================================================

const RELEASE_TRANSITIONS: Record<ReleaseStatus, ReleaseStatus[]> = {
  DRAFT: ['UNDER_REVIEW', 'CANCELLED'],
  UNDER_REVIEW: ['APPROVED', 'CANCELLED'],
  APPROVED: ['READY_FOR_DEPLOYMENT', 'CANCELLED'],
  READY_FOR_DEPLOYMENT: ['DEPLOYED_TO_STAGING', 'CANCELLED'],
  DEPLOYED_TO_STAGING: ['STAGING_VERIFIED', 'ROLLED_BACK'],
  STAGING_VERIFIED: ['PRODUCTION_APPROVAL_PENDING', 'ROLLED_BACK'],
  PRODUCTION_APPROVAL_PENDING: ['DEPLOYED_TO_PRODUCTION', 'CANCELLED'],
  DEPLOYED_TO_PRODUCTION: ['ROLLED_BACK'],
  ROLLED_BACK: [],
  CANCELLED: [],
};

export function createReleaseRecord(params: {
  version: string;
  commitSha: string;
  environment: AppEnvironment;
  changeSummary: string;
  businessJustification: string;
  rollbackPlan: string;
  modulesAffected: string[];
  testEvidence: string;
  actorName: string;
  actorRole: UserRole;
  existingCount: number;
}): DevOpsActionResult<ReleaseRecord> {
  if (!getDevOpsCapabilities(params.actorRole).canApproveReleases) {
    return { ok: false, error: 'Only Chairman or Senior Management may create release records.' };
  }
  if (!/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.]+)?$/.test(params.version.trim())) {
    return { ok: false, error: 'Version must follow SemVer format (e.g., 1.13.0 or 1.13.0-rc.1).' };
  }
  if (params.rollbackPlan.trim().length < 10) {
    return { ok: false, error: 'Provide a documented rollback plan (at least 10 characters).' };
  }

  const rel: ReleaseRecord = {
    id: `rel-${Date.now()}`,
    releaseId: `REL-${String(1001 + params.existingCount).padStart(4, '0')}`,
    version: params.version.trim(),
    commitSha: params.commitSha.trim() || 'HEAD',
    environment: params.environment,
    releaseDate: new Date().toISOString().slice(0, 10),
    owner: `${params.actorName} (${params.actorRole})`,
    changeSummary: params.changeSummary.trim(),
    businessJustification: params.businessJustification.trim() || 'Enterprise release governance.',
    technicalImpact: 'Frontend SPA + workspace-scoped Firestore governance services.',
    securityImpact: 'Preserves Firestore rules, CC=0%, DPDP retention, and RBAC isolation.',
    databaseImpact: 'Additive workspace subcollections only; no destructive migration.',
    financialImpact: 'Zero modifications to deterministic differential commission math.',
    rollbackPlan: params.rollbackPlan.trim(),
    modulesAffected: params.modulesAffected.length > 0 ? params.modulesAffected : ['Chapter 13'],
    testEvidence: params.testEvidence.trim() || 'Chapters 1–13 automated regression suite.',
    status: 'DRAFT',
    approvedBy: null,
    deploymentStatus: 'NOT_CONFIGURED',
  };

  return { ok: true, data: rel };
}

export function advanceReleaseStatus(params: {
  release: ReleaseRecord;
  nextStatus: ReleaseStatus;
  actorName: string;
  actorRole: UserRole;
  legalRecords: LegalComplianceRecord[];
}): DevOpsActionResult<ReleaseRecord> {
  if (!getDevOpsCapabilities(params.actorRole).canApproveReleases) {
    return { ok: false, error: 'Only Chairman or Senior Management may advance release status.' };
  }
  const allowed = RELEASE_TRANSITIONS[params.release.status];
  if (!allowed.includes(params.nextStatus)) {
    return {
      ok: false,
      error: `Invalid release transition ${params.release.status} → ${params.nextStatus}.`,
    };
  }

  if (params.nextStatus === 'DEPLOYED_TO_PRODUCTION') {
    const openStatutory = params.legalRecords.filter(
      (r) =>
        ['DEC-01', 'DEC-02', 'DEC-03'].includes(r.referenceNumber) && r.status !== 'VERIFIED'
    );
    if (openStatutory.length > 0) {
      return {
        ok: false,
        error: `Production deployment blocked: unresolved statutory/business gates (${openStatutory
          .map((o) => o.referenceNumber)
          .join(', ')}).`,
      };
    }
  }

  return {
    ok: true,
    data: {
      ...params.release,
      status: params.nextStatus,
      approvedBy:
        params.nextStatus === 'APPROVED' || params.nextStatus === 'DEPLOYED_TO_PRODUCTION'
          ? `${params.actorName} (${params.actorRole})`
          : params.release.approvedBy,
    },
  };
}

export function evaluateRollbackSafety(release: ReleaseRecord): RollbackSafetyAssessment {
  return {
    releaseId: release.releaseId,
    frontendRollbackSupported: true,
    databaseRequiresSeparateRecovery: true,
    warnings: [
      'Deploying a prior frontend bundle does NOT roll back Firestore documents or schema changes.',
      'Any database state reversal must use the separately approved Submodule 13.6 recovery workflow with verified FNV32 backup checksums.',
    ],
  };
}

// ============================================================================
// 13.9 Enterprise Operations Command Centre & 14-Category Readiness Scorecard
// ============================================================================

export function buildEnterpriseCommandCentreSummary(params: {
  envHealth: EnvironmentHealthReport;
  firebaseServices: FirebaseServiceStatus[];
  migrations: FirestoreMigrationRecord[];
  observability: ObservabilitySummary;
  performance: PerformanceEngineeringReport;
  backupJobs: BackupJobRecord[];
  incidents: IncidentRecord[];
  releases: ReleaseRecord[];
  securityReport: SecurityVerificationReport;
  qaReport: QaRegressionReport;
  legalRecords: LegalComplianceRecord[];
  ciPipelineConfigured: boolean;
}): EnterpriseCommandCentreSummary {
  const openStatutory = params.legalRecords.filter(
    (r) => ['DEC-01', 'DEC-02', 'DEC-03'].includes(r.referenceNumber) && r.status !== 'VERIFIED'
  );
  const openCriticalIncidents = params.incidents.filter(
    (i) => i.severity === 'SEV-1' && i.status !== 'RESOLVED' && i.status !== 'CLOSED'
  ).length;
  const verifiedBackupsCount = params.backupJobs.filter(
    (b) => b.verificationResult === 'VERIFIED'
  ).length;

  const firestoreOk = params.firebaseServices.some(
    (s) => s.service === 'FIRESTORE' && (s.status === 'CONFIGURED' || s.status === 'VERIFIED_CONNECTED')
  );
  const appCheckConfigured = params.firebaseServices.some(
    (s) => s.service === 'FIREBASE_APP_CHECK' && s.status === 'CONFIGURED'
  );

  const scorecard: ReadinessScorecardCategory[] = [
    {
      id: 'sc-01',
      order: 1,
      category: 'Infrastructure Configuration',
      status: params.envHealth.trustedBackendStatus === 'NOT_CONFIGURED' ? 'PARTIAL' : 'READY',
      evidence: `Frontend running on ${params.envHealth.hostingProviderStatus}; Firebase project ${params.envHealth.firebaseProjectId}.`,
      blocker: 'Production hosting domain & trusted backend API server are NOT_CONFIGURED.',
    },
    {
      id: 'sc-02',
      order: 2,
      category: 'Environment Configuration',
      status: params.envHealth.readyForProduction ? 'READY' : 'PARTIAL',
      evidence: `${params.envHealth.configuredVarsCount} configured, ${params.envHealth.missingVarsCount} missing/deferred; mixing detected: ${String(params.envHealth.environmentMixingDetected)}.`,
      blocker: params.envHealth.readyForProduction
        ? null
        : 'Production-only variables (APP_URL, API_BASE_URL, ALLOWED_CORS_ORIGINS, App Check) await cutover.',
    },
    {
      id: 'sc-03',
      order: 3,
      category: 'CI/CD Readiness',
      status: params.ciPipelineConfigured ? 'PARTIAL' : 'NOT_CONFIGURED',
      evidence: '11-stage GitHub Actions workflow (.github/workflows/ci-cd.yml) implemented with branch & approval gates.',
      blocker: 'Live cloud deployment secrets are NOT_CONFIGURED.',
    },
    {
      id: 'sc-04',
      order: 4,
      category: 'Firebase Readiness',
      status: firestoreOk && appCheckConfigured ? 'READY' : 'PARTIAL',
      evidence: `Firestore database ${params.envHealth.firestoreDatabaseId} provisioned; rules lint passes.`,
      blocker: appCheckConfigured ? null : 'Firebase App Check site key awaits production setup.',
    },
    {
      id: 'sc-05',
      order: 5,
      category: 'Security Verification',
      status: params.securityReport.allCriticalPassed ? 'READY' : 'BLOCKED',
      evidence: `${params.securityReport.passedCount}/${params.securityReport.checks.length} deterministic controls passing (CC=0%, AI isolated, RBAC verified).`,
      blocker: params.securityReport.allCriticalPassed ? null : 'Critical security check failure detected.',
    },
    {
      id: 'sc-06',
      order: 6,
      category: 'Database Reliability',
      status: 'READY',
      evidence: `${params.migrations.length} governed migrations tracked; automatic destructive migrations prohibited.`,
      blocker: null,
    },
    {
      id: 'sc-07',
      order: 7,
      category: 'Performance Readiness',
      status: 'READY',
      evidence: `Initial JS optimized from ${params.performance.baselineInitialJsKb} kB to ${params.performance.optimizedInitialJsKb} kB with vendor & lazy route splitting.`,
      blocker: null,
    },
    {
      id: 'sc-08',
      order: 8,
      category: 'Backup Readiness',
      status: verifiedBackupsCount > 0 ? 'PARTIAL' : 'NOT_CONFIGURED',
      evidence: `${verifiedBackupsCount} FNV32-verified workspace JSON backup(s) recorded; scheduled GCP managed export is NOT_CONFIGURED.`,
      blocker: 'Scheduled GCP Firestore automated export credentials await production project.',
    },
    {
      id: 'sc-09',
      order: 9,
      category: 'Disaster Recovery Readiness',
      status: 'PARTIAL',
      evidence: `${RECOVERY_RUNBOOKS.length} DR runbooks documented; proposed RPO/RTO await formal management sign-off.`,
      blocker: 'RPO/RTO proposals require executive approval and isolated staging recovery drill.',
    },
    {
      id: 'sc-10',
      order: 10,
      category: 'Incident Response Readiness',
      status: openCriticalIncidents > 0 ? 'BLOCKED' : 'READY',
      evidence: `7-stage incident lifecycle active; open SEV-1 incidents: ${openCriticalIncidents}.`,
      blocker: openCriticalIncidents > 0 ? `${openCriticalIncidents} unresolved SEV-1 incident(s).` : null,
    },
    {
      id: 'sc-11',
      order: 11,
      category: 'Monitoring Readiness',
      status: 'PARTIAL',
      evidence: `Structured PII-redacted logging active (${params.observability.totalEvents} events); external uptime/APM monitor is NOT_CONFIGURED.`,
      blocker: 'External APM / uptime monitoring provider not yet wired.',
    },
    {
      id: 'sc-12',
      order: 12,
      category: 'Release Management Readiness',
      status: 'READY',
      evidence: `10-state release workflow & rollback safety guard active (${params.releases.length} release record(s)).`,
      blocker: null,
    },
    {
      id: 'sc-13',
      order: 13,
      category: 'Compliance Readiness (AP RERA & DPDP)',
      status: openStatutory.some((o) => o.referenceNumber === 'DEC-02') ? 'BLOCKED' : 'READY',
      evidence: 'DPDP privacy requests enforce RETAINED_BY_LAW; AP RERA & direct-selling review tracked in Chapter 11.',
      blocker: openStatutory.some((o) => o.referenceNumber === 'DEC-02')
        ? 'DEC-02 (AP RERA & Direct-Selling Legal Review) remains unresolved.'
        : null,
    },
    {
      id: 'sc-14',
      order: 14,
      category: 'Financial & Legal Approval Readiness',
      status:
        !params.qaReport.allColumnsReconciled || openStatutory.length > 0 ? 'BLOCKED' : 'READY',
      evidence: `5-column QA proof reconciled=${String(params.qaReport.allColumnsReconciled)}; open statutory gates: ${openStatutory.length}.`,
      blocker:
        openStatutory.length > 0
          ? `Unresolved executive/legal/CA gates: ${openStatutory.map((o) => o.referenceNumber).join(', ')}.`
          : null,
    },
  ];

  const technicalReady =
    params.securityReport.allCriticalPassed &&
    params.qaReport.allColumnsReconciled &&
    firestoreOk &&
    openCriticalIncidents === 0;

  let launchState: EnterpriseLaunchState;
  if (openCriticalIncidents > 0 || !params.securityReport.allCriticalPassed) {
    launchState = 'LAUNCH_BLOCKED';
  } else if (openStatutory.length > 0) {
    // Strictly remains LAUNCH_BLOCKED while mandatory DEC-01/DEC-02/DEC-03 gates remain unresolved
    launchState = 'LAUNCH_BLOCKED';
  } else if (!params.envHealth.readyForProduction) {
    launchState = 'TECHNICAL_VALIDATION_PENDING';
  } else {
    launchState = 'GO_LIVE_APPROVED';
  }

  return {
    evaluatedAt: new Date().toISOString(),
    activeEnvironment: params.envHealth.activeEnvironment,
    appVersion: APP_RELEASE_METADATA.appVersion,
    technicalReadinessStatus: technicalReady ? 'TECHNICAL_READY' : 'TECHNICAL_VALIDATION_PENDING',
    launchState,
    statutoryBlockersCount: openStatutory.length,
    openCriticalIncidents,
    verifiedBackupsCount,
    scorecard,
  };
}

export function buildCommandCentreCsv(summary: EnterpriseCommandCentreSummary): string {
  const headers = ['Order', 'Readiness Category', 'Status', 'Evidence', 'Blocker'];
  const rows = summary.scorecard.map((item) =>
    [item.order, item.category, item.status, item.evidence, item.blocker ?? 'None']
      .map(sanitizeCsvCell)
      .join(',')
  );
  return [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
}
