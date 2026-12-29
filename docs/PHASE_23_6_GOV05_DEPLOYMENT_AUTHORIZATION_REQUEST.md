# AJA Real Estate (`ajarealventures`) — Phase 23, Stage 23.6 GOV-05 Deployment Authorization Request

**Status:** `UNSIGNED / PENDING`

- **Target Environment:** Firebase Project `ajarealventures` (Spark Free Plan)
- **Requested Scope:** Restricted Public Informational Website (`PublicWebsite.tsx` + sanitized `publicProjection.ts` + hardened `firestore.rules` + deny-all `database.rules.json`)
- **Excluded Functionality:** Booking approvals, payment verification, commission ledger, wallet, settlements, payouts, Chairman administration, and internal CRM.
- **Prerequisites:** Written `DEC-02` legal/content approval + verified security/artifact evidence (`PHASE_19_5`, `PHASE_15_6`).
- **Rollback Arrangement:** `firebase hosting:rollback --project ajarealventures`.

**Decision-Maker Signature:** `_________________________` | **Date:** `_____________`
