# AJA Real Estate — Database Schema

## Active Production Store: Firebase Firestore
- **Project ID**: `protean-cairn-24flp`
- **Database ID**: `ai-studio-ajarealestate-c985159f-cf25-4c3f-8ac0-b0099a3d8111`
- **Blueprint Source of Truth**: `/firebase-blueprint.json`
- **Enforced Security Rules**: `/firestore.rules` (deployed)

### Collections
1. `/users/{userId}` — Private authenticated profile (`uid`, `displayName`, `email`, `photoURL`, `createdAt`, `updatedAt`). PII isolated to owner or admin.
2. `/admins/{userId}` — Trusted admin marker registry (`uid`, `email`, `grantedAt`).
3. `/workspaces/{workspaceId}` — Owner-scoped workspace root (`ownerId`, `name`, `activeRoleLabel`, `ccCommissionPercent === 0`, `emailEnabled`, `smsEnabled`, `whatsappConsent`, timestamps).
4. `/workspaces/{workspaceId}/ventures/{ventureId}` — RERA ventures (`ventureCode`, `name`, `location`, `district`, `reraNumber`, `totalAcres`, `pricePerSqYd`, `defaultRateColumn`, `status`).
5. `/workspaces/{workspaceId}/leads/{leadId}` — CRM leads & agent applications (`leadId`, `customerName`, `mobile`, `email`, `ventureId`, `plotNumber`, `budget`, `source`, `status`, `notes`).
6. `/workspaces/{workspaceId}/bookings/{bookingId}` — Plot bookings (`bookingId`, `ventureId`, `plotNumber`, `customerName`, `agentMemberId`, `areaSqYd`, `rateColumn`, `agreementAmount`, `collectedAmount`, `status`).
7. `/workspaces/{workspaceId}/payments/{paymentId}` — Customer remittances (`paymentId`, `bookingId`, `customerName`, `amount`, `method`, `reference`, `status`). Terminal lock once `VERIFIED` or `REJECTED`.
8. `/workspaces/{workspaceId}/commissions/{commissionId}` — Differential commission entries (`commissionId`, `bookingId`, `paymentId`, `recipientMemberId`, `recipientName`, `rank` excluding `CC`, `differentialPercent`, `commissionAmount`, `status`). Terminal lock once `APPROVED` or `REVERSED`.
9. `/workspaces/{workspaceId}/auditLogs/{auditId}` — Immutable append-only audit trail (`action`, `entityRef`, `details`, `actorName`, `createdAt`). Update/Delete denied.

### DEC-04 Decision: Firebase-First (RESOLVED — Chapter 2.4)
- **Authoritative Store**: **Firebase Firestore (Enterprise Edition)** (`protean-cairn-24flp` / `ai-studio-ajarealestate-c985159f-cf25-4c3f-8ac0-b0099a3d8111`).
- **MongoDB Atlas**: **NOT adopted** — avoids dual-database drift, split security rules, and duplicate operational cost.
- **Conventions**: `ownerId` tenant key on every workspace doc, deterministic `ws_{uid}` workspace ID, ISO-8601 UTC timestamps, soft-delete/terminal-status flags (never hard-delete `payments`, `commissions`, `walletTransactions`, or `auditLogs`).
- **Planned Ch. 3+ Subcollections**: `plots`, `walletTransactions`, `payoutRequests`, `promotions`, `salesTargets`, `notifications`, `aiConversations` (strictly isolated from finance).
- **Full Trade-Off Matrix & Index Strategy**: See `docs/DATABASE_ARCHITECTURE.md` and `docs/DECISION_REGISTER.md`.
- Local browser demo state persists in `localStorage` under `aja_real_estate_state_v1` with explicit push/pull sync to Firestore.
- **Planned Chapter 5 Collections (Not Yet Deployed in Live Rules)**:
  - `publicVentures` / `publicProperties` — strict public-safe projected read collections supporting composite-indexed search and cursor pagination (`docs/PROPERTY_DISCOVERY_ARCHITECTURE.md`).
  - `/workspaces/{workspaceId}/discoveryEvents/{eventId}` — consent-gated, zero-PII discovery analytics events with 90-day rolling retention (`docs/PROPERTY_DISCOVERY_ANALYTICS.md`).
- **Chapter 6 Workspace-Scoped CRM Collections & Composite Indexes (`src/lib/crm/crmFirestoreConfig.ts`)**:
  - Extended local persistence key: `aja_crm_state_v1` (synchronized with existing `leads` and `auditLogs` for live Firestore two-way sync without weakening deployed `firestore.rules`).
  - Workspace-scoped Firestore collection architecture: `/workspaces/{workspaceId}/customers`, `leadAssignments`, `followUps`, `siteVisits`, `customerInteractions`, `crmAuditLogs`, `crmNotifications`, `crmImportJobs`, and `crmConsents`.
  - 8 composite indexes specified in `FIRESTORE_CRM_INDEX_PLAN` supporting indexed, paginated queries across customers, pipeline stages, assignments, follow-ups, site visits, interaction timelines, and in-app CRM notifications (`docs/CRM_ARCHITECTURE.md`).
