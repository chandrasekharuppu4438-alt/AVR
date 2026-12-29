# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.6 Firestore Security Audit

## 1. Rules & Index Verification
- `firestore.rules` linted with `@firebase/eslint-plugin-security-rules`: `0` errors, `0` warnings.
- `tests/firestoreRules.emulator.test.ts`: `16 / 16` security rule tests passed against live Firestore Emulator.
- `database.rules.json`: Realtime Database remains deny-all.
- Firebase Storage: Disabled / not configured (Spark Free compliant).
- `firestore.indexes.json`: Composite indexes cover conjunctive `orgUnitId + seniorManagementUid` and `teamId + managerUid` queries without deploying indexes.

## 2. Collection Security Summary
- Browser clients: `allow update, delete: if false` on `bookings`/`payments`; `allow create, update, delete: if false` on `commissions`, `commissionLedger`, `walletTransactions`, `settlements`, `payouts`, `financialAuditLogs`, `securityAuditLogs`, and default-deny on `idempotencyKeys`, `paymentReferences`, `webhookEvents`, `commissionProcessingEvents`, `commissionReversals`, `settlementBatches`, `settlementEntries`, `settlementEvents`, `settlementLedgerLocks`, `payoutRequests`, `payoutEvents`, `payoutReferences`.
- All backend Admin SDK writes enforce server-side RBAC, workspace isolation, and anti-self-approval before mutating Firestore.
