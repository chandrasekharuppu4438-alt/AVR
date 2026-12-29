# Submodule 12.5 — Environment Configuration, Secrets & Domain Readiness

## Safe Client Config Inspection
Chapter 12 integrates `getSafeClientConfigReport(firebaseConfig)` from `src/lib/configValidation.ts` to inspect public `VITE_*` configuration and `.env.local / src/lib/firebaseConfig.ts` completeness without ever reading or serializing server-side secrets.

## Production Cutover Requirements
- Enforce HTTPS/SSL on custom domain (`APP_URL`).
- Enable Firebase App Check (`VITE_FIREBASE_APP_CHECK_SITE_KEY`) with reCAPTCHA Enterprise.
- Store all private credentials (`GEMINI_API_KEY`, payment/email/SMS keys) strictly in GCP Secret Manager behind a trusted backend (`API_BASE_URL`, `ALLOWED_CORS_ORIGINS`).
