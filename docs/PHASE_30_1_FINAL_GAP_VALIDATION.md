# AJA Real Estate (`ajarealventures`) — Phase 30, Stage 30.1 Final Gap Validation

**Audit Date:** 2026-12-29  
**Pre-Implementation Baseline:** Verified against actual `AVR/src/` and `AVR/backend/src/` source code.

---

## 1. Source-Level Gap Matrix

| Gap ID | Existing Implementation | Missing Functionality | Exact Source Files | Proposed Safe Implementation | Regression Risk |
|---|---|---|---|---|---|
| **GAP-01 (Path A Isolation)** | `App.tsx` switches `PUBLIC`/`PORTAL`; `PublicWebsite.tsx` renders `<DifferentialSimulator />` (line 830) and `<PlotBookingModal />` (line 980) unconditionally | No `VITE_RESTRICTED_PUBLIC_ONLY` isolation flag to disable booking modal, simulator, and internal portal entry in a public-only build | `src/App.tsx`, `src/components/public/PublicWebsite.tsx` | Add `src/lib/publicReleaseConfig.ts` (`isRestrictedPublicOnlyMode()`); gate `PlotBookingModal`, `DifferentialSimulator`, and `PORTAL` transition when enabled (default `false`) | **Low** (default `false` preserves all existing Chapters 1–13 & Phase 14 behavior) |
| **GAP-02 (Path B API Client)** | `src/lib/apiContract.ts` defines `/api/v1/*`; `AVR/backend/src/` implements all booking, payment, commission, wallet, settlement, and payout endpoints | No frontend HTTP client exists to call `/api/v1/*` with Firebase ID tokens, `Idempotency-Key`, duplicate-submit guards, and `401`/`403`/`409`/`422`/`500` envelope handling | `src/lib/apiContract.ts`, `src/context/*` | Create `src/lib/financialBackendClient.ts` with typed endpoints, `Bearer` token injection, `Idempotency-Key` generation, in-flight deduplication, and envelope validation | **Low** (additive module; does not modify `commissionEngine.ts` or `moneyMath.ts`) |
| **GAP-03 (Multi-Instance Rate Limiting)** | `backend/src/middleware/rateLimitMiddleware.ts` uses a process-local `Map` | No pluggable `RateLimitStore` interface for Redis/shared multi-instance deployments | `backend/src/middleware/rateLimitMiddleware.ts` | Add `RateLimitStore` interface + `InMemoryRateLimitStore` default while keeping `createRateLimitMiddleware` signature backward-compatible | **Low** (backward-compatible default) |
| **GAP-04 (Backup & Monitoring Specs)** | `PHASE_15_6_BACKUP_RECOVERY_READINESS.md` & `requestLogger.ts` exist | Formal RPO/RTO, Spark-vs-Blaze export distinction, and monitoring dashboard spec needed | `docs/` | Document verifiable procedures & dashboard spec in `PHASE_30_9` & `PHASE_30_10` | **None** |
| **GAP-05 (External Approvals)** | `DEC-01`, `DEC-02`, `DEC-03`, `GOV-04`, `GOV-05` pending | External signed approvals | `docs/DECISION_REGISTER.md` | Keep blocked/fail-closed (`422` payout confirm lock); document only | **None** |
