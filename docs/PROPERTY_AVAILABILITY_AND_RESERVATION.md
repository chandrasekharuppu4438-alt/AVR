# Chapter 7.2 — Property Availability & Reservation Engine

## 1. Real-Time Inventory Availability States
The Property Availability Engine (`src/lib/booking/propertyReservationService.ts`) derives an authoritative availability state for every plot across all registered ventures:
- `AVAILABLE`: Open for reservation lock or booking creation.
- `RESERVED`: Locked under an active `PropertyReservation` (`RES-YYYY-XXXX`) with actor attribution, hold duration (default 48h, max 168h), and expiry timestamp.
- `PENDING_VERIFICATION`: Active non-confirmed booking exists (`DRAFT`, `PENDING_VERIFICATION`, `PENDING_APPROVAL`, `APPROVED`).
- `BOOKED`: Plot is confirmed/sold (`CONFIRMED`, `PAYMENT_PENDING`, `PARTIALLY_PAID`, `FULLY_PAID`, or legacy `SOLD`).
- `BLOCKED` / `UNAVAILABLE`: Restricted by management.

## 2. Double-Booking & Concurrency Protection
- **Single Active Lock / Booking Rule**: `createValidatedPlotReservation` blocks creating a reservation if the plot is `SOLD`/`BLOCKED`, already has an active non-cancelled booking, or already has an `ACTIVE` reservation.
- **Optimistic Concurrency Guard**: Every plot carries a monotonically incrementing `version` in workspace state (`plotVersions[plotId]`). Reservation creation validates `expectedPlotVersion === currentPlotVersion`; stale requests fail cleanly with a concurrency conflict error.
- **Production Firestore Transaction Requirement**: In production server/cloud deployments, reservation creation and booking confirmation must execute inside an atomic Firestore `runTransaction` verifying both plot status and active lock absence.

## 3. Explicit Expiry & Release Handling
- `isReservationExpired(reservation, nowIso)` evaluates whether `expiresAt <= nowIso` without mutating state silently.
- Expired holds remain visibly flagged (`Hold Expired`) until an authorized user (the reserving member or Manager/Senior Management/Chairman) executes an explicit `releasePlotReservation(..., mode: 'EXPIRE' | 'RELEASE')` with a mandatory audit reason.
- When a reservation is converted into a booking via `createBookingWorkflow`, the reservation transitions to `CONVERTED` with `convertedBookingId` recorded.

## 4. Public Projection Safety (Chapter 5 Integration)
- Syncing plot status to `AjaStoreContext.plots` immediately reflects `AVAILABLE` / `RESERVED` / `SOLD` availability in Chapter 5 Public Discovery and the 3D Masterplan.
- `publicProjection.ts` strips all customer names, mobile numbers, reservation references, and booking IDs so zero private customer or internal operational data is exposed publicly.
