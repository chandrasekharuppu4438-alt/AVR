# PHASE 32 — PATH A: RESTRICTED PUBLIC WEBSITE RELEASE CHECKLIST

**Project:** AJA Real Estate (`ajarealventures`)  
**Repository:** `AVR/`  
**Path A Overall Status:** **BLOCKED — NOT AUTHORIZED FOR DEPLOYMENT**

> **Rule:** Do not mark any governance condition complete without verified supporting evidence.

---

## Mandatory Release Conditions (Path A)

| # | Mandatory Condition | Status | Evidence / Verification Basis | Blocking? |
|---|---|---|---|---|
| **1** | **DEC-02 Accepted** (Written legal opinion on AP RERA, Direct Selling, DPDP, Terms, Privacy, Disclaimers) | `[ ] COMPLETE` (**BLOCKED**) | 0 external legal opinions received | **YES** |
| **2** | **Public Content & Placeholder Verification Completed** (`COMPANY_PUBLIC_PROFILE`, `LEADERSHIP_SLOTS`, CIN/GSTIN/RERA/contact placeholders) | `[ ] COMPLETE` (**BLOCKED**) | `PENDING_VERIFICATION` placeholders remain | **YES** |
| **3** | **GOV-05 Explicitly Authorizes Path A** (Signed management deployment authorization for Path A only) | `[ ] COMPLETE` (**BLOCKED**) | 0 signed authorizations received | **YES** |
| **4** | **Public Data Isolation Verified** (Anonymous Firestore access isolation, no internal CRM/financial exposure) | `[x] LOCAL VERIFIED` | Phase 30 Firestore Rules Emulator `16/16` & public discovery checks passed *(re-verify before deploy)* | No (local baseline) |
| **5** | **Hosting & Security Plan Approved** (Domain, Firebase Hosting Spark Free config, `0` source maps, `0` secrets) | `[ ] COMPLETE` (**PENDING GOV-05**) | Technical build verified (`0` source maps); management sign-off pending | **YES** |
| **6** | **Backup & Operational Responsibilities Documented** (Monitoring owner, rollback owner, hosting config backup) | `[ ] COMPLETE` (**PENDING GOV-05**) | Owners must be named and signed in `GOV-05` Section 1 | **YES** |

**Path A Release Gate:** **CLOSED (`BLOCKED`)**
