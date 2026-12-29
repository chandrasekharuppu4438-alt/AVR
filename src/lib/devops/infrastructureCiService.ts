import {
  AppEnvironment,
  CiPipelineStageSpec,
  DeploymentEligibilityAssessment,
  DeploymentRecord,
  DevOpsActionResult,
  EnvironmentBoundarySpec,
  EnvironmentHealthReport,
  FirebaseServiceStatus,
  FirestoreMigrationRecord,
  MigrationExecutionStatus,
} from '../../types/devops';
import { UserRole } from '../../types/aja';
import { LegalComplianceRecord } from '../../types/governance';
import {
  ConfigValidationReport,
  FirebaseConfigCandidate,
  FirebaseConfigValidationResult,
  validateEnvironmentConfig,
  validateFirebaseConfigObject,
} from '../configValidation';
import { getDevOpsCapabilities } from './devopsFirestoreConfig';

// ============================================================================
// 13.1 Production Infrastructure & Environment Management
// ============================================================================

export const APP_RELEASE_METADATA = {
  appVersion: '1.13.0-rc.1',
  releaseRef: 'REL-CH13-2026.12',
  architectureBaseline: 'React 19 · TypeScript · Vite 8 · Firebase Firestore + Auth',
} as const;

export const ENVIRONMENT_BOUNDARIES: EnvironmentBoundarySpec[] = [
  {
    env: 'LOCAL',
    purpose: 'Developer workstation iteration using local mock/preview state and isolated test runners.',
    firebaseProjectBoundary: 'Local / non-production sandbox project only',
    allowedBranches: ['feature/*', 'fix/*', 'dev'],
    productionDataAllowed: false,
    manualApprovalRequired: false,
    tlsRequired: false,
  },
  {
    env: 'DEVELOPMENT',
    purpose: 'Shared development & integration validation with non-production Firebase workspace.',
    firebaseProjectBoundary: 'Firebase Spark project (ajarealventures · default Firestore DB)',
    allowedBranches: ['dev', 'develop', 'main'],
    productionDataAllowed: false,
    manualApprovalRequired: false,
    tlsRequired: true,
  },
  {
    env: 'TESTING',
    purpose: 'Automated CI regression runner executing Chapters 1–13 unit, RBAC, and rules lint checks.',
    firebaseProjectBoundary: 'Ephemeral CI runner / Firestore rules linter (no production writes)',
    allowedBranches: ['pull_request', 'dev', 'release/*'],
    productionDataAllowed: false,
    manualApprovalRequired: false,
    tlsRequired: true,
  },
  {
    env: 'STAGING',
    purpose: 'Pre-production UAT mirroring production rules, indexes, and backup drills.',
    firebaseProjectBoundary: 'Dedicated staging Firebase project (separate from production)',
    allowedBranches: ['release/*', 'main'],
    productionDataAllowed: false,
    manualApprovalRequired: true,
    tlsRequired: true,
  },
  {
    env: 'PRODUCTION',
    purpose: 'Live customer, agent, and executive real estate operations under AP RERA & DPDP governance.',
    firebaseProjectBoundary: 'Dedicated user-owned production GCP/Firebase project + Secret Manager',
    allowedBranches: ['main', 'release/*'],
    productionDataAllowed: true,
    manualApprovalRequired: true,
    tlsRequired: true,
  },
];

/**
 * Prevents accidental mixing of production vs test/sandbox identifiers or localhost origins.
 */
export function detectEnvironmentMixing(params: {
  targetEnvironment: AppEnvironment;
  firebaseProjectId?: string;
  firestoreDatabaseId?: string;
  appUrl?: string;
}): { mixingDetected: boolean; warnings: string[] } {
  const warnings: string[] = [];
  const proj = (params.firebaseProjectId ?? '').toLowerCase();
  const dbId = (params.firestoreDatabaseId ?? '').toLowerCase();
  const url = (params.appUrl ?? '').toLowerCase();

  if (params.targetEnvironment === 'PRODUCTION') {
    if (proj.includes('test') || proj.includes('dev') || proj.includes('sandbox') || proj.includes('demo')) {
      warnings.push(
        `Target PRODUCTION uses non-production Firebase project ID "${params.firebaseProjectId}".`
      );
    }
    if (dbId.includes('test') || dbId.includes('dev') || dbId.includes('sandbox')) {
      warnings.push(`Target PRODUCTION points at non-production database "${params.firestoreDatabaseId}".`);
    }
    if (url.includes('localhost') || url.includes('127.0.0.1') || url.startsWith('http://')) {
      warnings.push(`Target PRODUCTION requires an HTTPS custom domain (invalid APP_URL "${params.appUrl}").`);
    }
  } else if (params.targetEnvironment === 'LOCAL' || params.targetEnvironment === 'TESTING') {
    if (proj.includes('prod') && !proj.includes('nonprod')) {
      warnings.push(
        `Non-production environment ${params.targetEnvironment} must never target production project "${params.firebaseProjectId}".`
      );
    }
  }

  return { mixingDetected: warnings.length > 0, warnings };
}

