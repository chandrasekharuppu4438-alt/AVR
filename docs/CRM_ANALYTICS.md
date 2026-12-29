# Chapter 6.9 — CRM Analytics and Operational Reports

## 1. Role-Scoped Analytics Architecture
`src/lib/crm/crmAnalytics.ts` and `src/components/portal/crm/CrmAnalyticsPanel.tsx` compute real-time CRM metrics strictly from stored workspace records — never fabricating synthetic KPIs, agent performance scores, or historical site visit volumes. When filters match zero records, `snapshot.isEmpty` renders an honest empty state.

Role visibility follows `CRM_ROLE_ACCESS_MATRIX`:
- `CHAIRMAN` & `SENIOR_MANAGEMENT`: Global organization scope with Manager team selector.
- `MANAGER`: Scoped strictly to authorized BFS reporting downline.
- `AGENT`: Own assigned leads, follow-ups, and site visits only.
- `CUSTOMER`: No access to CRM analytics (`analyticsScope: 'NONE'`).

## 2. Six Analytics Domains (A–F)
`computeCrmAnalytics` computes:
- **A. Customer Analytics**: Total, new, active, inactive, repeat customers, and 7-classification breakdown.
- **B. Lead Analytics**: Total, new, qualified, unassigned, assigned, converted, lost, and on-hold counts.
- **C. Sales Pipeline Analytics**: 12-stage distribution with average days in stage, overall conversion rate, average days to conversion, average lead age, and lost-reason breakdown.
- **D. Agent Operational Analytics**: Assigned, contacted, qualified leads, completed/outstanding follow-ups, completed site visits, and verified conversions per active advisor (`CC` and `CUSTOMER` excluded).
- **E. Site Visit Analytics**: Requested, confirmed, completed, cancelled, no-shows, repeat visits, verified visit-linked bookings, and visit-to-booking conversion percentage.
- **F. Source Analytics**: Lead volume and verified conversions across all 12 acquisition sources.

## 3. Eight Dedicated CRM Operational Reports (Strict Financial Isolation)
`buildCrmOperationalReport` generates 8 operational tables strictly separate from the Executive Financial, TDS, and Differential Commission Reconciliation reports (`ReportsTab.tsx`):
1. `LEAD_SOURCE` — Lead Source Report
2. `LEAD_AGEING` — Lead Ageing & SLA Report
3. `AGENT_WORKLOAD` — Agent Workload & Engagement Report
4. `FOLLOW_UP_COMPLETION` — Follow-up Completion Report
5. `SITE_VISIT` — Site Visit Operations Report
6. `CONVERSION` — Lead Conversion Report
7. `LOST_LEAD` — Lost Lead Analysis Report
8. `CUSTOMER_ACQUISITION` — Customer Acquisition Report

Authorized roles (`CHAIRMAN`, `SENIOR_MANAGEMENT`, `MANAGER`) can export any operational report to CSV (with formula-injection neutralization via `sanitizeCsvCell`) or print via `window.print()`.
