# Financial Analytics and Executive Statements (Chapter 8.9)

## 1. Role-Scoped Analytics Service (`src/lib/finance/financialAnalyticsService.ts`)
`buildFinancialAnalyticsSnapshot` computes every KPI, rate-column breakdown, company margin metric, monthly trend, and cadre summary strictly from actual stored verified collections, commission ledgers, settlements, tax records, and confirmed payouts.

## 2. Honesty & Zero-Fabrication Guarantees
- **No Synthetic Scoreboards**: When a role has zero scoped records (e.g., `CUSTOMER` or a newly created agent with zero bookings), `isEmpty: true` and all monetary metrics report exact `0` paise.
- **Role-Scoped Projections**:
  - `CHAIRMAN` / `SENIOR_MANAGEMENT`: Full enterprise portfolio analytics including 5-column rate pool exposure (`₹2,000`–`₹1,000` per sq yd), company-retained pool margin, sub-paise rounding remainder, provisional vs CA-approved TDS breakdown, and payout completion rate.
  - `MANAGER`: Scoped strictly to downline team records.
  - `AGENT`: Scoped strictly to own earnings and payouts.
  - `CUSTOMER`: Zero access (`isEmpty: true`).

## 3. Exports & Preserved Executive Reports
- **Formula-Safe CSV Export**: `buildFinancialSummaryCsv` neutralizes spreadsheet formula injection characters (`=`, `+`, `-`, `@`, `\t`, `\r`) via `escapeFinanceCsvCell`.
- **Print Statements**: `FinancialAnalyticsPanel.tsx` supports direct browser print statements.
- **Preserved Baseline**: Existing `ReportsTab.tsx` (stacked venture inventory mix chart, 5-column commission rate pool exposure, TDS & cash reconciliation, CSV export, and print) remains 100% preserved and functional.
