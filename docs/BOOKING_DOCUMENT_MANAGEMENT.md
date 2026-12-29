# Chapter 7.8 — Booking Document & Agreement Management

## 1. Document Categories & Versioning
Implemented in `src/lib/booking/bookingDocumentService.ts` and `src/components/portal/booking/BookingDocumentsPanel.tsx`. Ten standardized categories are supported:
1. `BOOKING_SUMMARY`
2. `ALLOTMENT_LETTER`
3. `BOOKING_APPLICATION_FORM`
4. `PAYMENT_RECEIPT`
5. `CUSTOMER_KYC_METADATA`
6. `SIGNED_AGREEMENT_UPLOAD`
7. `CANCELLATION_REQUEST_DOC`
8. `REFUND_CONFIRMATION`
9. `VERIFICATION_EVIDENCE`
10. `LEGAL_DISCLOSURE`

Uploading a new document for the same `(bookingId, category)` automatically increments `version` (`v1 -> v2 -> ...`), links `previousVersionId`, and marks the superseded version `SUPERSEDED` without deleting historical records.

## 2. Private Storage Path & Role-Based Access Scope
- Raw public binaries are **never stored in Firestore**. Every document metadata record tracks a private workspace storage reference:
  `private/workspaces/{workspaceId}/bookings/{bookingId}/{category}/v{version}/{sanitizedFileName}`.
- Strict MIME validation (`application/pdf`, `image/jpeg`, `image/png`, `text/plain`, `text/html`), filename sanitization, and 10 MB size limits are enforced.
- Access scopes (`AUTHORIZED_CUSTOMER_OWNER`, `PRIVATE_STAFF`, `MANAGEMENT_ONLY`) are enforced by `filterDocumentsForRole`: Customers only see `AUTHORIZED_CUSTOMER_OWNER` documents belonging to their own bookings.

## 3. Honest Templates & E-Signature Adapter
- `generatePrintableBookingTemplate` generates printable `BOOKING_SUMMARY` and `ALLOTMENT_LETTER` documents strictly from verified workspace data, carrying `NON_EXECUTED_TEMPLATE_DISCLAIMER` (`DRAFT / PROVISIONAL SYSTEM TEMPLATE — NOT LEGALLY EXECUTED`) and zero fabricated legal clauses or digital signatures.
- `getESignatureAdapterStatus()` returns `PROVIDER_NOT_CONFIGURED` (`configured: false`) and never simulates electronic signatures.
