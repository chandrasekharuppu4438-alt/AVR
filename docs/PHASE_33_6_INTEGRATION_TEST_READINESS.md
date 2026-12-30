# PHASE 33.6 — INTEGRATION TEST READINESS & VERIFICATION MATRIX

**Project:** AJA Real Estate (`ajarealventures` — Firebase Spark Free)  
**Repository:** `AVR`  
**Phase:** Phase 33 — Team GitHub Synchronization & Collaborative Development (Consolidated in Phase 33.7)  
**Verified Baseline:** Branch `main`, HEAD `6841542`  
**Evidence Honesty Rule:** Every status below reflects commands **actually executed on `HEAD 6841542`**, including full disclosure of the initial transient emulator exit and clean rerun. **Passing technical verification does NOT grant production readiness or deployment authorization.**

---

## 1. Complete Repository Test Inventory (39 Test Files)

### 1.1 Root / Frontend & Rules Test Suite (`tests/` — 25 Files)
- **Chapters 1–12 Core Business & Security (`12` files):** `chapter1.test.ts` through `chapter12.test.ts`
- **Firebase Spark Migration (`1` file):** `firebaseMigration.test.ts`
- **Organization Firestore Sync & Module Migrations (`10` files):**
  - `orgFirestoreSync.test.ts`
  - `ajaStoreOrgMigration.test.ts`
  - `bookingOrgMigration.test.ts`
  - `crmOrgMigration.test.ts`
  - `devOpsOrgMigration.test.ts`
  - `governanceOrgMigration.test.ts`
  - `hierarchyOrgMigration.test.ts`
  - `operationsOrgMigration.test.ts`
  - `readinessOrgMigration.test.ts`
  - `phase14IntegrationAudit.test.ts`
- **Phase 30 Public Isolation & Financial Backend Client (`1` file):** `phase30Integration.test.ts`
- **Firestore Security Rules Emulator Suite (`1` file):** `firestoreRules.emulator.test.ts`

### 1.2 Trusted Backend Test Suite (`backend/tests/` — 14 Files)
- **Unit & Middleware Tests (`10` files):** `auditService.test.ts`, `auditValidation.test.ts`, `backendFoundation.test.ts`, `correlationId.test.ts`, `idempotencyMiddleware.test.ts`, `idempotencyService.test.ts`, `stage15_2Integration.test.ts`, `stage15_3Unit.test.ts`, `stage15_4Unit.test.ts`, `stage15_5Unit.test.ts`
- **Firestore Emulator Backend Tests (`4` files):** `stage15_3.emulator.test.ts`, `stage15_4.emulator.test.ts`, `stage15_5.emulator.test.ts`, `phase30E2E.emulator.test.ts`

---

## 2. Mandatory 10-Step Integration Test Sequence

Before merging any integration branch (`develop` → `main`) or declaring technical readiness for a release candidate, execute all 10 steps in exact order:

