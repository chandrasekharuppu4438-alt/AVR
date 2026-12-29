# AJA Real Estate (`ajarealventures`) — Phase 15 Implementation Roadmap

**Status:** Planning Complete — Awaiting User Approval (Zero Code / Zero Deployment)

---

## 1. Prerequisites & Hard Gates Before Implementation

1. **User Approval:** Explicit authorization to scaffold the `backend/` Node.js + TypeScript service and choose the target host (Cloud Run vs. Render).
2. **Controlled Phase 14 Cutover (Separate Approval):** Deploy `firestore.rules`, `database.rules.json`, and `firestore.indexes.json` to `ajarealventures` and provision the First Chairman via `docs/CHAIRMAN_PROVISIONING_RUNBOOK.md`.
3. **Statutory Gates (Required Before Live Money / Production Go-Live):**
   - `DEC-01`: Confirm same-rank upline commission policy (currently `0%`).
   - `DEC-02`: Written Indian legal, AP RERA, and direct-selling compliance sign-off.
   - `DEC-03`: Chartered Accountant sign-off on TDS section, GST invoicing, and settlement cycle.

---

## 2. Staged Implementation Plan

| Stage | Scope | Key Deliverables | Verification Gate |
|---|---|---|---|
| **15.1 — Backend Scaffold & Auth Middleware** | Node.js 22 + TypeScript + Express, `firebase-admin` singleton, `verifyIdToken(token, true)`, `/roles/{uid}` + `/members/{uid}` guard, rate limiter, Helmet/CORS. | `backend/src/server.ts`, `authMiddleware.ts`, `orgRoleMiddleware.ts` | Unit + Firestore Emulator auth/RBAC tests (`401`/`403` checks). |
| **15.2 — Idempotency & Audit Foundation** | `Idempotency-Key` atomic lock (`idempotencyKeys`), append-only `financialAuditLogs` & `securityAuditLogs` writers, `ApiErrorEnvelope` mapper. | `idempotencyMiddleware.ts`, `auditLogService.ts` | Replay conflict (`409`) & immutable audit tests. |
| **15.3 — Booking & Payment Verification APIs** | `POST /api/v1/bookings/:id/approve|confirm|reject`, `POST /api/v1/payments/:id/verify` calling `commissionEngine.ts` + `moneyMath.ts` inside `db.runTransaction`. | `bookingTransactionService.ts`, `paymentVerificationService.ts` | Emulator transactional tests: anti-self-approval, `CC = 0%`, 40% partial collection, duplicate ref rejection. |
| **15.4 — Ledger, Wallet, Settlement & Payout APIs** | `POST /api/v1/commissions/:id/transition`, `GET /api/v1/wallets/:memberId/summary`, `POST /api/v1/settlements/batches`, `POST /api/v1/payouts/request|confirm-utr`. | `commissionLedgerService.ts`, `walletLedgerService.ts`, `settlementWorkflowService.ts`, `payoutWorkflowService.ts` | Integer paise conservation tests, UTR uniqueness, `CC` exclusion, TDS deduction tests. |
| **15.5 — Frontend Integration & E2E Verification** | Wire `BookingContext`, `AjaStoreContext`, and `FinancialContext` action buttons in `ORG_FIRESTORE` mode to `/api/v1/*` with `Bearer` token + `Idempotency-Key`. | Frontend API client + updated contexts | Full `tsc`, `eslint`, `tsx --test`, Emulator, and staging E2E verification. |
| **15.6 — Webhook & Spark Document Storage Add-On** | HMAC-verified payment gateway webhook (`501 NOT_CONFIGURED` until keys supplied) + approved private document storage adapter (when selected). | `webhookRoutes`, storage adapter | Signature & replay attack tests. |
