# AJA Real Estate (`ajarealventures`) — Phase 17, Stage 17.1 Governance Closure

**Stage Status:** `OPEN / PENDING AUTHORIZATION` (Zero fabricated approvals)

---

## 1. Governance Decision Closure Register

| Decision ID | Original Description (Preserved) | Authorized Approver | Required Evidence | Actual Status | Outstanding Actions & Dependencies |
|---|---|---|---|---|---|
| **DEC-01** | Same-Rank Upline Commission Policy (`0%` duplicate payout default in `DECISION_REGISTER.md` & `commissionEngine.ts`) | Business Owner / Chairman & Executive Council | Signed written resolution confirming whether same-rank uplines stay excluded (`0%`) or draw from company margin | `PENDING_CONFIRMATION` | Obtain signed owner resolution; no code relaxation permitted |
| **GOV-04** | First Chairman Provisioning Authorization (`PHASE_16_1_PRODUCTION_GOVERNANCE.md`) | Project Owner / GCP IAM Admin | Verified Chairman UID (`email_verified = true`) + Firebase Console bootstrap per `CHAIRMAN_PROVISIONING_RUNBOOK.md` | `PENDING` | Depends on `GOV-05` (rules deployment) & verified Chairman identity (Stage 17.4) |
| **GOV-05** | Production Deployment Authorization (`PHASE_16_1_PRODUCTION_GOVERNANCE.md`) | Project Owner / Release Approver | Explicit authorization to deploy `firestore.rules`, `database.rules.json`, `firestore.indexes.json`, backend, and Hosting | `PENDING` | Depends on Stage 17.7 decision and owner sign-off |