| Step | Verification Gate | Exact Command (Windows PowerShell) | Verified Execution Status (on `6841542`) |
| :---: | :--- | :--- | :--- |
| **1** | **Frontend TypeScript checks** | `.\node_modules\.bin\tsc.cmd --noEmit` *(or `npm.cmd run lint`)* | **EXECUTED & PASSED** (`TSC_EXIT=0`, 0 errors) |
| **2** | **Frontend tests (all 24 non-emulator files)** | `.\node_modules\.bin\tsx.cmd --test tests/chapter1.test.ts ... tests/chapter12.test.ts tests/firebaseMigration.test.ts tests/orgFirestoreSync.test.ts tests/ajaStoreOrgMigration.test.ts tests/bookingOrgMigration.test.ts tests/crmOrgMigration.test.ts tests/devOpsOrgMigration.test.ts tests/governanceOrgMigration.test.ts tests/hierarchyOrgMigration.test.ts tests/operationsOrgMigration.test.ts tests/readinessOrgMigration.test.ts tests/phase14IntegrationAudit.test.ts tests/phase30Integration.test.ts` | **EXECUTED & PASSED** (`153/153` passed, `0` failed, `12.07s`, `TEST_EXIT=0`) |
| **3** | **Frontend production build** | `.\node_modules\.bin\vite.cmd build` *(or `npm.cmd run build`)* | **EXECUTED & PASSED** (`2454` modules, `4.18s`, `BUILD_EXIT=0`) |
| **4** | **Backend TypeScript checks & build** | `Set-Location .\backend; npm.cmd run lint; npm.cmd run build; Set-Location ..` | **EXECUTED & PASSED** (`LINT_EXIT=0`, `BUILD_EXIT=0` after `cd backend; npm.cmd ci` installed `258` packages) |
| **5** | **Backend unit/integration tests (`10` files)** | `Set-Location .\backend; npm.cmd test; Set-Location ..` | **EXECUTED & PASSED** (`24/24` passed, `0` failed, `5.90s`, `TEST_EXIT=0`) |
| **6** | **Firestore rules lint & Emulator tests** | `.\node_modules\.bin\eslint.cmd firestore.rules` **and** `npm.cmd run test:rules` | **EXECUTED & PASSED** (`ESLINT_EXIT=0`; Emulator suite `16/16` passed, `0` failed, `16.58s` test runtime / `27s` total, `exit 0`) |
| **7** | **Backend Emulator tests (Stages 15.3–15.5)** | `Set-Location .\backend; npm.cmd run test:emulator; Set-Location ..` | **EXECUTED & PASSED ON CLEAN RERUN** (`6/6` passed, `0` failed, `25.16s` test runtime / `38s` total, `exit 0`). *(See Section 2.1 for initial cold-start failure disclosure.)* |
| **8** | **End-to-end integration tests** | Frontend: `tests/phase30Integration.test.ts` + Backend Emulator: `npx.cmd --prefix .. firebase emulators:exec --only firestore --project demo-aja-stage15-5 "tsx --test tests/phase30E2E.emulator.test.ts"` (from `backend/`) | **EXECUTED & PASSED** (Frontend `phase30Integration.test.ts` passed inside Step 2; Backend `phase30E2E.emulator.test.ts` `1/1` passed, `0` failed, `7.63s` test runtime / `20s` total, `exit 0`) |
| **9** | **Financial integrity regression** | Frontend: `chapter1.test.ts`, `chapter8.test.ts`, `chapter12.test.ts`, `phase14IntegrationAudit.test.ts`; Backend: `stage15_4*.test.ts`, `stage15_5*.test.ts` | **EXECUTED & PASSED** (All frontend and backend unit + emulator financial regression tests passed across Steps 2, 5, and 7: 5 rate columns, CC = `0%`, differential roll-up, proportional partial collections, settlement/payout reconciliation, zero recruitment-only rewards) |
| **10** | **Public release isolation tests (Path A)** | `chapter4.test.ts`, `chapter5.test.ts`, `phase30Integration.test.ts` (Path A flag check) | **EXECUTED & PASSED** (within Step 2: Path A isolation flag verified disabling portal, booking modal, and simulator) |

### 2.1 Backend Emulator Initial Failure & Rerun Disclosure (Step 7)

- **Attempt 1 (`Set-Location backend; npm.cmd run test:emulator`):** Exited with code `1` after `49s` immediately after `i  Running script: tsx --test tests/stage15_3.emulator.test.ts tests/stage15_4.emulator.test.ts tests/stage15_5.emulator.test.ts` with:
  ```text
  !  firestore: Fatal error occurred:
     Firestore Emulator has exited with code: 3221225786,
     stopping all running emulators
  ```
  Inspection showed `backend/firestore-debug.log` was `0` bytes and exit code `3221225786` (`0xC000013A`, Windows `STATUS_CONTROL_C_EXIT`) occurred during cold startup before test execution began.
- **Attempt 2 (Clean Rerun, unchanged code/config):** Executed all three backend emulator test files (`stage15_3`, `stage15_4`, `stage15_5`) to completion — **`6/6` passed, `0` failed** (`25.16s` test runtime, `38s` total, `exit 0`).

### 2.2 Consolidated Execution Tally (`HEAD 6841542`)

- **Total Executed Test Cases:** **`200/200` passed, `0` failed** (`153` frontend + `24` backend unit + `6` backend emulator + `1` Phase 30 E2E emulator + `16` Firestore rules emulator).
- **Static & Build Gates:** Frontend TypeScript (`0` errors), Backend TypeScript (`0` errors), Firestore Rules ESLint (`0` errors), Frontend Vite build (`2454` modules, `exit 0`), Backend `tsc` build (`exit 0`).
- **Java Prerequisite Verified:** `java -version` confirmed **Java `21.0.5` LTS** (`build 21.0.5+9-LTS-239`).

