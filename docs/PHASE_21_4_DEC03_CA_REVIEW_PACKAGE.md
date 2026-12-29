# AJA Real Estate (`ajarealventures`) — Phase 21, Stage 21.4 DEC-03 CA Review Package

**Status:** `PENDING CA & TREASURY APPROVAL` (Integer Paise Accounting Preserved)

## 1. Scope for Chartered Accountant Review
- **TDS Applicability (`taxManagementService.ts`):** Confirm applicable TDS section (e.g., 194H / 194O), PAN vs. non-PAN deduction rates (currently `5%` illustrative), and threshold rules.
- **GST Treatment:** Confirm GST invoicing, `CGST/SGST` vs. `IGST`, and RCM applicability for agent commissions.
- **Commission & Partial Collection Accounting:** `commissionEngineAdapter.ts` and `moneyMathAdapter.ts` compute exact integer-paise incremental deltas on `VERIFIED` payments (`FLOOR_TO_PAISE_REMAINDER_TO_COMPANY`).
- **Reversals & Settlements:** Append-only `commissionLedger`, `walletTransactions`, `commissionReversals`, and `settlementBatches` with reconciliation blocking (`RECONCILIATION_REQUIRED`).
- **Manual UTR & Bank Verification:** Manual UTR entry remains in `CONFIRMATION_PENDING` (`utrVerified: false`); `/api/v1/payouts/:id/confirm` is blocked (`422`) until independent bank disbursement verification is approved.

**CA Sign-Off:** `_________________________` | **ICAI Membership No.:** `_____________` | **Date:** `_____________`
