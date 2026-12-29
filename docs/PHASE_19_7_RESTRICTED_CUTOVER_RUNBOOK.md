# AJA Real Estate (`ajarealventures`) — Phase 19, Stage 19.7 Restricted Cutover Runbook

> **DOCUMENTATION ONLY — DO NOT EXECUTE WITHOUT EXPLICIT `GOV-05` & `DEC-02` AUTHORIZATION**

## 1. Release Scope
- **Included:** Public informational website (`PublicWebsite.tsx`) + sanitized discovery projections (`publicProjection.ts`).
- **Excluded / Disabled:** Booking approvals, payment verification, commission ledger, wallet, settlements, payouts, Chairman administration, and internal CRM.

## 2. Documented Future Commands (Not Executed)
1. `firebase deploy --only firestore:rules,database --project ajarealventures` *(ensure default-deny rules are active first)*
2. `npm run build` *(in `AVR/`)*
3. `firebase deploy --only hosting --project ajarealventures`
4. **Validation:** Verify `https://ajarealventures.web.app` loads over HTTPS with `X-Frame-Options: DENY`, `404` fallback works, and unauthenticated Firestore reads return `PERMISSION_DENIED`.
5. **Rollback:** `firebase hosting:rollback --project ajarealventures`.
