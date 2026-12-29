# AJA Real Estate — API & Service Documentation

> **Architecture Note**: This repository currently runs as a **React + Vite client** integrated directly with **Firebase Authentication (Google)** and **Firebase Firestore** (rules deployed to `protean-cairn-24flp`). No separate Express/MongoDB backend server is running yet; introducing a duplicate backend or database is deferred pending **DEC-04**.

## Active Client-Side Cloud Sync API (`src/lib/firestoreSync.ts`)

| Function | Operation | Firestore Path | Auth & Security |
|---|---|---|---|
| `ensureUserAndWorkspace(user, activeRole, prefs)` | `getDoc` / `setDoc` | `users/{uid}`, `workspaces/ws_{uid}` | Verified owner only; locks `ccCommissionPercent: 0` |
| `fetchCloudWorkspaceCounts(user)` | Bounded `getDocs` (`limit(50)`) | `workspaces/ws_{uid}/{sub}` | Enforces `where('ownerId', '==', uid)` |
| `pullCloudWorkspaceData(user)` | Bounded `getDocs` (`limit(50)`) | `workspaces/ws_{uid}/{sub}` | Pulls leads & audit logs across devices |
| `pushSnapshotToCloud(user, payload)` | Idempotent `writeBatch` | `workspaces/ws_{uid}/{sub}` | Skips existing immutable records; excludes `CC` from commissions |

## Deterministic Core Domain API (`src/lib/commissionEngine.ts`)

- `calculateDifferentialCommission(chain, ratePerSqYd, areaSqYd, collectedRatio, cadrePercentages)`
  - Pure deterministic function — **no AI calls**.
  - Guarantees `allocatedAmount + retainedByCompanyAmount === eligiblePool`, `allocatedPercent <= 100`, `CC === 0`, missing-cadre roll-up, and same-rank zero payout.

## Planned Versioned REST API Contracts (`/api/v1/*` — Chapter 2.5)
DEC-04 is resolved as **Firebase-first** (single authoritative Firestore DB). Versioned `/api/v1/*` contracts across **13 domains** (`Auth`, `Users`, `Ventures`, `Plots`, `Bookings`, `Payments`, `Leads`, `Agents`, `Hierarchy`, `Commissions`, `Payouts`, `Reports`, `AI`) are formally specified in:
- `src/lib/apiContract.ts` (typed contracts, envelopes, idempotency, cursor pagination, execution boundaries)
- `docs/API_ARCHITECTURE.md` (full architecture specification)

### Execution Boundary Summary
- **`DIRECT_FIRESTORE_SAFE`**: Session/profile reads, public venture & plot browsing, leads sync/intake, hierarchy read, executive report aggregation (protected by `firestore.rules`).
- **`HYBRID_READ_SERVER_WRITE`**: Venture creation, agent directory writes, commission preview computation.
- **`BACKEND_REQUIRED`** *(trusted server required post-Starter Tier upgrade)*: Custom role claims (`AUTH-02`), atomic plot lock (`PLT-02`), transactional booking (`BKG-02`), payment verification (`PAY-02`), hierarchy reassignment (`HRC-02`), commission approval/reversal (`COM-02`), payout disbursement (`PYO-01`), and isolated AI Gateway (`AI-01`).

## Public Website Enquiry Boundary (Chapter 4.6)
- Deployed `firestore.rules` enforce `isVerified() && incoming().ownerId == request.auth.uid` on `/workspaces/{wsId}/leads/{leadId}`.
- Anonymous public visitors cannot write directly to Firestore. `ContactEnquiryForm` validates input locally, guards against 60s duplicate submits, and routes into `AjaStoreContext.submitLead()` (`LOCAL_DEMO_QUEUE` when signed out, `SIGNED_IN_SYNC_READY` when authenticated).
- Production anonymous public submissions should use a trusted rate-limited `POST /api/v1/leads` endpoint protected by Firebase App Check.

