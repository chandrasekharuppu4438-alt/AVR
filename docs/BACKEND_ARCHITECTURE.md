# AJA Real Estate — Backend & Business Services Architecture (Submodule 2.3)

## Current Runtime Reality (Starter Tier Honesty)
- The active workspace currently runs as a **React + Vite SPA** connecting directly to **Firebase Auth** and **Firebase Firestore** via the client SDK, protected by deployed, ESLint-audited `firestore.rules`.
- **No fake Express server or stub financial endpoints** have been added.
- Per platform constraints, **Firebase Admin SDK** operations requiring IAM (server-side Firestore writes, Auth user management, token revocation checks) are **unavailable on Google-hosted Starter Tier projects**.
- **Path to Trusted Backend**: When moving beyond prototype/preview to live money handling, upgrade Firebase project `protean-cairn-24flp` to a standard user-owned GCP project (attaching Cloud Billing) and deploy the Express/Cloud Functions API tier described below using Application Default Credentials (zero service account JSON files).

## Modular Service Boundaries
```text
Trusted Backend Service (Planned post-Starter Tier upgrade)
├── middleware/
│   ├── authMiddleware       # verifyIdToken(bearer) + role claims check
│   ├── rbacGuard            # Enforces RBAC matrix + non-self approval
│   ├── rateLimiter          # Per-IP/UID throttling (strict on financial routes)
│   ├── idempotencyGuard     # Rejects duplicate Idempotency-Key mutations
│   └── errorHandler         # Maps errors to ApiErrorEnvelope
├── modules/
│   ├── bookingsService      # Atomic plot lock + immutable sponsorChainIds
│   ├── paymentsService      # Remittance verification + terminal lock
│   ├── commissionService    # Calls deterministic commissionEngine.ts
│   ├── walletPayoutService  # Double-entry ledger + TDS + UTR recording
│   ├── hierarchyService     # Tree updates + cycle detection
│   ├── promotionService     # Threshold verification + Chairman approval
│   ├── auditService         # Append-only immutable AuditLog writer
│   └── aiGatewayService     # Isolated proxy to Gemini API (read-only)
└── adapters/
    ├── storageAdapter       # Cloud Storage signed URLs (KYC / PDFs)
    ├── paymentGateway       # Razorpay / UPI webhook signature verifier
    └── messagingAdapter     # Email / SMS / WhatsApp providers
```

## Deterministic Financial Engine (Active Today)
Located in `src/lib/commissionEngine.ts` (shared verbatim by future Node.js backend):
- `calculateDifferentialCommission(chain, ratePerSqYd, areaSqYd, collectedRatio, cadrePercentages)`
- Pure deterministic TypeScript — **zero network calls, zero AI involvement**.
- Guarantees:
  1. `allocatedPercent <= 100`
  2. `allocatedAmount + retainedByCompanyAmount === eligiblePool`
  3. `CC === 0%` (excluded from payout pool)
  4. Missing cadres roll up differential spread to next eligible higher cadre
  5. Same-rank upline disabled (`0%`) pending `DEC-01`
  6. Partial payments scale the eligible pool proportionately

## Governance Gates
- **DEC-02**: Written Indian legal, AP RERA, and direct-selling compliance review mandatory before live payout disbursement.
- **DEC-03**: CA sign-off required on TDS section, GST invoicing, and payout cycle.
- **AI Financial Lock**: `AJA_POLICY_FLAGS.aiFinancialApprovalAllowed === false`.
