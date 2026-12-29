# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.5 Firestore Emulator Test Report

## 1. Emulator Configuration
- **Test File:** `AVR/backend/tests/stage15_5.emulator.test.ts`
- **Project ID:** `demo-aja-stage15-5` (isolated demo project; fails closed if `FIRESTORE_EMULATOR_HOST` is not localhost/127.0.0.1)
- **Command:** `firebase emulators:exec --only firestore --project demo-aja-stage15-5 "npx --prefix backend tsx --test backend/tests/stage15_5.emulator.test.ts"` (JDK 17.0.11)

## 2. Actual Execution Results
- **Status:** **PASSED (`2 / 2` suites, `0` failed, `0` skipped, `20,074.99 ms`)**
- **Suite 1 (`Emulator 15.5 Settlement & Payout Workflows` — `6,403.38 ms`):**
  - Settlement: Rejects duplicate (`409`), reversed (`409`), cross-workspace (`404`), double-settled (`409`); creates (`201`), reconciles (`200`), submits (`200`), rejects unauthorized/self-approval (`403`), approves (`200`), blocks invalid post-approval submit (`409`), and blocks approval on discrepancy (`RECONCILIATION_REQUIRED` → `422`).
  - Payout: Rejects `CUSTOMER` (`403`), `CC` (`422`), excess amount (`422`); creates (`201`), approves (`200`), records UTR → `CONFIRMATION_PENDING` (`utrVerified: false`), blocks `confirm` (`422`), enforces cancellation rules (`409` after UTR, `200` from `PENDING_APPROVAL`), and verifies `settlementEvents`, `payoutEvents`, and `financialAuditLogs` in Emulator.
- **Suite 2 (`Emulator 15.5 Concurrency` — `9,384.91 ms`):**
  - Concurrent settlement creation on same ledger entry → `[201, 409]`.
  - Concurrent payout approval → `[200, 409]`.
  - Concurrent UTR reference recording → `[200, 409]`.