## Public Property Discovery Read Boundary (Chapter 5.1)
- Deployed `firestore.rules` enforce `isSignedIn() && (existing().ownerId == request.auth.uid || isAdmin())` on `/workspaces/{wsId}/ventures/{ventureId}`.
- Anonymous public browsers cannot query workspace collections directly. Public UI currently projects demonstration inventory strictly through `projectVentureForPublic` / `projectPropertyForPublic` (stripping internal commission columns, highlight rate bullets, PII, and unverified media/coordinates).
- Planned production public endpoints: `GET /api/v1/public/ventures` and `GET /api/v1/public/properties` using bounded cursor pagination (`limit` + `startAfter`) backed by the composite indexes in `FIRESTORE_DISCOVERY_INDEX_PLAN`.

## Chapter 6 CRM Service Layer & External Provider Boundaries (Submodules 6.1–6.9)
- **Active Client CRM Services (`src/lib/crm/*` + `src/context/CrmContext.tsx`)**:
  - `crmPermissions.ts`: 5-role RBAC capability matrix, BFS team-hierarchy resolver, assignment eligibility guards, and customer PII/note isolation.
  - `crmValidation.ts`: Input validation, phone/email normalization, manual-review duplicate detection, idempotency keys, CSV formula-injection neutralization, and preview-before-confirm CSV import.
  - `crmPipeline.ts`: 12-stage transition validator shared by drag-and-drop and stage actions, explainable priority scoring (`protectedAttributesExcluded: true`), SLA/ageing metrics, and 7-dimension segmentation.
  - `crmAssignment.ts`: Manual, workload-balanced, and round-robin allocation (`commissionAwarded: false`).
  - `crmCommunications.ts`: Follow-up scheduling, 7 approved templates, and external provider adapter interfaces (`WHATSAPP_PROVIDER_ADAPTER`, `SMS_PROVIDER_ADAPTER`, `EMAIL_PROVIDER_ADAPTER`) enforcing consent first and returning `PROVIDER_NOT_CONFIGURED` until live backend credentials are provisioned.
  - `crmSiteVisits.ts`: 60-minute agent & plot conflict detection (`autoCreatesBookingOrPayment: false`).
  - `crmAnalytics.ts`: Role-scoped analytics (A–F) and 8 operational reports strictly isolated from financial/commission reconciliation.
- **Backward-Compatible Firestore Sync**: CRM leads map cleanly to live `firestore.rules` allowlists via `mapCrmStageToFirestoreLeadStatus` / `mapCrmSourceToFirestoreLeadSource`, and CRM audit actions mirror into `AjaStoreContext.auditLogs` for existing two-way Firestore cloud sync.

## Chapter 7 Property Booking & Sales Service Layer (Submodules 7.1–7.9)
- **Active Client Booking Services (`src/lib/booking/*` + `src/context/BookingContext.tsx`)**:
  - `bookingFirestoreConfig.ts`: 7 logical workspace collections, 8 composite indexes, and lossless legacy mappers (`mapExtendedBookingStatusToLegacy`, `mapExtendedPaymentStatusToLegacy`, `mapExtendedPaymentMethodToLegacy`) keeping full compatibility with live `firestore.rules`.
  - `bookingPermissions.ts`: 5-role RBAC capability matrix, anti-self-approval (`checkApprovalAuthorization`), anti-self-verification (`checkPaymentVerificationAuthorization`), Manager BFS team scoping, and strict Customer self-only isolation.
  - `bookingStateMachine.ts`: 13-stage booking transition graph, unique reference generator (`BK-YYYY-XXXX`), and published vs negotiated pricing guard (`NEGOTIATION_PENDING`).
  - `propertyReservationService.ts`: Availability derivation, active booking/reservation collision guard, optimistic concurrency check (`expectedPlotVersion`), and explicit expiry/release controls (no silent auto-release).
  - `bookingPaymentService.ts`: Payment idempotency keys, verified-vs-pending balance allocation, official verified receipts (`RCPT-*`, `gstClaimed: false`) vs provisional acknowledgements (`PROV-*`), tracked reissues, reversal propagation, zero auto-commission mutation, and `getPaymentGatewayAdapterStatus()` returning `PROVIDER_NOT_CONFIGURED`.
  - `bookingCancellationService.ts`: Cancellation approval queue, controlled post-cancellation inventory release, and refund workflow blocking deductions without an explicitly confirmed contractual clause reference.
  - `bookingDocumentService.ts`: 10 document categories, versioned private cloud storage path references (`private/workspaces/...`), non-executed printable templates, and `getESignatureAdapterStatus()` returning `PROVIDER_NOT_CONFIGURED`.
  - `bookingAnalyticsService.ts`: Role-scoped booking/inventory/payment/sales metrics computed strictly from stored records with formula-safe CSV export, separated from Executive Commission/TDS Reports.

