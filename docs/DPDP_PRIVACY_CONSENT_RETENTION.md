# Submodule 11.4 — DPDP Data Privacy, Consent Ledger & Retention

## Supported Data-Subject Request Types
- `ACCESS_EXPORT`: Customer/member data portability request
- `CORRECTION`: Profile and contact metadata correction
- `CONSENT_WITHDRAWAL`: Opt-out of promotional Email/SMS/WhatsApp outreach
- `ERASURE`: Deletion request guarded by statutory financial retention

## Statutory Retention Guardrail
Under Indian tax, AP RERA, and financial recordkeeping obligations, booking agreements, verified payment receipts, differential commission ledgers, and audit logs cannot be hard-deleted. `resolvePrivacyDataRequest` enforces `RETAINED_BY_LAW` automatically whenever `requestType === 'ERASURE'` and `statutoryRetentionProtected === true`.
