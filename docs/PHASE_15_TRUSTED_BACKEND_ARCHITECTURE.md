# AJA Real Estate (`ajarealventures`) — Phase 15 Trusted Backend Architecture

**Phase:** 15 (Architecture & Implementation Planning Only — Zero Code / Zero Deployment)  
**Target Firebase Project:** `ajarealventures` (Spark Free Plan · Cloud Firestore `(default)` · Firebase Auth · Firebase Hosting)  
**Constraint Alignment:** No Firebase Blaze upgrade required for client hosting · No Firebase Storage · No RTDB · `commissionEngine.ts` & `moneyMath.ts` preserved intact.

---

## 1. Architectural Context & Why a Separate Trusted Backend is Required

In Phase 14, the React + Vite SPA was wired to Cloud Firestore (`ws_aja_org`) via `src/lib/orgFirestoreSync.ts` under hardened `firestore.rules`. By design, `firestore.rules` enforces **`allow create, update, delete: if false;`** on all authoritative financial and security collections:
- `/workspaces/{wsId}/bookings/{bookingId}` (`update, delete: if false` — clients can only submit `PENDING_APPROVAL` with `collectedAmount == 0`)
- `/workspaces/{wsId}/payments/{paymentId}` (`update, delete: if false` — clients can only submit `PENDING` claims linked to an existing booking)
- `/workspaces/{wsId}/commissions/{commissionId}` (`if false` on all writes)
- `/workspaces/{wsId}/commissionLedger/{entryId}` (`if false` on all writes)
- `/workspaces/{wsId}/walletTransactions/{txId}` (`if false` on all writes)
- `/workspaces/{wsId}/settlements/{settlementId}` (`if false` on all writes)
- `/workspaces/{wsId}/payouts/{payoutId}` (`if false` on all writes)
- `/workspaces/{wsId}/financialAuditLogs/{logId}` (`if false` on all writes)
- `/workspaces/{wsId}/securityAuditLogs/{logId}` (`if false` on all writes)

Because Firebase Spark Free **cannot** host Cloud Functions for Firebase (which require Blaze / Cloud Build / Artifact Registry), the trusted financial tier is designed as a **standalone Node.js 22 + TypeScript + Express API service** using the **Firebase Admin SDK (`firebase-admin`)**, hosted independently of Firebase Hosting (e.g., on **Google Cloud Run** or **Render**) and communicating with `ajarealventures` Cloud Firestore `(default)` and Firebase Auth.

---

## 2. High-Level System Topology

```text
+-------------------------------------------------------------------+
|  Browser SPA (React 19 + Vite + Tailwind)                         |
|  Hosted on Firebase Hosting (ajarealventures.web.app · Spark)     |
|  - Firebase Auth (Email/Password + Google Sign-In)                |
|  - Direct Firestore reads/drafts via orgFirestoreSync.ts          |
|  - HTTPS + Authorization: Bearer <Firebase_ID_Token>              |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|  Trusted Financial Backend (Node.js 22 + TypeScript + Express)    |
|  Hosted independently (Cloud Run / Render)                        |
|  - Helmet + Strict CORS (ajarealventures.web.app only)            |
|  - Rate Limiter + Idempotency-Key Guard                           |
|  - Auth Middleware: admin.auth().verifyIdToken(token, true)       |
|  - Role & Membership Guard: /roles/{uid} + /workspaces/ws_aja_org |
|  - Shared Pure Engines (imported verbatim):                       |
|      * src/lib/commissionEngine.ts                                |
|      * src/lib/finance/moneyMath.ts                               |
|      * src/lib/finance/commissionCalculationService.ts            |
|      * src/lib/finance/settlementService.ts                       |
|      * src/lib/finance/payoutService.ts                           |
|  - Firestore Atomic Transactions (db.runTransaction)              |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|  Cloud Firestore (ajarealventures · (default))                    |
|  - Admin SDK bypasses client rules; enforces server-side RBAC,    |
|    anti-self-approval, integer paise conservation, and immutable  |
|    append-only ledgers & audit logs.                              |
+-------------------------------------------------------------------+
```

