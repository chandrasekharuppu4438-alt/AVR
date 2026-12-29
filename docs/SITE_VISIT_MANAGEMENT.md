# Chapter 6.7 — Site Visit Scheduling and Management

## 1. Site Visit Workflow & Statuses
`src/lib/crm/crmSiteVisits.ts` and `src/components/portal/crm/SiteVisitsPanel.tsx` manage guided venture inspections across 6 statuses:
- `REQUESTED`
- `CONFIRMED`
- `RESCHEDULED`
- `COMPLETED`
- `CANCELLED`
- `NO_SHOW`

Views support **All Visits**, **Today (Daily)**, **Next 7 Days (Weekly)**, and **Calendar View**, filterable by **Venture** and **Assigned Advisor**.

## 2. 60-Minute Conflict Detection
`detectSiteVisitConflicts` validates every new or rescheduled visit against active visits (`REQUESTED`, `CONFIRMED`, `RESCHEDULED`) on the same date within a ±60-minute window:
- **`AGENT_TIME_CONFLICT`**: Blocks double-booking the same assigned advisor.
- **`PLOT_SLOT_CONFLICT`**: Blocks double-booking the same venture and plot number simultaneously.

Conflicts are surfaced live in the scheduling form and enforced in `CrmContext.scheduleSiteVisit` and `updateSiteVisitStatus`.

## 3. Confirmations, Reminders & Post-Visit Feedback
- Staff can toggle `customerConfirmed` (timestamped in `customerConfirmedAt`) and `reminderNoted`.
- Completing a site visit records:
  - Structured **Outcome** (`INTERESTED`, `HIGHLY_INTERESTED`, `NEEDS_ANOTHER_VISIT`, `PRICE_NEGOTIATION_REQUIRED`, `NOT_INTERESTED`, `DECISION_PENDING`)
  - **Interest Rating** (`1` to `5`)
  - **Customer Feedback Notes**
  - Optional **1-Click Next Follow-up Creation** scheduled automatically using `recommendNextFollowUpDays(outcome)` (`+1d` for highly interested/negotiation, `+2d` for interested/another visit, `+4d` for decision pending, `+14d` for not interested).

## 4. Strict Non-Booking & Non-Payment Safeguard
- `SiteVisitRecord.autoCreatesBookingOrPayment` is strictly typed as `false`.
- Scheduling, confirming, or completing a site visit **never** auto-creates a plot booking, modifies plot inventory status, generates a payment receipt, or triggers commission payout. All plot bookings remain strictly isolated in the Bookings workflow.
- Customers in the Customer Portal (`CUSTOMER` role) can submit self-scoped site visit requests (`REQUESTED` status) for their own profile only.