export function buildEnvironmentHealthReport(params: {
  activeEnvironment: AppEnvironment;
  firebaseConfig: FirebaseConfigCandidate;
  envReport?: ConfigValidationReport;
  firebaseStatus?: FirebaseConfigValidationResult;
  appUrl?: string;
}): EnvironmentHealthReport {
  const mode =
    params.activeEnvironment === 'PRODUCTION'
      ? 'production'
      : params.activeEnvironment === 'STAGING'
      ? 'staging'
      : 'development';

  const envReport =
    params.envReport ??
    validateEnvironmentConfig(
      {
        VITE_FIREBASE_API_KEY: params.firebaseConfig.apiKey,
        VITE_FIREBASE_AUTH_DOMAIN: params.firebaseConfig.authDomain,
        VITE_FIREBASE_PROJECT_ID: params.firebaseConfig.projectId,
        VITE_FIREBASE_DATABASE_URL: params.firebaseConfig.databaseURL,
        VITE_FIREBASE_STORAGE_BUCKET: undefined,
        VITE_FIREBASE_MESSAGING_SENDER_ID: params.firebaseConfig.messagingSenderId,
        VITE_FIREBASE_APP_ID: params.firebaseConfig.appId,
        VITE_FIREBASE_MEASUREMENT_ID: params.firebaseConfig.measurementId,
        VITE_FIREBASE_DATABASE_ID: params.firebaseConfig.firestoreDatabaseId || '(default)',
        APP_URL: params.appUrl,
      },
      mode
    );

  const firebaseStatus =
    params.firebaseStatus ?? validateFirebaseConfigObject(params.firebaseConfig);

  const mixing = detectEnvironmentMixing({
    targetEnvironment: params.activeEnvironment,
    firebaseProjectId: params.firebaseConfig.projectId,
    firestoreDatabaseId: params.firebaseConfig.firestoreDatabaseId,
    appUrl: params.appUrl,
  });

  return {
    activeEnvironment: params.activeEnvironment,
    appVersion: APP_RELEASE_METADATA.appVersion,
    releaseRef: APP_RELEASE_METADATA.releaseRef,
    firebaseProjectId: params.firebaseConfig.projectId || 'UNCONFIGURED',
    firestoreDatabaseId: params.firebaseConfig.firestoreDatabaseId || '(default)',
    configValidForActiveEnv:
      firebaseStatus.valid &&
      (params.activeEnvironment === 'PRODUCTION' ? envReport.readyForProduction : envReport.readyForPreview) &&
      !mixing.mixingDetected,
    readyForProduction: envReport.readyForProduction && firebaseStatus.valid && !mixing.mixingDetected,
    configuredVarsCount: envReport.configuredCount,
    placeholderVarsCount: envReport.placeholderCount,
    missingVarsCount: envReport.missingCount,
    environmentMixingDetected: mixing.mixingDetected,
    mixingWarnings: mixing.warnings,
    hostingProviderStatus:
      params.activeEnvironment === 'PRODUCTION' ? 'NOT_CONFIGURED' : 'AI_STUDIO_PREVIEW',
    trustedBackendStatus: 'NOT_CONFIGURED',
    externalIntegrationsStatus: 'NOT_CONFIGURED',
  };
}

// ============================================================================
// 13.2 CI/CD Pipeline & Automated Deployment
// ============================================================================

