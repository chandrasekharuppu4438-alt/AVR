# AJA Real Estate (`ajarealventures`) — Phase 30, Stage 30.7 Financial Workflow Integration Tests

- **Executed in `AVR/backend/tests/phase30E2E.emulator.test.ts` (`demo-aja-phase30`):**
  - `createFinancialBackendClient` → live Express → real Firestore Emulator:
    - Customer booking approval denied (`403`).
    - Chairman approves booking → Agent submits partial `40,000` INR payment claim → Chairman verifies payment → Commission processed (`2` entries: MM + DGM, CC = `0%`) → Agent derived wallet summary reconciles (`2,000,000` paise, `reconciledWithLedger === true`).
    - Settlement batch created, reconciled, submitted, and approved.
    - Payout requested, approved, UTR recorded → `confirmPayout` remains **blocked (`422`)**.