- **Chapter 7 Workspace-Scoped Booking & Sales Collections (`src/lib/booking/bookingFirestoreConfig.ts`)**:
  - Extended local persistence key: `aja_booking_sales_v1` (synchronized cleanly with `AjaStoreContext.bookings`, `payments`, `plots`, and `auditLogs` while maintaining 100% compatibility with deployed `firestore.rules`).
  - Seven logical workspace-scoped collections modeled in `FIRESTORE_BOOKING_COLLECTIONS`: `bookings`, `propertyReservations`, `bookingApprovals`, `bookingPayments` (`payments`), `paymentReceipts`, `refundRequests`, and `bookingDocuments`.
  - Eight composite indexes specified in `FIRESTORE_BOOKING_INDEX_PLAN` covering venture/agent booking queues, duplicate plot booking prevention, active reservation collision/expiry sweeps, approval timelines, booking payment ledgers, refund operations, and document versioning (`docs/BOOKING_MANAGEMENT_ARCHITECTURE.md`).
- **Chapter 8 Workspace-Scoped Financial & Commission Collections (`src/lib/finance/financeFirestoreConfig.ts`)**:
  - Extended local persistence key: `aja_financial_mgmt_v1` (deterministically hydrated from existing workspace commissions/payouts while maintaining 100% compatibility with deployed `firestore.rules` and preserving `CC` exclusion on `/commissions`).
  - Ten workspace-scoped logical collections modeled in `FIRESTORE_FINANCE_COLLECTIONS`: `commissionCalculations`, `commissionLedger`, `walletTransactions`, `settlements`, `settlementBatches`, `taxConfigs`, `taxDeductions`, `payouts`, `reconciliationRecords`, and `financialAuditLogs`.
  - Nine composite indexes specified in `FIRESTORE_FINANCE_INDEX_PLAN` covering booking calculation history, agent earnings ledgers, idempotency lookups, opening/closing wallet statements, settlement/batch queues, FY tax reporting, payout queues, and financial audit logs (`docs/FINANCIAL_MANAGEMENT_ARCHITECTURE.md`).
- **Chapter 9 Workspace-Scoped Agent Network & Hierarchy Collections (`src/lib/hierarchy/hierarchyFirestoreConfig.ts`)**:
  - Extended local persistence key: `aja_agent_network_v1` (synchronized live with `AjaStoreContext.members`, `salesTargets`, `rewards`, `auditLogs`, and Chapter 8 ledger-derived wallet accounts while keeping live `firestore.rules` untouched).
  - Eight workspace-scoped logical collections modeled in `FIRESTORE_HIERARCHY_COLLECTIONS`: `members`, `kycReviews`, `hierarchyTransfers`, `promotionRequests`, `salesTargets`, `rewardApprovals`, `networkComplianceChecks`, and `hierarchyAuditLogs`.
  - Eight composite indexes specified in `FIRESTORE_HIERARCHY_INDEX_PLAN` covering direct downline lookups by sponsor/rank/status, KYC review queues, chronological KYC history, pending sponsor transfer queues, promotion upgrade queues, period sales targets, reward approvals, and governance audit logs (`docs/AGENT_NETWORK_ARCHITECTURE.md`).
- **Chapter 10 Workspace-Scoped Property Operations & Project Lifecycle Collections (`src/lib/operations/operationsFirestoreConfig.ts`)**:
  - Extended local persistence key: `aja_property_operations_v1` (synchronized read-only with `AjaStoreContext.ventures`, `plots`, and `bookings` without mutating Chapter 7/8 records, and mirroring operational governance audits into `AjaStoreContext.auditLogs` while keeping deployed `firestore.rules` untouched).
  - Twelve workspace-scoped logical collections modeled in `FIRESTORE_OPERATIONS_COLLECTIONS`: `projects`, `landSites`, `siteDocumentAccessLogs`, `projectLayouts`, `plotMasters`, `projectMilestones`, `vendors`, `contractorAssignments`, `procurementRequests`, `siteMaterialAssets`, `qualityInspections`, and `maintenanceHandovers`.
  - Ten composite indexes specified in `FIRESTORE_OPERATIONS_INDEX_PLAN` covering venture/stage project portfolios, site due-diligence lookups, latest approved layouts, duplicate plot number detection, delayed/upcoming milestone queues, approved vendor category lookups, active contractor assignments, procurement delivery queues, QA inspection histories, and maintenance/handover tracking (`docs/OPERATIONS_INVENTORY_INTELLIGENCE.md`).




## Chapter 11 — Governance, Compliance & Executive BI Collections (Workspace-Scoped Firestore)
Defined in `src/lib/governance/governanceFirestoreConfig.ts` (8 collections, 8 composite indexes):
- `workspaces/{workspaceId}/legalComplianceRecords`
- `workspaces/{workspaceId}/privacyDataRequests`
- `workspaces/{workspaceId}/consentRecords`
- `workspaces/{workspaceId}/notificationTemplates`
- `workspaces/{workspaceId}/notificationDeliveries`
- `workspaces/{workspaceId}/policyDecisionSnapshots`
- `workspaces/{workspaceId}/executiveBiSnapshots`
- `workspaces/{workspaceId}/governanceAuditLogs`

## Chapter 12 — Security, QA & Deployment Readiness Collections (Workspace-Scoped Firestore)
Defined in `src/lib/readiness/readinessFirestoreConfig.ts` (6 collections, 6 composite indexes):
- `workspaces/{workspaceId}/securityAuditRuns/{runId}`
- `workspaces/{workspaceId}/qaRegressionRuns/{runId}`
- `workspaces/{workspaceId}/aiGuardrailPolicies/{policyId}`
- `workspaces/{workspaceId}/backupManifests/{manifestId}`
- `workspaces/{workspaceId}/releaseChecklists/{releaseId}`
- `workspaces/{workspaceId}/maintenanceLogs/{logId}`
