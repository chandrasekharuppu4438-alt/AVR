# AJA Real Estate (`ajarealventures`) — Project Resumption & Next Phase Plan

**Date:** 2026-12-29  
**Repository:** `AVR/` (Branch: `main`, Latest Commit: `2d05518`)  
**Target Firebase Project:** `ajarealventures` (Spark Free Plan · Cloud Firestore `(default)` · Firebase Auth · Firebase Hosting)  
**Authoritative Constraints:** Spark Free only · Firebase Storage disabled · Realtime Database locked (`".read": false, ".write": false`) · No rules/hosting deployment without explicit user approval · No secrets exposed · No weakening of authorization rules.

---

## 1. Current Project Status

### 1.1 Git & Repository State
- **Branch:** `main` (up to date with `origin/main`, clean working tree).
- **Latest Commits:**
  - `2d05518` — `ci: fix dependency install, test suite list, and add Firestore Emulator rules gate`
  - `e50aaf8` / `2ea046d` — `feat(firebase): migrate to ajarealventures with hardened org-hierarchy Firestore rules and emulator tests`
  - `7c37119` — `Initial commit`

### 1.2 Independent Verification of Local Environment & Build Status
An independent inspection of `AVR/` on 2026-12-29 established the following:
- **Dependencies (`node_modules`):** **Not installed** in this fresh local checkout (`Test-Path AVR/node_modules` is `False`). Consequently, `tsc --noEmit`, `eslint firestore.rules`, `tsx --test`, and `vite build` could not be executed locally yet without first running `npm install --legacy-peer-deps` (or `npm ci --legacy-peer-deps`).
- **Local Toolchain:** Node.js `v22.20.0` and npm `10.9.3` are available. Local Java is `9.0.4`, whereas Cloud Firestore Emulator `v1.19.8` requires **Java 11+ / Java 21** (CI uses Temurin Java 21).
- **Environment Config:** `.env.example` is present with placeholders only; `.env.local` is not yet created locally.
- **Reported Baseline (from `TEST_REPORT.md` & `docs/FINAL_PRE_DEPLOYMENT_SECURITY_AUDIT.md`, pre-resumption):**
  - Firestore Emulator adversarial suite: `16 / 16` passed (`EXPR_LIMIT_HITS=0`).
  - Unit & migration tests (`tests/chapter1.test.ts`–`chapter12.test.ts` + `tests/firebaseMigration.test.ts`): `112 / 112` passed.
  - `eslint firestore.rules`, `tsc --noEmit`, `vite build`: passed.
  - **Deployment Status:** `firestore.rules`, `database.rules.json`, and Hosting are **not deployed** to `ajarealventures`.

---

## 2. Completed Modules