## Chapter 8 Financial Management, Commission & Earnings Service Layer (Submodules 8.1–8.9)
- **Active Client Financial Services (`src/lib/finance/*` + `src/context/FinancialContext.tsx`)**:
  - `moneyMath.ts`: Exact integer-paise arithmetic (`rupeesToPaise`, `paiseToRupees`, `floorPercentOfPaise`, `floorBpsOfPaise`, `allocatePoolInPaise` with `FLOOR_TO_PAISE_REMAINDER_TO_COMPANY`), Indian INR formatting, and CSV formula sanitization (`escapeFinanceCsvCell`).
  - `financeFirestoreConfig.ts`: 10 workspace-scoped collections, 9 composite indexes, and live `firestore.rules` legacy commission allowlist mappers (`CC` strictly excluded).
  - `financePermissions.ts`: 5-role RBAC capability matrix (`FINANCE_ROLE_MATRIX`), BFS downline team scoping, strict anti-self-approval & anti-self-crediting checks (`checkFinanceApprovalAuth`), and Customer zero-access isolation.
  - `commissionCalculationService.ts`: Deterministic integer-paise differential commission engine (`AJA-DIFF-PAISE-v8.2`) reusing `DEFAULT_CADRE_CONFIG`, `COMMISSION_RATE_COLUMNS`, and `AJA_POLICY_FLAGS`; enforces verified booking+payment gating, `CC=0%`, same-rank disabled, missing cadre roll-up, incremental partial collection deltas without duplication, and governed recalculations.
  - `commissionLedgerService.ts`: Immutable commission ledger with deterministic idempotency keys, explicit negative reversal entries, agent/monthly/cadre summaries, and formula-safe CSV export.
  - `walletService.ts`: Authoritative ledger-derived wallet accounts across 6 balance categories (`pending`, `approved`, `availableForSettlement`, `reservedForPayout`, `paidSettled`, `reversed`/`adjusted`), opening/closing statements, and governed wallet adjustments.
  - `settlementService.ts`: Multi-stage commission approval workflow (`PENDING -> MANAGER_REVIEWED -> APPROVED -> SETTLEMENT_ELIGIBLE -> SETTLED`), individual settlements, and settlement batches (never marks bank disbursement complete without UTR confirmation).
  - `taxManagementService.ts`: Versioned configurable TDS/GST tax rules distinguishing provisional estimates (`DEC-03`) from CA-approved configurations, zero fabricated GSTIN/PAN, `statutoryInvoiceIssued: false`, and challan/certificate metadata tracking.
  - `payoutService.ts`: Payout queue validated against ledger-derived available balances, `CC` blocked, mandatory real bank UTR for `PAID`, failure/reversal restore, and `getBankDisbursementAdapterStatus()` returning `PROVIDER_NOT_CONFIGURED`.
  - `reconciliationService.ts` & `financialAnalyticsService.ts`: Deterministic cross-ledger exact-paise reconciliation detecting calculation, wallet, tax, settlement, and `CC` anomalies, plus role-scoped financial analytics & CSV statements.

