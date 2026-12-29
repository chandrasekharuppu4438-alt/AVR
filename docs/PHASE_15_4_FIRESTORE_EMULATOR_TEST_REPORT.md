# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.4 Firestore Emulator Test Report

## 1. Emulator Configuration
- **Test File:** `AVR/backend/tests/stage15_4.emulator.test.ts`
- **Project ID:** `demo-aja-stage15-4` (isolated demo project; fails closed if `FIRESTORE_EMULATOR_HOST` is not localhost/127.0.0.1)
- **Command:** `firebase emulators:exec --only firestore --project demo-aja-stage15-4 "npx --prefix backend tsx --test backend/tests/stage15_4.emulator.test.ts"` (JDK 17.0.11)

## 2. Actual Execution Results
- **Status:** **PASSED (`2 / 2` suites, `0` failed, `0` skipped, `18,153.83 ms`)**
- **Suite 1 (`Emulator 15.4 B & C & D & E` — `5,766.54 ms`):**
  - Rejects `PENDING` payment (`409`), processes `20k + 30k + 50k` partial collections (`201`), rejects duplicate payment processing (`409`).
  - Reconciles derived agent wallet (`5,000,000` paise), manager wallet (`2,000,000` paise), and CC wallet (`0` paise) with `reconciledWithLedger === true` and `availableAmountPaise === null`.
  - Enforces `CUSTOMER` denial (`403`), cross-user `AGENT` denial (`403`), `MANAGER` team isolation (`200` downline / `403` out-of-team), `SENIOR_MANAGEMENT` `orgUnitId` isolation (`403` out-of-org).
  - Verifies reversal (`200`), original entry preservation (`status: 'APPROVED'`), duplicate reversal denial (`409`), updated net wallet (`4,000,000` paise), and `/payouts/request` returning `501 POLICY_LOCKED`.
- **Suite 2 (`Emulator 15.4 F` — `6,657.59 ms`):**
  - Concurrent `process-verified-payment` race returns `[201, 409]`.
  - Concurrent `reverse` race returns `[200, 409]`.
