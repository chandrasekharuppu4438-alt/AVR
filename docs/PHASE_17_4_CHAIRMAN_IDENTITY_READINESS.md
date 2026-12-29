# AJA Real Estate (`ajarealventures`) — Phase 17, Stage 17.4 Chairman Identity Readiness

**Runbook Reference:** `docs/CHAIRMAN_PROVISIONING_RUNBOOK.md`  
**Provisioning Status:** `NOT PROVISIONED` (Awaiting `GOV-04` authorization; zero passwords/OTPs/credentials stored)

---

## 1. Identity Verification & Bootstrap Checklist

| Check | Requirement | Verification Source | Status |
|---|---|---|---|
| **Identity Evidence** | Designated Chairman government/corporate identity verified offline by Project Owner | Owner / Executive sign-off | `PENDING` |
| **Email Verification** | Chairman signs in via Google or Email/Password with `email_verified === true` | Firebase Auth Console | `PENDING` |
| **Role Assignment Authority** | `/admins/{uid}` is locked against browser writes (`allow create, update, delete: if false`); bootstrap only via GCP IAM Firebase Console | `firestore.rules` | `VERIFIED (Technical)` |
| **Workspace Membership** | Dual-layer `/roles/{uid}` (`CHAIRMAN`, `CC`, `ACTIVE`) + `/workspaces/ws_aja_org/members/{uid}` (`ACTIVE`) | `CHAIRMAN_PROVISIONING_RUNBOOK.md` | `PENDING` |
| **Audit & Duplicate Prevention** | Single `ws_aja_org` root (`ccCommissionPercent: 0`), `userId != request.auth.uid` on role/member writes | `firestore.rules` | `VERIFIED (Technical)` |
| **Secure Bootstrap Process** | Follow Steps 1–6 of `CHAIRMAN_PROVISIONING_RUNBOOK.md` only after rules deployment | Runbook | `NOT STARTED` |
