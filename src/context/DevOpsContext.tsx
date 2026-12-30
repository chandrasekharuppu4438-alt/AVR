import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { UserRole } from '../types/aja';
import { auth } from '../lib/firebase';
import {
  OrgActorContext,
  queryOrgCollection,
  resolveAuthorizedOrgWorkspace,
} from '../lib/orgFirestoreSync';
import { fetchTrustedUserRole } from '../lib/roleAuthorization';
import { getRuntimeFirebaseConfig } from '../lib/firebaseConfig';
import {
  AppEnvironment,
  BackupJobRecord,
  BackupScheduleSpec,
  CiPipelineStageSpec,
  DeploymentEligibilityAssessment,
  DeploymentRecord,
  DevOpsActionResult,
  DevOpsCapabilities,
  EnterpriseCommandCentreSummary,
  EnvironmentBoundarySpec,
  EnvironmentHealthReport,
  FirebaseServiceStatus,
  FirestoreMigrationRecord,
  IncidentCategory,
  IncidentRecord,
  IncidentSeverity,
  IncidentStatus,
  LogSeverity,
  MigrationExecutionStatus,
  ObservabilitySummary,
  OperationalLogCategory,
  PerformanceEngineeringReport,
  RecoveryRunbookSpec,
  ReleaseRecord,
  ReleaseStatus,
  RestoreRequestRecord,
  StructuredOperationalLog,
} from '../types/devops';
import { useAjaStore } from './AjaStoreContext';
import { useFirebaseAuth } from './FirebaseAuthContext';
import { useGovernanceStore } from './GovernanceContext';
import { useReadinessStore } from './ReadinessContext';
import { getDevOpsCapabilities } from '../lib/devops/devopsFirestoreConfig';
import {
  APP_RELEASE_METADATA,
  buildEnvironmentHealthReport,
  buildFirebaseOpsStatuses,
  CI_PIPELINE_STAGES,
  createDeploymentRecord,
  ENVIRONMENT_BOUNDARIES,
  evaluateDeploymentEligibility,
  INITIAL_FIRESTORE_MIGRATIONS,
  transitionMigrationStatus,
  validateMigrationProposal,
} from '../lib/devops/infrastructureCiService';
import {
  buildPerformanceEngineeringReport,
  createStructuredLog,
  summarizeObservabilityHealth,
} from '../lib/devops/observabilityPerformanceService';
import {
  advanceReleaseStatus,
  approveRestoreRequest,
  buildEnterpriseCommandCentreSummary,
  createIncidentRecord,
  createReleaseRecord,
  createRestoreRequest,
  PROPOSED_BACKUP_SCHEDULES,
  RECOVERY_RUNBOOKS,
  transitionIncidentStatus,
  verifyAndRecordBackupJob,
} from '../lib/devops/continuityIncidentReleaseService';

const STORAGE_KEY = 'aja_devops_command_v1';

export const DEVOPS_BLOCKED_SUBCOLLECTIONS = [
  'environmentSnapshots',
  'deploymentRecords',
  'firestoreMigrations',
  'operationalLogs',
  'backupJobs',
  'restoreRequests',
  'incidents',
  'releases',
] as const;

export type DevOpsOrgSyncMode =
  | 'LOCAL_DEMO'
  | 'ORG_FIRESTORE'
  | 'ORG_OFFLINE_FALLBACK'
  | 'RESTRICTED';

export interface DevOpsOrgSyncState {
  mode: DevOpsOrgSyncMode;
  workspaceId: string | null;
  actorUid: string | null;
  role: UserRole | null;
  syncing: boolean;
  offline: boolean;
  lastSyncedAt: string | null;
  error: string | null;
  blockedSubcollections: readonly string[];
}

export const INITIAL_DEVOPS_ORG_SYNC_STATE: DevOpsOrgSyncState = {
  mode: 'LOCAL_DEMO',
  workspaceId: null,
  actorUid: null,
  role: null,
  syncing: false,
  offline: false,
  lastSyncedAt: null,
  error: null,
  blockedSubcollections: DEVOPS_BLOCKED_SUBCOLLECTIONS,
};

