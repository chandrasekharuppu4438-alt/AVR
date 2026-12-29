# AJA Real Estate (`ajarealventures`) — Phase 14 Implementation Report

**Branch:** `main` (Baseline commit: `2d05518`)  
**Target Firebase Project:** `ajarealventures` (Spark Free Plan · Cloud Firestore `(default)` · Firebase Auth · Firebase Hosting)  
**Constraints:** Spark Free only · Firebase Storage disabled · Realtime Database locked · No production/rules/hosting deployment · No secrets exposed · No weakening of authorization rules.

---

## Stage 1 — Environment and Baseline Verification

**Status:** **PASSED (All Gates Green)**  
**Date:** 2026-12-29

### 1.1 Environment & Toolchain Inspection
- **Node.js:** `v22.20.0` (Note: `@firebase/*` packages emit `EBADENGINE` warnings for `>=24.12.0` but install and execute cleanly on `v22.20.0`, matching `.github/workflows/ci-cd.yml`.)
- **npm:** `10.9.3`
- **Default `PATH` Java:** `9.0.4` (incompatible with Cloud Firestore Emulator `v1.19.8`).
- **Installed JDK:** `C:\Program Files\Java\jdk-17.0.11` (`Java(TM) SE Runtime Environment 17.0.11+7-LTS-207`) — verified compatible with Cloud Firestore Emulator `v1.19.8`.
- **Environment Config:** `.env.example` untouched; no `.env.local` overwritten or created.

### 1.2 Dependency Installation
- **Command:** `npm ci --legacy-peer-deps --no-audit --no-fund`
- **Result:** Exit `0` (`added 911 packages in 40s`, lockfile preserved).

### 1.3 Baseline Verification Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript Static Typecheck** | `.\node_modules\.bin\tsc.cmd --noEmit` | `0` | **PASS** (`0` errors) |
| **Firestore Security Rules ESLint** | `.\node_modules\.bin\eslint.cmd firestore.rules` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Unit & Migration Tests (Ch. 1–12 + Firebase Migration)** | `.\node_modules\.bin\tsx.cmd --test tests/chapter1.test.ts ... tests/chapter12.test.ts tests/firebaseMigration.test.ts` | `0` | **PASS** (`112 / 112` passed, `0` failed, `0` skipped in `3923.56 ms`) |
| **Firestore Emulator Security Rules Tests (JDK 17)** | `firebase emulators:exec --only firestore --project ajarealventures ".\node_modules\.bin\tsx.cmd --test tests/firestoreRules.emulator.test.ts"` | `0` | **PASS** (`16 / 16` passed, `0` failed in `12777.50 ms`) |
| **Vite Production Build** | `.\node_modules\.bin\vite.cmd build` | `0` | **PASS** (`dist/` built in `1.46 s`; 2,452 modules transformed; standard >500 kB chunk size notices on `vendor-firebase`, `vendor-three`, `index`, `DashboardPortal`) |

### 1.4 Stage 1 Files Changed & Gate Confirmations
- **Application / Rules Files Changed:** None (`0` source files modified).
- **Documentation Created:** `docs/PHASE_14_IMPLEMENTATION_REPORT.md`
- **Security Rules Weakened:** **No** (`firestore.rules` and `database.rules.json` untouched).
- **Production Deployment Occurred:** **No** (local verification only).

---

## Stage 2 — Organization Firestore Adapter (`ws_aja_org`)

**Status:** **PASSED (All Gates Green)**  
**Date:** 2026-12-29

### 2.1 Implementation Summary
Created `src/lib/orgFirestoreSync.ts` as the reusable, rule-aligned adapter for shared organization workspaces (`ws_aja_org`), preserving `src/lib/firestoreSync.ts` (personal `ws_{uid}` sync) and `firestore.rules` untouched:
- **Membership & Workspace Resolution (`resolveAuthorizedOrgWorkspace`):** Validates `uid`, `emailVerified === true`, `resolvedRole.status === 'ACTIVE'`, `resolvedRole.workspaceMemberVerified === true`, `resolvedRole.source === 'FIRESTORE_ROLE_RECORD'`, and a valid non-personal `workspaceId`. Never falls back to unrestricted organization reads.
- **Role-to-Query Planner (`buildOrgQueryPlan`):** Maps `(actor, collectionName)` to the exact `where(...)` filters required by `firestore.rules` with bounded pagination (`DEFAULT_ORG_PAGE_SIZE = 25`, `MAX_ORG_PAGE_SIZE = 100`, `startAfter` cursor support).
- **Hierarchy Write Validation (`buildAndValidateCreateHierarchyScope`):** Validates outgoing `leads`, `customers`, `bookings`, `payments`, and `auditLogs` hierarchy fields (`assignedAgentUid`, `teamId`, `managerUid`, `orgUnitId`, `seniorManagementUid`, `customerUid`) against the caller's `ResolvedAuthRole` before touching Firestore, rejecting spoofing attempts.
- **Backend-Only Mutation Guard (`assertClientWritableCollection`):** Blocks client writes to `commissions`, `commissionLedger`, `walletTransactions`, `payouts`, `settlements`, `financialAuditLogs`, `securityAuditLogs`, and `members` (`BACKEND_ONLY_MUTATION`).
- **8-Action Audit Allowlist (`appendOrgClientAuditLog`):** Reuses `isAllowedClientAuditAction` (`ALLOWED_CLIENT_AUDIT_ACTIONS`) from `src/lib/firestoreSync.ts`.
- **Error Classification & Conflict-Aware Merge (`classifyOrgFirestoreError`, `mergeCloudAndLocalRecords`):** Maps `permission-denied`, `unavailable`/`offline`, and `unauthenticated` into deterministic `OrgFirestoreErrorCode` results, and ensures cloud records win on ID collisions while preserving local-only records without silent overwrites.

### 2.2 Role-to-Query Mapping (`ws_aja_org`)

