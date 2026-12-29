# AJA Real Estate (`ajarealventures`) — Phase 17, Stage 17.3 Financial Compliance Evidence

**Gate Reference:** `DEC-03` (`DECISION_REGISTER.md`)  
**Overall Financial Compliance Status:** `PENDING CA & TREASURY APPROVAL`

---

## 1. Financial & Tax Evidence Checklist

| Item | Requirement | Required Sign-Off | Actual Status |
|---|---|---|---|
| **TDS Applicability** | Confirm applicable TDS section (e.g., 194H/194O), thresholds, and PAN/non-PAN rates (`5%` illustrative default only) | Chartered Accountant (written memo) | `PENDING` |
| **GST Applicability** | Confirm GST invoicing, supply type (`CGST/SGST` vs `IGST`), and RCM rules | Chartered Accountant | `PENDING` |
| **Commission Accounting** | Verify integer paise differential ledger (`commissionEngine.ts` & `moneyMath.ts` preserved) | Chartered Accountant / Finance Lead | `PENDING` (Technical parity verified) |
| **Settlement Records** | Approve settlement cycle, batch reconciliation (`settlementService.ts`), and retention | Finance Lead / CA | `PENDING` |
| **Payout Authorization** | Approve dual-control payout authorization rules | Finance Lead / Chairman | `PENDING` (`422` blocked) |
| **Beneficiary Verification** | Confirm KYC/PAN/bank verification policy prior to disbursement | Compliance & Treasury | `PENDING` |
| **Independent Bank Disbursement Verification** | Implement independent bank/treasury verification before `CONFIRMED` | Treasury / Engineering | `PENDING` (Manual UTR stays `CONFIRMATION_PENDING`) |
| **Reconciliation & Audit Requirements** | Confirm immutable `financialAuditLogs` & ledger reconciliation retention | CA / External Auditor | `PENDING` |
