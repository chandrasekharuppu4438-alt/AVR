# Agent Network Analytics & Executive Directory Exports (Chapter 9.9)

## 1. Role-Scoped Network Analytics (`buildNetworkAnalyticsSnapshot`)

`buildNetworkAnalyticsSnapshot` computes deterministic network KPIs strictly inside the active role's visibility boundary:
- **Visible Member Count & Active Account Ratio** (`activeRatioPercent`).
- **KYC Verification Funnel**: Verified, Pending, and Rejected counts plus overall `kycVerificationRatePercent`.
- **Hierarchy Topology Metrics**: `maxTreeDepth`, `averageSpanOfControl` (mean direct reports per active sponsor), and `missingCadreGapCount`.
- **Governance Queue Backlog**: Pending sponsor transfers and pending promotion requests scoped to visible members.
- **9-Tier Cadre Distribution Matrix**: Per-rank headcount, active count, KYC-verified count, and cumulative entitlement (`CC` explicitly marked `0% (Excluded)`).
- **Top Verified Sales Performers**: Ranked strictly by verified property sales volume and excluding `CC`.

## 2. Honest Empty States & Zero-Leakage Isolation

When `CUSTOMER` is active, `visibleMemberCount` is `0` and `AgentNetworkHubTab.tsx` blocks access cleanly. Empty queues (zero transfers, zero pending promotions, zero audits) display explicit plain-language guidance rather than placeholder metrics.

## 3. Formula-Safe CSV Exports & Printable Statements

- `sanitizeCsvCell` neutralizes spreadsheet formula injection prefixes (`=`, `+`, `-`, `@`, leading tabs/CR) before RFC 4180 quoting.
- `buildMemberDirectoryCsv` exports the role-scoped member directory with masked bank references (never raw bank numbers or credentials).
- `buildTeamPerformanceCsv` exports personal, direct, and indirect verified sales roll-ups.
- Browser print support and `DocumentPrintModal` Commission Statements remain preserved end to end.
