/**
 * AJA Real Estate — Chapter 12 Security, QA, Isolated AI Roadmap & Launch Readiness
 * Submodule 12.1: Workspace-Scoped Firestore Collection & Index Blueprint
 */

export interface Chapter12SubmoduleSpec {
  code: string;
  title: string;
  docPath: string;
}

export const CHAPTER_12_SUBMODULES: Chapter12SubmoduleSpec[] = [
  {
    code: '12.1',
    title: 'Security, QA & Deployment Architecture',
    docPath: 'docs/SECURITY_QA_DEPLOYMENT_ARCHITECTURE.md',
  },
  {
    code: '12.2',
    title: 'Application Security Verification & RBAC Matrix Validator',
    docPath: 'docs/APPLICATION_SECURITY_VERIFICATION.md',
  },
  {
    code: '12.3',
    title: 'Automated Quality Assurance & Regression Readiness',
    docPath: 'docs/AUTOMATED_QA_REGRESSION_READINESS.md',
  },
  {
    code: '12.4',
    title: 'Isolated Read-Only AI Advisory Roadmap & Guardrails',
    docPath: 'docs/ISOLATED_AI_ADVISORY_ROADMAP.md',
  },
  {
    code: '12.5',
    title: 'Environment Configuration, Secrets & Domain Readiness',
    docPath: 'docs/ENVIRONMENT_SECRETS_DOMAIN_READINESS.md',
  },
  {
    code: '12.6',
    title: 'Backup, Disaster Recovery & Data Export Governance',
    docPath: 'docs/BACKUP_DISASTER_RECOVERY_RUNBOOK.md',
  },
  {
    code: '12.7',
    title: 'Performance, Bundle & Firestore Quota Efficiency Audit',
    docPath: 'docs/PERFORMANCE_FIRESTORE_QUOTA_AUDIT.md',
  },
  {
    code: '12.8',
    title: 'Go-Live Sign-Off Checklist & Hard Launch Blockers',
    docPath: 'docs/GOLIVE_SIGNOFF_LAUNCH_BLOCKERS.md',
  },
  {
    code: '12.9',
    title: 'Post-Launch Monitoring, Maintenance & Release Runbook',
    docPath: 'docs/POST_LAUNCH_MAINTENANCE_RUNBOOK.md',
  },
];

export const READINESS_FIRESTORE_COLLECTIONS = {
  securityAuditRuns: 'workspaces/{workspaceId}/securityAuditRuns/{runId}',
  qaRegressionRuns: 'workspaces/{workspaceId}/qaRegressionRuns/{runId}',
  aiGuardrailPolicies: 'workspaces/{workspaceId}/aiGuardrailPolicies/{policyId}',
  backupManifests: 'workspaces/{workspaceId}/backupManifests/{manifestId}',
  releaseChecklists: 'workspaces/{workspaceId}/releaseChecklists/{releaseId}',
  maintenanceLogs: 'workspaces/{workspaceId}/maintenanceLogs/{logId}',
} as const;

export interface ReadinessCompositeIndex {
  collectionGroup: string;
  fields: { fieldPath: string; order: 'ASCENDING' | 'DESCENDING' }[];
  purpose: string;
}

export const READINESS_COMPOSITE_INDEXES: ReadinessCompositeIndex[] = [
  {
    collectionGroup: 'securityAuditRuns',
    fields: [
      { fieldPath: 'allCriticalPassed', order: 'ASCENDING' },
      { fieldPath: 'executedAt', order: 'DESCENDING' },
    ],
    purpose: 'Filter failing security runs chronologically for Chairman sign-off.',
  },
  {
    collectionGroup: 'qaRegressionRuns',
    fields: [
      { fieldPath: 'allColumnsReconciled', order: 'ASCENDING' },
      { fieldPath: 'executedAt', order: 'DESCENDING' },
    ],
    purpose: 'Track 5-rate-column financial QA regression pass history.',
  },
  {
    collectionGroup: 'aiGuardrailPolicies',
    fields: [
      { fieldPath: 'phase', order: 'ASCENDING' },
      { fieldPath: 'financialWriteAccess', order: 'ASCENDING' },
    ],
    purpose: 'Audit read-only AI advisory boundaries across release phases.',
  },
  {
    collectionGroup: 'backupManifests',
    fields: [
      { fieldPath: 'schemaVersion', order: 'ASCENDING' },
      { fieldPath: 'exportedAt', order: 'DESCENDING' },
    ],
    purpose: 'Verify checksummed backup cadence and disaster recovery readiness.',
  },
  {
    collectionGroup: 'releaseChecklists',
    fields: [
      { fieldPath: 'productionLaunchApproved', order: 'ASCENDING' },
      { fieldPath: 'evaluatedAt', order: 'DESCENDING' },
    ],
    purpose: 'Track release readiness evaluations against DEC-01/02/03 gates.',
  },
  {
    collectionGroup: 'maintenanceLogs',
    fields: [
      { fieldPath: 'cadence', order: 'ASCENDING' },
      { fieldPath: 'completedAt', order: 'DESCENDING' },
    ],
    purpose: 'Audit recurring daily/weekly/monthly post-launch maintenance tasks.',
  },
];

export const READINESS_INVARIANTS = {
  authoritativeDatabase: 'FIREBASE_FIRESTORE',
  aiFinancialApprovalAllowed: false as const,
  clientSideSecretsAllowed: false as const,
  deterministicChecksumAlgorithm: 'FNV1A_32',
  freeTierDailyReadsCap: 50_000,
  freeTierDailyWritesCap: 40_000,
  freeTierDailyRealtimeCap: 50_000,
  rpoTargetHours: 24,
  rtoTargetHours: 4,
} as const;
