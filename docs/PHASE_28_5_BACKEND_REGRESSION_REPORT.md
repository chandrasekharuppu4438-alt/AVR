# AJA Real Estate (`ajarealventures`) — Phase 28, Stage 28.5 Backend Regression Report

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **Backend TypeScript Lint** | `.\node_modules\.bin\tsc.cmd -p tsconfig.json --noEmit` *(in `AVR/backend`)* | `0` | **PASS** (`0` errors) |
| **Backend Unit & Mock Integration** | `npm test` *(in `AVR/backend`)* | `0` | **PASS** (`24 / 24` passed, `0` failed, `0` skipped, `3,160.58 ms`) |
| **Backend Build** | `.\node_modules\.bin\tsc.cmd -p tsconfig.json` *(in `AVR/backend`)* | `0` | **PASS** (`dist/` compiled cleanly) |
| **Backend Real Firestore Emulator** | `firebase emulators:exec --only firestore --project demo-aja-phase28 ... stage15_3 + 15_4 + 15_5` | `0` | **PASS** (`6 / 6` suites passed, `0` failed, `0` skipped) |
