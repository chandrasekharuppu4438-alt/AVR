# AJA Real Estate (`ajarealventures`) — Phase 16, Stage 16.7 Operational Handover

**Stage Status:** `COMPLETE` (Operations, role manuals, and incident/recovery procedures prepared)

---

## 1. Role & Operations Manuals

- **Production Operations & Administrator Manual:** Monitor `GET /health`, Cloud Run/Render logs (`correlationId`, `401`/`403`/`429`/`500` rates), and Firestore quota usage on Spark Free. Never grant admin via client UI; use `CHAIRMAN_PROVISIONING_RUNBOOK.md` and `roles`/`members` `status: "REVOKED"` for immediate offboarding.
- **Chairman (`CC`) Manual:** Enterprise-wide read visibility across `ws_aja_org`, `securityAuditLogs`, and `financialAuditLogs`; approves/rejects bookings, payments, settlements, and test payout requests (never self-approvals; `CC = 0%` commission).
- **Senior Management Manual:** Scoped strictly to assigned `orgUnitId + seniorManagementUid`; reviews/approves downline operations within org unit.
- **Manager Manual:** Scoped strictly to assigned `teamId + managerUid`; oversees team leads, customers, bookings, and team wallet summaries (no final financial approvals).
- **Agent Manual:** Manages assigned leads/customers, submits `PENDING_APPROVAL` booking drafts and `PENDING` payment claims, views own derived wallet summary.
- **Customer Manual:** Views own profile, bookings, and payment status only (`customerUid == uid`).

## 2. Incident, Backup & Rollback Procedures
- **Security Incident Escalation:** Revoke compromised user tokens (`auth.revokeRefreshTokens(uid)`), set `/roles/{uid}.status = "REVOKED"` and `/members/{uid}.status = "REVOKED"`, inspect `securityAuditLogs` by `correlationId`.
- **Backup & Recovery:** All financial ledgers (`commissionLedger`, `walletTransactions`, `financialAuditLogs`) are append-only; wallet balances are deterministically rebuildable (`reconciledWithLedger`).
- **Release & Rollback:** Hosting rollback via `firebase hosting:rollback`; backend rollback via previous Cloud Run revision; rules rollback via Firebase Console Rules history.
