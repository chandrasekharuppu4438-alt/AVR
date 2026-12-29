import type { CadreRank } from '../../types/aja';
import type {
  CommissionLedgerStatus,
  LegacyFirestoreCommissionStatus,
} from '../../types/finance';

/**
 * Chapter 8.1 — Financial Management Firestore Collections, Indexing & Governance Config
 *
 * Database Architecture Decision (preserved from Ch.2–Ch.7):
 * - Firebase Firestore (`ai-studio-ajarealestate-c985159f-cf25-4c3f-8ac0-b0099a3d8111`)
 *   is the sole authoritative production database.
 * - Live `firestore.rules` enforce:
 *   `/workspaces/{wsId}/commissions/{commissionId}` where
 *     rank in ['MM', 'SMM', 'DGM', 'GM', 'CGM', 'DED', 'ED', 'SRED'] (strictly excluding 'CC')
 *     status in ['PENDING', 'APPROVED', 'REVERSED']
 */

export interface Chapter8SubmoduleMeta {
  code: string;
  title: string;
  serviceModule: string;
  primaryCollections: string[];
  governanceGuarantee: string;
}

export const CHAPTER_8_SUBMODULES: Chapter8SubmoduleMeta[] = [
  {
    code: '8.1',
    title: 'Financial Management Architecture',
    serviceModule: 'moneyMath.ts, financeFirestoreConfig.ts, financePermissions.ts',
    primaryCollections: ['financialAuditLogs'],
    governanceGuarantee: 'Integer paise math, Firestore-only persistence, 5-role RBAC, immutable financial audit',
  },
  {
    code: '8.2',
    title: 'Differential Commission Calculation Engine',
    serviceModule: 'commissionCalculationService.ts',
    primaryCollections: ['commissionCalculations'],
    governanceGuarantee: 'Verified booking+payment only, CC=0%, same-rank disabled, incremental delta without duplication',
  },
  {
    code: '8.3',
    title: 'Agent Commission Ledger and Earnings',
    serviceModule: 'commissionLedgerService.ts',
    primaryCollections: ['commissionLedger'],
    governanceGuarantee: 'Immutable ledger entries, idempotency keys, adjustment/reversal entries, role-scoped statements',
  },
  {
    code: '8.4',
    title: 'Wallet and Balance Management',
    serviceModule: 'walletService.ts',
    primaryCollections: ['walletTransactions'],
    governanceGuarantee: 'Authoritative ledger-derived balances across 6 categories; no mutable client balance authority',
  },
  {
    code: '8.5',
    title: 'Commission Approval and Settlement',
    serviceModule: 'settlementService.ts',
    primaryCollections: ['settlements', 'settlementBatches'],
    governanceGuarantee: 'Multi-stage approval, anti-self-approval, manager team scope, batch settlement workflow',
  },
  {
    code: '8.6',
    title: 'TDS, GST and Tax Management',
    serviceModule: 'taxManagementService.ts',
    primaryCollections: ['taxConfigs', 'taxDeductions'],
    governanceGuarantee: 'Versioned configurable tax rules, estimate vs CA-approved separation, zero fabricated GSTIN/PAN',
  },
  {
    code: '8.7',
    title: 'Agent Payouts and Disbursement Management',
    serviceModule: 'payoutService.ts',
    primaryCollections: ['payouts'],
    governanceGuarantee: 'Honest PROVIDER_NOT_CONFIGURED bank adapter, mandatory real UTR for PAID, failure/reversal safety',
  },
  {
    code: '8.8',
    title: 'Financial Reconciliation and Audit Controls',
    serviceModule: 'reconciliationService.ts',
    primaryCollections: ['reconciliationRecords', 'financialAuditLogs'],
    governanceGuarantee: 'Deterministic cross-ledger reconciliation detecting exact paise variances across all financial domains',
  },
  {
    code: '8.9',
    title: 'Financial Analytics and Executive Statements',
    serviceModule: 'financialAnalyticsService.ts',
    primaryCollections: ['commissionLedger', 'settlements', 'payouts', 'taxDeductions'],
    governanceGuarantee: 'Strictly derived from stored records, honest empty states, role-scoped CSV & print statements',
  },
];

export const FIRESTORE_FINANCE_COLLECTIONS = {
  commissionCalculations: (wsId: string) => `workspaces/${wsId}/commissionCalculations`,
  commissionLedger: (wsId: string) => `workspaces/${wsId}/commissionLedger`,
  legacyCommissions: (wsId: string) => `workspaces/${wsId}/commissions`,
  walletTransactions: (wsId: string) => `workspaces/${wsId}/walletTransactions`,
  settlements: (wsId: string) => `workspaces/${wsId}/settlements`,
  settlementBatches: (wsId: string) => `workspaces/${wsId}/settlementBatches`,
  taxConfigs: (wsId: string) => `workspaces/${wsId}/taxConfigs`,
  taxDeductions: (wsId: string) => `workspaces/${wsId}/taxDeductions`,
  payouts: (wsId: string) => `workspaces/${wsId}/payouts`,
  reconciliationRecords: (wsId: string) => `workspaces/${wsId}/reconciliationRecords`,
  financialAuditLogs: (wsId: string) => `workspaces/${wsId}/financialAuditLogs`,
} as const;