| Subcollection | `CHAIRMAN` | `SENIOR_MANAGEMENT` | `MANAGER` | `AGENT` | `CUSTOMER` |
|---|---|---|---|---|---|
| `ventures` | Bounded `limit` | Bounded `limit` | Bounded `limit` | Bounded `limit` | Bounded `limit` |
| `leads` | Bounded `limit` | `orgUnitId == m.orgUnitId && seniorManagementUid == uid` | `teamId == m.teamId && managerUid == uid` | `assignedAgentUid == uid` | **DENIED** (`SCOPE_DENIED`) |
| `customers`, `bookings`, `payments` | Bounded `limit` | `orgUnitId == m.orgUnitId && seniorManagementUid == uid` | `teamId == m.teamId && managerUid == uid` | `assignedAgentUid == uid` | `customerUid == uid` |
| `commissions`, `commissionLedger`, `walletTransactions`, `payouts` | Bounded `limit` | `orgUnitId == m.orgUnitId && seniorManagementUid == uid` | `teamId == m.teamId && managerUid == uid` | `recipientUid == uid` | **DENIED** (`SCOPE_DENIED`) |
| `settlements`, `auditLogs`, `members` | Bounded `limit` | `orgUnitId == m.orgUnitId && seniorManagementUid == uid` | `teamId == m.teamId && managerUid == uid` | **DENIED** (`SCOPE_DENIED`) | **DENIED** (`SCOPE_DENIED`) |
| `financialAuditLogs` | Bounded `limit` | `orgUnitId == m.orgUnitId && seniorManagementUid == uid` | **DENIED** (`SCOPE_DENIED`) | **DENIED** (`SCOPE_DENIED`) | **DENIED** (`SCOPE_DENIED`) |
| `securityAuditLogs` | Bounded `limit` | **DENIED** (`SCOPE_DENIED`) | **DENIED** (`SCOPE_DENIED`) | **DENIED** (`SCOPE_DENIED`) | **DENIED** (`SCOPE_DENIED`) |

### 2.3 Stage 2 Files Changed
- **Created:** `src/lib/orgFirestoreSync.ts`
- **Created:** `tests/orgFirestoreSync.test.ts` (8 test groups covering workspace resolution, unverified/missing/suspended/revoked membership, Chairman/SM/Manager/Agent/Customer query plans, hierarchy payload spoofing rejection, backend-only collection guards, error classification, and conflict-aware merge)
- **Updated:** `docs/PHASE_14_IMPLEMENTATION_REPORT.md`
- **Untouched:** `firestore.rules`, `database.rules.json`, all React contexts (`src/context/*`), and all commission/promotion modules.

### 2.4 Stage 2 Verification Commands & Actual Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript Static Typecheck** | `.\node_modules\.bin\tsc.cmd --noEmit` | `0` | **PASS** (`0` errors) |
| **Firestore Security Rules ESLint** | `.\node_modules\.bin\eslint.cmd firestore.rules` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Unit, Migration & Stage 2 Tests** | `.\node_modules\.bin\tsx.cmd --test tests/chapter1.test.ts ... tests/chapter12.test.ts tests/firebaseMigration.test.ts tests/orgFirestoreSync.test.ts` | `0` | **PASS** (`120 / 120` passed, `0` failed, `0` skipped in `3292.28 ms`) |
| **Firestore Emulator Security Rules Tests (JDK 17)** | `firebase emulators:exec --only firestore --project ajarealventures ".\node_modules\.bin\tsx.cmd --test tests/firestoreRules.emulator.test.ts"` | `0` | **PASS** (`16 / 16` passed, `0` failed in `13442.21 ms`) |
| **Vite Production Build** | `.\node_modules\.bin\vite.cmd build` | `0` | **PASS** (`dist/` built in `1.30 s`) |

### 2.5 Remaining Limitations (Post-Stage 2)
- React domain contexts (`AjaStoreContext`, `CrmContext`, `BookingContext`, etc.) are not yet wired to `src/lib/orgFirestoreSync.ts` (scheduled for Stage 3).
- Conjunctive `ws_aja_org` queries (`teamId + managerUid`, `orgUnitId + seniorManagementUid`) will require `firestore.indexes.json` composite indexes when executed against live Cloud Firestore without single-field-only filters.
- No rules or hosting resources were deployed to `ajarealventures`, and no commits were created.

---

## Stage 3.1 — `AjaStoreContext` Shared Organization Firestore Migration (`ws_aja_org`)

**Status:** **PASSED (All Gates Green)**  
**Date:** 2026-12-29

### 3.1.1 Implementation Summary
Migrated `src/context/AjaStoreContext.tsx` to integrate with `src/lib/orgFirestoreSync.ts` for authenticated, verified, active organization members while preserving `localStorage` strictly as an offline/unauthenticated demo fallback:
- **Eligibility & Mode Separation (`resolveOrgSyncEligibility`, `orgSyncState`):**
  - Tracks `mode`: `'LOCAL_DEMO' | 'ORG_FIRESTORE' | 'ORG_OFFLINE_FALLBACK' | 'RESTRICTED'`.
  - `localStorage.setItem(STORAGE_KEY, ...)` is gated to `orgSyncState.mode === 'LOCAL_DEMO'`, ensuring authenticated organization records never overwrite local demo state and local demo records are never auto-uploaded to `ws_aja_org`.
- **Auth Lifecycle (`onAuthStateChanged` + `fetchTrustedUserRole` + `loadOrgWorkspaceSnapshot`):**
  - On sign-in as an active verified org member, queries `ventures`, `leads` (staff only), `bookings`, `payments`, `commissions` (staff only, read-only), and `auditLogs` (management only) via role-scoped `queryOrgCollection`.
  - On sign-out, restores local fallback state cleanly and clears `orgSyncState` (`actorUid: null`, `workspaceId: null`).
  - On unverified email, missing membership, or suspended/revoked membership, enters `RESTRICTED` mode and clears org-scoped records (`leads`, `bookings`, `payments`, `commissions`, `auditLogs`).
  - On `OFFLINE_UNAVAILABLE`, enters `ORG_OFFLINE_FALLBACK` and exposes `refreshOrgWorkspace` for manual reconnection.