---

## 3. Exact Copy-Paste Verification Commands (Per Developer Role)

### 3.1 Full Frontend + Rules Syntax Check (No Java / Emulator Needed)
```powershell
npm.cmd run lint
npm.cmd run lint:rules
.\node_modules\.bin\tsx.cmd --test `
  tests/chapter1.test.ts tests/chapter2.test.ts tests/chapter3.test.ts `
  tests/chapter4.test.ts tests/chapter5.test.ts tests/chapter6.test.ts `
  tests/chapter7.test.ts tests/chapter8.test.ts tests/chapter9.test.ts `
  tests/chapter10.test.ts tests/chapter11.test.ts tests/chapter12.test.ts `
  tests/firebaseMigration.test.ts tests/orgFirestoreSync.test.ts `
  tests/ajaStoreOrgMigration.test.ts tests/bookingOrgMigration.test.ts `
  tests/crmOrgMigration.test.ts tests/devOpsOrgMigration.test.ts `
  tests/governanceOrgMigration.test.ts tests/hierarchyOrgMigration.test.ts `
  tests/operationsOrgMigration.test.ts tests/readinessOrgMigration.test.ts `
  tests/phase14IntegrationAudit.test.ts tests/phase30Integration.test.ts
npm.cmd run build
```

### 3.2 Firestore Security Rules Emulator Suite (Requires Java 21 LTS)
```powershell
npm.cmd run test:rules
```

### 3.3 Full Backend Suite + Backend Emulator + Phase 30 E2E (Requires `backend/node_modules` & Java 21)
```powershell
Set-Location .\backend
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:emulator
npx.cmd --prefix .. firebase emulators:exec --only firestore --project demo-aja-stage15-5 "tsx --test tests/phase30E2E.emulator.test.ts"
Set-Location ..
```

---

## 4. Identified CI & Test-Automation Gaps (PENDING — Awaiting Future Authorized PR)

These four automation gaps remain **PENDING** (neither `.github/workflows/ci-cd.yml` nor `package.json` / `backend/package.json` was modified):

1. **PENDING — CI Pipeline Misses Phase 14–30 Root Tests:** `.github/workflows/ci-cd.yml` currently runs `chapter1.test.ts`–`chapter12.test.ts` and `firebaseMigration.test.ts`, omitting the `11` newer org-migration and Phase 30 root test files (`*OrgMigration.test.ts`, `orgFirestoreSync.test.ts`, `phase14IntegrationAudit.test.ts`, `phase30Integration.test.ts`).
2. **PENDING — CI Pipeline Misses Entire `backend/` Workspace:** `.github/workflows/ci-cd.yml` does not currently install `backend/`, run `backend` `lint` / `test` / `build`, or run `backend` Emulator tests (`stage15_3`–`stage15_5`, `phase30E2E`).
3. **PENDING — `phase30E2E.emulator.test.ts` Not Wired into `backend/package.json`:** `backend/package.json`'s `test:emulator` script runs `stage15_3`, `stage15_4`, and `stage15_5` emulator tests, but does not yet include `tests/phase30E2E.emulator.test.ts`.
4. **PENDING — No Root `npm test` Convenience Script:** Root `package.json` does not define a unified `"test"` script covering all 24 non-emulator root test files, forcing developers to pass long explicit file lists.

---

## 5. Readiness Verdict (Technical vs. Release Governance)

- **Local / Emulator Technical Verification (Steps 1–10 on `HEAD 6841542`):** **ALL 10 STEPS VERIFIED PASSING** (`200/200` executed test cases passed, `0` failed; all TypeScript, ESLint, Vite build, and backend build checks exit `0`; Step 7 transient cold-start emulator exit `3221225786` resolved on clean rerun with `6/6` passing).
- **CI Automation Readiness:** **PENDING** — the 4 CI/script gaps in Section 4 remain open until authorized.
- **Production Readiness & Deployment Authorization:** **NOT READY / NOT AUTHORIZED.** Technical verification in local and emulator environments does **not** authorize deployment. Both **Path A** (Restricted Public Website) and **Path B** (Full Financial Platform) remain **BLOCKED (`NOT AUTHORIZED`)** pending Phase 32 stakeholder governance approvals (`DEC-01`, `DEC-02`, `DEC-03`, `GOV-04`, `GOV-05`) and operational hardening.
