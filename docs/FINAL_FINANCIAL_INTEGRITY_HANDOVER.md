# AJA Real Estate (`ajarealventures`) — Final Financial Integrity Handover

## 1. Preserved Authoritative Engines
- `AVR/src/lib/commissionEngine.ts` and `AVR/src/lib/finance/moneyMath.ts` are **100% unmodified** against `HEAD` (`2d05518`).
- All 5 commission rate columns (`2000, 1800, 1500, 1200, 1000` INR/sq yd), all 9 cadre percentages (`MM: 50%` → `SRED: 100%`, `CC: 0%`), missing-cadre gap roll-up, same-rank `0%` (`DEC-01`), and `FLOOR_TO_PAISE_REMAINDER_TO_COMPANY` integer-paise arithmetic are preserved.

## 2. Server-Authoritative Controls
- **Single-Transaction Atomicity:** All mutating backend endpoints read before writing inside `db.runTransaction(...)`, committing business state, `idempotencyKeys`, duplicate locks (`paymentReferences`, `payoutReferences`, `settlementLedgerLocks`, `commissionProcessingEvents`, `commissionReversals`), and append-only `financialAuditLogs`.
- **Derived Wallets:** No mutable wallet balance field exists; summaries are derived from immutable `commissionLedger` and `walletTransactions`.
- **Payout Confirmation Lock:** Manual UTR entry stays `CONFIRMATION_PENDING` (`utrVerified: false`), and `POST /api/v1/payouts/:id/confirm` remains blocked at HTTP `422` pending `DEC-02`/`DEC-03` and independent bank verification.
