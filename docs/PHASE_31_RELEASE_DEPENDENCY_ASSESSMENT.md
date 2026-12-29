# PHASE 31 — RELEASE DEPENDENCY ASSESSMENT

**Project:** AJA Real Estate (`ajarealventures`)  
**Repository:** `AVR/`  
**Phase:** Phase 31 — Stakeholder Approval & Production Release Authorization Readiness

---

## 1. Release Path Status Summary

- **PATH A STATUS: BLOCKED** *(Restricted Informational Public Website)*
- **PATH B STATUS: BLOCKED** *(Full Financial Platform)*

---

## 2. Path A — Restricted Informational Public Website

**Scope:** Public informational pages, sanitized property/venture discovery, and non-financial enquiry intake only (no live bookings, payments, commissions, wallets, settlements, payouts, or privileged accounts).

| Dependency | Category | Current State | Blocking? | Notes |
|---|---|---|---|---|
| Frontend, Vite build, public website & anonymous-access Firestore rules checks | Technical Readiness | Verified in Phase 30 (`153/153` frontend, `16/16` Firestore rules, `0` source maps) | No | Technical baseline complete |
| **DEC-02** — Legal opinion (AP RERA, Direct-Selling, DPDP, disclaimers) & verified company/leadership content | Legal & Content Governance | `BLOCKED` (0 external opinions/verifications received) | **YES** | Mandatory before public release |
| **GOV-05** — Explicit written production deployment authorization for Path A | Release Authorization | `BLOCKED` | **YES** | Cannot deploy Firebase Hosting without written sign-off |

**Path A Determination:** `PATH A STATUS: BLOCKED`

---

## 3. Path B — Full Financial Platform

**Scope:** Trusted backend (`/api/v1/*`), booking approvals, payment verification, commission ledger, wallets, settlements, payouts, and Chairman administration.

| Dependency | Category | Current State | Blocking? | Notes |
|---|---|---|---|---|
| Backend, idempotency, audit, booking/payment/commission/settlement/payout services & emulator tests | Technical Readiness | Verified in Phase 30 (`24/24` backend, `7/7` emulator suites) | No (local/emulator) | Production infra not yet deployed |
| **DEC-01** — Signed same-rank upline commission (`0%`) policy confirmation | Business Governance | `PENDING` | **YES** | Required before activating commission calculations in production |
| **DEC-02** — Full legal, AP RERA, Direct-Selling, DPDP & agreement compliance | Legal & Regulatory | `BLOCKED` | **YES** | Required before commercial operations |
| **DEC-03** — Signed CA TDS/GST memo & independent bank verification SOP | Tax & Financial Controls | `BLOCKED` | **YES** | Required before payments, settlements, or payouts |
| **GOV-04** — Offline Chairman identity verification & secure bootstrap | Identity & Access | `PENDING` | **YES** | Required before privileged production administration |
| **GOV-05** — Explicit written production deployment authorization for Path B | Release Authorization | `BLOCKED` | **YES** | Required before backend/rules/hosting deployment |
| External operational infra (production backend hosting, multi-instance Redis/WAF, backup/restore drill, live monitoring) | Operational Readiness | Deferred / Unverified in production | **YES** | Cannot run unverified in production |

**Path B Determination:** `PATH B STATUS: BLOCKED`
