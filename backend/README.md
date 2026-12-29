# AJA Real Estate — Trusted Financial Backend (`ajarealventures`)

Standalone **Node.js 22 + TypeScript + Express** service using the **Firebase Admin SDK** (`firebase-admin`).

## Local Setup

1. **Install dependencies:**
   ```bash
   cd backend
   npm install
   ```
2. **Configure environment:**
   Copy `.env.example` to `.env` (git-ignored) and set `ALLOWED_CORS_ORIGINS` and `FIREBASE_PROJECT_ID=ajarealventures`.
   - For local Firestore Emulator testing, set `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080` and `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`.
   - For live Admin SDK operations, use Application Default Credentials (`gcloud auth application-default login`) or `GOOGLE_APPLICATION_CREDENTIALS` pointing to an out-of-repo file. **Never commit service account JSON files.**
3. **Verify TypeScript, Tests, and Build:**
   ```bash
   npm run lint
   npm test
   npm run build
   ```
4. **Run locally:**
   ```bash
   npm run dev
   ```

## Stage 15.1 Endpoints
- `GET /health` — Service liveness & environment status (zero secrets exposed).
- `GET /api/v1/health` — Versioned API health check.
- `GET /api/v1/auth/session` — Verifies Firebase ID token (with revocation check) and resolves server-side `/roles/{uid}` + `/workspaces/ws_aja_org/members/{uid}`.
- Financial mutation routes remain **disabled (`501 POLICY_LOCKED`)** in Stage 15.1.
