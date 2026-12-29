# AJA Real Estate (`ajarealventures`) — Phase 30, Stage 30.6 Frontend-to-Backend Financial Integration

- **Implemented Client (`AVR/src/lib/financialBackendClient.ts`):**
  - Typed `/api/v1/*` client for Booking (`submit-approval`, `approve`, `reject`, `confirm`, `status`), Payment (`claims`, `verify`, `reject`, `status`), Commission (`process-verified-payment`, `reverse`), Wallet (`me/summary`, `:uid/summary`), Settlement (`batches`, `reconcile`, `submit`, `approve`), and Payout (`requests`, `approve`, `reference`, `confirm`).
  - Attaches `Authorization: Bearer <Firebase_ID_Token>` and `Idempotency-Key`, deduplicates concurrent in-flight mutations (`409 DUPLICATE_IN_FLIGHT`), validates response envelopes, and maps `401`/`403`/`409`/`422`/`500`/`501`.
  - Preserves `commissionEngine.ts` and `moneyMath.ts` completely untouched.
