import {
  AuditLog,
  Booking,
  CommissionEntry,
  Lead,
  Member,
  Payment,
  Plot,
  UserRole,
  Venture,
} from '../../types/aja';
import { LegalComplianceRecord } from '../../types/governance';
import {
  BackupValidationResult,
  FirestoreQuotaAudit,
  FiveColumnQaRow,
  GoLiveBlockerItem,
  GoLiveReadinessReport,
  MaintenanceRunbookItem,
  QaRegressionReport,
  SecurityVerificationReport,
  WorkspaceBackupPayload,
} from '../../types/readiness';
import { PENDING_BUSINESS_DECISIONS } from '../businessRules';
import {
  calculateDifferentialCommission,
  ChainMemberInput,
  COMMISSION_RATE_COLUMNS,
} from '../commissionEngine';
import { ConfigValidationReport, FirebaseConfigValidationResult } from '../configValidation';
import { computeDeterministicChecksum } from '../governance/executiveBiService';
import { sanitizeCsvCell } from '../hierarchy/networkPerformanceService';
import { READINESS_INVARIANTS } from './readinessFirestoreConfig';

const REFERENCE_FULL_CHAIN: ChainMemberInput[] = [
  { memberId: 'QA-MM', name: 'QA MM', rank: 'MM' },
  { memberId: 'QA-SMM', name: 'QA SMM', rank: 'SMM' },
  { memberId: 'QA-DGM', name: 'QA DGM', rank: 'DGM' },
  { memberId: 'QA-GM', name: 'QA GM', rank: 'GM' },
  { memberId: 'QA-CGM', name: 'QA CGM', rank: 'CGM' },
  { memberId: 'QA-DED', name: 'QA DED', rank: 'DED' },
  { memberId: 'QA-ED', name: 'QA ED', rank: 'ED' },
  { memberId: 'QA-SRED', name: 'QA SRED', rank: 'SRED' },
  { memberId: 'QA-CC', name: 'QA Chairman Club', rank: 'CC' },
];

/**
 * 12.3 Deterministic QA Proof across all 5 Commission Rate Columns (₹2000 → ₹1000)
 * Verifies exact pool reconciliation, 100% cap, CC=₹0 exclusion, and 50% partial payment scaling.
 */
export function runFiveColumnQaProof(areaSqYd = 200): QaRegressionReport {
  const rows: FiveColumnQaRow[] = COMMISSION_RATE_COLUMNS.map((rateColumn) => {
    const full = calculateDifferentialCommission(REFERENCE_FULL_CHAIN, rateColumn, areaSqYd, 1);
    const partial = calculateDifferentialCommission(REFERENCE_FULL_CHAIN, rateColumn, areaSqYd, 0.5);
    const ccItem = full.items.find((i) => i.rank === 'CC');
    const ccAllocatedInr = ccItem?.amount ?? 0;

    const reconciled =
      full.reconciled &&
      partial.reconciled &&
      full.allocatedPercent === 100 &&
      full.allocatedAmount === full.poolTotal &&
      ccAllocatedInr === 0 &&
      partial.allocatedAmount === Math.round(full.allocatedAmount * 0.5);

    return {
      rateColumn,
      areaSqYd,
      fullPoolInr: full.poolTotal,
      fullAllocatedPercent: full.allocatedPercent,
      fullAllocatedInr: full.allocatedAmount,
      ccAllocatedInr,
      partial50PoolInr: partial.eligiblePool,
      partial50AllocatedInr: partial.allocatedAmount,
      reconciled,
    };
  });

  return {
    executedAt: new Date().toISOString(),
    allColumnsReconciled: rows.every((r) => r.reconciled),
    ccZeroVerified: rows.every((r) => r.ccAllocatedInr === 0),
    partialScalingVerified: rows.every((r) => r.partial50AllocatedInr === Math.round(r.fullAllocatedInr * 0.5)),
    rows,
  };
}

/**
 * 12.6 Deterministic Checksummed Workspace Backup Builder & Validator
 */
export function buildWorkspaceBackupPayload(params: {
  exportedBy: string;
  exportedRole: UserRole;
  ventures: Venture[];
  plots: Plot[];
  members: Member[];
  leads: Lead[];
  bookings: Booking[];
  payments: Payment[];
  commissions: CommissionEntry[];
  auditLogs: AuditLog[];
}): WorkspaceBackupPayload {
  const data = {
    ventures: params.ventures,
    plots: params.plots,
    members: params.members,
    leads: params.leads,
    bookings: params.bookings,
    payments: params.payments,
    commissions: params.commissions,
    auditLogs: params.auditLogs,
  };
  const checksum = computeDeterministicChecksum(JSON.stringify(data));

  return {
    schemaVersion: 'AJA_WORKSPACE_BACKUP_V1',
    exportedAt: new Date().toISOString(),
    exportedBy: params.exportedBy,
    exportedRole: params.exportedRole,
    checksum,
    recordCounts: {
      ventures: params.ventures.length,
      plots: params.plots.length,
      members: params.members.length,
      leads: params.leads.length,
      bookings: params.bookings.length,
      payments: params.payments.length,
      commissions: params.commissions.length,
      auditLogs: params.auditLogs.length,
    },
    data,
  };
}

