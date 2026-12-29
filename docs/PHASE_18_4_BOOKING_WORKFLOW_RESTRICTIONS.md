# AJA Real Estate (`ajarealventures`) — Phase 18, Stage 18.4 Booking Workflow Restrictions

## 1. Legal & Technical Distinction
| Interaction Type | Financial Obligation? | Confirmed Allocation? | Triggers Commission / Payout? | Status for Non-Financial Cutover |
|---|---|---|---|---|
| **Property Enquiry / Interest Registration** (`ContactEnquiryForm`) | No | No | No | **Permitted (with non-binding disclaimer)** |
| **Appointment / Site Visit Request** | No | No | No | **Permitted (test/manual follow-up only)** |
| **Booking Draft (`PlotBookingModal` → `PENDING_APPROVAL`)** | Potential pre-booking intent | No | No | **Disabled in non-financial cutover** (`DEC-02` review) |
| **Booking Approval / Confirmation (`approve` / `confirm`)** | Yes | Yes (`CONFIRMED`) | Eligible after verified payment | **BLOCKED** |
| **Payment Claim & Verification** | Yes | Contributes to `collectedAmount` | Yes | **BLOCKED** |

## 2. Safeguard Requirement
- In a non-financial cutover, `PlotBookingModal` and `Portal` financial actions must remain hidden/disabled in the UI, while `firestore.rules` and backend RBAC continue enforcing server-side denial regardless of UI state.
