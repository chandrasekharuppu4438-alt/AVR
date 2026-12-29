# Submodule 11.5 — Notification Engine & Omnichannel Governance

## Approved Templates (`APPROVED_NOTIFICATION_TEMPLATES`)
Six structured templates govern Booking (`TPL-BKG-01`), Payment Receipt (`TPL-PAY-01`), Commission Credit (`TPL-COM-01`), Payout UTR (`TPL-PAYOUT-01`), KYC Update (`TPL-KYC-01`), and Cadre Promotion (`TPL-PRM-01`).

## Consent & Honest Provider Statuses
- Outbound preferences sync directly to `AjaStoreContext.channelPrefs` (`autoReceiptEnabled`, `emailEnabled`, `smsEnabled`, `whatsappConsent`).
- External adapters (`EMAIL`, `SMS`, `WHATSAPP`, `PUSH`) honestly return `PROVIDER_NOT_CONFIGURED` along with required server-side environment variables until production gateways are wired on a trusted backend. No delivery is ever simulated.
