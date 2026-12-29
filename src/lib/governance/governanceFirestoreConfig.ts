/**
 * Chapter 11 — Legal Compliance, Notifications, Governance & Executive BI
 * Workspace-scoped Firestore collection plan, composite indexes, and governance invariants.
 */

export const CHAPTER_11_SUBMODULES = [
  {
    id: '11.1',
    title: 'Compliance, Governance & BI Architecture',
    summary:
      'Workspace-scoped Firestore models, 5-role governance isolation, composite indexes, and immutable audit controls.',
  },
  {
    id: '11.2',
    title: 'Role-Based Governance & Privacy Isolation',
    summary:
      'Executive legal/BI access controls with anti-self-sign-off and strict Customer privacy self-service boundaries.',
  },
  {
    id: '11.3',
    title: 'AP RERA, Legal Filings & Direct-Selling Register',
    summary:
      'Venture RERA tracking, layout approvals, link-document verification flags, and DEC-01/DEC-02/DEC-03 legal gates.',
  },
  {
    id: '11.4',
    title: 'DPDP Data Privacy, Consent Ledger & Retention',
    summary:
      'Consent governance and data-subject access/correction/erasure workflows honoring statutory financial retention laws.',
  },
  {
    id: '11.5',
    title: 'Notification Engine & Omnichannel Governance',
    summary:
      'Approved template catalog, channel consent enforcement, and honest PROVIDER_NOT_CONFIGURED external adapters.',
  },
  {
    id: '11.6',
    title: 'Enterprise Executive BI & Cross-Domain KPIs',
    summary:
      'Deterministic cross-module synthesis across inventory, CRM, bookings, verified collections, commissions, and network.',
  },
  {
    id: '11.7',
    title: 'System Configuration & Policy Decision Register',
    summary:
      'Live AJA_POLICY_FLAGS inspection, pending business decisions register, and CC 0% protection verification.',
  },
  {
    id: '11.8',
    title: 'Immutable Enterprise Audit Explorer',
    summary:
      'Forensic search, action/role filtering, and deterministic audit-trail checksum verification.',
  },
  {
    id: '11.9',
    title: 'Executive Board Pack & Formula-Safe Exports',
    summary:
      'RFC 4180 formula-safe CSV exports for Legal Register, Executive BI, and Audit Trail plus printable summaries.',
  },
] as const;

export const FIRESTORE_GOVERNANCE_COLLECTIONS = {
  legalComplianceRecords: 'workspaces/{workspaceId}/legalComplianceRecords',
  privacyDataRequests: 'workspaces/{workspaceId}/privacyDataRequests',
  consentRecords: 'workspaces/{workspaceId}/consentRecords',
  notificationTemplates: 'workspaces/{workspaceId}/notificationTemplates',
  notificationDeliveries: 'workspaces/{workspaceId}/notificationDeliveries',
  policyDecisionSnapshots: 'workspaces/{workspaceId}/policyDecisionSnapshots',
  executiveBiSnapshots: 'workspaces/{workspaceId}/executiveBiSnapshots',
  governanceAuditLogs: 'workspaces/{workspaceId}/governanceAuditLogs',
} as const;

export interface GovernanceIndexSpec {
  collection: keyof typeof FIRESTORE_GOVERNANCE_COLLECTIONS;
  fields: { field: string; direction: 'ASC' | 'DESC' }[];
  purpose: string;
}

export const FIRESTORE_GOVERNANCE_INDEX_PLAN: GovernanceIndexSpec[] = [
  {
    collection: 'legalComplianceRecords',
    fields: [
      { field: 'category', direction: 'ASC' },
      { field: 'status', direction: 'ASC' },
    ],
    purpose: 'Filter statutory RERA, layout, and direct-selling compliance items by status.',
  },
  {
    collection: 'legalComplianceRecords',
    fields: [
      { field: 'ventureId', direction: 'ASC' },
      { field: 'expiryDate', direction: 'ASC' },
    ],
    purpose: 'Upcoming statutory renewal and expiry tracking per venture.',
  },
  {
    collection: 'privacyDataRequests',
    fields: [
      { field: 'status', direction: 'ASC' },
      { field: 'createdAt', direction: 'DESC' },
    ],
    purpose: 'DPDP data-subject request triage queue.',
  },
  {
    collection: 'consentRecords',
    fields: [
      { field: 'subjectId', direction: 'ASC' },
      { field: 'channel', direction: 'ASC' },
    ],
    purpose: 'Fast consent verification before any outbound notification dispatch.',
  },
  {
    collection: 'notificationDeliveries',
    fields: [
      { field: 'category', direction: 'ASC' },
      { field: 'createdAt', direction: 'DESC' },
    ],
    purpose: 'Chronological notification delivery audit by category.',
  },
  {
    collection: 'policyDecisionSnapshots',
    fields: [
      { field: 'decisionId', direction: 'ASC' },
      { field: 'updatedAt', direction: 'DESC' },
    ],
    purpose: 'Versioned business decision history (DEC-01 through DEC-04).',
  },
  {
    collection: 'executiveBiSnapshots',
    fields: [
      { field: 'periodKey', direction: 'DESC' },
      { field: 'generatedAt', direction: 'DESC' },
    ],
    purpose: 'Archived monthly/quarterly board pack KPI snapshots.',
  },
  {
    collection: 'governanceAuditLogs',
    fields: [
      { field: 'action', direction: 'ASC' },
      { field: 'timestamp', direction: 'DESC' },
    ],
    purpose: 'Forensic enterprise audit queries across roles and actions.',
  },
];

export const GOVERNANCE_INVARIANTS = {
  noFabricatedStatutoryCertificates: true,
  statutoryFinancialRecordsNeverHardDeleted: true,
  explicitConsentRequiredForExternalChannels: true,
  deterministicBiCalculationsOnly: true,
  aiLegalOrFinancialSignOffAllowed: false,
} as const;
