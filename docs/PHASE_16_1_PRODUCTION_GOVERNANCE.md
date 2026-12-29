# AJA Real Estate (`ajarealventures`) — Phase 16, Stage 16.1 Production Governance

**Stage Status:** `CONDITIONALLY COMPLETE` (Governance register established; formal sign-offs remain `PENDING` — zero fabricated approvals)

---

## 1. Formal Approval Tracking Register

| Gate ID | Decision / Authorization | Approval Owner | Required Supporting Document | Approval Status | Date & Evidence Reference | Remaining Actions |
|---|---|---|---|---|---|---|
| **DEC-01** | Same-Rank Commission Policy (`0%` upline entitlement on same cadre) | Chairman / Executive Council | Signed Business Policy Resolution confirming `sameRankUplineCommissionEnabled = false` | **PENDING** | *None recorded* (`commissionEngine.ts` enforces `0%`) | Obtain signed Executive Council resolution before enabling live commissions |
| **DEC-02** | Legal, AP RERA & Direct-Selling Compliance | Legal Counsel / Compliance Officer | Written AP RERA registration verification & Consumer Protection (Direct Selling) Rules legal opinion | **PENDING** | *None recorded* (payout execution blocked at `422`) | Obtain written legal & RERA sign-off prior to payout activation |
| **DEC-03** | CA Approval, TDS/GST & Independent Bank Disbursement Verification | Chartered Accountant & Treasury Lead | Signed CA tax memo (TDS Section 194H/194O & GST invoicing) + bank verification SOP | **PENDING** | *None recorded* (`/confirm` blocked at `422`) | Obtain CA sign-off and implement independent bank UTR verification |
| **GOV-04** | First Chairman Provisioning Authorization | Project Owner / GCP IAM Admin | Verified Chairman Google/Email UID + completion of `docs/CHAIRMAN_PROVISIONING_RUNBOOK.md` | **PENDING** | *Not provisioned in production* | Authorize & execute Firebase Console bootstrap after rules cutover |
| **GOV-05** | Production Deployment Authorization | Project Owner / Release Approver | Phase 15.6 `CONDITIONALLY READY` audit + explicit deployment approval | **PENDING** | *Awaiting user authorization* | Issue explicit deployment approval for rules, indexes, backend, and Hosting |