## Chapter 9 Agent Network, Organizational Hierarchy & Promotion Service Layer (Submodules 9.1–9.9)
- **Active Client Hierarchy & Governance Services (`src/lib/hierarchy/*` + `src/context/HierarchyContext.tsx`)**:
  - `hierarchyFirestoreConfig.ts`: 9 submodules, 8 workspace-scoped Firestore collections (`members`, `kycReviews`, `hierarchyTransfers`, `promotionRequests`, `salesTargets`, `rewardApprovals`, `networkComplianceChecks`, `hierarchyAuditLogs`), 8 composite indexes, and immutable governance invariants.
  - `hierarchyPermissions.ts`: 5-role RBAC matrix (`HIERARCHY_ROLE_MATRIX`), BFS team scoping (`getVisibleMemberIdsForRole`, `filterMembersForRole`), Customer zero-access isolation, and strict anti-self-approval guards (`canActorReviewKyc`, `canActorApprovePromotion`, `canActorApproveSponsorTransfer`, `canActorApproveReward`).
  - `hierarchyGraphService.ts`: Unified `id`/`memberId` resolver, direct/indirect BFS traversal, upline chain resolution, strict anti-cycle validation (`wouldCreateHierarchyCycle`, `detectHierarchyCycles`), missing-cadre differential roll-up gap detector, collision-safe `AJA######` ID generator, and validated onboarding (`validateMemberOnboarding`).
  - `sponsorTransferService.ts`: Maker-checker sponsor transfer request & approval workflow (`createSponsorTransferRequest`, `decideSponsorTransferRequest`) with decision-time anti-cycle enforcement and `verifyHistoricalBookingChainsPreserved` immutability guard.
  - `promotionEngineService.ts`: Deterministic 8-tier progression evaluator (`evaluatePromotionEligibility`) aligned with `PROMOTION_RULES`, enforcing KYC/active gating, `rewardOnRecruitmentAlone: false`, anti-self-promotion, and mandatory `0%` commission acknowledgement for `SRED → CC`.
  - `networkPerformanceService.ts`: Personal/direct/indirect verified sales roll-ups (`computeTeamPerformanceRollups`), 5-check direct-selling compliance audit (`runNetworkComplianceAudit`), role-scoped network analytics (`buildNetworkAnalyticsSnapshot` excluding `CC` from sales leaderboards), and formula-safe CSV exports (`sanitizeCsvCell`, `buildMemberDirectoryCsv`, `buildTeamPerformanceCsv`).

## Chapter 10 Property Operations, Inventory Intelligence & Project Lifecycle Service Layer (Submodules 10.1–10.9)
- **Active Client Operations Services (`src/lib/operations/*` + `src/context/OperationsContext.tsx`)**:
  - `operationsFirestoreConfig.ts`: 9 submodules (`10.1`–`10.9`), 12 workspace-scoped Firestore collections, 10 composite indexes, 12 lifecycle stages, 11 due-diligence categories, 12 milestone categories, 10 vendor categories, and governance invariants.
  - `operationsPermissions.ts`: 5-role RBAC matrix (`OPERATIONS_ROLE_MATRIX`) blocking `CUSTOMER` completely, restricting ownership deeds to `CHAIRMAN`/`SENIOR_MANAGEMENT`, and enforcing executive anti-self-approval (`checkExecutiveApprovalGuard`).
  - `projectLifecycleService.ts`: 12-stage project transition state machine (`ALLOWED_PROJECT_TRANSITIONS`, `transitionProjectLifecycleStage`) with reason, supporting reference, due-diligence, approved-layout, and zero-critical-snag gates.
  - `landDueDiligenceService.ts`: Site onboarding (`onboardLandSite`), 11-item checklist updates across 8 statuses (`updateDueDiligenceItem`), role-based ownership masking (`sanitizeSiteForRole`), access logging (`createDocumentAccessLog`), and operational approval (`approveSiteDueDiligence`, `internalChecklistNotLegalCertification: true`).
  - `layoutPlotMasterService.ts`: Versioned layout governance (`registerProjectLayout`, `transitionLayoutApproval`), operational plot master registry (`createPlotMasterRecord`, `verifiedCoordinates: null`), and 6-class `runInventoryReconciliation`.
  - `milestoneTrackingService.ts`: Explicit weighted completion math (`calculateWeightedProjectCompletion`), cyclic dependency detection, evidence submission (`submitMilestoneEvidence`), dependency-and-evidence-gated executive completion (`verifyAndCompleteMilestone`), and delayed/upcoming reports (`getDelayedAndUpcomingMilestones`).
  - `vendorProcurementService.ts`: Vendor verification/approval/suspension (`registerVendor`, `transitionVendorApproval`), approved-only work package assignment (`assignContractorWorkPackage`, `createsFinancialLedgerEntry: false`), procurement workflow (`ALLOWED_PROCUREMENT_TRANSITIONS`, `transitionProcurementStatus`, `triggersFinancialPayout: false`), and automatic site material stock receipts (`applySiteStockReceipt`).
  - `qualityHandoverAnalyticsService.ts`: QA inspection & snag remediation (`signOffQualityInspection`, `transitionSnagStatus`), maintenance ticketing (`createMaintenanceTicket`, `transitionMaintenanceTicket`), prerequisite-gated handover sign-off (`signOffHandoverReadiness`, `mutatesBookingOrFinancialState: false`), role-scoped analytics (`buildOperationsAnalyticsSnapshot`), and formula-safe CSV exports (`sanitizeOpsCsvCell`, `buildPortfolioOperationsCsv`, `buildInventoryReconciliationCsv`).




