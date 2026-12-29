# Chapter 7.3 — Customer Booking & Plot Selection Workflow

## 1. End-to-End Plot Booking Intake
Implemented in `src/components/portal/booking/NewBookingPanel.tsx` and validated by `validateNewBookingRequest` in `src/lib/booking/bookingStateMachine.ts`:
1. **CRM Linkage (Chapter 6 Integration)**: Staff can convert an eligible CRM lead (`stage !== 'LOST' && stage !== 'CONVERTED'`), link a registered CRM customer profile, and attach a completed or scheduled site visit (`siteVisitId`).
2. **Plot Eligibility Validation**: Only `AVAILABLE` plots or plots `RESERVED` by the requesting actor can be selected. `SOLD`, `BLOCKED`, already-booked plots, or plots locked by another actor are rejected.
3. **Published vs Negotiated Pricing Protection**:
   - The plot's `publishedPrice` is always displayed and stored immutably.
   - If a negotiated `proposedPrice` differs from `publishedPrice`, the booking is flagged `pricingApprovalStatus = 'NEGOTIATION_PENDING'` and cannot be approved until Senior Management or Chairman explicitly approves the negotiated price.
4. **Terms Acknowledgement & Save Modes**:
   - **Save as `DRAFT`**: Allows preparation without immediate submission; later submitted via `submitDraftBooking`.
   - **Submit (`PENDING_VERIFICATION`)**: Requires explicit customer terms acknowledgement (`termsAcknowledged: true`).

## 2. CRM Timeline & Stage Synchronization
- Creating a booking logs a `BOOKING_INITIATED` interaction on the linked Chapter 6 customer timeline (with a sanitized customer-visible summary).
- Submitting a booking linked to a CRM lead automatically advances the lead to `BOOKING_IN_PROGRESS` with `convertedBookingId`. Confirming the booking advances the lead to `CONVERTED`.

## 3. Role Scope & Security Controls
- Customers cannot directly create bookings or lock plot inventory (`BOOKING_ROLE_MATRIX.CUSTOMER.canCreateBooking === false`).
- Bookings are assigned a collision-free reference (`BK-YYYY-XXXX`) and capture `createdByActorId`, `createdByRole`, and full `statusHistory`.