- **Conflict-Aware Snapshot Application (`applyOrgSnapshotToStoreState`, `mapOrgDocsToStoreCollections`):**
  - Uses `mergeCloudAndLocalRecords` (cloud wins on ID collisions), records `conflictIds` and `localOnlyCounts`, and replaces org-scoped slices with role-scoped cloud records so `SEED_*` demo data never leaks into Agent or Customer views.
- **Write & Financial Boundaries:**
  - `verifyPayment`, `approveCommission`, `approveAllPendingCommissions`, `requestPayout`, and `settlePayout` are strictly blocked (`canExecuteClientFinancialMutationInOrgMode`) outside `LOCAL_DEMO`.
  - `createBooking` submits `PENDING_APPROVAL` drafts (`collectedAmount: 0`) via `createOrgBookingDraft`; `recordPayment` submits `PENDING` claims via `createOrgPaymentClaim`.
  - `submitLead` / `updateLeadStatus` enforce staff role and duplicate ID checks; `createVenture` is restricted to `CHAIRMAN` (`canCreateVentureInOrgMode`); `appendExternalAuditLog` enforces staff role and the 8-action client allowlist (`canWriteAuditActionInOrgMode`).

### 3.1.2 Stage 3.1 Files Changed
- **Modified:** `src/context/AjaStoreContext.tsx`
- **Created:** `tests/ajaStoreOrgMigration.test.ts` (7 test suites covering Chairman/SM/Manager/Agent/Customer scoping, commission read-only & financial locks, audit allowlist, venture restriction, conflict-aware merge, sign-out/restricted cleanup, and offline fallback)
- **Updated:** `docs/PHASE_14_IMPLEMENTATION_REPORT.md`
- **Untouched:** `CrmContext.tsx`, `BookingContext.tsx`, all other contexts, `firestore.rules`, `database.rules.json`, and `src/lib/commissionEngine.ts`.

### 3.1.3 Stage 3.1 Verification Commands & Actual Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript Static Typecheck** | `.\node_modules\.bin\tsc.cmd --noEmit` | `0` | **PASS** (`0` errors) |
| **Firestore Security Rules ESLint** | `.\node_modules\.bin\eslint.cmd firestore.rules` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Unit, Migration, Stage 2 & Stage 3.1 Tests** | `.\node_modules\.bin\tsx.cmd --test tests/chapter1.test.ts ... tests/chapter12.test.ts tests/firebaseMigration.test.ts tests/orgFirestoreSync.test.ts tests/ajaStoreOrgMigration.test.ts` | `0` | **PASS** (`127 / 127` passed, `0` failed, `0` skipped in `2957.10 ms`) |
| **Firestore Emulator Security Rules Tests (JDK 17)** | `firebase emulators:exec --only firestore --project ajarealventures ".\node_modules\.bin\tsx.cmd --test tests/firestoreRules.emulator.test.ts"` | `0` | **PASS** (`16 / 16` passed, `0` failed in `12140.82 ms`) |
| **Vite Production Build** | `.\node_modules\.bin\vite.cmd build` | `0` | **PASS** (`dist/` built in `1.26 s`) |

### 3.1.4 Known Limitations (Post-Stage 3.1)
- `AjaStoreContext` plots (`plots`) and member directory (`members`) remain locally hydrated until `OperationsContext` and `HierarchyContext` are migrated in later Stage 3 steps.
- `CrmContext`, `BookingContext`, `FinancialContext`, `HierarchyContext`, `OperationsContext`, `GovernanceContext`, `ReadinessContext`, and `DevOpsContext` remain on `localStorage` until their respective Stage 3 steps.
- `CloudSyncCard.tsx` still displays `FirebaseAuthContext` personal `ws_{uid}` counts; surfacing `orgSyncState` in the UI can be added when appropriate.

---

## Stage 3.2 — `CrmContext` Shared Organization Firestore Migration (`ws_aja_org`)

**Status:** **PASSED (All Gates Green)**  
**Date:** 2026-12-29

### 3.2.1 Implementation Summary
Migrated `src/context/CrmContext.tsx` to integrate with `ws_aja_org` for supported CRM collections (`customers`, plus `leads` & `auditLogs` via `AjaStoreContext`/`orgFirestoreSync.ts`) while strictly respecting existing `firestore.rules`:
- **Supported vs. Blocked Subcollections (Explicitly Documented):**
  - **`customers`:** Fully integrated with `ws_aja_org` (`queryOrgCollection`, `createOrgCustomer`, `updateOrgCustomerProfile`).
  - **`leads` & `auditLogs`:** Continue to flow through `AjaStoreContext` (`ws_aja_org`) and `appendOrgClientAuditLog` (`SITE_VISIT_SCHEDULED` logged via the 8-action allowlist).
  - **`leadAssignments`, `followUps`, `siteVisits`, `customerInteractions` (`CRM_BLOCKED_SUBCOLLECTIONS`):** Explicitly documented as **blocked by current `firestore.rules`** (they have no `match` blocks and hit default-deny `allow read, write: if false`). No rules were weakened and no failing Firestore calls are issued against them; they remain role-isolated in memory (`CRM_ROLE_ACCESS_MATRIX`) and are cleared for `RESTRICTED` and `CUSTOMER` sessions.
- **Role-Based Authorization & Lifecycle:**
  - `CHAIRMAN`: workspace-wide `customers` read/create/update.
  - `SENIOR_MANAGEMENT`: `orgUnitId + seniorManagementUid` read/create/update.
  - `MANAGER`: `teamId + managerUid` read/create/update.
  - `AGENT`: `assignedAgentUid` read/create; profile updates in `ORG_FIRESTORE` mode blocked (`canUpdateOrgCustomerInFirestore`) per `canReadManagementScope` in `firestore.rules`.
  - `CUSTOMER`: `customerUid` read-only on `customers`; denied `createCustomer` and profile updates in org mode; staff-only `assignments`, `followUps`, `siteVisits`, `interactions`, and `auditLogs` cleared.