export interface FinanceIndexDefinition {
  collection: string;
  fields: string[];
  purpose: string;
}

export const FIRESTORE_FINANCE_INDEX_PLAN: FinanceIndexDefinition[] = [
  {
    collection: 'commissionCalculations',
    fields: ['bookingId ASC', 'createdAt DESC'],
    purpose: 'Fetch incremental commission calculation history per verified booking',
  },
  {
    collection: 'commissionLedger',
    fields: ['recipientMemberId ASC', 'status ASC', 'createdAt DESC'],
    purpose: 'Agent earnings ledger and pending/approved/settled filtering',
  },
  {
    collection: 'commissionLedger',
    fields: ['bookingId ASC', 'paymentId ASC'],
    purpose: 'Idempotency verification and booking-wise commission reconciliation',
  },
  {
    collection: 'walletTransactions',
    fields: ['memberId ASC', 'createdAt DESC'],
    purpose: 'Opening/closing wallet balance statement generation',
  },
  {
    collection: 'settlements',
    fields: ['status ASC', 'memberId ASC', 'createdAt DESC'],
    purpose: 'Settlement review queue and member payout readiness',
  },
  {
    collection: 'settlementBatches',
    fields: ['status ASC', 'createdAt DESC'],
    purpose: 'Batch settlement governance and executive sign-off',
  },
  {
    collection: 'taxDeductions',
    fields: ['financialYear ASC', 'memberId ASC', 'createdAt DESC'],
    purpose: 'Financial year TDS/GST reporting and challan reconciliation',
  },
  {
    collection: 'payouts',
    fields: ['memberId ASC', 'status ASC', 'requestedAt DESC'],
    purpose: 'Agent payout queue, UTR verification, and disbursement history',
  },
  {
    collection: 'financialAuditLogs',
    fields: ['entityType ASC', 'entityId ASC', 'timestamp DESC'],
    purpose: 'Immutable entity-level financial audit history',
  },
];

/**
 * Matches live `firestore.rules` allowlist for `/workspaces/{wsId}/commissions/{id}`:
 * Chairman Club ('CC') is strictly excluded from commission documents.
 */
export const FIRESTORE_ALLOWED_COMMISSION_RANKS: readonly CadreRank[] = [
  'MM',
  'SMM',
  'DGM',
  'GM',
  'CGM',
  'DED',
  'ED',
  'SRED',
] as const;

export function isFirestoreCommissionRankAllowed(rank: CadreRank): boolean {
  return FIRESTORE_ALLOWED_COMMISSION_RANKS.includes(rank);
}

/**
 * Maps extended Chapter 8 commission ledger statuses to live `firestore.rules`
 * legacy `/commissions` status allowlist (`PENDING | APPROVED | REVERSED`).
 */
export function mapLedgerStatusToLegacyCommissionStatus(
  status: CommissionLedgerStatus
): LegacyFirestoreCommissionStatus {
  switch (status) {
    case 'APPROVED':
    case 'SETTLEMENT_ELIGIBLE':
    case 'SETTLED':
      return 'APPROVED';
    case 'REVERSED':
    case 'REJECTED':
      return 'REVERSED';
    case 'PENDING':
    case 'MANAGER_REVIEWED':
    case 'RETURNED_FOR_CORRECTION':
    default:
      return 'PENDING';
  }
}

export function mapLegacyCommissionStatusToLedgerStatus(
  status: LegacyFirestoreCommissionStatus
): CommissionLedgerStatus {
  switch (status) {
    case 'APPROVED':
      return 'APPROVED';
    case 'REVERSED':
      return 'REVERSED';
    case 'PENDING':
    default:
      return 'PENDING';
  }
}

export const FINANCIAL_GOVERNANCE_INVARIANTS = {
  authoritativeDatabase: 'Firebase Firestore',
  moneyUnit: 'INTEGER_PAISE',
  roundingMode: 'FLOOR_TO_PAISE_REMAINDER_TO_COMPANY',
  aiFinancialAuthorityAllowed: false,
  ccCommissionPercent: 0,
  sameRankUplineEnabled: false,
  recruitmentOnlyRewardAllowed: false,
  autoCreditOnUnverifiedPayment: false,
  autoSimulateBankPayout: false,
  fabricateTaxRegistrationOrGstin: false,
} as const;
