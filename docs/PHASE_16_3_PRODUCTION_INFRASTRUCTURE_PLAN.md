# AJA Real Estate (`ajarealventures`) — Phase 16, Stage 16.3 Production Infrastructure Plan

**Stage Status:** `COMPLETE` (Architecture, runtime, build, and hosting comparison verified; zero paid resources provisioned)

---

## 1. Verified Backend Runtime & Build Configuration
- **Runtime:** Node.js `>=22.0.0`, TypeScript `5.8.2`, Express `^4.21.2`, `firebase-admin` `^13.2.0` (`AVR/backend/package.json`).
- **Build & Start:** `npm run build` (`tsc -p tsconfig.json` → `dist/`) and `npm start` (`node dist/server.js`).
- **Health Check:** `GET /health` and `GET /api/v1/health` return `200 OK` with `storageEnabled: false`, `realtimeDatabaseEnabled: false`, `financialMutationsEnabled: false`.
- **Environment & Admin SDK:** `parseBackendEnv` validates `FIREBASE_PROJECT_ID`, `FIRESTORE_DATABASE_ID`, `ORG_WORKSPACE_ID`, `ALLOWED_CORS_ORIGINS`, `RATE_LIMIT_*`; `initFirebaseAdmin` uses `applicationDefault()` (ADC / Workload Identity).

## 2. Backend Hosting Comparison (Spark-Compatible)

| Option | Spark Compatibility | Cost | Cold Start & Latency | Security & Ops Fit |
|---|---|---|---|---|
| **Google Cloud Run (`asia-south1`)** *(Recommended for Production)* | Keeps `ajarealventures` Hosting/Auth/Firestore on Spark | Free tier (2M req/mo); ~₹400–₹1,500/mo on growth | ~0.5–1.5s (`min=0`) or 0ms (`min=1`) | Native GCP Workload Identity (zero JSON key files) + Secret Manager |
| **Render Web Service** *(Recommended for Staging)* | 100% independent of Firebase Spark | Free (spins down after 15m) or \$7/mo Starter | 30–50s Free / 0ms Starter | Simplest Git deploy; requires scoped service-account env var |

**Action Status:** No Cloud Run, Render, or Blaze resources have been provisioned or deployed.
