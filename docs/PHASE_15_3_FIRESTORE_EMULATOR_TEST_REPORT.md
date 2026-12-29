# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.3 Firestore Emulator Test Report

## 1. Emulator Configuration & Isolation

- **Test File:** `AVR/backend/tests/stage15_3.emulator.test.ts`
- **Project ID:** `demo-aja-stage15-3` (isolated demo project)
- **Safety Guard:** Refuses execution unless `FIRESTORE_EMULATOR_HOST` matches `^(127\.0\.0\.1|localhost):\d+$`.
- **Command:** `firebase emulators:exec --only firestore --project demo-aja-stage15-3 "npx --prefix backend tsx --test backend/tests/stage15_3.emulator.test.ts"` (executed with JDK 17.0.11).

## 2. Actual Execution Results

- **Status:** **PASSED (`2 / 2` suites, `0` failed, `0` skipped, `14,699.43 ms`)**
- **Test Suite 1 (`Emulator A & B & D & E` — `5,096.55 ms`):**
  - **Booking (A1–A8):** Seeding, unauthorized role rejection (`AGENT`, `MANAGER`, `CUSTOMER`, out-of-org `SENIOR_MANAGEMENT` → `403`), self-approval rejection (`403`), cross-workspace isolation (`404`), early confirm rejection (`409`), valid approval (`200 APPROVED`), idempotent replay (`200` + `X-Idempotency-Replayed: true`), payload mismatch (`409`), confirm without verified payment (`422`), rejection (`200 REJECTED`), and rejected-booking approval denial (`409`).
  - **Payment (B1–B10):** Claim creation (`201 PENDING`), over-agreement rejection (`422`), duplicate external reference rejection (`409`), self-verification denial (`403`), valid verification (`200 VERIFIED`, `collectionRatioBps = 4000`), re-verification denial (`409`), booking confirmation after verified payment (`200 CONFIRMED`), payment rejection (`200 REJECTED`), and rejected-payment verification denial (`409`).
  - **Audit & Idempotency & Webhook (D & E):** Verified `financialAuditLogs` and `idempotencyKeys` documents persisted in Emulator, duplicate deterministic audit event safety (`CREATED` → `ALREADY_EXISTS`), absence of `update`/`delete` methods on audit service, and webhook HMAC + replay rejection (`200 RECORDED` → `409 CONFLICT`).
- **Test Suite 2 (`Emulator C` — `6,834.78 ms`):**
  - **Concurrency:** Simultaneous booking approvals (`[200, 409]`), simultaneous payment verifications (`[200, 409]` with `collectedAmount` incremented once), and simultaneous shared `Idempotency-Key` race (`[201, 409]`).
