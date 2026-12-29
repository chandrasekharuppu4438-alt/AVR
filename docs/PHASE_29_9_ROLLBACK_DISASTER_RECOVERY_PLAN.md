# AJA Real Estate (`ajarealventures`) — Phase 29, Stage 29.9 Rollback & Disaster Recovery Plan

- **Frontend Rollback:** `firebase hosting:rollback --project ajarealventures`.
- **Backend Rollback:** Route 100% traffic back to previous healthy Cloud Run revision (`gcloud run services update-traffic`).
- **Configuration & Rules Recovery:** Re-release prior `firestore.rules` / `database.rules.json` via Firebase Console Rules history or Git checkpoint `2d05518`.
- **Firestore Backup Strategy:** Append-only `commissionLedger` / `walletTransactions` / `financialAuditLogs` implemented; automated scheduled `gcloud firestore export` to GCS is **NOT YET TESTED** (requires post-Spark GCS setup).
- **Incident Escalation:** Revoke compromised tokens (`auth.revokeRefreshTokens(uid)`), set `/roles/{uid}.status = "REVOKED"` & `/members/{uid}.status = "REVOKED"`, trace `correlationId` in `securityAuditLogs`.
