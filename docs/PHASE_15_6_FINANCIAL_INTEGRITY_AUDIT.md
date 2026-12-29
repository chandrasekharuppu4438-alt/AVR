# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.6 Financial Integrity Audit

## 1. Verified Financial Invariants
- **Original Engines Unchanged:** `AVR/src/lib/commissionEngine.ts` and `AVR/src/lib/finance/moneyMath.ts` were not modified.
- **Integer Paise Arithmetic:** All backend monetary storage and calculations (`moneyMathAdapter.ts`, `commissionEngineAdapter.ts`, `payoutService.ts`, `settlementService.ts`) use safe integer paise (`Number.isSafeInteger`).
- **Rate Columns & Cadres Preserved:** `[2000, 1800, 1500, 1200, 1000]`; `MM (50%)` → `SRED (100%)`; `CC = 0%`; missing-cadre gap roll-up; same-rank `0%` (`DEC-01`).
- **Immutability & Derivation:** `commissionLedger`, `walletTransactions`, `settlementEvents`, `payoutEvents`, and `financialAuditLogs` are append-only via `.create()`; wallet summaries are derived dynamically with zero mutable balance fields.

## 2. Statutory Decision Gates (Unresolved — Fail-Closed)
- `DEC-01`: Same-rank upline commission policy (`0%` preserved).
- `DEC-02`: Settlement & payout legal/RERA/direct-selling eligibility policy (blocks live payout execution).
- `DEC-03`: Independent bank disbursement verification & CA TDS/GST policy (blocks `/api/v1/payouts/:id/confirm` at `422`).
