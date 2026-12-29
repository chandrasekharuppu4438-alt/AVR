# AJA Real Estate (`ajarealventures`) — Final Project Architecture Handover

## 1. Frontend Architecture (`AVR/src/`)
- **Stack:** React `19.0.1`, TypeScript `7.0.2`, Vite `8.3.0` (`vite build`), Tailwind CSS `4.3.3`.
- **Public Website (`PublicWebsite.tsx`, `DiscoveryPages.tsx`, `publicProjection.ts`):** 13 public hash routes, sanitized property/venture projections (stripping internal rate columns & PII), `ErrorBoundary`, SEO metadata, and `public/robots.txt` / `sitemap.xml`.
- **Public Release Isolation (`publicReleaseConfig.ts`):** `VITE_RESTRICTED_PUBLIC_ONLY=true` disables `DashboardPortal`, `PlotBookingModal`, and `DifferentialSimulator`.
- **Domain Contexts & Auth (`FirebaseAuthContext`, `AjaStoreContext`, `CrmContext`, `BookingContext`, `HierarchyContext`, `OperationsContext`, `GovernanceContext`, `ReadinessContext`, `DevOpsContext`, `FinancialContext`):** Connected to `ws_aja_org` via `orgFirestoreSync.ts` with localStorage offline/demo fallback.
- **Financial Backend Client (`financialBackendClient.ts`):** Typed `/api/v1/*` HTTP client attaching `Authorization: Bearer <token>` and `Idempotency-Key`, with in-flight duplicate-submit guards and `401`/`403`/`409`/`422`/`500`/`501` handling.

## 2. Backend Architecture (`AVR/backend/src/`)
- **Stack:** Node.js `v22.20.0`, TypeScript `5.8.2`, Express `4.21.2`, `firebase-admin` `13.2.0`.
- **Middleware:** `correlationIdMiddleware` (`X-Correlation-Id`), `requestLogger` (no tokens/secrets), `securityHeadersMiddleware`, `createCorsMiddleware` (explicit allowlist), `createRateLimitMiddleware` (pluggable `RateLimitStore` + `InMemoryRateLimitStore` default), `createAuthMiddleware` (`verifyIdToken(token, true)` + `email_verified === true`), `createOrgMembershipMiddleware` (`/admins`, `/roles`, `/workspaces/{wsId}/members`), `createIdempotencyMiddleware`, and `errorHandler`.
- **Financial API Modules (`/api/v1/*`):** `booking/`, `payment/` (including HMAC-SHA256 `webhookVerification.ts` + `webhookReplayProtection.ts`), `commission/`, `wallet/`, `settlement/`, `payout/`, `audit/` (append-only `financialAuditLogs` & `securityAuditLogs`), and `health` (`/health`, `/api/v1/health`).

## 3. Firebase Architecture (`ajarealventures`)
- **Plan & Services:** Firebase **Spark Free**; Cloud Firestore `(default)`; Firebase Auth; Firebase Hosting (`dist/`).
- **Locked / Disabled:** Firebase Storage disabled; Realtime Database deny-all (`database.rules.json`).
- **Rules & Indexes:** `firestore.rules` (not deployed) and `firestore.indexes.json` (not deployed).
