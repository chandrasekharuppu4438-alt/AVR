# Chapter 7.4 — Booking Approval & Verification Flow

## 1. Multi-Stage Governance Pipeline
Implemented in `src/components/portal/booking/BookingApprovalQueuePanel.tsx`, `src/lib/booking/bookingStateMachine.ts`, and `src/lib/booking/bookingPermissions.ts`:

```
DRAFT
  └─▶ PENDING_VERIFICATION (Verify: Manager / Sr Mgmt / Chairman)
        ├─▶ Return for Correction (mandatory note) ─▶ DRAFT
        ├─▶ Reject (mandatory reason; plot released) ─▶ REJECTED
        └─▶ PENDING_APPROVAL (Optional Manager Review + Pricing Approval if negotiated)
              ├─▶ Return / Reject
              └─▶ APPROVED (Sr Mgmt / Chairman — non-self)
                    └─▶ CONFIRMED (Sr Mgmt / Chairman — non-self; plot marked SOLD/BOOKED)
```

## 2. Anti-Self-Approval & Role Matrix
`checkApprovalAuthorization` strictly enforces:
- **Agents & Customers**: Cannot verify, review, approve, or confirm bookings, nor approve negotiated prices.
- **Managers**: Authorized for `VERIFICATION` and `MANAGER_REVIEW` within their downline team scope, but cannot grant final `MANAGEMENT_APPROVAL`, `CONFIRMATION`, or `PRICE_NEGOTIATION` approval.
- **Senior Management & Chairman**: Authorized for final approval, confirmation, and negotiated price authorization.
- **Self-Approval Prohibition**: If `actorId === bookingCreatorId || actorId === bookingAgentId`, `MANAGER_REVIEW`, `MANAGEMENT_APPROVAL`, `CONFIRMATION`, and `PRICE_NEGOTIATION` are rejected regardless of role.

## 3. Approval Audit History
Every decision writes an immutable `BookingApprovalRecord` (`APR-YYYY-XXXX`) storing `stage`, `decision`, `actorId`, `actorName`, `actorRole`, `previousStatus`, `nextStatus`, `notes`, and UTC `timestamp`, mirrored into the workspace audit log.
