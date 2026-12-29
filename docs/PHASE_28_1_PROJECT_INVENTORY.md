# AJA Real Estate (`ajarealventures`) — Phase 28, Stage 28.1 Project Inventory

- **Repository:** `AVR/` on branch `main` (base commit `2d05518`, local uncommitted Phase 14–28 artifacts)
- **Frontend (`AVR/src/`):** React 19, TypeScript, Vite 8, Tailwind CSS; Public website (`PublicWebsite.tsx`, `DiscoveryPages.tsx`, `publicProjection.ts`), Domain Contexts (`AjaStoreContext`, `CrmContext`, `BookingContext`, `HierarchyContext`, `OperationsContext`, `GovernanceContext`, `ReadinessContext`, `DevOpsContext`, `FinancialContext`, `FirebaseAuthContext`), Financial Engines (`commissionEngine.ts`, `moneyMath.ts`).
- **Backend (`AVR/backend/src/`):** Node.js 22 (`v22.20.0`), TypeScript 5.8.2, Express, `firebase-admin` 13.2.0; Auth/RBAC (`authMiddleware.ts`, `orgRoleMiddleware.ts`), Idempotency, Immutable Audit, Booking, Payment, Commission, Wallet, Settlement, Payout, and Webhook verification modules.
- **Firebase Config & Rules:** `firebase.json`, `firestore.rules`, `firestore.indexes.json`, `database.rules.json` (deny-all), `.env.example`, `backend/.env.example`.
- **Test Suites:** 24 frontend/migration/rules test files (`AVR/tests/`) + 12 backend unit/emulator test files (`AVR/backend/tests/`).
