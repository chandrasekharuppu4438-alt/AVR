import { UserRole } from '../../types/aja';
import { DevOpsCapabilities } from '../../types/devops';

export interface Chapter13SubmoduleSpec {
  code: string;
  title: string;
  docPath: string;
}

export const CHAPTER_13_SUBMODULES: Chapter13SubmoduleSpec[] = [
  {
    code: '13.1',
    title: 'Production Infrastructure & Environment Management',
    docPath: 'docs/PRODUCTION_INFRASTRUCTURE_AND_ENVIRONMENTS.md',
  },
  {
    code: '13.2',
    title: 'CI/CD Pipeline & Automated Deployment',
    docPath: 'docs/CI_CD_AND_AUTOMATED_DEPLOYMENT.md',
  },
  {
    code: '13.3',
    title: 'Firebase Production Operations & Database Reliability',
    docPath: 'docs/FIREBASE_PRODUCTION_OPERATIONS.md',
  },
  {
    code: '13.4',
    title: 'Application Monitoring, Logging & Observability',
    docPath: 'docs/APPLICATION_MONITORING_AND_OBSERVABILITY.md',
  },
  {
    code: '13.5',
    title: 'Performance Optimization & Scalability Engineering',
    docPath: 'docs/PERFORMANCE_AND_SCALABILITY.md',
  },
  {
    code: '13.6',
    title: 'Backup, Disaster Recovery & Business Continuity',
    docPath: 'docs/BACKUP_DISASTER_RECOVERY_AND_CONTINUITY.md',
  },
  {
    code: '13.7',
    title: 'Incident Management & Operational Response',
    docPath: 'docs/INCIDENT_MANAGEMENT_AND_RESPONSE.md',
  },
  {
    code: '13.8',
    title: 'Release Management, Version Control & Rollback',
    docPath: 'docs/RELEASE_MANAGEMENT_AND_ROLLBACK.md',
  },
  {
    code: '13.9',
    title: 'Enterprise Operations Command Centre & Production Readiness',
    docPath: 'docs/ENTERPRISE_OPERATIONS_COMMAND_CENTRE.md',
  },
];

export const DEVOPS_FIRESTORE_COLLECTIONS = {
  environmentSnapshots: 'workspaces/{workspaceId}/environmentSnapshots/{snapshotId}',
  deploymentRecords: 'workspaces/{workspaceId}/deploymentRecords/{deploymentId}',
  schemaMigrations: 'workspaces/{workspaceId}/schemaMigrations/{migrationId}',
  operationalLogs: 'workspaces/{workspaceId}/operationalLogs/{eventId}',
  backupJobs: 'workspaces/{workspaceId}/backupJobs/{jobId}',
  restoreRequests: 'workspaces/{workspaceId}/restoreRequests/{requestId}',
  incidents: 'workspaces/{workspaceId}/incidents/{incidentId}',
  releases: 'workspaces/{workspaceId}/releases/{releaseId}',
  readinessEvaluations: 'workspaces/{workspaceId}/readinessEvaluations/{evalId}',
} as const;

export interface DevOpsCompositeIndex {
  collectionGroup: string;
  fields: { fieldPath: string; order: 'ASCENDING' | 'DESCENDING' }[];
  purpose: string;
}