- **Data Integrity & Conflict Handling:**
  - `localStorage` persistence (`CRM_STORAGE_KEY`) is strictly gated to `LOCAL_DEMO` mode.
  - `isDuplicateCustomerInCrm` prevents duplicate customer creation by `customerId`, normalized mobile, or normalized email.
  - `applyOrgCustomersToCrmState` keeps cloud `customers` authoritative on ID collisions, records `conflictIds` and `localOnlyCustomerCount`, and never auto-uploads `localStorage` demo data.
  - Offline (`OFFLINE_UNAVAILABLE`) transitions to `ORG_OFFLINE_FALLBACK` with `refreshCrmOrgWorkspace` for reconnection.

### 3.2.2 Stage 3.2 Files Changed
- **Modified:** `src/lib/orgFirestoreSync.ts` (added `createOrgCustomer`, `updateOrgCustomerProfile`)
- **Modified:** `src/context/CrmContext.tsx`
- **Created:** `tests/crmOrgMigration.test.ts` (5 test suites covering role-specific CRM queries, `CRM_BLOCKED_SUBCOLLECTIONS`, Customer/Agent isolation, Manager/SM conjunctive scope, authorized/unauthorized lead assignment, 60-min site visit conflict detection, duplicate prevention, conflict-aware merge, offline fallback, and revocation)
- **Updated:** `docs/PHASE_14_IMPLEMENTATION_REPORT.md`
- **Untouched:** `BookingContext.tsx`, `firestore.rules`, `database.rules.json`, and all commission/promotion modules.

### 3.2.3 Stage 3.2 Verification Commands & Actual Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript Static Typecheck** | `.\node_modules\.bin\tsc.cmd --noEmit` | `0` | **PASS** (`0` errors) |
| **Firestore Security Rules ESLint** | `.\node_modules\.bin\eslint.cmd firestore.rules` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Unit, Migration & Stages 2–3.2 Tests** | `.\node_modules\.bin\tsx.cmd --test tests/chapter1.test.ts ... tests/chapter12.test.ts tests/firebaseMigration.test.ts tests/orgFirestoreSync.test.ts tests/ajaStoreOrgMigration.test.ts tests/crmOrgMigration.test.ts` | `0` | **PASS** (`132 / 132` passed, `0` failed, `0` skipped in `2914.99 ms`) |
| **Firestore Emulator Security Rules Tests (JDK 17)** | `firebase emulators:exec --only firestore --project ajarealventures ".\node_modules\.bin\tsx.cmd --test tests/firestoreRules.emulator.test.ts"` | `0` | **PASS** (`16 / 16` passed, `0` failed in `11161.27 ms`) |
| **Vite Production Build** | `.\node_modules\.bin\vite.cmd build` | `0` | **PASS** (`dist/` built in `1.24 s`) |

### 3.2.4 Limitations (Post-Stage 3.2)
- `leadAssignments`, `followUps`, `siteVisits`, and `customerInteractions` cannot persist to `ws_aja_org` until dedicated workspace subcollection rules are added and approved for `firestore.rules`.
- `BookingContext.tsx` and remaining domain contexts (`HierarchyContext`, `OperationsContext`, `GovernanceContext`, `ReadinessContext`, `DevOpsContext`) remain on `localStorage` pending Stage 3.3+.

---

## Stage 3.3 — `BookingContext` Shared Organization Firestore Migration (`ws_aja_org`)

**Status:** **PASSED (All Gates Green)**  
**Date:** 2026-12-29

### 3.3.1 Implementation Summary
Migrated `src/context/BookingContext.tsx` to integrate with `ws_aja_org` for supported booking & payment collections while enforcing strict financial, approval, and rule-compliance boundaries:
- **Supported vs. Blocked Subcollections (Explicitly Documented):**
  - **`bookings` & `payments`:** Role-scoped reads via `queryOrgCollection` (`CHAIRMAN` all; `SENIOR_MANAGEMENT` `orgUnitId + seniorManagementUid`; `MANAGER` `teamId + managerUid`; `AGENT` `assignedAgentUid`; `CUSTOMER` `customerUid`).
  - **`bookings` & `payments` client writes:** `createBookingWorkflow` (non-draft staff submissions) writes `PENDING_APPROVAL` with `collectedAmount: 0` via `createOrgBookingDraft`; `recordBookingPayment` writes `PENDING` claims via `createOrgPaymentClaim`.
  - **`auditLogs`:** Logs `BOOKING_DRAFT_SUBMITTED`, `PAYMENT_CLAIM_SUBMITTED`, and `DOCUMENT_METADATA_REGISTERED` via `appendOrgClientAuditLog` (8-action allowlist).
  - **`propertyReservations`, `bookingApprovals`, `paymentReceipts`, `refundRequests`, `bookingDocuments` (`BOOKING_BLOCKED_SUBCOLLECTIONS`):** Explicitly documented as **blocked by current `firestore.rules`** (no `match` blocks; hit default-deny `allow read, write: if false`). Kept role-isolated in memory (`filterBookingsForRole`, `filterPaymentsForRole`, `filterDocumentsForRole`, `filterAuditsForRole`) and cleared on `RESTRICTED` sessions.
- **Financial & Approval Security Locks (`canExecuteClientBookingApprovalOrFinancialMutation`):**
  - In `ORG_FIRESTORE`, `ORG_OFFLINE_FALLBACK`, and `RESTRICTED` modes, all client-side booking approvals/transitions (`verifyBookingStage`, `managerReviewBooking`, `approveNegotiatedPricing`, `approveBookingStage`, `confirmBookingStage`, `rejectBookingStage`, `returnBookingForCorrection`), payment verification / receipt reissuance (`verifyBookingPayment`, `reissueVerifiedReceipt`), and cancellation/refund approvals (`reviewCancellation`, `releaseCancelledInventory`, `progressRefundStatus`) are strictly blocked as backend-only.
