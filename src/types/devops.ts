import { UserRole } from './aja';

export type AppEnvironment = 'LOCAL' | 'DEVELOPMENT' | 'TESTING' | 'STAGING' | 'PRODUCTION';

export type DevOpsHubSubView =
  | 'command-centre'
  | 'infra-cicd'
  | 'firebase-observability'
  | 'continuity-incidents'
  | 'releases-performance';

export interface DevOpsCapabilities {
  canAccessCommandCentre: boolean;
  canManageDeployments: boolean;
  canManageMigrations: boolean;
  canApproveRestoreRequest: boolean;
  canManageIncidents: boolean;
  canApproveReleases: boolean;
  canExportOpsCsv: boolean;
}

// 13.1 Production Infrastructure & Environment Management
export interface EnvironmentBoundarySpec {
  env: AppEnvironment;
  purpose: string;
  firebaseProjectBoundary: string;
  allowedBranches: string[];
  productionDataAllowed: boolean;
  manualApprovalRequired: boolean;
  tlsRequired: boolean;
}

export interface EnvironmentHealthReport {
  activeEnvironment: AppEnvironment;
  appVersion: string;
  releaseRef: string;
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  configValidForActiveEnv: boolean;
  readyForProduction: boolean;
  configuredVarsCount: number;
  placeholderVarsCount: number;
  missingVarsCount: number;
  environmentMixingDetected: boolean;
  mixingWarnings: string[];
  hostingProviderStatus: 'AI_STUDIO_PREVIEW' | 'NOT_CONFIGURED';
  trustedBackendStatus: 'NOT_CONFIGURED';
  externalIntegrationsStatus: 'NOT_CONFIGURED';
}

// 13.2 CI/CD Pipeline & Automated Deployment
export interface CiPipelineStageSpec {
  order: number;
  id: string;
  name: string;
  command: string;
  requiredForMerge: boolean;
  requiredForProduction: boolean;
}

export type DeploymentProviderStatus =
  | 'NOT_CONFIGURED'
  | 'ELIGIBLE_AWAITING_APPROVAL'
  | 'BLOCKED'
  | 'SUCCEEDED'
  | 'FAILED';

export interface DeploymentRecord {
  id: string;
  deploymentId: string;
  commitSha: string;
  branch: string;
  buildId: string;
  environment: AppEnvironment;
  buildStatus: 'PASS' | 'FAIL' | 'PENDING';
  testStatus: 'PASS' | 'FAIL' | 'PENDING';
  timestamp: string;
  actor: string;
  result: DeploymentProviderStatus;
  releaseRef: string;
  notes: string;
}

export interface DeploymentEligibilityAssessment {
  targetEnvironment: AppEnvironment;
  eligible: boolean;
  providerConfigured: boolean;
  blockingReasons: string[];
  requiredApprovers: string[];
}

// 13.3 Firebase Production Operations & Database Reliability
export interface FirebaseServiceStatus {
  service: 'FIRESTORE' | 'FIREBASE_AUTH' | 'FIREBASE_STORAGE' | 'FIREBASE_APP_CHECK';
  status: 'CONFIGURED' | 'VERIFIED_CONNECTED' | 'NOT_CONFIGURED' | 'DEGRADED';
  detail: string;
  observedErrors: number;
}

export type MigrationExecutionStatus =
  | 'DRAFT'
  | 'APPROVED_FOR_STAGING'
  | 'APPLIED_STAGING'
  | 'PRODUCTION_APPROVAL_PENDING'
  | 'APPLIED_PRODUCTION'
  | 'ROLLED_BACK';

export interface FirestoreMigrationRecord {
  id: string;
  migrationId: string;
  description: string;
  requiredVersion: string;
  previousVersion: string;
  targetVersion: string;
  destructive: boolean;
  status: MigrationExecutionStatus;
  timestamp: string;
  approvedBy: string | null;
  rollbackStrategy: string;
}

// 13.4 Application Monitoring, Logging & Observability
export type LogSeverity = 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';

export type OperationalLogCategory =
  | 'RUNTIME'
  | 'API'
  | 'AUTH'
  | 'PERMISSION'
  | 'DATABASE'
  | 'DEPLOYMENT'
  | 'INTEGRATION'
  | 'BACKUP'
  | 'INCIDENT'
  | 'RELEASE';

export interface StructuredOperationalLog {
  eventId: string;
  timestamp: string;
  environment: AppEnvironment;
  service: string;
  severity: LogSeverity;
  category: OperationalLogCategory;
  operationRef: string;
  errorCode: string | null;
  correlationId: string;
  message: string;
  redactionsApplied: number;
}

export interface ObservabilitySummary {
  totalEvents: number;
  bySeverity: Record<LogSeverity, number>;
  recentErrorCount: number;
  uptimeTelemetryStatus: 'UNAVAILABLE_NO_EXTERNAL_MONITOR';
  latencyTelemetryStatus: 'UNAVAILABLE_NO_APM_PROVIDER';
}

// 13.5 Performance Optimization & Scalability Engineering
export interface MeasuredBundleChunk {
  chunkName: string;
  rawKb: number;
  gzipKb: number;
  loadingStrategy: 'INITIAL' | 'LAZY_ROUTE' | 'VENDOR_SPLIT';
}

export interface ScalabilityRiskItem {
  domain: string;
  growthDriver: string;
  currentStrategy: string;
  enterpriseRecommendation: string;
  boundedQueriesEnforced: boolean;
}

export interface PerformanceEngineeringReport {
  measuredAt: string;
  measurementSource: string;
  baselineInitialJsKb: number;
  optimizedInitialJsKb: number;
  baselinePortalChunkKb: number;
  optimizedPortalChunkKb: number;
  lighthouseStatus: 'NOT_EXECUTED_IN_HEADLESS_CONTAINER';
  chunks: MeasuredBundleChunk[];
  scalabilityItems: ScalabilityRiskItem[];
}

