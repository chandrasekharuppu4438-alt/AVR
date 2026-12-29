# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.6 Regression Test Report

## 1. Complete Executed Regression Suite

| Suite | Command | Passed | Failed | Skipped |
|---|---|---:|---:|---:|
| **Frontend Chapters 1–12 & Phase 14 Org Migration** | `tsx --test tests/chapter*.test.ts tests/firebaseMigration.test.ts tests/*OrgMigration.test.ts` | **141** | **0** | **0** |
| **Phase 14 Sync & Integration Audit** | `tsx --test tests/orgFirestoreSync.test.ts tests/phase14IntegrationAudit.test.ts` | **10** | **0** | **0** |
| **Firestore Rules Emulator** | `firebase emulators:exec ... tests/firestoreRules.emulator.test.ts` | **16** | **0** | **0** |
| **Backend Unit & Mock Integration (Stages 15.1–15.5)** | `npm test` *(in `AVR/backend`, post-15.6 fixes)* | **24** | **0** | **0** |
| **Backend Real Firestore Emulator (Stages 15.3–15.5)** | `firebase emulators:exec ... stage15_3 + stage15_4 + stage15_5` | **6 suites** | **0** | **0** |
| **Backend TypeScript Lint & Build** | `tsc -p tsconfig.json --noEmit` & `tsc -p tsconfig.json` | **PASS** | **0** | — |
| **Frontend TypeScript, Rules ESLint & Vite Build** | `tsc --noEmit`, `eslint firestore.rules`, `vite build` | **PASS** | **0** | — |

All executed suites passed with **0 failures and 0 skipped tests**.
