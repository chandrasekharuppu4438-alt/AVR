# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.5 Security Validation

- **Authentication & Membership:** All `/api/v1/settlements/*` and `/api/v1/payouts/*` routes enforce `verifyIdToken(token, true)`, `email_verified === true`, and active `/roles/{uid}` + `/workspaces/{wsId}/members/{uid}`.
- **Anti-Self-Approval & Scope:** Enforced on both settlement batch approval and payout approval; `CUSTOMER` is denied `403`; `CC` is blocked `422`.
- **No Fabricated Payouts:** Manual UTR recording transitions only to `CONFIRMATION_PENDING` (`utrVerified: false`), and `/confirm` remains blocked (`422`) pending independent bank verification + `DEC-02`/`DEC-03`.
- **Idempotency & Audit:** All mutating endpoints require `Idempotency-Key` and write append-only `financialAuditLogs` atomically inside `db.runTransaction(...)`.
