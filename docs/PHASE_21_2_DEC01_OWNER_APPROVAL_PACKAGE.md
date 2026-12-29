# AJA Real Estate (`ajarealventures`) — Phase 21, Stage 21.2 DEC-01 Owner Approval Package

**Status:** `PENDING_CONFIRMATION` (Unsigned — Owner Review Package Only)

## 1. Existing Policy in Code (`src/lib/commissionEngine.ts` & `commissionCalculationService.ts`)
- **Rule:** Same-rank or lower-rank uplines receive **`0%`** differential commission (`currentPercentage <= previousPercentage` → `SKIPPED_SAME_OR_LOWER`).
- **Rationale:** Guarantees total distributed commission never exceeds **100%** of the rate-column pool (`2000, 1800, 1500, 1200, 1000` INR/sq yd), with Chairman Club (`CC`) locked at `0%`.
- **Example:** If an `MM` (50%) sells and their sponsor is also `MM` (50%), the sponsor receives `0%`; the next higher `DGM` (70%) receives `70% - 50% = 20%` (gap roll-up over absent `SMM`).

## 2. Decision Required from Business Owner
- [ ] **Confirm** that same-rank uplines remain at `0%` (`sameRankUplineCommissionEnabled = false`), OR
- [ ] Specify an alternative company-retained margin policy (requires separate engineering & CA review).

**Owner Signature:** `_________________________` | **Date:** `_____________`
