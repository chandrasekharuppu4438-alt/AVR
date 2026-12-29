# Public Website Performance & Testing (Chapter 4.9)

## Performance Optimizations Applied
- **Route-level Code Splitting (`src/App.tsx`)**: `DashboardPortal` is lazy-loaded via `React.lazy()` + `<Suspense fallback={<PortalLoadingFallback />}>` so public website visitors do not download executive dashboard, reporting, reconciliation, or admin tab bundles on initial load.
- **Zero Heavy Hero Raster Images**: The Hero uses a lightweight inline geometric SVG (`HeroArchitecturalConcept`) instead of large unoptimized photographic assets, eliminating LCP image stalls and avoiding fabricated site photos.
- **Strict Projection Overhead**: Public pages project minimal object slices (`projectVentureForPublic`, `projectPlotForPublic`) and render up to 24 property cards per view (`filteredPlots.slice(0, 24)`) to keep DOM nodes bounded.
- **Accessible Loading States**: `PortalLoadingFallback` uses semantic `Skeleton` components with `role="status"` and `aria-live="polite"`.

## Verification Coverage
- **Automated Unit Tests**: `tests/chapter4.test.ts` (run alongside `tests/chapter1.test.ts`, `tests/chapter2.test.ts`, and `tests/chapter3.test.ts` via `npx tsx --test`).
- **Firestore Rules Lint**: `npx eslint firestore.rules` verifies zero rules regressions.
- **Type Check & Production Build**: `lint_applet` (`tsc --noEmit`) and `compile_applet` (`vite build`).
- **Honest Scope Disclosure**: Headless browser screenshot testing, Lighthouse lab audits, and automated axe-core DOM scans were not executed in this container environment (no headless browser runner installed). Visual layout, keyboard tab order, and screen-reader behavior should be spot-checked in a real browser prior to public release.
