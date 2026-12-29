# AJA Real Estate (`ajarealventures`) — Phase 28, Stage 28.8 Release Reproducibility Report

- **Runtimes:** Node.js `v22.20.0`, npm `10.9.3`, JDK `17.0.11` (required for `firebase emulators:exec`).
- **Frontend Commands (`AVR/`):** `npm run lint`, `npm run lint:rules`, `npm run build` → `AVR/dist/`.
- **Backend Commands (`AVR/backend/`):** `npm run lint`, `npm test`, `npm run build` → `AVR/backend/dist/`.
- **Required Backend Env Var Names:** `NODE_ENV`, `PORT`, `FIREBASE_PROJECT_ID`, `FIRESTORE_DATABASE_ID`, `ORG_WORKSPACE_ID`, `ALLOWED_CORS_ORIGINS`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS`, `GOOGLE_APPLICATION_CREDENTIALS` (or Workload Identity).
- **Known Limitations:** Emulator requires JDK 11+ (`jdk-17.0.11`) and `NO_PROXY=127.0.0.1,localhost` in proxied sandboxes.
