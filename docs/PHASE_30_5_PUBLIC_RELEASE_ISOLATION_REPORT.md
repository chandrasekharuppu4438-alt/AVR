# AJA Real Estate (`ajarealventures`) — Phase 30, Stage 30.5 Public Release Isolation Report

- **Implemented Isolation (`src/lib/publicReleaseConfig.ts`, `src/App.tsx`, `src/components/public/PublicWebsite.tsx`):**
  - Added `isRestrictedPublicOnlyMode()` reading `VITE_RESTRICTED_PUBLIC_ONLY === 'true'` (default `false`).
  - When enabled, blocks `DashboardPortal` entry, disables `PlotBookingModal`, and replaces `DifferentialSimulator` with a regulatory disclosure notice.
- **Verified in `tests/phase30Integration.test.ts`:** Confirms all 3 restricted flags flip cleanly when `VITE_RESTRICTED_PUBLIC_ONLY='true'`.