| Scope | Summary | Key Files |
|---|---|---|
| **Ch. 1 — Business & Commission Core** | 5-column rate structure (`₹2000`–`₹1000`), differential commission engine, `CC = 0%` lock, missing-cadre gap roll-up, same-rank `0%`, partial collection scaling, promotion rules (no recruitment-only rewards). | `src/lib/commissionEngine.ts`, `src/types/aja.ts` |
| **Ch. 2 — Architecture & Config** | Firebase-first (`DEC-04` resolved), API contract (`/api/v1/*`), RBAC matrix, non-blocking env/config validator. | `src/lib/apiContract.ts`, `src/lib/configValidation.ts`, `ArchitectureTab.tsx` |
| **Ch. 3 — UI/UX & Branding** | WCAG 2.2 AA tokens (dark/light), responsive breakpoints, role-aware navigation. | `src/index.css`, `src/lib/navigationConfig.ts`, `DesignSystemTab.tsx` |
| **Ch. 4 — Public Website** | 12-section homepage, 13 public sub-pages + 404, public-data projection (strips commissions/PII), enquiry validation, SEO JSON-LD, `robots.txt`/`sitemap.xml`. | `src/components/public/PublicWebsite.tsx`, `src/pages/public/PublicSubPages.tsx`, `src/lib/publicProjection.ts` |
| **Ch. 5 — Property Discovery** | Venture categorization, search/filter/sort, plot details, gallery, map fallback, max-4 comparison, deterministic recommendations, DPDP-gated analytics. | `src/lib/propertyDiscovery.ts`, `src/pages/public/DiscoveryPages.tsx` |
| **Ch. 6 — Customer & CRM** | 12-stage pipeline, SLA ageing, lead capture/assignment, follow-ups, site visits with 60-min conflict detection, CSV import sanitization. | `src/context/CrmContext.tsx`, `src/lib/crm/*`, `src/components/portal/crm/*` |
| **Ch. 7 — Booking & Sales** | Plot reservation locks, booking state machine, anti-self-approval, payment claims, cancellation/refunds, document metadata/versioning. | `src/context/BookingContext.tsx`, `src/lib/booking/*`, `src/components/portal/booking/*` |
| **Ch. 8 — Financial & Commission** | Integer paise math, differential ledger, derived wallets, settlement batches, TDS/GST tax engine, UTR payouts, reconciliation. | `src/context/FinancialContext.tsx`, `src/lib/finance/*`, `src/components/portal/finance/*` |
| **Ch. 9 — Agent Network & Hierarchy** | Anti-cycle org tree, KYC governance, governed sponsor transfers, promotion eligibility engine, team targets. | `src/context/HierarchyContext.tsx`, `src/lib/hierarchy/*`, `src/components/portal/hierarchy/*` |
| **Ch. 10 — Property Operations** | Portfolio lifecycle, land due diligence, layout/plot master, milestones, vendors, procurement, quality snags, handover. | `src/context/OperationsContext.tsx`, `src/lib/operations/*`, `src/components/portal/operations/*` |
| **Ch. 11 — Governance & Exec BI** | AP RERA & `DEC-01`/`02`/`03` legal register, DPDP consent/erasure guardrails, omnichannel templates, Executive BI, immutable audit explorer. | `src/context/GovernanceContext.tsx`, `src/lib/governance/*`, `src/components/portal/governance/*` |
| **Ch. 12 — Security, QA & Readiness** | 10-point security verification, 5-column QA proof, isolated AI roadmap (PII-redacted), checksummed backup/restore, Go-Live gate evaluator. | `src/context/ReadinessContext.tsx`, `src/lib/readiness/*`, `src/components/portal/readiness/*` |
| **Ch. 13 — DevOps Command Centre** | Environment boundaries, CI/CD pipeline (`.github/workflows/ci-cd.yml`), Firebase observability, incidents, release readiness. | `src/context/DevOpsContext.tsx`, `src/types/devops.ts`, `src/components/portal/devops/*` |
| **Firebase Migration & Security Remediation** | Hardened `firestore.rules` (strict default-deny, conjunctive Manager/SM scope, active membership + `email_verified`, locked `/admins/{uid}`, client audit action allowlist, linked payment validation), `roleAuthorization.ts` (`MED-03`), 16 emulator tests, `database.rules.json` locked. | `firestore.rules`, `database.rules.json`, `src/lib/roleAuthorization.ts`, `tests/firestoreRules.emulator.test.ts` |

---

## 3. Pending Modules

1. **Shared Organization Firestore Integration (`ws_aja_org`) & `localStorage` Context Migration (`MED-04`):**
   - `src/lib/firestoreSync.ts` currently syncs only personal workspaces (`ws_${uid}`) for `AjaStoreContext` (`ventures`, `leads`, `bookings`, `payments`, `commissions`, `auditLogs`).
   - 10 of 11 domain contexts (`AjaStoreContext`, `CrmContext`, `BookingContext`, `FinancialContext`, `HierarchyContext`, `OperationsContext`, `GovernanceContext`, `ReadinessContext`, `DevOpsContext`, `ThemeContext`) persist primary domain state in browser `localStorage` rather than shared org Firestore (`/workspaces/ws_aja_org/...`).
2. **Controlled Rules Deployment & First Chairman Provisioning:**
   - `firestore.rules` and `database.rules.json` are local-only awaiting explicit deployment approval.
   - First Chairman bootstrap (`/admins/{uid}`, `/roles/{uid}`, `/workspaces/ws_aja_org`, `/workspaces/ws_aja_org/members/{uid}`) via Firebase Console (`docs/CHAIRMAN_PROVISIONING_RUNBOOK.md`) and live Email/Password + Google Auth E2E verification remain pending.
3. **Trusted Backend Server (Firebase Admin SDK):**
   - Required for server-side financial mutations (`bookings` confirmation, `payments` verification, `commissionLedger`, `walletTransactions`, `settlements`, `payouts`, `financialAuditLogs`, `securityAuditLogs`) and `/api/v1/leads` public enquiry ingestion.
   - Currently `NOT_CONFIGURED` (cannot run Admin SDK without a trusted server environment / GCP project setup outside Spark client-only hosting).