export const DEVOPS_COMPOSITE_INDEXES: DevOpsCompositeIndex[] = [
  {
    collectionGroup: 'deploymentRecords',
    fields: [
      { fieldPath: 'environment', order: 'ASCENDING' },
      { fieldPath: 'timestamp', order: 'DESCENDING' },
    ],
    purpose: 'List recent deployments per environment chronologically.',
  },
  {
    collectionGroup: 'schemaMigrations',
    fields: [
      { fieldPath: 'status', order: 'ASCENDING' },
      { fieldPath: 'timestamp', order: 'DESCENDING' },
    ],
    purpose: 'Track pending and applied Firestore schema migrations.',
  },
  {
    collectionGroup: 'operationalLogs',
    fields: [
      { fieldPath: 'severity', order: 'ASCENDING' },
      { fieldPath: 'timestamp', order: 'DESCENDING' },
    ],
    purpose: 'Query WARNING/ERROR/CRITICAL structured logs cleanly without full scans.',
  },
  {
    collectionGroup: 'operationalLogs',
    fields: [
      { fieldPath: 'category', order: 'ASCENDING' },
      { fieldPath: 'timestamp', order: 'DESCENDING' },
    ],
    purpose: 'Filter structured observability logs by subsystem category.',
  },
  {
    collectionGroup: 'backupJobs',
    fields: [
      { fieldPath: 'verificationResult', order: 'ASCENDING' },
      { fieldPath: 'createdAt', order: 'DESCENDING' },
    ],
    purpose: 'Verify latest checksum-verified backups per environment.',
  },
  {
    collectionGroup: 'restoreRequests',
    fields: [
      { fieldPath: 'status', order: 'ASCENDING' },
      { fieldPath: 'createdAt', order: 'DESCENDING' },
    ],
    purpose: 'Audit pending and approved disaster recovery restore requests.',
  },
  {
    collectionGroup: 'incidents',
    fields: [
      { fieldPath: 'severity', order: 'ASCENDING' },
      { fieldPath: 'status', order: 'ASCENDING' },
    ],
    purpose: 'Surface active SEV-1/SEV-2 incidents in Command Centre.',
  },
  {
    collectionGroup: 'releases',
    fields: [
      { fieldPath: 'environment', order: 'ASCENDING' },
      { fieldPath: 'status', order: 'ASCENDING' },
    ],
    purpose: 'Track staging verification and production approval release pipelines.',
  },
  {
    collectionGroup: 'readinessEvaluations',
    fields: [
      { fieldPath: 'launchState', order: 'ASCENDING' },
      { fieldPath: 'evaluatedAt', order: 'DESCENDING' },
    ],
    purpose: 'Retain historical 14-dimension enterprise readiness scorecard snapshots.',
  },
];

export const DEVOPS_INVARIANTS = {
  authoritativeDatabase: 'FIREBASE_FIRESTORE',
  frontendProductionRestoreAllowed: false as const,
  autoDestructiveMigrationAllowed: false as const,
  incidentAutoFinancialMutationAllowed: false as const,
  incidentEvidenceDeletionAllowed: false as const,
  autoProductionLaunchWithOpenStatutoryGates: false as const,
  clientSecretsAllowed: false as const,
  aiFinancialWriteAllowed: false as const,
} as const;

export const DEVOPS_ROLE_MATRIX: Record<UserRole, DevOpsCapabilities> = {
  CHAIRMAN: {
    canAccessCommandCentre: true,
    canManageDeployments: true,
    canManageMigrations: true,
    canApproveRestoreRequest: true,
    canManageIncidents: true,
    canApproveReleases: true,
    canExportOpsCsv: true,
  },
  SENIOR_MANAGEMENT: {
    canAccessCommandCentre: true,
    canManageDeployments: true,
    canManageMigrations: true,
    canApproveRestoreRequest: true,
    canManageIncidents: true,
    canApproveReleases: true,
    canExportOpsCsv: true,
  },
  MANAGER: {
    canAccessCommandCentre: true,
    canManageDeployments: false,
    canManageMigrations: false,
    canApproveRestoreRequest: false,
    canManageIncidents: true,
    canApproveReleases: false,
    canExportOpsCsv: true,
  },
  AGENT: {
    canAccessCommandCentre: false,
    canManageDeployments: false,
    canManageMigrations: false,
    canApproveRestoreRequest: false,
    canManageIncidents: false,
    canApproveReleases: false,
    canExportOpsCsv: false,
  },
  CUSTOMER: {
    canAccessCommandCentre: false,
    canManageDeployments: false,
    canManageMigrations: false,
    canApproveRestoreRequest: false,
    canManageIncidents: false,
    canApproveReleases: false,
    canExportOpsCsv: false,
  },
};

export function getDevOpsCapabilities(role: UserRole): DevOpsCapabilities {
  return DEVOPS_ROLE_MATRIX[role];
}
