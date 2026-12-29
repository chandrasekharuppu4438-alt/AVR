# AJA Real Estate (`ajarealventures`) — Phase 30, Stage 30.3 Public Data & Privacy Audit

- **Sanitization Verified (`publicProjection.ts`):** Explicitly allowlists public fields and excludes `commissionRateColumn`, `defaultRateColumn`, `reservedByMemberId`, `customerName`, `bookingId`, and internal commission/payout keywords.
- **Anonymous Firestore Access (`firestoreRules.emulator.test.ts`):** `16/16` passed — anonymous and unverified users receive `PERMISSION_DENIED` across all workspace collections.