- **Lifecycle, Conflict & Duplicate Integrity:**
  - `localStorage` persistence (`BOOKING_STORAGE_KEY`) is gated to `LOCAL_DEMO` mode.
  - `applyOrgBookingsAndPaymentsToState` tracks `conflictIds`, `localOnlyBookingCount`, and `localOnlyPaymentCount` without auto-uploading local demo data.
  - `isDuplicateBookingRef` and `isDuplicatePaymentRef` guard against duplicate booking/payment references.
  - `OFFLINE_UNAVAILABLE` transitions to `ORG_OFFLINE_FALLBACK` with `refreshBookingOrgWorkspace` for reconnection.

### 3.3.2 Stage 3.3 Files Changed
- **Modified:** `src/context/BookingContext.tsx`
- **Created:** `tests/bookingOrgMigration.test.ts` (5 test suites covering Chairman/SM/Manager/Agent/Customer query plans, `BOOKING_BLOCKED_SUBCOLLECTIONS`, draft/claim creation restrictions, backend-only locks for approvals/verifications/refunds/commissions/wallets, reservation collision & duplicate prevention, conflict-aware merge, offline fallback, and suspended membership)
- **Updated:** `docs/PHASE_14_IMPLEMENTATION_REPORT.md`
- **Untouched:** `firestore.rules`, `database.rules.json`, `src/lib/commissionEngine.ts`, and remaining contexts (`HierarchyContext`, `OperationsContext`, `GovernanceContext`, `ReadinessContext`, `DevOpsContext`).

### 3.3.3 Stage 3.3 Verification Commands & Actual Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript Static Typecheck** | `.\node_modules\.bin\tsc.cmd --noEmit` | `0` | **PASS** (`0` errors) |
| **Firestore Security Rules ESLint** | `.\node_modules\.bin\eslint.cmd firestore.rules` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Unit, Migration & Stages 2–3.3 Tests** | `.\node_modules\.bin\tsx.cmd --test tests/chapter1.test.ts ... tests/chapter12.test.ts tests/firebaseMigration.test.ts tests/orgFirestoreSync.test.ts tests/ajaStoreOrgMigration.test.ts tests/crmOrgMigration.test.ts tests/bookingOrgMigration.test.ts` | `0` | **PASS** (`137 / 137` passed, `0` failed, `0` skipped in `3675.72 ms`) |
| **Firestore Emulator Security Rules Tests (JDK 17)** | `firebase emulators:exec --only firestore --project ajarealventures ".\node_modules\.bin\tsx.cmd --test tests/firestoreRules.emulator.test.ts"` | `0` | **PASS** (`16 / 16` passed, `0` failed in `13834.02 ms`) |
| **Vite Production Build** | `.\node_modules\.bin\vite.cmd build` | `0` | **PASS** (`dist/` built in `1.58 s`) |

### 3.3.4 Limitations (Post-Stage 3.3)
- `propertyReservations`, `bookingApprovals`, `paymentReceipts`, `refundRequests`, and `bookingDocuments` cannot persist to `ws_aja_org` until dedicated workspace subcollection rules and/or a trusted backend are added.
- Booking confirmations, payment verifications, official receipt issuance, and refund settlements remain blocked in organization mode until a trusted Firebase Admin SDK backend is deployed.
- `HierarchyContext`, `OperationsContext`, `GovernanceContext`, `ReadinessContext`, and `DevOpsContext` remain on `localStorage` pending Stage 3.4+.

---

## Stage 3.4 — `HierarchyContext` Shared Organization Firestore Migration (`ws_aja_org`)

**Status:** **PASSED (All Gates Green)**  
**Date:** 2026-12-29

### 3.4.1 Implementation Summary
Migrated `src/context/HierarchyContext.tsx` to integrate with `ws_aja_org` for supported member directory reads while enforcing strict role isolation, business-rule preservation, and blocked-subcollection transparency:
- **Supported vs. Blocked Subcollections (Explicitly Documented):**
  - **`members` (`/workspaces/{workspaceId}/members/{userId}`):**
    - `CHAIRMAN`, `SENIOR_MANAGEMENT` (`orgUnitId + seniorManagementUid`), and `MANAGER` (`teamId + managerUid`) query scoped members via `queryOrgCollection(actor, 'members')`.
    - `AGENT` reads only their own member document via `getOwnOrgMemberProfile(actor)` (`isOwner(userId)` in `firestore.rules`; `list` on `/members` remains denied).
    - `CUSTOMER` has zero internal organization directory access (clears `cloudMembers` and `visibleMembers`).
    - Client-side `members` writes require `isVerifiedAdmin && targetUid !== actorUid` (`canExecuteHierarchyMemberMutation`); non-admin/self-targeted onboarding mutations are blocked.
  - **`kycReviews`, `hierarchyTransfers`, `promotionRequests`, `salesTargets`, `rewardApprovals`, `networkComplianceChecks`, `hierarchyAuditLogs` (`HIERARCHY_BLOCKED_SUBCOLLECTIONS`):** Explicitly documented as **blocked by current `firestore.rules`** (no `match` blocks; hit default-deny `allow read, write: if false`). Kept role-isolated in memory (`scopedTransferRequests`, `scopedPromotionRequests`, `scopedKycReviews`, `scopedAudits`) and cleared on `RESTRICTED` or `CUSTOMER` transitions.
- **Business Rule Preservation:**
  - All 9 cadre percentages (`MM: 50%` through `SRED: 100%`, `CC: 0%`), all 8 promotion rules (`MM→SMM: 3 plots` through `SRED→CC: 1 Sr ED`), anti-cycle validation (`createSponsorTransferRequest`), governed sponsor-transfer authorization (`decideSponsorTransferRequest`), and zero recruitment-only financial rewards remain 100% intact.
- **Lifecycle, Duplicate & Conflict Integrity:**
  - `localStorage` persistence (`HIERARCHY_STORAGE_KEY`) is gated to `LOCAL_DEMO` mode.
  - `isDuplicateOrgMember` prevents duplicate onboarding by `memberId`, normalized `email`, or normalized `mobile`.
  - `applyOrgMembersToHierarchyState` tracks `conflictIds` and `localOnlyMemberCount` without auto-uploading local demo members.
  - `OFFLINE_UNAVAILABLE` transitions to `ORG_OFFLINE_FALLBACK` with `refreshHierarchyOrgWorkspace` for reconnection.

