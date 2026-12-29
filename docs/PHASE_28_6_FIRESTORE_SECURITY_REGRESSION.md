# AJA Real Estate (`ajarealventures`) — Phase 28, Stage 28.6 Firestore Security Regression

- **Firestore Rules ESLint (`eslint.cmd firestore.rules`):** Exit code `0` (`0` errors, `0` warnings).
- **Firestore Rules Emulator (`tests/firestoreRules.emulator.test.ts` on `demo-aja-phase28`):** **16 / 16 passed** (`0` failed, `0` skipped).
- **Preserved Protections:** Anonymous access denied, `/admins` write-locked, self-promotion denied, client financial writes denied, RTDB deny-all (`database.rules.json`), Storage disabled, Spark Free preserved.