export function validateWorkspaceBackupPayload(rawJson: string): BackupValidationResult {
  const errors: string[] = [];
  let parsed: Partial<WorkspaceBackupPayload>;
  try {
    parsed = JSON.parse(rawJson) as Partial<WorkspaceBackupPayload>;
  } catch {
    return { valid: false, checksumMatched: false, errors: ['Malformed JSON backup payload.'] };
  }

  if (parsed.schemaVersion !== 'AJA_WORKSPACE_BACKUP_V1') {
    errors.push('Unsupported or missing schemaVersion (expected AJA_WORKSPACE_BACKUP_V1).');
  }
  if (!parsed.data || typeof parsed.data !== 'object') {
    errors.push('Missing workspace data payload.');
    return { valid: false, checksumMatched: false, errors };
  }

  const requiredArrays = [
    'ventures',
    'plots',
    'members',
    'leads',
    'bookings',
    'payments',
    'commissions',
    'auditLogs',
  ] as const;

  for (const key of requiredArrays) {
    if (!Array.isArray(parsed.data[key])) {
      errors.push(`Backup missing required array: data.${key}`);
    }
  }

  const recomputed = computeDeterministicChecksum(JSON.stringify(parsed.data));
  const checksumMatched = parsed.checksum === recomputed;
  if (!checksumMatched) {
    errors.push(
      `Checksum mismatch: expected ${parsed.checksum ?? 'NONE'}, computed ${recomputed}.`
    );
  }

  return {
    valid: errors.length === 0 && checksumMatched,
    checksumMatched,
    errors,
  };
}

/**
 * 12.7 Performance & Firestore Enterprise Free-Tier Quota Efficiency Audit
 */
export function analyzeFirestoreQuotaEfficiency(params: {
  venturesCount: number;
  plotsCount: number;
  membersCount: number;
  leadsCount: number;
  bookingsCount: number;
  paymentsCount: number;
  commissionsCount: number;
  auditLogsCount: number;
  estimatedDailyActiveUsers?: number;
}): FirestoreQuotaAudit {
  const dau = Math.max(1, params.estimatedDailyActiveUsers ?? 25);
  const totalTrackedDocuments =
    params.venturesCount +
    params.plotsCount +
    params.membersCount +
    params.leadsCount +
    params.bookingsCount +
    params.paymentsCount +
    params.commissionsCount +
    params.auditLogsCount;

  // Conservative estimate: paginated initial workspace read (~35 docs/session * 2 sessions/user) + writes (~8 mutations/user/day)
  const estimatedDailyReads = Math.min(totalTrackedDocuments, 60) * dau * 2;
  const estimatedDailyWrites = dau * 12;

  const readsUtilizationPercent = Number(
    ((estimatedDailyReads / READINESS_INVARIANTS.freeTierDailyReadsCap) * 100).toFixed(1)
  );
  const writesUtilizationPercent = Number(
    ((estimatedDailyWrites / READINESS_INVARIANTS.freeTierDailyWritesCap) * 100).toFixed(1)
  );

  const optimizationRecommendations: string[] = [
    'Keep Firestore queries paginated with limit(25–50) and composite indexes on workspaceId + createdAt.',
    'Prefer one-time getDocs() reads on reporting tabs rather than unbounded onSnapshot() listeners.',
    'Batch commission ledger writes atomically per verified payment to stay well inside 40k daily write quota.',
  ];

  if (readsUtilizationPercent > 60) {
    optimizationRecommendations.push(
      'Reads approaching 60% of free tier — enable local cache persistence and aggregate BI rollups.'
    );
  }

  return {
    tierName: 'Firestore Enterprise Free Tier (Daily)',
    estimatedDailyReads,
    freeTierDailyReadsCap: READINESS_INVARIANTS.freeTierDailyReadsCap,
    readsUtilizationPercent,
    estimatedDailyWrites,
    freeTierDailyWritesCap: READINESS_INVARIANTS.freeTierDailyWritesCap,
    writesUtilizationPercent,
    totalTrackedDocuments,
    optimizationRecommendations,
  };
}

/**
 * 12.8 Honest Go-Live Readiness Gate Evaluator
 * Never claims production launch approval while DEC-01/02/03 legal/CA gates or security checks remain open.
 */