### 3.4.2 Stage 3.4 Files Changed
- **Modified:** `src/lib/orgFirestoreSync.ts` (added `getOwnOrgMemberProfile`)
- **Modified:** `src/context/HierarchyContext.tsx`
- **Created:** `tests/hierarchyOrgMigration.test.ts` (4 test suites covering Chairman/SM/Manager/Agent/Customer visibility, `HIERARCHY_BLOCKED_SUBCOLLECTIONS`, cadre percentages & `CC = 0%`, promotion eligibility, anti-cycle & sponsor transfer authorization, duplicate prevention, unauthorized member mutation denial, conflict merge, revocation, and offline fallback)
- **Updated:** `docs/PHASE_14_IMPLEMENTATION_REPORT.md`
- **Untouched:** `OperationsContext.tsx`, `firestore.rules`, `database.rules.json`, and `src/lib/commissionEngine.ts`.

### 3.4.3 Stage 3.4 Verification Commands & Actual Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript Static Typecheck** | `.\node_modules\.bin\tsc.cmd --noEmit` | `0` | **PASS** (`0` errors) |
| **Firestore Security Rules ESLint** | `.\node_modules\.bin\eslint.cmd firestore.rules` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Unit, Migration & Stages 2–3.4 Tests** | `.\node_modules\.bin\tsx.cmd --test tests/chapter1.test.ts ... tests/chapter12.test.ts tests/firebaseMigration.test.ts tests/orgFirestoreSync.test.ts tests/ajaStoreOrgMigration.test.ts tests/crmOrgMigration.test.ts tests/bookingOrgMigration.test.ts tests/hierarchyOrgMigration.test.ts` | `0` | **PASS** (`141 / 141` passed, `0` failed, `0` skipped in `4627.20 ms`) |
| **Firestore Emulator Security Rules Tests (JDK 17)** | `firebase emulators:exec --only firestore --project ajarealventures ".\node_modules\.bin\tsx.cmd --test tests/firestoreRules.emulator.test.ts"` | `0` | **PASS** (`16 / 16` passed, `0` failed in `18192.68 ms`) |
| **Vite Production Build** | `.\node_modules\.bin\vite.cmd build` | `0` | **PASS** (`dist/` built in `1.51 s`) |

### 3.4.4 Blocked Operations & Limitations (Post-Stage 3.4)
- Extended hierarchy subcollections (`kycReviews`, `hierarchyTransfers`, `promotionRequests`, `salesTargets`, `rewardApprovals`, `networkComplianceChecks`, `hierarchyAuditLogs`) cannot persist to `ws_aja_org` until dedicated workspace subcollection rules and/or a trusted backend are added.
- Non-admin browser sessions cannot create or update `/workspaces/{wsId}/members/{uid}` documents in `ws_aja_org` (`isAdmin() && userId != request.auth.uid` in `firestore.rules`).
- `OperationsContext`, `GovernanceContext`, `ReadinessContext`, and `DevOpsContext` remain on `localStorage` pending Stage 3.5+.

---

## Stage 3.5 — `OperationsContext` Shared Organization Firestore Migration (`ws_aja_org`)

**Status:** **PASSED (All Gates Green)**  
**Date:** 2026-12-29

### 3.5.1 Implementation Summary
Migrated `src/context/OperationsContext.tsx` to integrate with `ws_aja_org` for supported venture portfolio reads while enforcing strict role-based privacy, duplicate/lifecycle guards, and blocked-subcollection transparency:
- **Supported vs. Blocked Subcollections (Explicitly Documented):**
  - **`ventures` (`/workspaces/{workspaceId}/ventures/{ventureId}`):** Hydrated via `queryOrgCollection(actor, 'ventures')` for all active verified organization members.
  - **`projects`, `landSites`, `siteDocumentAccessLogs`, `projectLayouts`, `plotMasters`, `projectMilestones`, `vendors`, `contractorAssignments`, `procurementRequests`, `siteMaterialAssets`, `qualityInspections`, `maintenanceHandovers` (`OPERATIONS_BLOCKED_SUBCOLLECTIONS`):** Explicitly documented as **blocked by current `firestore.rules`** (no `match` blocks; hit default-deny `allow read, write: if false`). No rules were weakened and no failing Firestore writes are issued against them.
- **Role-Based Privacy & Authorization:**
  - `CUSTOMER`: In `ORG_FIRESTORE` mode, clears all internal operational records (`landSites`, `documentAccessLogs`, `vendors`, `contractorAssignments`, `procurementRequests`, `siteMaterialAssets`, `qualityInspections`, `snagDefects`, `maintenanceTickets`, `handoverRecords`, `auditRecords`), matching `OPERATIONS_ROLE_MATRIX.CUSTOMER.canAccessOperationsHub === false`.
  - `AGENT`: Clears internal `vendors`, `contractorAssignments`, `procurementRequests`, `siteMaterialAssets`, and `documentAccessLogs` (`canAccessInternalProcurementOrVendor('AGENT') === false`).
  - `MANAGER`: Due-diligence ownership summaries and document refs are masked (`sanitizeSiteForRole`).
  - `SENIOR_MANAGEMENT` & `CHAIRMAN`: Full operational visibility within `ws_aja_org`.
- **Lifecycle, Duplicate & Conflict Integrity:**
  - `localStorage` persistence (`OPERATIONS_STORAGE_KEY`) is gated to `LOCAL_DEMO` mode.
  - `isDuplicatePlotMaster` and `isDuplicateProjectName` prevent duplicate plot/project creation.
  - `applyOrgVenturesToOperationsState` tracks `conflictIds` and `localOnlyProjectCount` without auto-uploading `localStorage` data.
  - `OFFLINE_UNAVAILABLE` transitions to `ORG_OFFLINE_FALLBACK` with `refreshOperationsOrgWorkspace` for reconnection.

