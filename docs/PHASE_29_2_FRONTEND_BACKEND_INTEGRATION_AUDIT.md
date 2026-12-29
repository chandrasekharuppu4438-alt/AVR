# AJA Real Estate (`ajarealventures`) — Phase 29, Stage 29.2 Frontend/Backend Integration Audit

- **Frontend (`AVR/src/`):** Uses `orgFirestoreSync.ts` (Firebase Client SDK) for role-scoped reads and `PENDING_APPROVAL` booking drafts / `PENDING` payment claims. `apiContract.ts` defines `/api/v1/*`, but **no frontend HTTP client currently calls the deployed backend** (Stage 15.5 UI wiring is **deferred** pending backend hosting & statutory gates).
- **Backend (`AVR/backend/src/app.ts`):** Implements `/health`, `/api/v1/auth/session`, `/api/v1/admin/status`, `/api/v1/bookings/*`, `/api/v1/payments/*`, `/api/v1/webhooks/payments/:provider`, `/api/v1/commissions/*`, `/api/v1/wallets/*`, `/api/v1/settlements/*`, `/api/v1/payouts/*` (with `/confirm` blocked `422`), `Idempotency-Key`, and append-only `financialAuditLogs`.
- **Fallback Demo Mode:** Unauthenticated / offline React sessions fall back to local demo state (`localStorage`) without writing to `ws_aja_org`.
