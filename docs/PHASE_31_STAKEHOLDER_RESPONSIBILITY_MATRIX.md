# PHASE 31 — STAKEHOLDER RESPONSIBILITY MATRIX

**Project:** AJA Real Estate (`ajarealventures`)  
**Repository:** `AVR/`  
**Phase:** Phase 31 — Stakeholder Approval & Production Release Authorization Readiness  
**Document Status:** GOVERNANCE READINESS — NO EXTERNAL SIGN-OFF RECEIVED

> **Rule:** Role titles only. No personal names, email addresses, or contact details are invented or recorded until verified external stakeholder records are supplied.

---

## 1. Stakeholder Responsibility Matrix

| Decision / Gate | Responsible Role Title | Consulted Roles | Approving Authority | Required Evidence Type | Escalation Path | Release Path Impact |
|---|---|---|---|---|---|---|
| **DEC-01** — Same-Rank Upline Commission Policy (`0%`) | Business Operations Lead | Finance / Commission Administration | Authorized Business Owner / Promoter | Signed written commission policy confirmation | Business Owner / Board | Blocks **Path B** (Full Financial Platform) |
| **DEC-02** — Legal, AP RERA, Direct-Selling, DPDP & Public Content | Legal & Compliance Coordinator | Public Website Content Owner, Engineering | Qualified Indian Legal Counsel + Authorized Company Signatory | Written legal opinion (AP RERA, Direct Selling, DPDP) + verified company/leadership/RERA/CIN/GSTIN disclosures | Senior Management / Legal Counsel | Blocks **Path A** & **Path B** |
| **DEC-03** — CA TDS/GST Opinion & Independent Bank Verification SOP | Finance Operations Lead | Backend Engineering, Compliance | Practicing Chartered Accountant + Authorized Finance Signatory | Signed CA TDS/GST tax memo + signed independent bank verification SOP | Business Owner / Audit Committee | Blocks **Path B** |
| **DEC-04** — Firebase-First Firestore Consolidation | Technical Architecture Lead | Engineering | Technical Architecture Authority | Architecture consolidation decision record | N/A (Resolved) | **RESOLVED** |
| **GOV-04** — First Chairman Identity Verification & Bootstrap | Security & Identity Coordinator | Technical Operations | Authorized Chairman Identity Verifier | Offline identity verification attestation + bootstrap readiness confirmation | Business Owner / Board | Blocks **Path B** (and privileged admin operations) |
| **GOV-05** — Explicit Production Deployment Authorization | Release Manager | Security Lead, Legal Coordinator, Finance Lead | Authorized Production Deployment Decision-Maker | Signed written release authorization specifying Path A or Path B scope | Executive Leadership / Business Owner | Blocks **Path A** & **Path B** |

---

## 2. Segregation of Duties Rules

1. Engineering / AI assistants may **prepare** packages and technical validations, but **cannot approve** DEC-01, DEC-02, DEC-03, GOV-04, or GOV-05.
2. Self-approval is prohibited across all governance gates and financial operations.
3. Payment verification, commission posting, settlement approval, and payout confirmation require independent role separation as enforced in backend services.
4. No stakeholder assignment may be backfilled with synthetic names or unverified contact records.
