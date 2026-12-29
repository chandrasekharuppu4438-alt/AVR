# AJA Real Estate (`ajarealventures`) — Phase 16, Stage 16.6 Production Validation Plan

**Stage Status:** `COMPLETE` (Smoke test plan prepared; actual production financial transactions remain disabled until DEC-01/02/03)

---

## 1. Post-Deployment Smoke Test Matrix

| Area | Verification Check | Expected Outcome | Live Money Allowed? |
|---|---|---|---|
| **Auth (Login/Logout)** | Sign in with unprovisioned test account & Chairman account; sign out | Unprovisioned defaults to `CUSTOMER`; Chairman resolves `CHAIRMAN`; sign-out clears state | N/A |
| **Role & Workspace Isolation** | Attempt cross-team/cross-org reads & browser writes to `/roles`, `/admins`, `/commissions` | All unauthorized reads/writes return `PERMISSION_DENIED` / `403 FORBIDDEN` | N/A |
| **Property Discovery & CRM** | Load active ventures, capture a test lead, schedule follow-up | Scoped reads succeed; no cross-agent leakage | N/A |
| **Booking & Payment Claim** | Submit `PENDING_APPROVAL` booking (`collectedAmount == 0`) and `PENDING` payment claim | Created in Firestore; browser cannot verify payment or approve booking | **No** |
| **Commission, Wallet, Settlement & Payout** | Call `/health`, verify `/api/v1/payouts/:id/confirm` returns `422` block | Policy gates `DEC-02`/`DEC-03` enforce fail-closed behavior; zero bank transfers | **No** |
| **Audit Logging** | Verify `financialAuditLogs` & `securityAuditLogs` are readable only per role matrix | Browser writes return `PERMISSION_DENIED` | N/A |