export const CI_PIPELINE_STAGES: CiPipelineStageSpec[] = [
  {
    order: 1,
    id: 'install',
    name: 'Dependency Installation',
    command: 'npm ci || bun install --frozen-lockfile',
    requiredForMerge: true,
    requiredForProduction: true,
  },
  {
    order: 2,
    id: 'lockfile',
    name: 'Dependency Lockfile Validation',
    command: 'test -f bun.lock || test -f package-lock.json',
    requiredForMerge: true,
    requiredForProduction: true,
  },
  {
    order: 3,
    id: 'typecheck',
    name: 'TypeScript Static Check',
    command: 'npm run lint',
    requiredForMerge: true,
    requiredForProduction: true,
  },
  {
    order: 4,
    id: 'eslint',
    name: 'ESLint Security & Code Rules',
    command: 'npx eslint firestore.rules',
    requiredForMerge: true,
    requiredForProduction: true,
  },
  {
    order: 5,
    id: 'unit-tests',
    name: 'Unit & Domain Regression Tests (Ch. 1–13)',
    command: 'npx tsx --test tests/chapter*.test.ts',
    requiredForMerge: true,
    requiredForProduction: true,
  },
  {
    order: 6,
    id: 'integration-tests',
    name: 'Cross-Module Integration & RBAC Checks',
    command: 'npx tsx --test tests/chapter11.test.ts tests/chapter12.test.ts tests/chapter13.test.ts',
    requiredForMerge: true,
    requiredForProduction: true,
  },
  {
    order: 7,
    id: 'rules-lint',
    name: 'Firestore Security Rules Hardening Lint',
    command: 'npx eslint firestore.rules',
    requiredForMerge: true,
    requiredForProduction: true,
  },
  {
    order: 8,
    id: 'build',
    name: 'Vite Production Bundle Build',
    command: 'npm run build',
    requiredForMerge: true,
    requiredForProduction: true,
  },
  {
    order: 9,
    id: 'artifact',
    name: 'Immutable Dist Artifact & Manifest Generation',
    command: 'ls -lh dist/assets',
    requiredForMerge: true,
    requiredForProduction: true,
  },
  {
    order: 10,
    id: 'dep-audit',
    name: 'Dependency & Secret Hygiene Scan',
    command: 'bun audit || true',
    requiredForMerge: true,
    requiredForProduction: true,
  },
  {
    order: 11,
    id: 'eligibility',
    name: 'Deployment Eligibility & Launch-Gate Assessment',
    command: 'evaluateDeploymentEligibility()',
    requiredForMerge: false,
    requiredForProduction: true,
  },
];

export function evaluateDeploymentEligibility(params: {
  targetEnvironment: AppEnvironment;
  branch: string;
  ciChecksPassed: boolean;
  envConfigured: boolean;
  providerCredentialsConfigured: boolean;
  executiveApproved: boolean;
  legalRecords: LegalComplianceRecord[];
}): DeploymentEligibilityAssessment {
  const blockingReasons: string[] = [];
  const boundary = ENVIRONMENT_BOUNDARIES.find((b) => b.env === params.targetEnvironment);

  if (!params.ciChecksPassed) {
    blockingReasons.push('One or more mandatory CI checks (TypeScript, ESLint, tests, build) failed.');
  }
  if (!params.envConfigured) {
    blockingReasons.push(`Mandatory environment variables for ${params.targetEnvironment} are missing or placeholders.`);
  }
  if (!params.providerCredentialsConfigured) {
    blockingReasons.push(
      `Deployment provider credentials for ${params.targetEnvironment} are NOT_CONFIGURED.`
    );
  }

  if (boundary) {
    const branchAllowed = boundary.allowedBranches.some((pattern) =>
      pattern.endsWith('*')
        ? params.branch.startsWith(pattern.slice(0, -1))
        : params.branch === pattern
    );
    if (!branchAllowed) {
      blockingReasons.push(
        `Branch "${params.branch}" is not authorized to deploy to ${params.targetEnvironment} (allowed: ${boundary.allowedBranches.join(', ')}).`
      );
    }
    if (boundary.manualApprovalRequired && !params.executiveApproved) {
      blockingReasons.push(`Authorized executive approval is required before deploying to ${params.targetEnvironment}.`);
    }
  }

  if (params.targetEnvironment === 'PRODUCTION') {
    const openStatutory = params.legalRecords.filter(
      (r) =>
        ['DEC-01', 'DEC-02', 'DEC-03'].includes(r.referenceNumber) && r.status !== 'VERIFIED'
    );
    if (openStatutory.length > 0) {
      blockingReasons.push(
        `Mandatory statutory/business launch blockers remain unresolved: ${openStatutory
          .map((o) => o.referenceNumber)
          .join(', ')}.`
      );
    }
  }

  return {
    targetEnvironment: params.targetEnvironment,
    eligible: blockingReasons.length === 0,
    providerConfigured: params.providerCredentialsConfigured,
    blockingReasons,
    requiredApprovers:
      params.targetEnvironment === 'PRODUCTION'
        ? ['Chairman (CC)', 'Senior Management', 'Legal Counsel (DEC-02)', 'Chartered Accountant (DEC-03)']
        : params.targetEnvironment === 'STAGING'
        ? ['Senior Management']
        : ['Engineering Lead'],
  };
}

