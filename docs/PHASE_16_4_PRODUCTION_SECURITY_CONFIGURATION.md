# AJA Real Estate (`ajarealventures`) — Phase 16, Stage 16.4 Production Security Configuration

**Stage Status:** `COMPLETE` (Checklist verified against source; zero secrets printed or committed)

---

## 1. Production Security Checklist

| Item | Configuration / Control | Verified Source | Status |
|---|---|---|---|
| **`ALLOWED_CORS_ORIGINS`** | Explicit origin list only (`https://ajarealventures.web.app`); wildcard `*` rejected | `backend/src/config/env.ts`, `securityMiddleware.ts` | Verified |
| **Firebase Project ID** | `FIREBASE_PROJECT_ID=ajarealventures`, `FIRESTORE_DATABASE_ID=(default)`, `ORG_WORKSPACE_ID=ws_aja_org` | `backend/src/config/env.ts` | Verified |
| **Admin SDK Credentials** | `applicationDefault()` via Workload Identity / IAM; zero JSON keys in Git | `backend/src/config/firebaseAdmin.ts`, `.gitignore` | Verified |
| **Auth Verification** | `verifyIdToken(token, true)` + `email_verified === true` + `/roles/{uid}` + `/members/{uid}` | `authMiddleware.ts`, `orgRoleMiddleware.ts` | Verified |
| **Rate Limiting & Body Cap** | `createRateLimitMiddleware` (`429`) with bounded bucket sweep + `64kb` JSON limit | `rateLimitMiddleware.ts`, `app.ts` | Verified |
| **Security Headers** | `nosniff`, `DENY`, `strict-origin-when-cross-origin`, `no-store` | `securityMiddleware.ts`, `firebase.json` | Verified |
| **Webhook Secrets** | Server-side only; fail-closed `501 NOT_CONFIGURED` when absent; raw-body HMAC-SHA256 | `webhookVerification.ts`, `app.ts` | Verified |
| **Frontend `VITE_` Audit** | Zero privileged backend secrets, service-account keys, or webhook secrets in `VITE_*` | `AVR/.gitignore`, `src/` | Verified |
| **Structured Logging** | `requestLogger.ts` logs `correlationId`, `method`, `path`, `statusCode`, `durationMs` only (no tokens/cookies) | `requestLogger.ts`, `errorHandler.ts` | Verified |