4. **Private Document Storage Alternative (Spark-Compatible):**
   - Firebase Storage is intentionally disabled on Spark. Binary KYC documents and signed booking agreements currently have metadata models only (`DOCUMENT_METADATA_REGISTERED`), with no live encrypted binary storage backend.
5. **External Service Adapters & Public Collections:**
   - Razorpay/UPI webhooks, Email/SMS/WhatsApp providers, Gemini AI advisory proxy, and verified plot coordinates (`coordinates: null`) are honestly stubbed as `PROVIDER_NOT_CONFIGURED`.
   - Public read collections (`publicVentures`/`publicProperties`) are not yet populated or enabled in `firestore.rules`.
6. **Statutory & Business Gates:**
   - `DEC-01` (same-rank upline commission policy, currently `0%`), `DEC-02` (Indian legal, AP RERA, and direct-selling compliance sign-off), and `DEC-03` (CA sign-off on TDS, GST, settlement cycle).

---

## 4. Technical Debt

- **Multi-Context `localStorage` Silos (`MED-04`):** Ten domain contexts store operational data in `localStorage`, preventing multi-user real-time collaboration across Chairman, Senior Management, Manager, Agent, and Customer sessions.
- **Personal-Only Sync (`ws_${uid}`):** `ensureUserAndWorkspace` and `pushSnapshotToCloud` in `src/lib/firestoreSync.ts` hardcode `ws_${uid}` instead of resolving the user's `ws_aja_org` membership from `roleAuthorization.ts`.
- **Fresh Checkout Toolchain Gap:** `node_modules` is absent locally (`npm install --legacy-peer-deps` required), `.env.local` is absent, and local Java `9.0.4` must be updated to Java 11/21 to run the Firestore Emulator locally.
- **Client-Side Hash Routing (`#/...`):** Documented SEO trade-off for SPA hosting without SSR/prerendering.
- **No Automated Browser E2E Runner:** Responsive layouts, print modals, and live Google Sign-In popups are not yet covered by Playwright/Cypress.

---

## 5. Security Blockers

1. **Unpublished Security Rules:** `firestore.rules` and `database.rules.json` are not yet deployed to `ajarealventures` (blocked pending explicit user approval).
2. **Unprovisioned Organization & Chairman Identity:** Until the first Chairman is provisioned via Firebase Console per `docs/CHAIRMAN_PROVISIONING_RUNBOOK.md`, no live user can resolve `CHAIRMAN` or access `ws_aja_org` in production.
3. **No Trusted Backend for Financial Authority:** `firestore.rules` rightly denies all client writes (`if false`) to `commissionLedger`, `walletTransactions`, `settlements`, `payouts`, `financialAuditLogs`, and `payments` verification. Live financial operations cannot go live until a trusted Admin SDK backend is deployed.
4. **Binary Document Storage Gap:** No Spark-compatible encrypted private document store exists yet for KYC/Aadhaar/PAN/agreements.
5. **Open Statutory Blockers (`DEC-01`, `DEC-02`, `DEC-03`):** Production deployment in `.github/workflows/ci-cd.yml` and `evaluateGoLiveReadiness()` remains hard-blocked until formal legal/CA sign-off.

---

## 6. Recommended Next Phase

### **Recommended Phase: Phase 14 — Shared Organization Firestore Integration (`ws_aja_org`) & `localStorage` Context Migration (`MED-04`)**

*(Paired with **Controlled Rules Deployment & Chairman Bootstrap Verification** as the immediate operational prerequisite upon your approval.)*

**Why this is the highest-priority phase:**
1. **100% Compatible with Spark Free & Current Restrictions:** Uses Cloud Firestore `(default)` and Firebase Auth only—requires zero Firebase Storage, zero RTDB, and zero Blaze-only Cloud Functions.
2. **Directly Resolves `MED-04`:** Bridges the gap between the already-hardened `firestore.rules` (which enforce strict conjunctive `ws_aja_org` hierarchy scoping) and the React application (which currently writes only to `localStorage` and personal `ws_${uid}`).
3. **Unblocks Multi-User Testing:** Once `firestore.rules` are deployed (with your approval) and the Chairman + sample staff are provisioned, every role (`CHAIRMAN`, `SENIOR_MANAGEMENT`, `MANAGER`, `AGENT`, `CUSTOMER`) can be tested end-to-end against live `ajarealventures` Firestore data without weakening any rule.
4. **Preserves Financial & Security Boundaries:** Client writes remain strictly limited to permitted operational actions (`leads`, `customers`, `bookings` drafts, `PENDING` payment claims, and the 8 allowlisted `auditLogs` actions). Financial ledgers, settlements, payouts, and payment verifications remain read-only/backend-gated.