---

## 3. Module & Directory Blueprint (Planned Backend Service)

```text
backend/
├── src/
│   ├── server.ts                        # Express bootstrap, graceful shutdown, healthz
│   ├── config/
│   │   ├── env.ts                       # Zod-validated env (no secrets in repo)
│   │   └── firebaseAdmin.ts             # Singleton initializeApp() via ADC or secret env
│   ├── middleware/
│   │   ├── authMiddleware.ts            # verifyIdToken(token, checkRevoked=true) + email_verified
│   │   ├── orgRoleMiddleware.ts         # Reads /roles/{uid} + /workspaces/{wsId}/members/{uid}
│   │   ├── rateLimitMiddleware.ts       # Per-UID / per-IP sliding window
│   │   ├── idempotencyMiddleware.ts     # Firestore /idempotencyKeys/{key} atomic lock
│   │   └── errorHandler.ts              # Maps errors to ApiErrorEnvelope (no stack leaks)
│   ├── routes/v1/
│   │   ├── bookings.routes.ts           # Approve, confirm, reject, cancel bookings
│   │   ├── payments.routes.ts           # Verify/reject payment claims + webhook receiver
│   │   ├── commissions.routes.ts        # Ledger transitions & reversal entries
│   │   ├── wallets.routes.ts            # Derived wallet read + authorized adjustments
│   │   ├── settlements.routes.ts        # Member settlements & batch creation
│   │   ├── payouts.routes.ts            # Payout request & UTR confirmation
│   │   └── audit.routes.ts              # Read-only financialAuditLogs & securityAuditLogs
│   ├── services/
│   │   ├── bookingTransactionService.ts # Atomic plot lock + sponsorChainIds snapshot
│   │   ├── paymentVerificationService.ts# Atomic payment verify + proportional commission
│   │   ├── commissionLedgerService.ts   # Integer paise ledger + CC=0% enforcement
│   │   ├── walletLedgerService.ts       # Immutable walletTransactions writer
│   │   ├── settlementWorkflowService.ts # Multi-stage settlement + TDS/GST deduction
│   │   ├── payoutWorkflowService.ts     # UTR validation + reserved->paid transition
│   │   └── auditLogService.ts           # Append-only financialAuditLogs & securityAuditLogs
│   └── shared/                          # Reused pure TypeScript from src/lib/
└── tests/
    └── ...                              # Integration tests against Firestore Emulator
```

---

## 4. Transactional Integrity & Financial Invariants

1. **Shared Deterministic Math:** The backend imports `calculateDifferentialCommission` (`src/lib/commissionEngine.ts`) and `moneyMath.ts` (`rupeesToPaise`, `computeCollectionRatioBps`, `allocatePoolInPaise`) verbatim. Zero floating-point arithmetic is used for ledger persistence.
2. **Five Rate Columns & Cadre Caps Preserved:** `2000, 1800, 1500, 1200, 1000` INR/sq yd; `MM (50%) → SMM (60%) → DGM (70%) → GM (80%) → CGM (85%) → DED (90%) → ED (95%) → SRED (100%)`; `CC = 0%` (excluded from commission pool).
3. **Missing-Cadre Gap Roll-Up & Same-Rank Lock:** Unoccupied cadres roll differential spread up to the next higher eligible cadre; same-rank uplines receive `0%` (`DEC-01` preserved).
4. **Partial Collection Scaling:** `computeCollectionRatioBps(verifiedPaidPaise, agreementAmountPaise)` scales the eligible pool proportionately and computes incremental deltas so subsequent payments never duplicate prior commissions.
5. **Immutable Double-Entry Ledger:** `commissionLedger`, `walletTransactions`, `financialAuditLogs`, and `securityAuditLogs` are append-only. Corrections use explicit `REVERSAL` / `ADJUSTMENT` entries—never in-place mutations.
6. **Anti-Self-Approval:** Every approval endpoint (`booking`, `payment`, `commission`, `settlement`, `payout`) strictly asserts `actor.uid !== targetOwnerUid` and `actor.memberId !== recipientMemberId`.
