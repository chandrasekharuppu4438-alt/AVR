# Team Performance, Verified Sales Roll-Ups & Target Management (Chapter 9.7)

## 1. Verified Sales Roll-Up Engine (`src/lib/hierarchy/networkPerformanceService.ts`)

`computeTeamPerformanceRollups` aggregates verified real estate revenue across three distinct tiers for every visible member:
1. **Personal Verified Sales**: Derived strictly from verified payments tied to non-cancelled bookings (preserving baseline seed `personalSalesValue`), paired with verified plot counts.
2. **Direct Team Verified Sales**: Sum of personal verified sales across immediate direct downline members.
3. **Indirect Team Verified Sales**: Sum of personal verified sales across all multi-level indirect descendants resolved via cycle-safe BFS.

Recruitment headcount without verified plot sales generates zero commission and zero incentive credit.

## 2. Role-Scoped Performance Comparison & Charts (`TeamTargetsRewardsPanel.tsx`)

- Stacked / side-by-side verified personal vs downline sales bar chart in ₹ Lakhs strictly excluding `CC` (0% Executive Council) from sales agent leaderboards.
- Complete roll-up matrix displaying `Direct / Indirect` team counts, personal verified sales, direct team sales, combined team sales, and active target achievement percentage.
- Formula-safe CSV export (`buildTeamPerformanceCsv`) for executive offline reporting.

## 3. Monthly, Quarterly & Annual Target Governance

- Preserves existing `SalesTarget` benchmarks (`MONTHLY`, `QUARTERLY`, `ANNUAL`) scoped to the active role's visibility boundary.
- `CHAIRMAN`, `SENIOR_MANAGEMENT`, and `MANAGER` (within own team) can assign new period targets with positive plot and INR validation (`assignSalesTarget`), mirrored to the immutable network audit log.
