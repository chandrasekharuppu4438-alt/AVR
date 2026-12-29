# AJA Real Estate (`ajarealventures`) — Phase 29, Stage 29.7 Financial Production Blueprint

> **DO NOT EXECUTE — Requires `DEC-01`, `DEC-02`, `DEC-03`, `GOV-04`, and `GOV-05`**

1. **Firestore Rules & Indexes:** Deploy `firestore.rules`, `database.rules.json`, and `firestore.indexes.json` to `ajarealventures`.
2. **Chairman Bootstrap (`GOV-04`):** Execute `CHAIRMAN_PROVISIONING_RUNBOOK.md` after offline ID verification.
3. **Backend Deployment:** Deploy `AVR/backend/` (Node 22) to Cloud Run (`asia-south1`) with Workload Identity / ADC (`roles/datastore.user`, `roles/firebaseauth.viewer`), explicit `ALLOWED_CORS_ORIGINS`, and Secret Manager.
4. **Frontend API Wiring:** Wire `BookingContext` / `FinancialContext` action buttons to `/api/v1/*` with `Bearer` token + `Idempotency-Key`.
5. **Independent Bank Verification (`DEC-03`):** Implement & authorize bank disbursement verification before enabling `/api/v1/payouts/:id/confirm`.
