# Property Discovery Analytics (Chapter 5.9)

## Tracker & Aggregator (`src/lib/discoveryAnalytics.ts`)
Records permitted, privacy-safe public discovery events locally (capped at `MAX_ANALYTICS_EVENTS = 200`):
- `VENTURE_VIEWED`
- `PROPERTY_VIEWED`
- `SEARCH_PERFORMED` (records `queryLengthBucket` only — never raw sensitive query strings)
- `FILTER_APPLIED`
- `COMPARISON_ADDED`
- `COMPARISON_OPENED`
- `EMI_OPENED_FROM_PROPERTY`
- `ENQUIRY_CTA_CLICKED`

## Consent & Privacy
- Controlled via explicit opt-out / opt-in toggle (`aja_discovery_analytics_consent_v1`). Opting out clears stored events immediately.
- Zero PII collected (no names, phones, emails, IP addresses, or private user IDs).
- Management view (`src/components/portal/tabs/DiscoveryAnalyticsTab.tsx`, restricted to `CHAIRMAN`, `SENIOR_MANAGEMENT`, `MANAGER`) shows real recorded events only, with a clear empty state when zero events exist and CSV export.

## Planned Firestore Collection Governance
- **Path**: `/workspaces/{workspaceId}/discoveryEvents/{eventId}` *(planned — NOT deployed in live rules during Chapter 5)*
- **Ownership**: Workspace owner / Admin read-only; writes via rate-limited backend or consented session.
- **Retention**: 90 days rolling TTL.
- **PII Allowed**: `false`.
