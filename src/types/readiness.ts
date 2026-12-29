import { CommissionRateColumn, UserRole } from './aja';

export type ReadinessSubView = 'security-qa' | 'ai-roadmap' | 'deployment-backup';

export type SecurityCheckSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM';
export type SecurityCheckStatus = 'PASS' | 'FAIL' | 'WARN';

export interface SecurityVerificationCheck {
  id: string;
  controlCode: string;
  category:
    | 'COMMISSION_INTEGRITY'
    | 'RBAC_ISOLATION'
    | 'DATA_PROTECTION'
    | 'AI_ISOLATION'
    | 'GRAPH_INTEGRITY'
    | 'CONFIG_HYGIENE';
  title: string;
  severity: SecurityCheckSeverity;
  status: SecurityCheckStatus;
  evidence: string;
  remediation?: string;
}

export interface SecurityVerificationReport {
  executedAt: string;
  executedBy: string;
  passedCount: number;
  warnCount: number;
  failedCount: number;
  allCriticalPassed: boolean;
  checks: SecurityVerificationCheck[];
}

export interface FiveColumnQaRow {
  rateColumn: CommissionRateColumn;
  areaSqYd: number;
  fullPoolInr: number;
  fullAllocatedPercent: number;
  fullAllocatedInr: number;
  ccAllocatedInr: number;
  partial50PoolInr: number;
  partial50AllocatedInr: number;
  reconciled: boolean;
}

export interface QaRegressionReport {
  executedAt: string;
  allColumnsReconciled: boolean;
  ccZeroVerified: boolean;
  partialScalingVerified: boolean;
  rows: FiveColumnQaRow[];
}

export interface AiAdvisoryCapabilitySpec {
  id: string;
  phase: 'PHASE_2_READ_ONLY' | 'PHASE_3_ASSISTIVE';
  title: string;
  permittedScope: string;
  strictProhibition: string;
  humanApprovalRequired: true;
  financialWriteAccess: false;
}

export interface AiGatewayAdapterStatus {
  provider: 'GEMINI_SERVER_PROXY';
  status: 'PROVIDER_NOT_CONFIGURED';
  financialAuthority: 'STRICTLY_PROHIBITED';
  piiRedactionRequired: true;
  requiredServerEnv: string[];
  detail: string;
}

export interface PiiRedactionPreview {
  originalLength: number;
  redactedText: string;
  redactionsApplied: {
    emails: number;
    mobiles: number;
    panNumbers: number;
    aadhaarNumbers: number;
  };
}

export interface WorkspaceBackupPayload {
  schemaVersion: 'AJA_WORKSPACE_BACKUP_V1';
  exportedAt: string;
  exportedBy: string;
  exportedRole: UserRole;
  checksum: string;
  recordCounts: {
    ventures: number;
    plots: number;
    members: number;
    leads: number;
    bookings: number;
    payments: number;
    commissions: number;
    auditLogs: number;
  };
  data: {
    ventures: unknown[];
    plots: unknown[];
    members: unknown[];
    leads: unknown[];
    bookings: unknown[];
    payments: unknown[];
    commissions: unknown[];
    auditLogs: unknown[];
  };
}

export interface BackupValidationResult {
  valid: boolean;
  checksumMatched: boolean;
  errors: string[];
}

export interface FirestoreQuotaAudit {
  tierName: 'Firestore Enterprise Free Tier (Daily)';
  estimatedDailyReads: number;
  freeTierDailyReadsCap: number;
  readsUtilizationPercent: number;
  estimatedDailyWrites: number;
  freeTierDailyWritesCap: number;
  writesUtilizationPercent: number;
  totalTrackedDocuments: number;
  optimizationRecommendations: string[];
}

export interface GoLiveBlockerItem {
  id: string;
  category: 'LEGAL_COUNSEL' | 'TAX_CA' | 'INFRASTRUCTURE' | 'SECURITY' | 'QA';
  title: string;
  status: 'BLOCKED' | 'READY' | 'ACTION_REQUIRED';
  owner: string;
  detail: string;
}

export interface GoLiveReadinessReport {
  evaluatedAt: string;
  productionLaunchApproved: boolean;
  readyCount: number;
  blockedCount: number;
  actionRequiredCount: number;
  blockers: GoLiveBlockerItem[];
}

export interface MaintenanceRunbookItem {
  cadence: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY';
  task: string;
  ownerRole: string;
  verificationArtifact: string;
}

export interface ReadinessCapabilities {
  canAccessHub: boolean;
  canRunSecurityAudit: boolean;
  canExportBackup: boolean;
  canRecordSignOffNote: boolean;
}
