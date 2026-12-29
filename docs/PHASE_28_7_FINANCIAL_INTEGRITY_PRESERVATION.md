# AJA Real Estate (`ajarealventures`) — Phase 28, Stage 28.7 Financial Integrity Preservation

- **`commissionEngine.ts` & `moneyMath.ts`:** Completely unmodified.
- **Preserved Invariants:** 5 rate columns (`2000, 1800, 1500, 1200, 1000`), 9 cadre percentages (`MM: 50%` → `SRED: 100%`, `CC: 0%`), differential gap roll-up, same-rank `0%` (`DEC-01`), integer paise `FLOOR_TO_PAISE_REMAINDER_TO_COMPANY`, append-only `commissionLedger`/`walletTransactions`/`settlementEvents`/`payoutEvents`, derived wallet balances, and `422` payout confirmation lock (`DEC-02`/`DEC-03`).
