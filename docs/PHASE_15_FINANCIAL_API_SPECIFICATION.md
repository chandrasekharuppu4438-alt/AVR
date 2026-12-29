# AJA Real Estate (`ajarealventures`) — Phase 15 Financial API Specification (`/api/v1/*`)

**Base Prefix:** `/api/v1` (aligned with `src/lib/apiContract.ts`)  
**Authentication:** `Authorization: Bearer <Firebase_ID_Token>` (verified via `verifyIdToken(token, true)` + `email_verified === true`)  
**Idempotency:** `Idempotency-Key: <UUIDv4>` mandatory on all `POST` / `PATCH` financial mutations.  
**Trust Rule:** The backend **never** trusts `role`, `amount`, `status`, `collectedAmount`, `sponsorChainIds`, or `commissionAmount` sent by the browser—all are re-derived from Firestore inside `db.runTransaction(...)`.

---

## 1. Standard Response & Error Envelopes

- **Success (`ApiResponseEnvelope<T>`):** `{ success: true, data: T, meta: { requestId, timestamp, nextCursor? } }`
- **Error (`ApiErrorEnvelope`):** `{ success: false, error: { code, message, details?, requestId, timestamp } }`
  - Codes: `UNAUTHENTICATED`, `FORBIDDEN`, `VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT`, `IDEMPOTENCY_REPLAY`, `RATE_LIMITED`, `POLICY_LOCKED`, `INTERNAL_ERROR`.

---

## 2. Endpoint Specifications

### 2.1 Booking Approval & Confirmation
| Method & Path | Allowed Roles | Idempotent | Atomic Transaction Behavior |
|---|---|---|---|
| `POST /api/v1/bookings/:bookingId/approve` | `CHAIRMAN`, `SENIOR_MANAGEMENT` | Yes | Verifies `status == 'PENDING_APPROVAL'`, enforces `actor.uid !== booking.ownerId` and `actor.memberId !== booking.agentMemberId`, snapshots immutable `sponsorChainIds` from `/members`, transitions to `APPROVED` + writes `financialAuditLogs`. |
| `POST /api/v1/bookings/:bookingId/confirm` | `CHAIRMAN`, `SENIOR_MANAGEMENT` | Yes | Verifies `APPROVED` state & plot availability, transitions booking to `CONFIRMED`, marks plot `SOLD`/`RESERVED`, writes `financialAuditLogs`. |
| `POST /api/v1/bookings/:bookingId/reject` | `CHAIRMAN`, `SENIOR_MANAGEMENT` | Yes | Requires non-empty `reason`; transitions `PENDING_APPROVAL` → `CANCELLED` (or `REJECTED`), releases plot inventory, writes `financialAuditLogs`. |

### 2.2 Payment Verification & Gateway Webhooks
| Method & Path | Allowed Roles / Auth | Idempotent | Atomic Transaction Behavior |
|---|---|---|---|
| `POST /api/v1/payments/:paymentId/verify` | `CHAIRMAN`, `SENIOR_MANAGEMENT` | Yes | Reads `payment` (`status == 'PENDING'`) and linked `booking` inside `db.runTransaction`. Enforces `actor.uid !== payment.ownerId`. Checks duplicate `reference`. On `approve=true`: sets `payment.status = 'VERIFIED'`, increments `booking.collectedAmount` (capped at `agreementAmount`), invokes `calculateDifferentialCommission` (in paise via `moneyMath.ts`), writes `commissions` & `commissionLedger` (`PENDING`, excluding `CC`), writes `financialAuditLogs`. |
| `POST /api/v1/payments/webhook/:provider` | HMAC Signature (`X-Razorpay-Signature` / gateway secret) | Yes (`eventId`) | Verifies raw body HMAC-SHA256 signature + replay timestamp window before any Firestore read/write. Updates payment claim if `PROVIDER_CONFIGURED`; otherwise returns `501 NOT_CONFIGURED`. |

### 2.3 Commission Ledger & Wallet Transactions
| Method & Path | Allowed Roles | Idempotent | Atomic Transaction Behavior |
|---|---|---|---|
| `POST /api/v1/commissions/:entryId/transition` | `MANAGER` (`MANAGER_REVIEWED` downline only) / `CHAIRMAN`, `SENIOR_MANAGEMENT` (`APPROVED`, `REJECTED`, `REVERSED`) | Yes | Enforces `ALLOWED_LEDGER_TRANSITIONS` (`settlementService.ts`), anti-self-approval (`actor.memberId !== entry.recipientMemberId`), `entry.rank !== 'CC'`. On `APPROVED`: appends immutable `COMMISSION_CREDIT` entry to `walletTransactions` and updates `financialAuditLogs`. |
| `GET /api/v1/wallets/:memberId/summary` | `CHAIRMAN`, `SENIOR_MANAGEMENT`, `MANAGER` (team), `AGENT` (self only) | Yes (read) | Computes `availableForSettlementPaise`, `pendingPaise`, `reservedForPayoutPaise` strictly by summing immutable `walletTransactions` and `commissionLedger` (zero mutable balance fields). |

### 2.4 Settlements & Payout Authorization
| Method & Path | Allowed Roles | Idempotent | Atomic Transaction Behavior |
|---|---|---|---|
| `POST /api/v1/settlements/batches` | `CHAIRMAN`, `SENIOR_MANAGEMENT` | Yes | Groups `APPROVED` ledger entries, applies `taxManagementService.ts` TDS/GST rules (in paise), creates `settlementBatches`, `settlements`, and `taxDeductions`, transitions ledger entries to `SETTLEMENT_ELIGIBLE` / `SETTLED`, logs `financialAuditLogs`. |
| `POST /api/v1/payouts/request` | `AGENT` (self), `MANAGER` (self), `CHAIRMAN`, `SENIOR_MANAGEMENT` | Yes | Checks `member.rank !== 'CC'`, `kycStatus === 'VERIFIED'`, `DEC-02`/`DEC-03` policy gate, and `amountPaise <= derivedWallet.availableForSettlementPaise`. Atomically creates `payouts` (`REQUESTED`) + `RESERVE` entry in `walletTransactions`. |
| `POST /api/v1/payouts/:payoutId/confirm-utr` | `CHAIRMAN`, `SENIOR_MANAGEMENT` | Yes | Enforces anti-self-approval, non-empty real bank `utrReference` (rejects duplicates), transitions payout to `PAID`, writes `PAYOUT_DEBIT` in `walletTransactions` + `financialAuditLogs`. |

### 2.5 Audit Log Endpoints (Read-Only)
| Method & Path | Allowed Roles | Notes |
|---|---|---|
| `GET /api/v1/audit/financial` | `CHAIRMAN`, `SENIOR_MANAGEMENT` (`orgUnitId` scoped) | Cursor-paginated (`limit <= 100`) read from `financialAuditLogs`. |
| `GET /api/v1/audit/security` | `CHAIRMAN` only | Cursor-paginated (`limit <= 100`) read from `securityAuditLogs`. |
