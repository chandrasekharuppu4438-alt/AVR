# Chapter 7.7 — Booking Cancellation & Refund Workflow

## 1. Structured Cancellation Request & Review
Implemented in `src/lib/booking/bookingCancellationService.ts` and `src/components/portal/booking/CancellationsRefundsPanel.tsx`:
- **Six Structured Cancellation Reasons**: `CUSTOMER_REQUEST`, `PAYMENT_FAILURE`, `VERIFICATION_FAILURE`, `INVENTORY_ISSUE`, `COMPLIANCE_ISSUE`, `MANAGEMENT_DECISION`.
- **Submission**: Authorized roles (`CHAIRMAN`, `SENIOR_MANAGEMENT`, `MANAGER`, `AGENT`, or `CUSTOMER` for own booking) submit a cancellation request (`CAN-YYYY-XXXX`) with mandatory reason details. The booking moves to `CANCEL_REQUESTED` while plot inventory remains locked.
- **Management Approval**: Only `CHAIRMAN` and `SENIOR_MANAGEMENT` can approve or reject cancellations (`reviewCancellationRequest`).
- **History Preservation**: Cancelled bookings and payment records are never hard-deleted; all historical records remain auditable.

## 2. Controlled Inventory Release
- Plot inventory is **never released automatically** on cancellation request submission.
- Upon cancellation approval, management can either release the plot immediately (`releaseInventoryOnApproval: true`) or retain the plot locked and execute an explicit post-cancellation `releaseCancelledInventory` action later. Both paths record `inventoryReleasedAt`, `inventoryReleasedByActorId`, and an immutable audit entry.

## 3. Refund Eligibility & Honest Contractual Guards
- **Seven Refund States**: `NOT_APPLICABLE`, `PENDING_REVIEW`, `APPROVED`, `PROCESSING`, `COMPLETED`, `REJECTED`, `FAILED`.
- **Zero Auto-Calculated Legal Deductions**: `reviewCancellationRequest` blocks any `confirmedDeductionAmount > 0` unless an explicitly confirmed booking agreement clause reference (`contractualRuleReference`) is entered by authorized management.
- **No Promised Refund Timelines**: Every refund record carries `REFUND_POLICY_DISCLOSURE` stating that no payout timeline is promised without approved policy authorization.
- **Payout Verification**: Marking a refund `COMPLETED` requires a valid UTR/cheque payout reference and advances the booking to `REFUNDED`.
