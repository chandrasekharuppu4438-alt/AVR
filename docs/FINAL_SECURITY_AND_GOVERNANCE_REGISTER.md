# AJA Real Estate (`ajarealventures`) — Final Security & Governance Register

## 1. Security Controls Verified
- `firestore.rules` ESLint (`0` errors) + `16/16` Firestore Rules Emulator tests (anonymous denied, `/admins` write-locked, self-promotion denied, client financial writes denied).
- Backend `verifyIdToken(token, true)`, `email_verified === true`, `/roles` + `/members` active membership, anti-self-approval, CORS allowlist, rate limiting (`429`), and raw-body HMAC webhook verification (`501 NOT_CONFIGURED` fail-closed).

## 2. Governance & Statutory Dependency Register

| Dependency | Description | Current Status |
|---|---|---|
| **DEC-01** | Same-rank upline commission policy confirmation (`0%`) | `Pending` (`PENDING_CONFIRMATION`) |
| **DEC-02** | Legal, AP RERA, Direct-Selling & DPDP review + verified company details | `Blocked` |
| **DEC-03** | CA TDS/GST review & independent bank disbursement verification SOP | `Blocked` |
| **DEC-04** | Firebase-First Firestore consolidation | `Resolved` |
| **GOV-04** | First Chairman offline identity verification & Console bootstrap | `Pending` |
| **GOV-05** | Explicit written production deployment authorization | `Blocked` |
