# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.4 Commission Ledger Design

## 1. Engine Preservation & Adapter
- `AVR/src/lib/commissionEngine.ts` and `AVR/src/lib/finance/moneyMath.ts` remain **100% unmodified**.
- `AVR/backend/src/commission/commissionEngineAdapter.ts` and `AVR/backend/src/finance/moneyMathAdapter.ts` preserve all 5 rate columns (`2000, 1800, 1500, 1200, 1000`), all 9 cadre percentages (`MM: 50%` → `SRED: 100%`, `CC: 0%`), missing-cadre gap roll-up, same-rank `0%` (`DEC-01`), and `FLOOR_TO_PAISE_REMAINDER_TO_COMPANY` integer paise allocation.

## 2. Append-Only Firestore Collections
| Collection Path | Purpose | Creation | Read | Update / Delete |
|---|---|---|---|---|
| `workspaces/{wsId}/commissionLedger/{ledgerEntryId}` | Immutable `COMMISSION_CREDIT` & `COMMISSION_REVERSAL` entries | Backend Admin SDK `.create()` | Role-scoped backend API; `allow read` scoped in rules | **Never updated or deleted** |
| `workspaces/{wsId}/commissionProcessingEvents/{paymentId}` | Atomic duplicate payment-to-commission lock & summary | Backend Admin SDK `.create()` | Backend-only | **Never updated or deleted** |
| `workspaces/{wsId}/commissionReversals/{originalLedgerEntryId}` | Atomic duplicate reversal lock | Backend Admin SDK `.create()` | Backend-only | **Never updated or deleted** |

## 3. Single-Transaction Atomicity
`processVerifiedPayment` reads `payment`, `commissionProcessingEvents/{paymentId}`, `members`, `idempotencyKeys/{recordId}`, `booking`, existing `commissionLedger` for `bookingId`, and `payments` for `bookingId` **before** any writes, then atomically creates ledger entries, wallet transactions, processing event, `COMMISSION_LEDGER_CREATED` audit log, and marks `idempotencyKeys` `COMPLETED`.
