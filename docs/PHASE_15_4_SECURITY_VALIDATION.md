# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.4 Security Validation

- **Authentication & Membership:** All `/api/v1/commissions/*` and `/api/v1/wallets/*` routes enforce `verifyIdToken(token, true)`, `email_verified === true`, and active `/roles/{uid}` + `/workspaces/{wsId}/members/{uid}`.
- **No Client Financial Trust:** Beneficiary hierarchy and monetary amounts are resolved exclusively from Firestore `/members`, `/bookings`, and `/payments` inside `db.runTransaction(...)`.
- **Immutability & Idempotency:** Ledger entries, wallet transactions, and audit logs use `.create()` with deterministic IDs; `Idempotency-Key` is required on `process-verified-payment` and `reverse`.
- **Remaining Blockers:** Live Chairman provisioning, deployed `/roles` and `/members`, and statutory sign-offs `DEC-01`, `DEC-02`, `DEC-03`.