---

## 7. Detailed Implementation Steps

### Step 1 — Local Verification Baseline (No App Code Changes)
1. Install dependencies in `AVR/`: `npm install --legacy-peer-deps` (or `npm ci --legacy-peer-deps`).
2. Verify all existing checks locally: `npm run lint`, `npx eslint firestore.rules`, `npx tsx --test tests/chapter*.test.ts tests/firebaseMigration.test.ts`, and `npm run build`.
3. Provision Java 21 locally (or verify via GitHub Actions `ci-cd.yml`) to run `npm run test:rules` locally.
4. Create git-ignored `AVR/.env.local` from `.env.example` with `ajarealventures` Web App keys.

### Step 2 — Controlled Rules Deployment & Chairman Bootstrap *(Requires Separate User Approval)*
1. Obtain explicit user approval to deploy `firestore.rules` and `database.rules.json` to `ajarealventures`.
2. Execute `docs/CHAIRMAN_PROVISIONING_RUNBOOK.md` in Firebase Console to create `/admins/{uid}`, `/roles/{uid}`, `/workspaces/ws_aja_org`, and `/workspaces/ws_aja_org/members/{uid}`.
3. Verify live Google/Email Sign-In, `emailVerified` enforcement, and `CUSTOMER` default isolation for unprovisioned users.

### Step 3 — Shared Org Firestore Adapter (`ws_aja_org`)
1. Extend `src/lib/firestoreSync.ts` (or create `src/lib/orgFirestoreSync.ts`) to accept `ResolvedAuthRole` (`workspaceId`, `role`, `orgUnitId`, `teamId`, `managerUid`, `seniorManagementUid`).
2. Implement **role-scoped Firestore queries** matching `firestore.rules` (`matchesOrgReadScope`) so no client query triggers `PERMISSION_DENIED`:
   - `CHAIRMAN`: workspace-wide scoped queries (`limit(100)`).
   - `SENIOR_MANAGEMENT`: `where('orgUnitId', '==', ...)` + `where('seniorManagementUid', '==', uid)`.
   - `MANAGER`: `where('teamId', '==', ...)` + `where('managerUid', '==', uid)`.
   - `AGENT`: `where('assignedAgentUid', '==', uid)` (and `where('recipientUid', '==', uid)` for commissions/payouts).
   - `CUSTOMER`: `where('customerUid', '==', uid)` on `customers`, `bookings`, `payments` only.
3. Ensure all client `create` payloads inject required hierarchy fields (`assignedAgentUid`, `teamId`, `managerUid`, `orgUnitId`, `seniorManagementUid`) matching `matchesOrgCreateScope`.

### Step 4 — Incremental Context Migration (`MED-04`)
Migrate contexts in priority order while keeping `localStorage` strictly as an offline/unauthenticated demo fallback:
1. **`AjaStoreContext.tsx`**: Switch signed-in verified org members from `ws_${uid}` to `ws_aja_org` for `ventures`, `leads`, `bookings`, `payments` (read/claim), `commissions` (read-only), and allowlisted `auditLogs`.
2. **`CrmContext.tsx`**: Persist `customers`, `leadAssignments`, `followUps`, `siteVisits`, and `customerInteractions` to `ws_aja_org` subcollections (respecting `CUSTOMER` isolation).
3. **`BookingContext.tsx`**: Persist `booking` drafts, `propertyReservations`, and `PENDING` `paymentReceipts` claims to `ws_aja_org`, keeping approval/verification actions gated to trusted backend / future Admin SDK.
4. **`HierarchyContext.tsx` & `OperationsContext.tsx`**: Load/sync org directory, onboarding drafts, and venture/plot master data from `ws_aja_org` (read-only for non-privileged roles).
5. **`GovernanceContext.tsx`, `ReadinessContext.tsx`, `DevOpsContext.tsx`**: Sync executive registers and audit snapshots for `CHAIRMAN` / authorized roles.

