# AJA Real Estate (`ajarealventures`) — Phase 29, Stage 29.6 Restricted Public Deployment Blueprint

- **Scope:** Informational public website (`PublicWebsite.tsx`) + sanitized discovery (`publicProjection.ts`) + hardened `firestore.rules` + deny-all `database.rules.json` on `ajarealventures` (Spark Free).
- **Excluded:** `PlotBookingModal`, booking approval, payment verification, commission ledger, wallet, settlements, payouts, Chairman/privileged admin, and internal CRM.
- **Mandatory Gates:** `DEC-02` (written legal/AP RERA/DPDP/content approval) + `GOV-05` (explicit deployment authorization).