### 3.5.2 Stage 3.5 Files Changed
- **Modified:** `src/context/OperationsContext.tsx`
- **Created:** `tests/operationsOrgMigration.test.ts` (4 test suites covering role-scoped `ventures` reads, `OPERATIONS_BLOCKED_SUBCOLLECTIONS`, procurement/vendor/due-diligence privacy isolation, duplicate project/plot prevention & lifecycle validation, conflict-aware venture merge, membership revocation, and offline fallback)
- **Updated:** `docs/PHASE_14_IMPLEMENTATION_REPORT.md`
- **Untouched:** `GovernanceContext.tsx`, `ReadinessContext.tsx`, `DevOpsContext.tsx`, `firestore.rules`, `database.rules.json`, and `src/lib/commissionEngine.ts`.

### 3.5.3 Stage 3.5 Verification Commands & Actual Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript Static Typecheck** | `.\node_modules\.bin\tsc.cmd --noEmit` | `0` | **PASS** (`0` errors) |
| **Firestore Security Rules ESLint** | `.\node_modules\.bin\eslint.cmd firestore.rules` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Unit, Migration & Stages 2–3.5 Tests** | `.\node_modules\.bin\tsx.cmd --test tests/chapter1.test.ts ... tests/chapter12.test.ts tests/firebaseMigration.test.ts tests/orgFirestoreSync.test.ts tests/ajaStoreOrgMigration.test.ts tests/crmOrgMigration.test.ts tests/bookingOrgMigration.test.ts tests/hierarchyOrgMigration.test.ts tests/operationsOrgMigration.test.ts` | `0` | **PASS** (`145 / 145` passed, `0` failed, `0` skipped in `4077.87 ms`) |
| **Firestore Emulator Security Rules Tests (JDK 17)** | `firebase emulators:exec --only firestore --project ajarealventures ".\node_modules\.bin\tsx.cmd --test tests/firestoreRules.emulator.test.ts"` | `0` | **PASS** (`16 / 16` passed, `0` failed in `13058.95 ms`) |
| **Vite Production Build** | `.\node_modules\.bin\vite.cmd build` | `0` | **PASS** (`dist/` built in `1.18 s`) |

### 3.5.4 Limitations (Post-Stage 3.5)
- All 12 extended Chapter 10 operational subcollections (`projects` through `maintenanceHandovers`) cannot persist to `ws_aja_org` until dedicated workspace subcollection rules are added and approved for `firestore.rules`.
- `GovernanceContext`, `ReadinessContext`, and `DevOpsContext` remain on `localStorage` pending Stage 3.6+.

---

## Stage 3.6 — `GovernanceContext`, `ReadinessContext` & `DevOpsContext` Shared Organization Firestore Migration (`ws_aja_org`)

**Status:** **PASSED (All Gates Green)**  
**Date:** 2026-12-29

### 3.6.1 Implementation Summary
Migrated `GovernanceContext.tsx`, `ReadinessContext.tsx`, and `DevOpsContext.tsx` to integrate with `ws_aja_org` for supported collections while enforcing strict executive/role boundaries, secret hygiene, and blocked-subcollection transparency:
- **Supported Collections in `firestore.rules`:**
  - `GovernanceContext`: Queries `auditLogs` via `queryOrgCollection(actor, 'auditLogs')` for `CHAIRMAN`, `SENIOR_MANAGEMENT` (`orgUnitId + seniorManagementUid`), and `MANAGER` (`teamId + managerUid`); uses `applyOrgAuditLogsToGovernance` (cloud-authoritative merge).
  - `ReadinessContext`: Queries `securityAuditLogs` via `queryOrgCollection(actor, 'securityAuditLogs')` strictly for `CHAIRMAN`; denies `SENIOR_MANAGEMENT`, `MANAGER`, `AGENT`, and `CUSTOMER`.
  - `DevOpsContext`: Queries `auditLogs` via `queryOrgCollection(actor, 'auditLogs')` for `CHAIRMAN`, `SENIOR_MANAGEMENT`, and `MANAGER`; enforces `assertNoSecretsInDevOpsPayload` (rejects `BEGIN PRIVATE KEY`, `sk_live_`, `ghp_`, `AIza` patterns).
- **Blocked Subcollections (Explicitly Documented; Zero Rule Weakening):**
  - `GOVERNANCE_BLOCKED_SUBCOLLECTIONS` (8): `legalComplianceRecords`, `privacyDataRequests`, `consentRecords`, `notificationTemplates`, `notificationDeliveries`, `policyDecisionSnapshots`, `executiveBiSnapshots`, `governanceAuditLogs`.
  - `READINESS_BLOCKED_SUBCOLLECTIONS` (6): `securityAuditRuns`, `qaRegressionRuns`, `aiGuardrailPolicies`, `backupManifests`, `releaseChecklists`, `maintenanceLogs`.
  - `DEVOPS_BLOCKED_SUBCOLLECTIONS` (8): `environmentSnapshots`, `deploymentRecords`, `firestoreMigrations`, `operationalLogs`, `backupJobs`, `restoreRequests`, `incidents`, `releases`.
- **Role-Based Visibility & Security Boundaries:**
  - `CHAIRMAN`: Full authorized executive visibility across Governance, Readiness (including `securityAuditLogs`), and DevOps.
  - `SENIOR_MANAGEMENT`: Scoped `auditLogs` and `financialAuditLogs` (`orgUnitId + seniorManagementUid`); denied `securityAuditLogs`.
  - `MANAGER`: Scoped `auditLogs` (`teamId + managerUid`); denied `financialAuditLogs`, `securityAuditLogs`, legal sign-offs (`canSignOffLegalCompliance: false`), production gate approvals (`canApproveReadinessProductionGate: false`), and release approvals (`canApproveReleases: false`).
  - `AGENT` & `CUSTOMER`: Zero access to Governance, Readiness, and DevOps org collections; `legalRecords`, `privacyRequests`, `signOffNotes`, `operationalLogs`, `deployments`, `incidents`, and `releases` are cleared in `ORG_FIRESTORE` / `RESTRICTED` mode.
  - `localStorage` persistence is strictly gated to `LOCAL_DEMO` across all 3 contexts; `OFFLINE_UNAVAILABLE` transitions to `ORG_OFFLINE_FALLBACK` with manual refresh hooks (`refreshGovernanceOrgWorkspace`, `refreshReadinessOrgWorkspace`, `refreshDevOpsOrgWorkspace`).