// 13.6 Backup, Disaster Recovery & Business Continuity
export interface BackupScheduleSpec {
  id: string;
  name: string;
  cadence: 'DAILY' | 'WEEKLY' | 'PRE_RELEASE';
  scope: string;
  retentionProposal: string;
  rpoProposalHours: number;
  rtoProposalHours: number;
  managementApprovalStatus: 'PROPOSED_REQUIRES_MANAGEMENT_APPROVAL';
  cloudExportProviderStatus: 'NOT_CONFIGURED';
}

export interface BackupJobRecord {
  id: string;
  jobId: string;
  sourceEnvironment: AppEnvironment;
  schemaVersion: string;
  createdAt: string;
  actor: string;
  checksumAlgorithm: 'FNV1A_32';
  checksum: string;
  totalRecords: number;
  verificationResult: 'VERIFIED' | 'INTEGRITY_FAILED' | 'UNVERIFIED';
}

export type RestoreRequestStatus =
  | 'REQUESTED'
  | 'CHECKSUM_VERIFIED'
  | 'APPROVED_FOR_ISOLATED_BACKEND'
  | 'REJECTED'
  | 'BLOCKED_FRONTEND_EXECUTION';

export interface RestoreRequestRecord {
  id: string;
  requestId: string;
  backupJobId: string;
  targetEnvironment: AppEnvironment;
  requestedBy: string;
  requestedRole: UserRole;
  reason: string;
  checksumVerified: boolean;
  status: RestoreRequestStatus;
  approvedBy: string | null;
  createdAt: string;
  notes: string;
}

export interface RecoveryRunbookSpec {
  scenarioId: string;
  scenario: string;
  triggerSignal: string;
  immediateContainment: string;
  recoverySteps: string;
  postRecoveryCheck: string;
}

// 13.7 Incident Management & Operational Response
export type IncidentCategory =
  | 'SECURITY'
  | 'AUTHENTICATION'
  | 'DATABASE'
  | 'APPLICATION_OUTAGE'
  | 'DEPLOYMENT'
  | 'DATA_INTEGRITY'
  | 'FINANCIAL_PROCESSING'
  | 'PRIVACY'
  | 'EXTERNAL_PROVIDER'
  | 'PERFORMANCE';

export type IncidentSeverity = 'SEV-1' | 'SEV-2' | 'SEV-3' | 'SEV-4';

export type IncidentStatus =
  | 'DETECTED'
  | 'ACKNOWLEDGED'
  | 'INVESTIGATING'
  | 'MITIGATING'
  | 'MONITORING'
  | 'RESOLVED'
  | 'CLOSED';

export interface IncidentTimelineEntry {
  timestamp: string;
  actor: string;
  action: string;
  note: string;
}

export interface IncidentRecord {
  id: string;
  incidentId: string;
  title: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  environment: AppEnvironment;
  detectionSource: string;
  description: string;
  affectedService: string;
  responsibleTeam: string;
  owner: string;
  reportedAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  rootCause: string;
  correctiveAction: string;
  supportingEvidence: string;
  evidenceImmutable: true;
  autoFinancialMutationAllowed: false;
  timeline: IncidentTimelineEntry[];
}

// 13.8 Release Management, Version Control & Rollback
export type ReleaseStatus =
  | 'DRAFT'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'READY_FOR_DEPLOYMENT'
  | 'DEPLOYED_TO_STAGING'
  | 'STAGING_VERIFIED'
  | 'PRODUCTION_APPROVAL_PENDING'
  | 'DEPLOYED_TO_PRODUCTION'
  | 'ROLLED_BACK'
  | 'CANCELLED';

export interface ReleaseRecord {
  id: string;
  releaseId: string;
  version: string;
  commitSha: string;
  environment: AppEnvironment;
  releaseDate: string;
  owner: string;
  changeSummary: string;
  businessJustification: string;
  technicalImpact: string;
  securityImpact: string;
  databaseImpact: string;
  financialImpact: string;
  rollbackPlan: string;
  modulesAffected: string[];
  testEvidence: string;
  status: ReleaseStatus;
  approvedBy: string | null;
  deploymentStatus: DeploymentProviderStatus;
}

export interface RollbackSafetyAssessment {
  releaseId: string;
  frontendRollbackSupported: boolean;
  databaseRequiresSeparateRecovery: boolean;
  warnings: string[];
}

// 13.9 Enterprise Operations Command Centre & Production Readiness
export type EnterpriseLaunchState =
  | 'DEVELOPMENT_ONLY'
  | 'TECHNICAL_VALIDATION_PENDING'
  | 'TECHNICAL_READY'
  | 'LEGAL_REVIEW_PENDING'
  | 'FINANCIAL_REVIEW_PENDING'
  | 'BUSINESS_APPROVAL_PENDING'
  | 'LAUNCH_BLOCKED'
  | 'GO_LIVE_APPROVED';

export interface ReadinessScorecardCategory {
  id: string;
  order: number;
  category: string;
  status: 'READY' | 'PARTIAL' | 'NOT_CONFIGURED' | 'BLOCKED';
  evidence: string;
  blocker: string | null;
}

export interface EnterpriseCommandCentreSummary {
  evaluatedAt: string;
  activeEnvironment: AppEnvironment;
  appVersion: string;
  technicalReadinessStatus: 'TECHNICAL_READY' | 'TECHNICAL_VALIDATION_PENDING';
  launchState: EnterpriseLaunchState;
  statutoryBlockersCount: number;
  openCriticalIncidents: number;
  verifiedBackupsCount: number;
  scorecard: ReadinessScorecardCategory[];
}

export interface DevOpsActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}
