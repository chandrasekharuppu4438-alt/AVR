# Chapter 7.1 — Booking Management Architecture

## 1. Objective & Scope
Chapter 7 establishes AJA Real Estate's end-to-end **Property Booking and Sales Management** subsystem (`7.1`–`7.9`) inside the existing Firebase-first React/TypeScript platform while preserving 100% of Chapters 1–6 functionality, live `firestore.rules`, Firestore synchronization, the differential commission engine (`CC = 0%`), Executive Reports, EMI Planners, Public Website, Property Discovery, and Advanced CRM.

## 2. Authoritative Database & Backward-Compatibility Design
- **Sole Authoritative Database**: Firebase Firestore (`ai-studio-ajarealestate-c985159f-cf25-4c3f-8ac0-b0099a3d8111` in project `protean-cairn-24flp`). No MongoDB, PostgreSQL, or duplicate database is introduced.
- **Backward-Compatible Status Mapping** (`src/lib/booking/bookingFirestoreConfig.ts`):
  - Existing live `firestore.rules` enforce `/workspaces/{workspaceId}/bookings/{bookingId}` (`status in ['CONFIRMED', 'PENDING_APPROVAL', 'CANCELLED']`, `collectedAmount <= agreementAmount`, terminal lock on `CANCELLED`) and `/workspaces/{workspaceId}/payments/{paymentId}` (`status in ['PENDING', 'VERIFIED', 'REJECTED']`, terminal lock once leaving `PENDING`).
  - Chapter 7's 13-stage extended booking lifecycle (`DRAFT`, `PENDING_VERIFICATION`, `PENDING_APPROVAL`, `APPROVED`, `CONFIRMED`, `PAYMENT_PENDING`, `PARTIALLY_PAID`, `FULLY_PAID`, `CANCEL_REQUESTED`, `CANCELLED`, `REFUND_PENDING`, `REFUNDED`, `REJECTED`) and 7-stage payment lifecycle (`INITIATED`, `PENDING`, `SUBMITTED`, `VERIFIED`, `FAILED`, `REJECTED`, `REVERSED`) map losslessly to the live rules without weakening any existing security rule.

## 3. Logical Firestore Collections & Service Layer
Seven workspace-scoped collections are modeled in `FIRESTORE_BOOKING_COLLECTIONS`:
1. `bookings` (`/workspaces/{wsId}/bookings/{bookingId}`)
2. `propertyReservations` (`/workspaces/{wsId}/propertyReservations/{reservationId}`)
3. `bookingApprovals` (`/workspaces/{wsId}/bookingApprovals/{approvalId}`)
4. `bookingPayments` (`/workspaces/{wsId}/payments/{paymentId}`)
5. `paymentReceipts` (`/workspaces/{wsId}/paymentReceipts/{receiptId}`)
6. `refundRequests` (`/workspaces/{wsId}/refundRequests/{refundId}`)
7. `bookingDocuments` (`/workspaces/{wsId}/bookingDocuments/{documentId}`)

Core modular service layer (`src/lib/booking/`):
- `bookingFirestoreConfig.ts` — Submodule specs, collections, composite index plan (8 indexes), and status/method mappers.
- `bookingPermissions.ts` — 5-role RBAC matrix, anti-self-approval, anti-self-verification, Manager BFS downline scoping, and strict Customer self-isolation.
- `bookingStateMachine.ts` — 13-stage transition graph, unique reference generation (`BK-YYYY-XXXX`), and published vs negotiated pricing guard.
- `propertyReservationService.ts` — Availability derivation, collision prevention, optimistic concurrency version guard, and explicit expiry release.
- `bookingPaymentService.ts` — Idempotency keys, verified-vs-pending allocation, official vs provisional receipts, and honest `PROVIDER_NOT_CONFIGURED` gateway adapter.
- `bookingCancellationService.ts` — Cancellation approval, gated inventory release, and contractual-rule-guarded refund assessments.
- `bookingDocumentService.ts` — 10 document categories, private storage path references, versioning, non-executed printable templates, and honest e-signature adapter.
- `bookingAnalyticsService.ts` — Role-scoped booking/inventory/payment/sales analytics with formula-safe CSV export.

## 4. Commission Protection & Auditability
- **Commission Governance Rule**: No Chapter 7 booking action or unverified payment automatically creates or modifies commission records or wallet balances. `BookingRecordMeta.commissionAutoAwarded` is fixed `false` and `BookingPaymentMeta.commissionAutoTriggered` is fixed `false`. `CC = 0%` honorary designation remains untouched.
- **Immutable Audit Trail**: Every booking, reservation, approval, payment, receipt, cancellation, refund, and document action writes a `BookingAuditRecord` and mirrors into `AjaStoreContext.auditLogs` and Chapter 6 CRM customer timelines where linked.
