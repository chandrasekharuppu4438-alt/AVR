# PHASE 31 — RISK AND EXCEPTION REGISTER

**Project:** AJA Real Estate (`ajarealventures`)  
**Repository:** `AVR/`  
**Phase:** Phase 31 — Stakeholder Approval & Production Release Authorization Readiness

---

## 1. Governance, Compliance & Release Risks

| Risk ID | Risk Description | Severity | Release Impact | Mitigation / Required Action | Responsible Role | Evidence Required | Status |
|---|---|---|---|---|---|---|---|
| **RSK-01** | Public website deployment without verified company, leadership, CIN, GSTIN, or RERA disclosures (`PENDING_VERIFICATION` placeholders) | **HIGH** | Blocks **Path A** & **Path B** | Complete legal/corporate verification and replace placeholders only with authorized data | Authorized Company Signatory / Legal Counsel | Verified corporate disclosure record (`DEC-02`) | `OPEN` |
| **RSK-02** | AP RERA & Direct-Selling Rules applicability unreviewed by qualified Indian legal counsel | **CRITICAL** | Blocks **Path A** & **Path B** | Obtain written legal opinion covering AP RERA, RERA disclosures, and Direct-Selling Rules | Qualified Indian Legal Counsel | Signed legal opinion (`DEC-02`) | `OPEN` |
| **RSK-03** | DPDP Act privacy notice, consent capture, and data-retention controls unapproved for live public/customer data | **HIGH** | Blocks **Path A** & **Path B** | Obtain legal review of DPDP consent flows and privacy notices | Qualified Indian Legal Counsel | Signed DPDP compliance review (`DEC-02`) | `OPEN` |
| **RSK-04** | Same-rank upline `0%` commission policy lacks signed owner confirmation | **HIGH** | Blocks **Path B** | Obtain signed owner confirmation of `0%` same-rank policy without altering `commissionEngine.ts` | Authorized Business Owner | Signed `DEC-01` confirmation | `OPEN` |
| **RSK-05** | TDS/GST tax withholding, invoicing, and commission accounting unreviewed by a Chartered Accountant | **CRITICAL** | Blocks **Path B** | Obtain signed CA tax & accounting memo prior to enabling financial ledger/payouts | Practicing Chartered Accountant | Signed CA memo (`DEC-03`) | `OPEN` |
| **RSK-06** | Independent bank verification & payout reconciliation SOP not established | **CRITICAL** | Blocks **Path B** | Establish and sign off independent bank verification and UTR reconciliation SOP | Finance Authority / CA | Signed bank verification SOP (`DEC-03`) | `OPEN` |
| **RSK-07** | First Chairman identity not verified offline; production bootstrap not executed | **HIGH** | Blocks **Path B** | Complete offline identity verification per `CHAIRMAN_PROVISIONING_RUNBOOK.md` | Authorized Chairman Identity Verifier | Signed verification attestation (`GOV-04`) | `OPEN` |
| **RSK-08** | Production deployment attempted without explicit written management authorization | **CRITICAL** | Blocks **Path A** & **Path B** | Enforce release gate requiring signed `GOV-05` authorization | Authorized Production Deployment Decision-Maker | Signed `GOV-05` authorization | `OPEN` |
| **RSK-09** | Multi-instance Redis/WAF rate limiting, production backup/restore drills, and live monitoring remain unverified outside local/emulator environments | **HIGH** | Blocks **Path B** | Complete staging/production ops validation after external approvals and prior to Path B go-live | Technical Operations / Release Manager | Verified backup drill & monitoring sign-off | `OPEN` |
| **RSK-10** | Large uncommitted local working tree (`218` paths pre-Phase 31; `229` paths post-Phase 31) across Phases 14–31 without a release tag or checkpoint commit | **MEDIUM** | Operational & auditability risk for both paths | Perform authorized Git review and clean release tagging only when explicitly authorized by user | Release Manager / Engineering | Authorized Git checkpoint record | `OPEN` |

---

## 2. Exceptions Granted

- **None.** Zero governance, legal, tax, identity, or security exceptions have been requested or approved.
