# Chapter 7.9 — Booking & Sales Analytics

## 1. Strictly Stored, Role-Scoped Metrics
Implemented in `src/lib/booking/bookingAnalyticsService.ts` and `src/components/portal/booking/BookingAnalyticsPanel.tsx`:
- **Booking Metrics**: Total bookings, Draft, Pending Verification, Pending Approval, Approved, Confirmed, Partially Paid, Fully Paid, Cancelled, Rejected, and Refunded counts — strictly separating confirmed bookings from unconfirmed/pending requests.
- **Inventory Metrics**: Total plots, Available, Reserved, Pending Verification, Booked, Blocked, Released from Cancellation, and Venture-wise inventory distribution.
- **Payment Metrics**: Verified payments total, Pending verification total, Outstanding verified balance, Verification backlog count, Payment method distribution (verified only), and Pending/Completed refund totals.
- **Sales Attribution Metrics**: CRM-linked booking count, Confirmed booking value total, Average confirmed booking value (`null` when zero confirmed bookings), Cancellation rate %, Venture breakdown, Agent/Member attribution breakdown, and Recorded Monthly Volume trends strictly from actual `bookedAt` timestamps.

## 2. Separation from Executive Commission & TDS Reports
- Booking & Sales Analytics operates independently of `ReportsTab` (Executive Reports & Commission/TDS Reconciliation). No booking metric computes or projects agent commission pools or TDS liabilities.

## 3. Filtering, Honest Empty States & Safe Export
- Supports filtering by Venture, Assigned Member, Booking Status, Payment Status, and Date Range (`dateFrom`–`dateTo`) within the active role's authorized dataset.
- Displays an explicit empty state when zero bookings match (`isEmpty: true`, `emptyStateMessage`) instead of fabricated figures.
- `buildBookingAnalyticsCsv` neutralizes spreadsheet formula-injection characters (`=`, `+`, `-`, `@`, `\t`, `\r`) before quoting CSV cells.
