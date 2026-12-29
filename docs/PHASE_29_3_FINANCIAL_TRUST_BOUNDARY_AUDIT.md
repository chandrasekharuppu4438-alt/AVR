# AJA Real Estate (`ajarealventures`) — Phase 29, Stage 29.3 Financial Trust Boundary Audit

- **Preserved Authoritative Engines:** `commissionEngine.ts` and `moneyMath.ts` remain unmodified; `moneyMathAdapter.ts` and `commissionEngineAdapter.ts` mirror exact integer-paise arithmetic.
- **Trust Boundary:** Browser clients cannot approve bookings, verify payments, post commissions, mutate wallets, approve settlements, or confirm payouts (`firestore.rules` `allow update, delete: if false` / `allow create, update, delete: if false`).
- **Server-Side Guarantees:** `db.runTransaction(...)` executes all reads before writes, enforcing idempotency (`idempotencyKeys`), duplicate reference locks (`paymentReferences`, `payoutReferences`, `settlementLedgerLocks`, `commissionProcessingEvents`), append-only ledgers, derived wallet summaries, and `422` payout confirmation lock.
