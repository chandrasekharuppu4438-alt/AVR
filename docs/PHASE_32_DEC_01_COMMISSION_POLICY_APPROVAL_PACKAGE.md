# PHASE 32 — DEC-01: COMMISSION POLICY STAKEHOLDER APPROVAL PACKAGE

**Project:** AJA Real Estate (`ajarealventures`)  
**Repository:** `AVR/`  
**Document Type:** **PROPOSED APPROVAL DOCUMENT — NOT AN APPROVED POLICY**  
**Current Decision Status:** `PENDING` (`PENDING_CONFIRMATION`)  
**Release Impact:** Blocks **Path B** (Full Financial Platform)

> **Important Notice:** This document is a proposed approval package for review by the authorized business owner. No commission policy is approved until this form is explicitly signed, dated, and verified through the evidence collection protocol. Existing implementation in `src/lib/commissionEngine.ts` and `src/lib/finance/moneyMath.ts` has not been modified.

---

## A. Existing Commission Structure

| Cadre | Commission Entitlement |
|---|---:|
| MM | 50% |
| SMM | 60% |
| DGM | 70% |
| GM | 80% |
| CGM | 85% |
| DED | 90% |
| ED | 95% |
| Sr ED | 100% |
| Chairman Club (CC) | 0% |

---

## B. Commission Rates

| Rate Category | Amount per sq yd |
|---|---:|
| Rate 1 | ₹2,000 |
| Rate 2 | ₹1,800 |
| Rate 3 | ₹1,500 |
| Rate 4 | ₹1,200 |
| Rate 5 | ₹1,000 |

---

## C. Policy Decisions Requiring Explicit Confirmation

| # | Policy Area | Decision Description | Current Implementation Behavior | Proposed Policy Confirmation | Decision (`APPROVE` / `REJECT` / `REQUEST CHANGES`) | Stakeholder Comments |
|---|---|---|---|---|---|---|
| **1** | **Differential Commission Calculation** | Upline commission is calculated as the positive difference between upline cadre percentage and subordinate cadre percentage. | Differential percentage applies up the active hierarchy chain using integer paise math. | Confirm differential calculation across the 9-cadre hierarchy. | `[ ] APPROVE` `[ ] REJECT` `[ ] REQUEST CHANGES` | |
| **2** | **Same-Rank Upline Commission Treatment** | Commission paid to an upline member holding the same cadre rank as the subordinate. | Same-rank upline commission is `0%`. | Confirm same-rank upline commission remains `0%`. | `[ ] APPROVE` `[ ] REJECT` `[ ] REQUEST CHANGES` | |
| **3** | **Chairman Club (`0%`) Treatment** | Commission entitlement for Chairman Club (CC) cadre. | Chairman Club (CC) commission = `0%`. | Confirm CC = `0%` (excluded from differential payout). | `[ ] APPROVE` `[ ] REJECT` `[ ] REQUEST CHANGES` | |
| **4** | **Missing-Cadre Handling** | Handling of intermediate cadres absent from a sales chain. | Missing-cadre gap rolls up to the next higher eligible cadre in the chain. | Confirm missing-cadre gap roll-up behavior. | `[ ] APPROVE` `[ ] REJECT` `[ ] REQUEST CHANGES` | |
| **5** | **Company-Retained Commission Remainder** | Unallocated commission percentage when chain does not reach 100% (e.g., due to CC or cap). | Remainder stays unallocated / retained by the organization. | Confirm company retention of unallocated remainder. | `[ ] APPROVE` `[ ] REJECT` `[ ] REQUEST CHANGES` | |
| **6** | **Partial Collection Commission Reconciliation** | Commission release on installment or partial plot payments. | Proportional commission calculated strictly against verified collected amounts. | Confirm partial-collection proportional commission policy. | `[ ] APPROVE` `[ ] REJECT` `[ ] REQUEST CHANGES` | |
| **7** | **Promotion Eligibility** | Cadre advancement thresholds across the hierarchy. | MM→SMM (3 plots), SMM→DGM (3 MMs), DGM→GM (3 SMMs), GM→CGM (2 GMs), CGM→DED (2 CGMs), DED→ED (2 DEDs), ED→Sr ED (1 ED), Sr ED→CC (1 Sr ED), subject to approval. | Confirm promotion eligibility criteria and approval gate. | `[ ] APPROVE` `[ ] REJECT` `[ ] REQUEST CHANGES` | |
| **8** | **Recruitment-Only Reward Restrictions** | Prohibition of financial payouts solely for recruiting members without verified property sales. | Zero financial rewards generated for recruitment alone. | Confirm strict prohibition of recruitment-only financial rewards. | `[ ] APPROVE` `[ ] REJECT` `[ ] REQUEST CHANGES` | |
| **9** | **Financial Dispute & Correction Procedure** | Handling of booking cancellations, payment reversals, and commission adjustments. | Immutable ledger reversals/adjustments in backend; no silent ledger edits. | Confirm immutable reversal & formal dispute-resolution procedure. | `[ ] APPROVE` `[ ] REJECT` `[ ] REQUEST CHANGES` | |

---

## D. Authorized Decision-Maker Sign-Off

- **Overall Policy Decision:** `[ ] APPROVE` `[ ] REJECT` `[ ] REQUEST CHANGES`
- **Authorized Decision-Maker (Role):** Authorized Business Owner / Promoter
- **Full Name:** `_______________________________`
- **Title / Designation:** `_______________________________`
- **Signature:** `_______________________________`
- **Date:** `_______________________________`
- **Additional Conditions / Comments:**
  `____________________________________________________________________`