export function evaluateGoLiveReadiness(params: {
  securityReport: SecurityVerificationReport;
  qaReport: QaRegressionReport;
  firebaseStatus: FirebaseConfigValidationResult;
  envReport: ConfigValidationReport;
  legalRecords: LegalComplianceRecord[];
}): GoLiveReadinessReport {
  const blockers: GoLiveBlockerItem[] = [];

  // Security verification gate
  blockers.push({
    id: 'gate-sec',
    category: 'SECURITY',
    title: '10-Point Application Security & RBAC Verification',
    status: params.securityReport.allCriticalPassed ? 'READY' : 'BLOCKED',
    owner: 'Security Engineer / Chairman',
    detail: `${params.securityReport.passedCount}/${params.securityReport.checks.length} security controls passing.`,
  });

  // 5-column QA gate
  blockers.push({
    id: 'gate-qa',
    category: 'QA',
    title: '5-Column Differential Commission & Partial Payment Proof',
    status: params.qaReport.allColumnsReconciled ? 'READY' : 'BLOCKED',
    owner: 'Financial QA Engineer',
    detail: params.qaReport.allColumnsReconciled
      ? 'All 5 columns (₹2000–₹1000), CC=0%, and 50% partial scaling reconciled.'
      : 'One or more commission columns failed reconciliation.',
  });

  // Firebase config gate
  blockers.push({
    id: 'gate-firebase',
    category: 'INFRASTRUCTURE',
    title: 'Firebase Firestore & Auth Provisioning Config',
    status: params.firebaseStatus.valid ? 'READY' : 'BLOCKED',
    owner: 'Cloud Architect',
    detail: params.firebaseStatus.valid
      ? 'Environment-driven Firebase Web App config populated for project ajarealventures ((default) Firestore database; Storage disabled on Spark).'
      : params.firebaseStatus.errors.join(' '),
  });

  // Production environment secrets & App Check gate
  blockers.push({
    id: 'gate-env-prod',
    category: 'INFRASTRUCTURE',
    title: 'Production Env Vars, App Check & Trusted Backend API',
    status: params.envReport.readyForProduction ? 'READY' : 'ACTION_REQUIRED',
    owner: 'DevOps / Release Owner',
    detail: params.envReport.readyForProduction
      ? 'All production environment variables configured.'
      : 'Production-only keys (APP_URL, API_BASE_URL, ALLOWED_CORS_ORIGINS, VITE_FIREBASE_APP_CHECK_SITE_KEY) await production deployment.',
  });

  // Honest surfacing of DEC-01 / DEC-02 / DEC-03 pending governance gates
  for (const dec of PENDING_BUSINESS_DECISIONS) {
    const linkedRecord = params.legalRecords.find((r) => r.referenceNumber === dec.id);
    const isVerified = linkedRecord?.status === 'VERIFIED';
    blockers.push({
      id: `gate-${dec.id.toLowerCase()}`,
      category: dec.id === 'DEC-03' ? 'TAX_CA' : 'LEGAL_COUNSEL',
      title: `${dec.id} · ${dec.topic}`,
      status: isVerified ? 'READY' : 'BLOCKED',
      owner: dec.id === 'DEC-03' ? 'Chartered Accountant' : 'Indian Legal Counsel & Board',
      detail: isVerified
        ? `Verified in legal register by ${linkedRecord?.lastReviewedBy} on ${linkedRecord?.lastReviewedAt}.`
        : dec.ownerAction,
    });
  }

  const readyCount = blockers.filter((b) => b.status === 'READY').length;
  const blockedCount = blockers.filter((b) => b.status === 'BLOCKED').length;
  const actionRequiredCount = blockers.filter((b) => b.status === 'ACTION_REQUIRED').length;

  return {
    evaluatedAt: new Date().toISOString(),
    productionLaunchApproved: blockedCount === 0 && actionRequiredCount === 0,
    readyCount,
    blockedCount,
    actionRequiredCount,
    blockers,
  };
}

export const POST_LAUNCH_MAINTENANCE_RUNBOOK: MaintenanceRunbookItem[] = [
  {
    cadence: 'DAILY',
    task: 'Verify payment reconciliation queue, UTR payout settlements, and Firestore daily read/write utilization.',
    ownerRole: 'Finance Manager / Senior Management',
    verificationArtifact: 'Executive Reports & Reconciliation CSV',
  },
  {
    cadence: 'WEEKLY',
    task: 'Export checksummed workspace JSON backup and verify integrity checksum against disaster recovery checklist.',
    ownerRole: 'Chairman / Operations Lead',
    verificationArtifact: 'AJA_WORKSPACE_BACKUP_V1 JSON + FNV32 checksum',
  },
  {
    cadence: 'MONTHLY',
    task: 'Re-run 10-point security audit, 5-column QA proof, and review open DPDP privacy & AP RERA filing dates.',
    ownerRole: 'Chairman & Legal Counsel',
    verificationArtifact: 'Chapter 11 & 12 Compliance + Readiness CSV Pack',
  },
  {
    cadence: 'QUARTERLY',
    task: 'Audit Firebase Auth roles, rotate server-side API credentials in Secret Manager, and review CA TDS/GST filings.',
    ownerRole: 'Cloud Admin & Chartered Accountant',
    verificationArtifact: 'Quarterly Board Security & Statutory Sign-Off',
  },
];

export function buildLaunchReadinessCsv(report: GoLiveReadinessReport): string {
  const headers = ['Gate ID', 'Category', 'Title', 'Status', 'Owner', 'Detail'];
  const rows = report.blockers.map((b) =>
    [b.id, b.category, b.title, b.status, b.owner, b.detail].map(sanitizeCsvCell).join(',')
  );
  return [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
}
