# AJA Real Estate (`ajarealventures`) — Phase 29, Stage 29.1 Complete Architecture Inventory

| Layer / Module | Actual Implementation Status | Evidence / Verification |
|---|---|---|
| **React Frontend (`AVR/src/`)** | **Implemented & Tested** | React 19 + Vite 8 + Tailwind; `151/151` tests + `tsc` + `vite build` |
| **Node.js / Express Backend (`AVR/backend/`)** | **Implemented & Tested (Local / Emulator)** | Node `v22.20.0`, `firebase-admin` 13.2.0; `24/24` unit + `6/6` Emulator suites |
| **Firebase Auth & RBAC (`firestore.rules` + `orgRoleMiddleware.ts`)** | **Implemented & Tested** | `verifyIdToken(true)`, `email_verified`, `/admins`, `/roles`, `/members` (`16/16` rules tests) |
| **Cloud Firestore & Indexes (`firestore.indexes.json`)** | **Implemented (Not Deployed)** | Spark `(default)` database; composite indexes defined for `orgUnitId` & `teamId` |
| **Realtime Database & Firebase Storage** | **Locked / Disabled** | `database.rules.json` deny-all; Storage disabled |
| **Public Website & Discovery (`PublicWebsite.tsx`, `publicProjection.ts`)** | **Implemented & Tested** | 13 routes, sanitized projections (`17/17` Ch. 4–5 tests) |
| **Customer CRM & Booking Drafts (`CrmContext`, `BookingContext`)** | **Implemented (Direct Firestore Safe)** | Role-scoped queries via `orgFirestoreSync.ts`; `PENDING` drafts/claims only |
| **Commission, Wallet, Settlement (`commissionEngine.ts`, `moneyMath.ts`, `AVR/backend/`)** | **Implemented in Backend + Emulator** | Integer-paise differential math; frontend UI-to-backend `/api/v1/*` wiring **deferred** |
| **Payout Bank Verification (`/api/v1/payouts/:id/confirm`)** | **Blocked / Unimplemented External Bank Rail** | Manual UTR stays `CONFIRMATION_PENDING`; `/confirm` returns `422` (`DEC-02`/`DEC-03`) |
