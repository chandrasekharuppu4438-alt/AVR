# AJA Real Estate (`ajarealventures`) — Phase 25, Stage 25.3 DEC-03 CA Dispatch Bundle

**Submission Status:** `NOT_SUBMITTED` *(Requires explicit user authorization to dispatch)*

## 1. Bundle Contents for Chartered Accountant
- **TDS & GST Review:** Confirm TDS section, PAN/non-PAN rates (`5%` illustrative), GST supply type, and invoicing rules.
- **Commission & Partial Collection Accounting:** Integer-paise `commissionEngine.ts` + `moneyMath.ts` (`20k + 30k + 50k` incremental example) and append-only `commissionLedger` / `settlementBatches`.
- **Bank Verification & Payout Controls:** Define independent bank disbursement verification SOP before enabling `/api/v1/payouts/:id/confirm` (currently `422` blocked; manual UTR stays `CONFIRMATION_PENDING`).

**CA Written Review Required:** Signed memo referencing `DEC-03`.
