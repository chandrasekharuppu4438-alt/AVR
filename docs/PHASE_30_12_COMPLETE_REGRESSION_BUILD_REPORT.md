# AJA Real Estate (`ajarealventures`) — Phase 30, Stage 30.12 Complete Regression & Build Report

| Suite | Command | Passed | Failed | Skipped |
|---|---|---:|---:|---:|
| **Frontend TypeScript & Rules ESLint** | `tsc --noEmit`, `eslint firestore.rules` | **PASS** (`0`) | **0** | — |
| **Frontend Tests (Ch. 1–12, Ph. 14, Ph. 30)** | `tsx --test tests/chapter*.test.ts ... tests/phase30Integration.test.ts` | **153** | **0** | **0** |
| **Frontend Vite Build** | `vite build` | **PASS** (`0`) | **0** | — |
| **Backend TypeScript Lint & Build** | `tsc -p tsconfig.json --noEmit` & `tsc -p tsconfig.json` | **PASS** (`0`) | **0** | — |
| **Backend Unit & Mock Integration** | `npm test` *(in `AVR/backend`)* | **24** | **0** | **0** |
| **Firestore Rules Emulator** | `tests/firestoreRules.emulator.test.ts` (`demo-aja-phase30`) | **16** | **0** | **0** |
| **Backend Real Firestore Emulator** | `stage15_3`, `stage15_4`, `stage15_5`, `phase30E2E` (`demo-aja-phase30`) | **7 suites** | **0** | **0** |
