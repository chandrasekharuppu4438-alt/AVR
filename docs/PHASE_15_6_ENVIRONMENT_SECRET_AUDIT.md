# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.6 Environment & Secret Audit

## 1. Environment File & Gitignore Verification
- `.gitignore` excludes `.env*` while preserving `!.env.example`.
- `.env` (`False`), `.env.local` (`False`), and `backend/.env` (`False`) are absent from the working tree; no credentials or secrets are committed or exposed.
- `backend/.env.example` contains placeholders only (`NODE_ENV`, `PORT`, `FIREBASE_PROJECT_ID`, `FIRESTORE_DATABASE_ID`, `ORG_WORKSPACE_ID`, `GOOGLE_APPLICATION_CREDENTIALS`, `ALLOWED_CORS_ORIGINS`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS`).

## 2. Fail-Closed Validation
- `parseBackendEnv` (`backend/src/config/env.ts`) rejects missing `FIREBASE_PROJECT_ID`, wildcard `*` in `ALLOWED_CORS_ORIGINS`, invalid `NODE_ENV`, invalid `PORT`, and invalid rate-limit values.
- `firebaseAdmin.ts` uses Application Default Credentials (`applicationDefault()`) without embedding service-account JSON keys.
- `webhookVerification.ts` fails closed with `501 NOT_CONFIGURED` when provider secrets are absent.
