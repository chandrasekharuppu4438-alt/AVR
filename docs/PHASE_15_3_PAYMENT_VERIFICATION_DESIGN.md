# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.3 Payment Verification Design

## 1. Architecture & State Machine

Implemented in `AVR/backend/src/payment/`:
- `paymentTypes.ts` — `PaymentStatus` (`PENDING | VERIFIED | REJECTED`), `PaymentMethod`, `CommissionTriggerBoundary`, `PaymentRecord`.
- `paymentErrors.ts` — Standardized `400`, `403`, `404`, `409`, `422` `ApiError` factories.
- `paymentSchemas.ts` — Strict validation for `paymentId`, `claims`, `verify`, and `reject`.
- `paymentService.ts` — Transactional payment claim, verification, and rejection workflows.
- `paymentController.ts` — Express router mounted at `/api/v1/payments`.

### Payment State Transitions
- `POST /api/v1/payments/claims` → Creates `PENDING` payment linked to an existing non-rejected booking in the same workspace; atomically claims `workspaces/{wsId}/paymentReferences/{sha256(ref)}`.
- `POST /api/v1/payments/:paymentId/verify` → `PENDING` → `VERIFIED` (`CHAIRMAN` or scoped `SENIOR_MANAGEMENT`; enforces anti-self-approval, non-rejected booking, atomic duplicate external reference lock, and `collectedPaise + paymentPaise <= agreementPaise`).
- `POST /api/v1/payments/:paymentId/reject` → `PENDING` → `REJECTED` (requires `reason`; rejected payments cannot be verified).
- `GET /api/v1/payments/:paymentId/status` → Role-scoped status read.

## 2. Commission & Money Engine Preservation

- `AVR/src/lib/commissionEngine.ts` and `AVR/src/lib/finance/moneyMath.ts` are **100% unchanged**.
- `backend/src/finance/moneyMathAdapter.ts` mirrors exact integer paise conversions (`rupeesToPaise`, `paiseToRupees`, `computeCollectionRatioBps`).
- `verifyPayment` computes and stores `commissionTriggerBoundary` (`readyForStage15_4: true`, `collectionRatioBps`, `verifiedCollectedPaise`, `agreementAmountPaise`, `rateColumn`, `areaSqYd`) without creating `commissions`, `commissionLedger`, or `walletTransactions` entries (deferred to Stage 15.4).
