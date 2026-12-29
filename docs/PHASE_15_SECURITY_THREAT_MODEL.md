# AJA Real Estate (`ajarealventures`) — Phase 15 Security Threat Model

**Scope:** Browser SPA (`ajarealventures.web.app`) ↔ Trusted Financial Backend (`/api/v1/*`) ↔ Cloud Firestore `(default)`  
**Zero-Trust Premise:** The browser is untrusted. All client-supplied roles, amounts, status flags, and commission values are ignored on privileged routes.

---

## 1. Threat Matrix & Mitigations

| ID | Threat / Attack Vector | Impact | Server-Side Mitigation |
|---|---|---|---|
| **TM-01** | **Forged / Expired / Revoked Firebase ID Token** | Unauthorized access to financial endpoints | `admin.auth().verifyIdToken(token, true)` (`checkRevoked = true`) + reject if `decoded.email_verified !== true`. |
| **TM-02** | **Client Role Spoofing (`activeRoleLabel`, `localStorage`, request body `role`)** | Privilege escalation to Chairman/SM | Ignore client role claims; load `/roles/{uid}` and `/workspaces/ws_aja_org/members/{uid}` via Admin SDK, require `status === 'ACTIVE'` and matching `role` + `orgUnitId`/`teamId`. |
| **TM-03** | **Client Price / Amount / Commission Tampering** | Fraudulent payouts or inflated commissions | Re-read `booking.agreementAmount`, `booking.rateColumn`, `booking.areaSqYd`, `booking.sponsorChainIds`, and `payment.amount` from Firestore inside `db.runTransaction`; recompute via `commissionEngine.ts` + `moneyMath.ts`. |
| **TM-04** | **Self-Approval Fraud** | Agent/Manager approves own booking, payment, or payout | Enforce `actor.uid !== target.ownerId` and `actor.memberId !== recipientMemberId` on all approval/verification/payout endpoints. |
| **TM-05** | **Duplicate / Replay Financial Mutations (Double Payout / Double Commission)** | Double-crediting wallets or duplicate payouts | Mandatory `Idempotency-Key` stored atomically in `/workspaces/ws_aja_org/idempotencyKeys/{key}` with request hash + 24h TTL; unique UTR/reference check on `payments` and `payouts`. |
| **TM-06** | **Payment Gateway Webhook Spoofing / Replay** | Fake `VERIFIED` payment triggers commissions | Verify raw-body HMAC-SHA256 signature using constant-time `crypto.timingSafeEqual`, reject timestamps > 5 min old, deduplicate by gateway `eventId`. |
| **TM-07** | **Chairman Club (`CC`) Commission Leakage** | Violates `CC = 0%` business rule | Server-side assertion `rank !== 'CC'` before writing `commissions` / `commissionLedger` / `payouts`; `calculateDifferentialCommission` enforces `CC = 0%`. |
| **TM-08** | **Recruitment-Only Reward Abuse** | Illegal MLM/pyramid payout | Promotion & reward services require verified real estate sales (`countVerifiedPlotSalesForMember`); zero financial payout on recruitment alone. |
| **TM-09** | **Brute-Force / DoS on Financial Routes** | Quota exhaustion or service degradation | Per-UID & per-IP rate limiting (e.g., 20 req/min on financial mutations, 120 req/min general, 30 req/min public) + strict payload schema validation. |
| **TM-10** | **Credential / Secret Leakage** | Full Firebase project compromise | Zero service-account JSON files in Git or `.env.local`. Use Workload Identity / ADC on Cloud Run or Secret Manager / encrypted env vars on Render. |

---

## 2. Admin SDK Least-Privilege & Audit Architecture

- **Service Account Scope:** Grant the backend service account **only** `roles/datastore.user` (Cloud Firestore read/write) and `roles/firebaseauth.viewer` (token revocation / user lookup), **not** `Owner` or `Editor`.
- **Immutable Audit Trail:** Every authenticated success, `403 FORBIDDEN`, idempotency conflict, and financial state transition writes an append-only record to `financialAuditLogs` or `securityAuditLogs` with `requestId`, `actorUid`, `actorRole`, `ipHash`, `entityRef`, `beforeStatus`, `afterStatus`, and `serverTimestamp()`.
- **No AI Financial Authority:** `AJA_POLICY_FLAGS.aiFinancialApprovalAllowed === false` remains enforced; any future AI advisory endpoint is strictly read-only and isolated from financial write services.
