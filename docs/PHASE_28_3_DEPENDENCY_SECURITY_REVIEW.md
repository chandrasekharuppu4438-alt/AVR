# AJA Real Estate (`ajarealventures`) — Phase 28, Stage 28.3 Dependency & Security Review

- **Runtimes Verified:** Node.js `v22.20.0`, npm `10.9.3`, JDK `17.0.11` (for Firestore Emulator).
- **Manifests & Lockfiles:** `AVR/package.json`, `AVR/backend/package.json`, `AVR/bun.lock` (unmodified per restriction).
- **Key Dependencies:** React `19.0.1`, Vite `8.3.0` (`vite` 8.4.6 build), Firebase JS SDK `13.5.1`, `firebase-admin` `13.2.0`, Express `4.21.2`, TypeScript `7.0.2` (FE) / `5.8.2` (BE).
- **Security Findings:** Zero secret patterns in `dist/assets/*.js`, `.env*` gitignored, `webhookVerification.ts` fails closed (`501`), `npm audit` network check not executed offline.