const SECRET_PATTERN = new RegExp(
  `(${['BEGIN ' + 'PRIVATE KEY', 'sk_' + 'live_', 'ghp' + '_[A-Za-z0-9]{20,}', 'AIza[0-9A-Za-z_-]{20,}'].join('|')})`
);

export function assertNoSecretsInDevOpsPayload(payload: unknown): boolean {
  const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload ?? '');
  return !SECRET_PATTERN.test(serialized);
}

export function canAccessDevOpsCommandCentre(role: UserRole): boolean {
  return role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT' || role === 'MANAGER';
}

interface PersistedDevOpsState {
  activeEnvironment: AppEnvironment;
  deployments: DeploymentRecord[];
  migrations: FirestoreMigrationRecord[];
  operationalLogs: StructuredOperationalLog[];
  backupJobs: BackupJobRecord[];
  restoreRequests: RestoreRequestRecord[];
  incidents: IncidentRecord[];
  releases: ReleaseRecord[];
}

interface DevOpsContextValue {
  capabilities: DevOpsCapabilities;
  activeEnvironment: AppEnvironment;
  setActiveEnvironment: (env: AppEnvironment) => void;
  environmentBoundaries: EnvironmentBoundarySpec[];
  envHealth: EnvironmentHealthReport;
  ciStages: CiPipelineStageSpec[];
  deployments: DeploymentRecord[];
  firebaseServices: FirebaseServiceStatus[];
  migrations: FirestoreMigrationRecord[];
  operationalLogs: StructuredOperationalLog[];
  observabilitySummary: ObservabilitySummary;
  performanceReport: PerformanceEngineeringReport;
  backupSchedules: BackupScheduleSpec[];
  backupJobs: BackupJobRecord[];
  restoreRequests: RestoreRequestRecord[];
  recoveryRunbooks: RecoveryRunbookSpec[];
  incidents: IncidentRecord[];
  releases: ReleaseRecord[];
  commandCentre: EnterpriseCommandCentreSummary;
  devOpsOrgSyncState: DevOpsOrgSyncState;
  refreshDevOpsOrgWorkspace: () => Promise<void>;
  assessDeployment: (params: {
    targetEnvironment: AppEnvironment;
    branch: string;
    executiveApproved: boolean;
  }) => DeploymentEligibilityAssessment;
  logDeploymentAttempt: (params: {
    commitSha: string;
    branch: string;
    environment: AppEnvironment;
    releaseRef: string;
    executiveApproved: boolean;
  }) => DevOpsActionResult<DeploymentRecord>;
  registerMigration: (params: {
    migrationId: string;
    description: string;
    previousVersion: string;
    targetVersion: string;
    destructive: boolean;
    rollbackStrategy: string;
  }) => DevOpsActionResult<FirestoreMigrationRecord>;
  updateMigrationStatus: (
    migrationId: string,
    nextStatus: MigrationExecutionStatus
  ) => DevOpsActionResult<FirestoreMigrationRecord>;
  recordOperationalEvent: (params: {
    service: string;
    severity: LogSeverity;
    category: OperationalLogCategory;
    operationRef: string;
    message: string;
    errorCode?: string | null;
  }) => StructuredOperationalLog;
  runVerifiedBackupJob: () => DevOpsActionResult<BackupJobRecord>;
  requestBackupRestore: (params: {
    backupJobId: string;
    targetEnvironment: AppEnvironment;
    reason: string;
  }) => DevOpsActionResult<RestoreRequestRecord>;
  approveBackupRestore: (requestId: string) => DevOpsActionResult<RestoreRequestRecord>;
  logIncident: (params: {
    title: string;
    category: IncidentCategory;
    severity: IncidentSeverity;
    affectedService: string;
    responsibleTeam: string;
    description: string;
    supportingEvidence: string;
  }) => DevOpsActionResult<IncidentRecord>;
  updateIncident: (params: {
    incidentId: string;
    nextStatus: IncidentStatus;
    note: string;
    rootCause?: string;
    correctiveAction?: string;
  }) => DevOpsActionResult<IncidentRecord>;
  createRelease: (params: {
    version: string;
    commitSha: string;
    environment: AppEnvironment;
    changeSummary: string;
    businessJustification: string;
    rollbackPlan: string;
  }) => DevOpsActionResult<ReleaseRecord>;
  updateRelease: (
    releaseId: string,
    nextStatus: ReleaseStatus
  ) => DevOpsActionResult<ReleaseRecord>;
}