## Chapter 11 — Governance, Compliance & Executive BI Services
- `buildInitialLegalComplianceRecords(ventures)` — Hydrates AP RERA venture filings + `DEC-01`/`DEC-02`/`DEC-03` legal gates with `statutoryCertificateClaimed: false`.
- `updateLegalComplianceStatus(params)` — Chairman / Senior Management statutory filing status update with mandatory audit note.
- `createPrivacyDataRequest(params)` & `resolvePrivacyDataRequest(params)` — DPDP request lifecycle enforcing anti-self-resolution and `RETAINED_BY_LAW` on statutory erasure requests.
- `getOmnichannelProviderStatuses()` — Reports honest `PROVIDER_NOT_CONFIGURED` status and required server environment variables for Email, SMS, WhatsApp, and Push.
- `buildExecutiveBiSnapshot(params)` & `summarizeAuditTrail(auditLogs)` — Deterministic cross-domain KPI synthesis and `FNV32` audit trail integrity digest.
- `buildExecutiveBiCsv`, `buildLegalRegisterCsv`, `buildAuditTrailCsv` — Formula-safe RFC 4180 CSV exporters.

## Chapter 12 — Security, QA, AI Guardrails & Launch Readiness Services
- `runSecurityVerificationSuite(params)` — Executes 10 deterministic runtime security and business-rule checks (`SEC-CC-ZERO`, `SEC-CC-LEDGER`, `SEC-NO-RECRUIT`, `SEC-VERIFIED-GATE`, `SEC-AI-ISOLATION`, `SEC-DAG-SPONSOR`, `SEC-RBAC-CUSTOMER`, `SEC-BANK-MASK`, `SEC-CSV-SANITIZE`, `SEC-HUB-RBAC`).
- `runFiveColumnQaProof(areaSqYd)` — Verifies all 5 rate columns (`₹2000`–`₹1000`), `CC=₹0`, and 50% partial payment scaling against `calculateDifferentialCommission`.
- `redactPiiForAiPrompt(rawInput)` & `getAiGatewayAdapterStatus()` — Scrubs emails, Indian mobiles, PAN, and Aadhaar identifiers; reports `PROVIDER_NOT_CONFIGURED` and `STRICTLY_PROHIBITED` financial authority.
- `buildWorkspaceBackupPayload(params)` & `validateWorkspaceBackupPayload(rawJson)` — Produces and validates `AJA_WORKSPACE_BACKUP_V1` snapshots with FNV-32 integrity checksums.
- `analyzeFirestoreQuotaEfficiency(params)` — Models Firestore Enterprise free-tier daily read/write utilization.
- `evaluateGoLiveReadiness(params)` & `buildLaunchReadinessCsv(report)` — Evaluates honest Go-Live gates (`DEC-01`/`DEC-02`/`DEC-03`, security, QA, Firebase, production env) and exports formula-safe CSV readiness pack.