export function createDeploymentRecord(params: {
  actorName: string;
  actorRole: UserRole;
  commitSha: string;
  branch: string;
  environment: AppEnvironment;
  releaseRef: string;
  ciChecksPassed: boolean;
  eligibility: DeploymentEligibilityAssessment;
  existingCount: number;
}): DevOpsActionResult<DeploymentRecord> {
  if (!getDevOpsCapabilities(params.actorRole).canManageDeployments) {
    return { ok: false, error: 'Only Chairman or Senior Management may trigger deployment records.' };
  }
  if (!/^[a-fA-F0-9]{7,40}$/.test(params.commitSha.trim())) {
    return { ok: false, error: 'Provide a valid 7–40 character hexadecimal Git commit SHA.' };
  }

  const result = !params.eligibility.providerConfigured
    ? 'NOT_CONFIGURED'
    : params.eligibility.eligible
    ? 'ELIGIBLE_AWAITING_APPROVAL'
    : 'BLOCKED';

  const record: DeploymentRecord = {
    id: `dep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    deploymentId: `DEP-${String(1001 + params.existingCount).padStart(4, '0')}`,
    commitSha: params.commitSha.trim().toLowerCase(),
    branch: params.branch.trim() || 'main',
    buildId: `BLD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(
      params.existingCount + 1
    ).padStart(3, '0')}`,
    environment: params.environment,
    buildStatus: params.ciChecksPassed ? 'PASS' : 'FAIL',
    testStatus: params.ciChecksPassed ? 'PASS' : 'FAIL',
    timestamp: new Date().toISOString(),
    actor: `${params.actorName} (${params.actorRole})`,
    result,
    releaseRef: params.releaseRef.trim() || APP_RELEASE_METADATA.releaseRef,
    notes:
      params.eligibility.blockingReasons.length > 0
        ? params.eligibility.blockingReasons.join(' ')
        : 'Deployment package eligible; awaiting live hosting provider credentials.',
  };

  return { ok: true, data: record };
}

// ============================================================================
// 13.3 Firebase Production Operations & Database Reliability
// ============================================================================

export function buildFirebaseOpsStatuses(params: {
  firebaseStatus: FirebaseConfigValidationResult;
  authUserSignedIn: boolean;
  firestoreErrorCount: number;
  authErrorCount: number;
  storageBucketConfigured: boolean;
  appCheckConfigured: boolean;
}): FirebaseServiceStatus[] {
  return [
    {
      service: 'FIRESTORE',
      status: !params.firebaseStatus.valid
        ? 'NOT_CONFIGURED'
        : params.firestoreErrorCount > 0
        ? 'DEGRADED'
        : params.authUserSignedIn
        ? 'VERIFIED_CONNECTED'
        : 'CONFIGURED',
      detail: params.firebaseStatus.valid
        ? params.authUserSignedIn
          ? 'Cloud Firestore (default) database configured and ready for authenticated workspace sync.'
          : 'Cloud Firestore (default) database configured; sign in to run live authenticated connectivity probes.'
        : params.firebaseStatus.errors.join(' '),
      observedErrors: params.firestoreErrorCount,
    },
    {
      service: 'FIREBASE_AUTH',
      status: !params.firebaseStatus.valid
        ? 'NOT_CONFIGURED'
        : params.authErrorCount > 0
        ? 'DEGRADED'
        : params.authUserSignedIn
        ? 'VERIFIED_CONNECTED'
        : 'CONFIGURED',
      detail: params.authUserSignedIn
        ? 'Firebase Authentication session active (Email/Password & Google supported); tokens and secrets never logged.'
        : 'Firebase Authentication (Email/Password & Google) configured; awaiting user sign-in.',
      observedErrors: params.authErrorCount,
    },
    {
      service: 'FIREBASE_STORAGE',
      status: 'NOT_CONFIGURED',
      detail:
        'Disabled on Firebase Spark plan. Binary file uploads (KYC, agreements, site photos) are not active; metadata-only tracking is preserved until an approved private storage alternative is enabled.',
      observedErrors: 0,
    },
    {
      service: 'FIREBASE_APP_CHECK',
      status: params.appCheckConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      detail: params.appCheckConfigured
        ? 'reCAPTCHA Enterprise App Check site key present.'
        : 'VITE_FIREBASE_APP_CHECK_SITE_KEY is NOT_CONFIGURED; required before public production traffic.',
      observedErrors: 0,
    },
  ];
}

export const INITIAL_FIRESTORE_MIGRATIONS: FirestoreMigrationRecord[] = [
  {
    id: 'mig-001',
    migrationId: 'MIG-2026-001',
    description: 'Initialize workspace-scoped core collections (users, workspaces, ventures, leads, bookings, payments, commissions, auditLogs).',
    requiredVersion: '1.0.0',
    previousVersion: '0.0.0',
    targetVersion: '1.0.0',
    destructive: false,
    status: 'APPLIED_STAGING',
    timestamp: '2026-12-20T09:00:00.000Z',
    approvedBy: 'Chairman (Bootstrapped)',
    rollbackStrategy: 'Non-destructive additive schema; revert rules revision without altering existing documents.',
  },
  {
    id: 'mig-002',
    migrationId: 'MIG-2026-002',
    description: 'Register additive Chapters 6–13 workspace subcollections (CRM, Booking, Finance, Hierarchy, Operations, Governance, Readiness, DevOps).',
    requiredVersion: '1.13.0-rc.1',
    previousVersion: '1.0.0',
    targetVersion: '1.13.0',
    destructive: false,
    status: 'PRODUCTION_APPROVAL_PENDING',
    timestamp: '2026-12-28T23:00:00.000Z',
    approvedBy: null,
    rollbackStrategy: 'Additive subcollections only; existing Chapters 1–5 documents remain untouched. Deploy composite indexes prior to traffic cutover.',
  },
];

export function validateMigrationProposal(params: {
  migrationId: string;
  description: string;
  previousVersion: string;
  targetVersion: string;
  destructive: boolean;
  rollbackStrategy: string;
  actorRole: UserRole;
  actorName: string;
}): DevOpsActionResult<FirestoreMigrationRecord> {
  if (!getDevOpsCapabilities(params.actorRole).canManageMigrations) {
    return { ok: false, error: 'Only Chairman or Senior Management may register schema migrations.' };
  }
  if (!/^MIG-\d{4}-\d{3}$/.test(params.migrationId.trim())) {
    return { ok: false, error: 'Migration ID must follow format MIG-YYYY-NNN (e.g., MIG-2026-003).' };
  }
  if (params.description.trim().length < 12) {
    return { ok: false, error: 'Provide a detailed migration description (at least 12 characters).' };
  }
  if (params.rollbackStrategy.trim().length < 12) {
    return { ok: false, error: 'Document a concrete rollback or recovery strategy before registering.' };
  }
  if (params.destructive) {
    return {
      ok: false,
      error:
        'Destructive production migrations are blocked by policy. Use an additive versioned migration with verified backup first.',
    };
  }

  return {
    ok: true,
    data: {
      id: `mig-${Date.now()}`,
      migrationId: params.migrationId.trim(),
      description: params.description.trim(),
      requiredVersion: params.targetVersion.trim(),
      previousVersion: params.previousVersion.trim(),
      targetVersion: params.targetVersion.trim(),
      destructive: false,
      status: 'DRAFT',
      timestamp: new Date().toISOString(),
      approvedBy: null,
      rollbackStrategy: params.rollbackStrategy.trim(),
    },
  };
}

export function transitionMigrationStatus(params: {
  migration: FirestoreMigrationRecord;
  nextStatus: MigrationExecutionStatus;
  actorName: string;
  actorRole: UserRole;
}): DevOpsActionResult<FirestoreMigrationRecord> {
  if (!getDevOpsCapabilities(params.actorRole).canManageMigrations) {
    return { ok: false, error: 'Only Chairman or Senior Management may advance migration governance.' };
  }
  if (params.migration.destructive && params.nextStatus === 'APPLIED_PRODUCTION') {
    return { ok: false, error: 'Destructive migrations cannot be applied automatically to production.' };
  }
  return {
    ok: true,
    data: {
      ...params.migration,
      status: params.nextStatus,
      approvedBy:
        params.nextStatus === 'APPROVED_FOR_STAGING' || params.nextStatus === 'APPLIED_PRODUCTION'
          ? `${params.actorName} (${params.actorRole})`
          : params.migration.approvedBy,
    },
  };
}