### 3.6.2 Stage 3.6 Files Changed
- **Modified:** `src/context/GovernanceContext.tsx`
- **Modified:** `src/context/ReadinessContext.tsx`
- **Modified:** `src/context/DevOpsContext.tsx`
- **Created:** `tests/governanceOrgMigration.test.ts` (2 suites)
- **Created:** `tests/readinessOrgMigration.test.ts` (1 suite)
- **Created:** `tests/devOpsOrgMigration.test.ts` (1 suite)
- **Updated:** `docs/PHASE_14_IMPLEMENTATION_REPORT.md`
- **Untouched:** `firestore.rules`, `database.rules.json`, `src/lib/commissionEngine.ts`, and all prior Stage 3.1–3.5 contexts.

### 3.6.3 Stage 3.6 Verification Commands & Actual Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript Static Typecheck** | `.\node_modules\.bin\tsc.cmd --noEmit` | `0` | **PASS** (`0` errors) |
| **Firestore Security Rules ESLint** | `.\node_modules\.bin\eslint.cmd firestore.rules` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Unit, Migration & Stages 2–3.6 Tests** | `.\node_modules\.bin\tsx.cmd --test tests/chapter1.test.ts ... tests/chapter12.test.ts tests/firebaseMigration.test.ts tests/orgFirestoreSync.test.ts tests/ajaStoreOrgMigration.test.ts tests/crmOrgMigration.test.ts tests/bookingOrgMigration.test.ts tests/hierarchyOrgMigration.test.ts tests/operationsOrgMigration.test.ts tests/governanceOrgMigration.test.ts tests/readinessOrgMigration.test.ts tests/devOpsOrgMigration.test.ts` | `0` | **PASS** (`149 / 149` passed, `0` failed, `0` skipped in `4636.68 ms`) |
| **Firestore Emulator Security Rules Tests (JDK 17)** | `firebase emulators:exec --only firestore --project ajarealventures ".\node_modules\.bin\tsx.cmd --test tests/firestoreRules.emulator.test.ts"` | `0` | **PASS** (`16 / 16` passed, `0` failed in `11868.78 ms`) |
| **Vite Production Build** | `.\node_modules\.bin\vite.cmd build` | `0` | **PASS** (`dist/` built in `1.24 s`) |

### 3.6.4 Outstanding Limitations (Post-Stage 3.6)
- All 22 domain-specific subcollections across Governance (8), Readiness (6), and DevOps (8) cannot persist to `ws_aja_org` until dedicated workspace subcollection rules and/or a trusted backend are added.
- `financialAuditLogs` and `securityAuditLogs` remain strictly backend-generated (`if false` on client writes).
- `FinancialContext.tsx` (Chapter 8) remains derived/backend-gated for financial ledger/wallet/payout writes until a trusted Firebase Admin SDK backend is deployed.

---

## Stage 4 — Consolidated Organization Firestore Integration, Security & Index Audit

**Status:** **PASSED (Audit Complete — All Gates Green)**  
**Date:** 2026-12-29

### 4.1 Audit Scope & Deliverables
- **Created:** `firestore.indexes.json` (23 composite indexes for `SENIOR_MANAGEMENT` `orgUnitId + seniorManagementUid` and `MANAGER` `teamId + managerUid` across active `ws_aja_org` collections; **not deployed**).
- **Created:** `tests/phase14IntegrationAudit.test.ts` (2 cross-context integration & financial security test suites).
- **Created:** `docs/FIRESTORE_COLLECTION_PERMISSION_MATRIX.md`
- **Created:** `docs/FIRESTORE_INDEX_AUDIT.md`
- **Created:** `docs/PHASE_14_FINAL_INTEGRATION_AUDIT.md`

### 4.2 Stage 4 Verification Commands & Actual Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript Static Typecheck** | `.\node_modules\.bin\tsc.cmd --noEmit` | `0` | **PASS** (`0` errors) |
| **Firestore Security Rules ESLint** | `.\node_modules\.bin\eslint.cmd firestore.rules` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Unit, Migration & Integration Tests (23 files)** | `.\node_modules\.bin\tsx.cmd --test tests/chapter1.test.ts ... tests/phase14IntegrationAudit.test.ts` | `0` | **PASS** (`151 / 151` passed, `0` failed, `0` skipped in `5848.51 ms`) |
| **Firestore Emulator Security Rules Tests (JDK 17)** | `firebase emulators:exec --only firestore --project ajarealventures ".\node_modules\.bin\tsx.cmd --test tests/firestoreRules.emulator.test.ts"` | `0` | **PASS** (`16 / 16` passed, `0` failed in `11868.78 ms`) |
| **Vite Production Build** | `.\node_modules\.bin\vite.cmd build` | `0` | **PASS** (`dist/` built in `1.52 s`) |

### 4.3 Classification Summary
- **VERIFIED:** `orgFirestoreSync.ts`, `roleAuthorization.ts`, `firebaseConfig.ts`, `firestore.rules`, `database.rules.json`, `FinancialContext.tsx` / `commissionEngine.ts`, and all 8 migrated contexts.
- **BLOCKED BY SECURITY RULES:** 42 planned Chapter 6–13 subcollections without `match` blocks in `firestore.rules`.
- **REQUIRES TRUSTED BACKEND:** Payment verification, booking approval/confirmation, commission ledger, wallet transactions, settlements, payouts, `financialAuditLogs`, `securityAuditLogs`, `/admins/{uid}`.
- **REQUIRES USER APPROVAL:** Deploying `firestore.rules`, `database.rules.json`, `firestore.indexes.json`, Hosting, and First Chairman bootstrap.
- **REQUIRES LEGAL/CA APPROVAL:** `DEC-01`, `DEC-02`, `DEC-03`.