### Step 5 — Emulator & Integration Verification
1. Add query-compatibility tests to `tests/firestoreRules.emulator.test.ts` verifying every role-scoped `list`/`get` query from Step 3 succeeds under `ws_aja_org` rules.
2. Add unit tests for `orgFirestoreSync` query-builder and payload-scoping helpers.

---

## 8. Files Likely to Be Changed (When Phase 14 Begins)

- `AVR/src/lib/firestoreSync.ts` (and/or new `AVR/src/lib/orgFirestoreSync.ts`)
- `AVR/src/context/FirebaseAuthContext.tsx` (pass full `ResolvedAuthRole` scope metadata cleanly)
- `AVR/src/components/portal/CloudSyncCard.tsx` (display active `ws_aja_org` vs `ws_${uid}` sync status)
- `AVR/src/context/AjaStoreContext.tsx`
- `AVR/src/context/CrmContext.tsx`
- `AVR/src/context/BookingContext.tsx`
- `AVR/src/context/HierarchyContext.tsx`
- `AVR/src/context/OperationsContext.tsx`
- `AVR/src/context/GovernanceContext.tsx`
- `AVR/firestore.indexes.json` *(if composite indexes are needed for conjunctive `teamId + managerUid` / `orgUnitId + seniorManagementUid` queries)*
- `AVR/tests/firebaseMigration.test.ts` and `AVR/tests/firestoreRules.emulator.test.ts`

*(Note: `src/lib/commissionEngine.ts`, `src/lib/finance/moneyMath.ts`, and existing `firestore.rules` security invariants will NOT be weakened.)*

---

## 9. Test Strategy

| Layer | Command / Mechanism | Goal |
|---|---|---|
| **Static Typecheck** | `npm run lint` (`tsc --noEmit`) | Zero TypeScript errors across migrated contexts and sync adapters. |
| **Rules Security Lint** | `npx eslint firestore.rules` | Zero security-rules lint warnings or errors. |
| **Unit & Migration Suite** | `npx tsx --test tests/chapter*.test.ts tests/firebaseMigration.test.ts` | Preserve 100% of Ch. 1–12 business rules (5 rate columns, `CC = 0%`, differential math, promotion rules) + verify new org query builders. |
| **Firestore Emulator Suite** | `npm run test:rules` (Java 21) | Verify all `ws_aja_org` role-scoped `list`/`get`/`create` queries pass for authorized roles and fail with `PERMISSION_DENIED` for unauthorized/cross-team/unverified actors (`EXPR_LIMIT_HITS=0`). |
| **Production Bundle** | `npm run build` (`vite build`) | Clean bundle with zero leaked secrets or server-only imports. |
| **Live Smoke Test** | Manual E2E on `ajarealventures` (post-approval rules deploy & Chairman bootstrap) | Verify Email/Google Sign-In, `CHAIRMAN` resolution, `CUSTOMER` isolation, and `ws_aja_org` read/write round-trip. |

---

## 10. Risks and Dependencies

- **User Approval Gate:** Deploying `firestore.rules`, `database.rules.json`, or Hosting to `ajarealventures` requires explicit user approval.
- **Trusted Backend Dependency (Post-Phase 14):** Migrating CRM/Booking/Operations to `ws_aja_org` enables shared operational workflows, **but** live payment verification, commission settlement, wallet credits, and payouts remain blocked until a trusted Admin SDK backend is deployed (requires moving beyond client-only Spark hosting).
- **Spark Free Quota Limits:** Cloud Firestore Spark Free tier enforces daily read/write/delete limits (50k reads / 20k writes / 20k deletes per day). `limit()` clauses, pagination, and avoiding unindexed real-time `onSnapshot` fan-outs are mandatory.
- **Composite Indexes:** Conjunctive queries (`teamId == X && managerUid == Y`, `orgUnitId == A && seniorManagementUid == B`) will require `firestore.indexes.json` definitions.
- **Local Java Version:** Local `java -version` (`9.0.4`) cannot run Firestore Emulator `v1.19.8`; Java 21 is required locally (or via CI).
- **Statutory Blockers (`DEC-01`, `DEC-02`, `DEC-03`):** Live financial disbursements remain legally blocked until owner/legal/CA sign-off.
