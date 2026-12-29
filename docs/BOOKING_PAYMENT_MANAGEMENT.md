# Chapter 7.5 — Booking Payment Management

## 1. Separation of Submission vs Finance Verification
Implemented in `src/lib/booking/bookingPaymentService.ts` and `src/components/portal/booking/BookingPaymentsPanel.tsx`:
- **Supported Payment Categories**: `BOOKING_AMOUNT`, `ADVANCE_PAYMENT`, `INSTALLMENT`, `BALANCE_PAYMENT`, `OTHER_APPROVED`.
- **Supported Payment Methods**: `UPI`, `BANK_TRANSFER`, `NEFT`, `RTGS`, `IMPS`, `CHEQUE`, `DD`, `CASH`, plus an explicit `ONLINE_GATEWAY` adapter slot.
- **7-Stage Payment Status**: `INITIATED`, `PENDING`, `SUBMITTED`, `VERIFIED`, `FAILED`, `REJECTED`, `REVERSED`.
- **Submission Rule**: Staff payment recording creates a `PENDING` or `SUBMITTED` entry only. Customer self-declarations or uploaded screenshots are never accepted as verified payment records.

## 2. Idempotency, Duplicate Prevention & Balance Reconciliation
- `buildPaymentIdempotencyKey` constructs a normalized composite key (`BOOKING::METHOD::AMOUNT::REF`).
- Duplicate active/verified references or idempotency keys are blocked by `validateNewBookingPayment`.
- `calculateBookingPaymentAllocation` computes `verifiedPaidTotal`, `pendingSubmittedTotal`, `failedOrRejectedTotal`, `reversedTotal`, and `outstandingVerifiedBalance = max(0, agreedPrice - verifiedPaidTotal)`.
- **Unverified payments NEVER reduce verified outstanding balance** and NEVER advance a booking to `PARTIALLY_PAID` or `FULLY_PAID`.

## 3. Finance Verification, Reversal & Commission Protection
- Only `CHAIRMAN` and `SENIOR_MANAGEMENT` can verify, reject, or reverse payments (`checkPaymentVerificationAuthorization`), with mandatory finance evidence check confirmation (`evidenceChecked === true`) and anti-self-verification protection.
- **Commission Protection Rule**: Verifying a payment in Chapter 7 updates booking verified totals and issues an official receipt **without** automatically creating commission entries or mutating wallet balances (`commissionAutoTriggered: false`).
- **Honest Gateway Adapter**: `getPaymentGatewayAdapterStatus()` returns `PROVIDER_NOT_CONFIGURED` (`configured: false`) and rejects `ONLINE_GATEWAY` charges instead of simulating gateway success.