const DevOpsContext = createContext<DevOpsContextValue | null>(null);

function buildDefaultState(): PersistedDevOpsState {
  const initialLog = createStructuredLog({
    environment: 'DEVELOPMENT',
    service: 'aja-operations-command',
    severity: 'INFO',
    category: 'RUNTIME',
    operationRef: 'CH13-INIT',
    message: 'Enterprise Operations Command Centre initialized in DEVELOPMENT mode. External APM/hosting providers are NOT_CONFIGURED.',
  });

  const initialRelease: ReleaseRecord = {
    id: 'rel-ch13-baseline',
    releaseId: 'REL-1001',
    version: APP_RELEASE_METADATA.appVersion,
    commitSha: 'HEAD',
    environment: 'STAGING',
    releaseDate: new Date().toISOString().slice(0, 10),
    owner: 'Platform Engineering',
    changeSummary: 'Chapters 1–13 enterprise platform with DevOps, CI/CD, observability, DR, incident & release governance.',
    businessJustification: 'Prepare auditable pre-production release candidate pending DEC-01/DEC-02/DEC-03 legal & CA authorization.',
    technicalImpact: 'Adds Vite 8 vendor chunking, GitHub Actions CI/CD workflow, and Chapter 13 Command Centre.',
    securityImpact: 'Preserves Firestore rules, CC=0%, DPDP RETAINED_BY_LAW, and PII log redaction.',
    databaseImpact: 'Additive workspace subcollections only; zero destructive schema changes.',
    financialImpact: 'Zero modifications to deterministic differential commission engine.',
    rollbackPlan: 'Revert frontend hosting alias to previous immutable artifact; never roll back Firestore via frontend deploy.',
    modulesAffected: ['Chapters 1–13', 'Vite Build', 'CI/CD'],
    testEvidence: 'Automated regression suites (Chapters 1–13) + Firestore rules lint + TypeScript + Vite build.',
    status: 'PRODUCTION_APPROVAL_PENDING',
    approvedBy: null,
    deploymentStatus: 'NOT_CONFIGURED',
  };

  return {
    activeEnvironment: 'DEVELOPMENT',
    deployments: [],
    migrations: INITIAL_FIRESTORE_MIGRATIONS,
    operationalLogs: [initialLog],
    backupJobs: [],
    restoreRequests: [],
    incidents: [],
    releases: [initialRelease],
  };
}

function loadPersistedDevOps(): PersistedDevOpsState {
  const fallback = buildDefaultState();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedDevOpsState>;
    return {
      activeEnvironment: parsed.activeEnvironment ?? fallback.activeEnvironment,
      deployments: Array.isArray(parsed.deployments) ? parsed.deployments : fallback.deployments,
      migrations:
        Array.isArray(parsed.migrations) && parsed.migrations.length > 0
          ? parsed.migrations
          : fallback.migrations,
      operationalLogs:
        Array.isArray(parsed.operationalLogs) && parsed.operationalLogs.length > 0
          ? parsed.operationalLogs
          : fallback.operationalLogs,
      backupJobs: Array.isArray(parsed.backupJobs) ? parsed.backupJobs : [],
      restoreRequests: Array.isArray(parsed.restoreRequests) ? parsed.restoreRequests : [],
      incidents: Array.isArray(parsed.incidents) ? parsed.incidents : [],
      releases:
        Array.isArray(parsed.releases) && parsed.releases.length > 0
          ? parsed.releases
          : fallback.releases,
    };
  } catch {
    return fallback;
  }
}

