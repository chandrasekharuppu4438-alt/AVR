# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.3 Booking Service Design

## 1. Architecture & State Machine

Implemented in `AVR/backend/src/booking/`:
- `bookingTypes.ts` — `BookingStatus`, `BookingRecord`, `BookingStatusProjection`, `BookingOperationContext`.
- `bookingErrors.ts` — Standardized `400`, `403`, `404`, `409`, `422` `ApiError` factories.
- `bookingSchemas.ts` — Strict input validation for `bookingId`, `submit-approval`, `approve`, `reject`, and `confirm`.
- `bookingService.ts` — Transactional booking state machine with atomic audit & idempotency completion.
- `bookingController.ts` — Express router mounted at `/api/v1/bookings`.

### State Transitions
| From State | Action / Endpoint | Allowed Roles | Guards | To State |
|---|---|---|---|---|
| `PENDING_APPROVAL` | `POST /api/v1/bookings/:bookingId/submit-approval` | `CHAIRMAN`, scoped `SENIOR_MANAGEMENT`, scoped `MANAGER`, `AGENT` (owner/assigned) | Financial integrity check; workspace match | `PENDING_APPROVAL` |
| `PENDING_APPROVAL` | `POST /api/v1/bookings/:bookingId/approve` | `CHAIRMAN`, scoped `SENIOR_MANAGEMENT` (`orgUnitId`) | Anti-self-approval (`actor.uid !== ownerId`, `!== assignedAgentUid`, `actor.memberId !== agentMemberId`) | `APPROVED` |
| `PENDING_APPROVAL` | `POST /api/v1/bookings/:bookingId/reject` | `CHAIRMAN`, scoped `SENIOR_MANAGEMENT` (`orgUnitId`) | Non-empty `reason` (3–500 chars) | `REJECTED` |
| `APPROVED` | `POST /api/v1/bookings/:bookingId/confirm` | `CHAIRMAN`, scoped `SENIOR_MANAGEMENT` (`orgUnitId`) | Anti-self-approval + `collectedAmount > 0` and `verifiedPaymentCount > 0` | `CONFIRMED` |

## 2. Transaction & Atomicity Boundary

Every state-changing booking endpoint executes inside a single `db.runTransaction(...)` where **all reads (`tx.get` on booking and idempotency record) occur before all writes**:
1. Read `workspaces/{wsId}/bookings/{bookingId}` and `workspaces/{wsId}/idempotencyKeys/{recordId}`.
2. Enforce role scope, anti-self-approval, financial integrity, and valid state transition.
3. Update booking status and metadata (`tx.update`).
4. Create immutable `financialAuditLogs/{eventId}` (`tx.create`).
5. Mark `idempotencyKeys/{recordId}` as `COMPLETED` (`tx.update`).

## 3. Rules Compatibility Note

`firestore.rules` was **not modified** in Stage 15.3. Browser clients remain restricted to creating `PENDING_APPROVAL` bookings with `collectedAmount == 0` (`allow update: if false`). All `APPROVED`, `REJECTED`, and `CONFIRMED` transitions are executed strictly by the trusted backend via Admin SDK.
