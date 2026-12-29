# AJA Real Estate (`ajarealventures`) — Phase 23, Stage 23.4 DEC-03 CA Submission

**Status:** `UNSIGNED / NOT SUBMITTED` *(Payouts remain disabled)*

## 1. Scope Submitted for Chartered Accountant Review
- **Commission & Partial Collection Model:** Integer-paise differential allocation (`commissionEngine.ts` + `moneyMath.ts`) with proportional `computeCollectionRatioBps` scaling (`20k + 30k + 50k` verified example) and append-only `commissionLedger` / `settlementBatches`.
- **Questions for CA & Treasury:**
  1. Applicable TDS section (e.g., 194H/194O), PAN vs. non-PAN rates (`5%` illustrative default), and threshold handling.
  2. GST invoicing, supply type (`CGST/SGST` vs. `IGST`), and RCM treatment.
  3. Settlement reconciliation controls and retention schedule.
  4. Independent bank disbursement verification SOP required before unlocking `/api/v1/payouts/:id/confirm` (currently `422` blocked; manual UTR stays `CONFIRMATION_PENDING`).

**CA Signature:** `_________________________` | **ICAI Membership No.:** `_____________` | **Date:** `_____________`
