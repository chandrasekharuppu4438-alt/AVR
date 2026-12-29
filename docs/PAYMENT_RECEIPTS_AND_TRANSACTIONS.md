# Chapter 7.6 — Payment Receipts & Transaction History

## 1. Official Verified Receipts vs Provisional Acknowledgements
Implemented in `src/lib/booking/bookingPaymentService.ts` (`createPaymentReceiptRecord`, `reissuePaymentReceipt`, `markReceiptsReversedForPayment`) and `src/components/portal/booking/BookingPaymentsPanel.tsx`:
- **Official Verified Receipts (`RCPT-YYYY-XXXX`)**: Generated strictly when a payment's status is `VERIFIED`. Attempts to generate a `VERIFIED_RECEIPT` for `PENDING`, `SUBMITTED`, `INITIATED`, `REJECTED`, `FAILED`, or `REVERSED` payments are rejected.
- **Provisional Acknowledgements (`PROV-YYYY-XXXX`)**: Issued upon payment submission to record receipt of the customer's payment reference while awaiting finance verification, carrying an explicit `PROVISIONAL ACKNOWLEDGEMENT ONLY` compliance banner.

## 2. Immutability, Reissues & Reversals
- Original receipts are never overwritten or deleted.
- `reissuePaymentReceipt` creates a new linked receipt record (`RCPT-YYYY-XXXX-R1`, `reissueNumber`, `originalReceiptId`, `reissueReason`, `issuedByActorId`, `issuedAt`) while leaving the original immutable.
- When a verified payment is reversed (`REVERSED`), `markReceiptsReversedForPayment` marks all linked receipts `isReversed: true` with `reversedAt` and `reversalNote`, and blocks any further reissue of reversed receipts.

## 3. Honest Tax & Statutory Compliance
- `gstClaimed` is fixed to `false`.
- The system **never fabricates GSTIN numbers, CGST/SGST splits, or statutory tax invoice claims**. Printable receipts display only verified workspace transaction details and an explicit compliance disclosure notice.