export const DevOpsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeRole,
    activeMemberId,
    members,
    ventures,
    plots,
    bookings,
    auditLogs,
    appendExternalAuditLog,
  } = useAjaStore();
  const { user } = useFirebaseAuth();
  const { legalRecords } = useGovernanceStore();
  const {
    securityReport,
    qaReport,
    envReport,
    firebaseStatus,
    generateChecksummedBackup,
  } = useReadinessStore();

  const [state, setState] = useState<PersistedDevOpsState>(() => loadPersistedDevOps());
  const [devOpsOrgSyncState, setDevOpsOrgSyncState] = useState<DevOpsOrgSyncState>(
    INITIAL_DEVOPS_ORG_SYNC_STATE
  );
  const devOpsActorRef = useRef<OrgActorContext | null>(null);

  const loadDevOpsOrgWorkspace = useCallback(async (actor: OrgActorContext) => {
    const wsRes = resolveAuthorizedOrgWorkspace(actor);
    if (!wsRes.ok || !wsRes.data) {
      setDevOpsOrgSyncState({
        ...INITIAL_DEVOPS_ORG_SYNC_STATE,
        mode: 'RESTRICTED',
        actorUid: actor.uid,
        role: actor.resolvedRole.role,
        error: wsRes.message ?? 'Organization DevOps access restricted.',
      });
      setState({
        activeEnvironment: 'DEVELOPMENT',
        deployments: [],
        migrations: [],
        operationalLogs: [],
        backupJobs: [],
        restoreRequests: [],
        incidents: [],
        releases: [],
      });
      return;
    }

    const role = actor.resolvedRole.role;
    const orgWsId = wsRes.data;

    if (!canAccessDevOpsCommandCentre(role)) {
      setDevOpsOrgSyncState({
        ...INITIAL_DEVOPS_ORG_SYNC_STATE,
        mode: 'ORG_FIRESTORE',
        workspaceId: orgWsId,
        actorUid: actor.uid,
        role,
        lastSyncedAt: new Date().toLocaleTimeString(),
      });
      setState({
        activeEnvironment: 'DEVELOPMENT',
        deployments: [],
        migrations: [],
        operationalLogs: [],
        backupJobs: [],
        restoreRequests: [],
        incidents: [],
        releases: [],
      });
      return;
    }

    setDevOpsOrgSyncState((prev) => ({
      ...prev,
      mode: 'ORG_FIRESTORE',
      workspaceId: orgWsId,
      actorUid: actor.uid,
      role,
      syncing: true,
      offline: false,
      error: null,
    }));

    const auditRes = await queryOrgCollection<Record<string, unknown>>(actor, 'auditLogs');
    if (!auditRes.ok) {
      const isOffline = auditRes.code === 'OFFLINE_UNAVAILABLE';
      setDevOpsOrgSyncState((prev) => ({
        ...prev,
        mode: isOffline ? 'ORG_OFFLINE_FALLBACK' : 'RESTRICTED',
        syncing: false,
        offline: isOffline,
        error: auditRes.message ?? 'Unable to load organization operational logs.',
      }));
      return;
    }

    setDevOpsOrgSyncState((prev) => ({
      ...prev,
      mode: 'ORG_FIRESTORE',
      syncing: false,
      offline: false,
      lastSyncedAt: new Date().toLocaleTimeString(),
      error: null,
    }));
  }, []);

  const refreshDevOpsOrgWorkspace = useCallback(async () => {
    if (!devOpsActorRef.current) return;
    await loadDevOpsOrgWorkspace(devOpsActorRef.current);
  }, [loadDevOpsOrgWorkspace]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        devOpsActorRef.current = null;
        setDevOpsOrgSyncState(INITIAL_DEVOPS_ORG_SYNC_STATE);
        setState(loadPersistedDevOps());
        return;
      }
      try {
        const resolvedRole = await fetchTrustedUserRole(nextUser);
        const actor: OrgActorContext = {
          uid: nextUser.uid,
          emailVerified: nextUser.emailVerified,
          resolvedRole,
        };
        devOpsActorRef.current = actor;
        await loadDevOpsOrgWorkspace(actor);
      } catch (err) {
        devOpsActorRef.current = null;
        setDevOpsOrgSyncState({
          ...INITIAL_DEVOPS_ORG_SYNC_STATE,
          mode: 'RESTRICTED',
          actorUid: nextUser.uid,
          error: err instanceof Error ? err.message : 'Unable to resolve DevOps role.',
        });
      }
    });
    return unsub;
  }, [loadDevOpsOrgWorkspace]);

  useEffect(() => {
    if (typeof window === 'undefined' || devOpsOrgSyncState.mode !== 'LOCAL_DEMO') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota exceptions
    }
  }, [state, devOpsOrgSyncState.mode]);

  const activeActorName = useMemo(() => {
    const m = members.find((mem) => mem.memberId === activeMemberId);
    return m ? m.name : activeRole;
  }, [members, activeMemberId, activeRole]);

  const capabilities = useMemo(() => getDevOpsCapabilities(activeRole), [activeRole]);

  const runtimeFirebaseConfig = useMemo(() => getRuntimeFirebaseConfig(), []);

  const envHealth = useMemo(
    () =>
      buildEnvironmentHealthReport({
        activeEnvironment: state.activeEnvironment,
        firebaseConfig: runtimeFirebaseConfig,
        envReport,
        firebaseStatus,
        appUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
      }),
    [state.activeEnvironment, runtimeFirebaseConfig, envReport, firebaseStatus]
  );

  const firebaseServices = useMemo(() => {
    const firestoreErrors = state.operationalLogs.filter(
      (l) => l.category === 'DATABASE' && (l.severity === 'ERROR' || l.severity === 'CRITICAL')
    ).length;
    const authErrors = state.operationalLogs.filter(
      (l) => l.category === 'AUTH' && (l.severity === 'ERROR' || l.severity === 'CRITICAL')
    ).length;
    const appCheckConfigured = envReport.items.some(
      (i) => i.key === 'VITE_FIREBASE_APP_CHECK_SITE_KEY' && i.status === 'CONFIGURED'
    );
    return buildFirebaseOpsStatuses({
      firebaseStatus,
      authUserSignedIn: Boolean(user),
      firestoreErrorCount: firestoreErrors,
      authErrorCount: authErrors,
      // Spark plan restriction: Firebase Storage is disabled
      storageBucketConfigured: false,
      appCheckConfigured,
    });
  }, [state.operationalLogs, firebaseStatus, user, envReport.items]);

  const observabilitySummary = useMemo(
    () => summarizeObservabilityHealth(state.operationalLogs),
    [state.operationalLogs]
  );

  const performanceReport = useMemo(
    () =>
      buildPerformanceEngineeringReport({
        venturesCount: ventures.length,
        plotsCount: plots.length,
        bookingsCount: bookings.length,
        auditLogsCount: auditLogs.length,
      }),
    [ventures.length, plots.length, bookings.length, auditLogs.length]
  );

  const commandCentre = useMemo(
    () =>
      buildEnterpriseCommandCentreSummary({
        envHealth,
        firebaseServices,
        migrations: state.migrations,
        observability: observabilitySummary,
        performance: performanceReport,
        backupJobs: state.backupJobs,
        incidents: state.incidents,
        releases: state.releases,
        securityReport,
        qaReport,
        legalRecords,
        ciPipelineConfigured: true,
      }),
    [
      envHealth,
      firebaseServices,
      state.migrations,
      observabilitySummary,
      performanceReport,
      state.backupJobs,
      state.incidents,
      state.releases,
      securityReport,
      qaReport,
      legalRecords,
    ]
  );

  const setActiveEnvironment = (env: AppEnvironment) => {
    setState((prev) => ({ ...prev, activeEnvironment: env }));
  };

  const assessDeployment = (params: {
    targetEnvironment: AppEnvironment;
    branch: string;
    executiveApproved: boolean;
  }) =>
    evaluateDeploymentEligibility({
      targetEnvironment: params.targetEnvironment,
      branch: params.branch,
      ciChecksPassed: securityReport.allCriticalPassed && qaReport.allColumnsReconciled,
      envConfigured:
        params.targetEnvironment === 'PRODUCTION'
          ? envReport.readyForProduction
          : envReport.readyForPreview && firebaseStatus.valid,
      providerCredentialsConfigured: false,
      executiveApproved: params.executiveApproved,
      legalRecords,
    });

  const logDeploymentAttempt = (params: {
    commitSha: string;
    branch: string;
    environment: AppEnvironment;
    releaseRef: string;
    executiveApproved: boolean;
  }): DevOpsActionResult<DeploymentRecord> => {
    const eligibility = assessDeployment({
      targetEnvironment: params.environment,
      branch: params.branch,
      executiveApproved: params.executiveApproved,
    });
    const res = createDeploymentRecord({
      actorName: activeActorName,
      actorRole: activeRole,
      commitSha: params.commitSha,
      branch: params.branch,
      environment: params.environment,
      releaseRef: params.releaseRef,
      ciChecksPassed: securityReport.allCriticalPassed && qaReport.allColumnsReconciled,
      eligibility,
      existingCount: state.deployments.length,
    });
    if (!res.ok || !res.data) return res;

    const dep = res.data;
    const log = createStructuredLog({
      environment: dep.environment,
      service: 'ci-cd-dispatcher',
      severity: dep.result === 'BLOCKED' ? 'WARNING' : 'INFO',
      category: 'DEPLOYMENT',
      operationRef: dep.deploymentId,
      message: `Deployment ${dep.deploymentId} (${dep.branch}@${dep.commitSha}) evaluated as ${dep.result}: ${dep.notes}`,
    });
    setState((prev) => ({
      ...prev,
      deployments: [dep, ...prev.deployments],
      operationalLogs: [log, ...prev.operationalLogs],
    }));
    appendExternalAuditLog({
      action: 'DEPLOYMENT_EVALUATED',
      entityRef: dep.deploymentId,
      details: `${dep.environment} · ${dep.result} · ${dep.notes}`,
      actorName: activeActorName,
    });
    return res;
  };

  const registerMigration = (params: {
    migrationId: string;
    description: string;
    previousVersion: string;
    targetVersion: string;
    destructive: boolean;
    rollbackStrategy: string;
  }): DevOpsActionResult<FirestoreMigrationRecord> => {
    const res = validateMigrationProposal({
      ...params,
      actorName: activeActorName,
      actorRole: activeRole,
    });
    if (!res.ok || !res.data) return res;
    const mig = res.data;
    setState((prev) => ({ ...prev, migrations: [mig, ...prev.migrations] }));
    appendExternalAuditLog({
      action: 'FIRESTORE_MIGRATION_REGISTERED',
      entityRef: mig.migrationId,
      details: `${mig.previousVersion} → ${mig.targetVersion}: ${mig.description}`,
      actorName: activeActorName,
    });
    return res;
  };

  const updateMigrationStatus = (
    migrationId: string,
    nextStatus: MigrationExecutionStatus
  ): DevOpsActionResult<FirestoreMigrationRecord> => {
    const target = state.migrations.find((m) => m.migrationId === migrationId);
    if (!target) return { ok: false, error: 'Migration record not found.' };
    const res = transitionMigrationStatus({
      migration: target,
      nextStatus,
      actorName: activeActorName,
      actorRole: activeRole,
    });
    if (!res.ok || !res.data) return res;
    const updated = res.data;
    setState((prev) => ({
      ...prev,
      migrations: prev.migrations.map((m) => (m.migrationId === migrationId ? updated : m)),
    }));
    appendExternalAuditLog({
      action: 'FIRESTORE_MIGRATION_STATUS_UPDATED',
      entityRef: updated.migrationId,
      details: `Migration status transitioned to ${updated.status}`,
      actorName: activeActorName,
    });
    return res;
  };

  const recordOperationalEvent = (params: {
    service: string;
    severity: LogSeverity;
    category: OperationalLogCategory;
    operationRef: string;
    message: string;
    errorCode?: string | null;
  }): StructuredOperationalLog => {
    const entry = createStructuredLog({
      environment: state.activeEnvironment,
      ...params,
    });
    setState((prev) => ({
      ...prev,
      operationalLogs: [entry, ...prev.operationalLogs].slice(0, 200),
    }));
    return entry;
  };

  const runVerifiedBackupJob = (): DevOpsActionResult<BackupJobRecord> => {
    const payload = generateChecksummedBackup();
    if (!payload) {
      return { ok: false, error: 'Only Chairman or Senior Management may run verified backup jobs.' };
    }
    const res = verifyAndRecordBackupJob({
      rawBackupJson: JSON.stringify(payload),
      sourceEnvironment: state.activeEnvironment,
      actorName: activeActorName,
      actorRole: activeRole,
      existingCount: state.backupJobs.length,
    });
    if (res.data) {
      const job = res.data;
      const log = createStructuredLog({
        environment: state.activeEnvironment,
        service: 'backup-continuity',
        severity: res.ok ? 'INFO' : 'ERROR',
        category: 'BACKUP',
        operationRef: job.jobId,
        message: `Backup ${job.jobId} (${job.checksum}) verified=${job.verificationResult} (${job.totalRecords} records).`,
      });
      setState((prev) => ({
        ...prev,
        backupJobs: [job, ...prev.backupJobs],
        operationalLogs: [log, ...prev.operationalLogs],
      }));
    }
    return res;
  };

  const requestBackupRestore = (params: {
    backupJobId: string;
    targetEnvironment: AppEnvironment;
    reason: string;
  }): DevOpsActionResult<RestoreRequestRecord> => {
    const backupJob = state.backupJobs.find((b) => b.jobId === params.backupJobId);
    if (!backupJob) return { ok: false, error: 'Selected backup job not found.' };
    const res = createRestoreRequest({
      backupJob,
      targetEnvironment: params.targetEnvironment,
      reason: params.reason,
      actorName: activeActorName,
      actorRole: activeRole,
      existingCount: state.restoreRequests.length,
    });
    if (!res.ok || !res.data) return res;
    const req = res.data;
    setState((prev) => ({ ...prev, restoreRequests: [req, ...prev.restoreRequests] }));
    appendExternalAuditLog({
      action: 'BACKUP_RESTORE_REQUESTED',
      entityRef: req.requestId,
      details: `Restore requested for ${req.backupJobId} → ${req.targetEnvironment} (${req.status})`,
      actorName: activeActorName,
    });
    return res;
  };

  const approveBackupRestore = (requestId: string): DevOpsActionResult<RestoreRequestRecord> => {
    const target = state.restoreRequests.find((r) => r.requestId === requestId);
    if (!target) return { ok: false, error: 'Restore request not found.' };
    const res = approveRestoreRequest({
      request: target,
      actorName: activeActorName,
      actorRole: activeRole,
    });
    if (!res.ok || !res.data) return res;
    const updated = res.data;
    setState((prev) => ({
      ...prev,
      restoreRequests: prev.restoreRequests.map((r) => (r.requestId === requestId ? updated : r)),
    }));
    appendExternalAuditLog({
      action: 'BACKUP_RESTORE_APPROVED_BACKEND',
      entityRef: updated.requestId,
      details: `Approved for isolated backend execution by ${activeActorName}`,
      actorName: activeActorName,
    });
    return res;
  };

  const logIncident = (params: {
    title: string;
    category: IncidentCategory;
    severity: IncidentSeverity;
    affectedService: string;
    responsibleTeam: string;
    description: string;
    supportingEvidence: string;
  }): DevOpsActionResult<IncidentRecord> => {
    const res = createIncidentRecord({
      ...params,
      environment: state.activeEnvironment,
      actorName: activeActorName,
      actorRole: activeRole,
      existingCount: state.incidents.length,
    });
    if (!res.ok || !res.data) return res;
    const inc = res.data;
    const log = createStructuredLog({
      environment: state.activeEnvironment,
      service: inc.affectedService,
      severity: inc.severity === 'SEV-1' ? 'CRITICAL' : inc.severity === 'SEV-2' ? 'ERROR' : 'WARNING',
      category: 'INCIDENT',
      operationRef: inc.incidentId,
      message: `Incident ${inc.incidentId} [${inc.severity}/${inc.category}] ${inc.title}`,
    });
    setState((prev) => ({
      ...prev,
      incidents: [inc, ...prev.incidents],
      operationalLogs: [log, ...prev.operationalLogs],
    }));
    appendExternalAuditLog({
      action: 'INCIDENT_REPORTED',
      entityRef: inc.incidentId,
      details: `[${inc.severity}] ${inc.category} — ${inc.title}`,
      actorName: activeActorName,
    });
    return res;
  };

  const updateIncident = (params: {
    incidentId: string;
    nextStatus: IncidentStatus;
    note: string;
    rootCause?: string;
    correctiveAction?: string;
  }): DevOpsActionResult<IncidentRecord> => {
    const target = state.incidents.find((i) => i.incidentId === params.incidentId);
    if (!target) return { ok: false, error: 'Incident not found.' };
    const res = transitionIncidentStatus({
      incident: target,
      nextStatus: params.nextStatus,
      note: params.note,
      rootCause: params.rootCause,
      correctiveAction: params.correctiveAction,
      actorName: activeActorName,
      actorRole: activeRole,
    });
    if (!res.ok || !res.data) return res;
    const updated = res.data;
    setState((prev) => ({
      ...prev,
      incidents: prev.incidents.map((i) => (i.incidentId === params.incidentId ? updated : i)),
    }));
    appendExternalAuditLog({
      action: 'INCIDENT_UPDATED',
      entityRef: updated.incidentId,
      details: `Status → ${updated.status}. ${params.note}`,
      actorName: activeActorName,
    });
    return res;
  };

  const createRelease = (params: {
    version: string;
    commitSha: string;
    environment: AppEnvironment;
    changeSummary: string;
    businessJustification: string;
    rollbackPlan: string;
  }): DevOpsActionResult<ReleaseRecord> => {
    const res = createReleaseRecord({
      ...params,
      modulesAffected: ['AJA Real Estate Enterprise Platform'],
      testEvidence: `Security ${securityReport.passedCount}/${securityReport.checks.length} PASS · 5-Column QA reconciled=${String(qaReport.allColumnsReconciled)}`,
      actorName: activeActorName,
      actorRole: activeRole,
      existingCount: state.releases.length,
    });
    if (!res.ok || !res.data) return res;
    const rel = res.data;
    setState((prev) => ({ ...prev, releases: [rel, ...prev.releases] }));
    appendExternalAuditLog({
      action: 'RELEASE_DRAFT_CREATED',
      entityRef: rel.releaseId,
      details: `v${rel.version} (${rel.environment}) — ${rel.changeSummary}`,
      actorName: activeActorName,
    });
    return res;
  };

  const updateRelease = (
    releaseId: string,
    nextStatus: ReleaseStatus
  ): DevOpsActionResult<ReleaseRecord> => {
    const target = state.releases.find((r) => r.releaseId === releaseId);
    if (!target) return { ok: false, error: 'Release record not found.' };
    const res = advanceReleaseStatus({
      release: target,
      nextStatus,
      actorName: activeActorName,
      actorRole: activeRole,
      legalRecords,
    });
    if (!res.ok || !res.data) return res;
    const updated = res.data;
    setState((prev) => ({
      ...prev,
      releases: prev.releases.map((r) => (r.releaseId === releaseId ? updated : r)),
    }));
    appendExternalAuditLog({
      action: 'RELEASE_STATUS_ADVANCED',
      entityRef: updated.releaseId,
      details: `v${updated.version} transitioned to ${updated.status}`,
      actorName: activeActorName,
    });
    return res;
  };

  return (
    <DevOpsContext.Provider
      value={{
        capabilities,
        activeEnvironment: state.activeEnvironment,
        setActiveEnvironment,
        environmentBoundaries: ENVIRONMENT_BOUNDARIES,
        envHealth,
        ciStages: CI_PIPELINE_STAGES,
        deployments: state.deployments,
        firebaseServices,
        migrations: state.migrations,
        operationalLogs: state.operationalLogs,
        observabilitySummary,
        performanceReport,
        backupSchedules: PROPOSED_BACKUP_SCHEDULES,
        backupJobs: state.backupJobs,
        restoreRequests: state.restoreRequests,
        recoveryRunbooks: RECOVERY_RUNBOOKS,
        incidents: state.incidents,
        releases: state.releases,
        commandCentre,
        devOpsOrgSyncState,
        refreshDevOpsOrgWorkspace,
        assessDeployment,
        logDeploymentAttempt,
        registerMigration,
        updateMigrationStatus,
        recordOperationalEvent,
        runVerifiedBackupJob,
        requestBackupRestore,
        approveBackupRestore,
        logIncident,
        updateIncident,
        createRelease,
        updateRelease,
      }}
    >
      {children}
    </DevOpsContext.Provider>
  );
};

export function useDevOpsStore(): DevOpsContextValue {
  const ctx = useContext(DevOpsContext);
  if (!ctx) {
    throw new Error('useDevOpsStore must be used inside DevOpsProvider');
  }
  return ctx;
}
