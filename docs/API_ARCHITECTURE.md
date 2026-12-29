# AJA Real Estate — API Architecture & Versioning (Submodule 2.5)

## Versioning & Design Conventions
- **Base Prefix**: `/api/v1/*` (breaking changes introduced under `/api/v2/*`).
- **Authentication**: `Authorization: Bearer <Firebase_ID_Token>`.
- **Idempotency**: `Idempotency-Key: <UUIDv4>` required for all state-changing booking, payment, commission, payout, and hierarchy mutations.
- **Pagination**: Cursor-based (`nextCursor`, default `limit=25`, max `limit=100`).
- **Filtering**: Explicit whitelisted query params (`status`, `ventureId`, `district`, `fromDate`, `toDate`).
- **Rate Limits**: Public `30 rpm`, Authenticated `120 rpm`, Financial Mutations `20 rpm`, AI Gateway `15 rpm`.

## Standard Response & Error Envelopes
```json
// Success
{
  "success": true,
  "data": { ... },
  "meta": { "limit": 25, "nextCursor": null, "requestId": "req_...", "timestamp": "2026-12-28T00:00:00Z" }
}

// Error
{
  "success": false,
  "error": {
    "code": "FORBIDDEN | VALIDATION_ERROR | CONFLICT | POLICY_LOCKED | ...",
    "message": "Human-readable message",
    "requestId": "req_...",
    "timestamp": "2026-12-28T00:00:00Z"
  }
}
```

## Security Boundary Classification
Typed source of truth: `src/lib/apiContract.ts`.

| Boundary | Meaning |
|---|---|
| `DIRECT_FIRESTORE_SAFE` | Safe for authenticated Firebase client SDK guarded by audited `firestore.rules`. |
| `HYBRID_READ_SERVER_WRITE` | Reads safe via rules; writes validated/persisted through trusted server layer in production. |
| `BACKEND_REQUIRED` | **MUST** execute on trusted server backend (Admin SDK / Cloud Functions) — never client-authoritative. |

## 13 Endpoint Domains
1. **`/api/v1/auth`** — Session read (safe) & custom role claims (`BACKEND_REQUIRED`).
2. **`/api/v1/users`** — Private user profile (`/users/{uid}`).
3. **`/api/v1/ventures`** — RERA venture catalogue & registration.
4. **`/api/v1/plots`** — Inventory search & transactional status locks (`BACKEND_REQUIRED`).
5. **`/api/v1/bookings`** — Listing & atomic plot reservation with frozen sponsor chain (`BACKEND_REQUIRED`).
6. **`/api/v1/payments`** — Payment history & verification trigger (`BACKEND_REQUIRED`).
7. **`/api/v1/leads`** — Cross-device CRM leads sync & public intake.
8. **`/api/v1/agents`** — Member directory, KYC status, cadre metadata.
9. **`/api/v1/hierarchy`** — Sponsorship tree read & cycle-checked reassignment (`BACKEND_REQUIRED`).
10. **`/api/v1/commissions`** — Deterministic preview & approval/reversal (`BACKEND_REQUIRED`).
11. **`/api/v1/payouts`** — TDS withholding, KYC gate, UTR disbursement (`BACKEND_REQUIRED`).
12. **`/api/v1/reports`** — Executive inventory mix, 5-column rate exposure, TDS/cash reconciliation.
13. **`/api/v1/ai`** — Isolated advisory AI Gateway (`BACKEND_REQUIRED`, read-only context).

> **Strict Separation Rule**: `/api/v1/ai/*` endpoints MUST NEVER invoke write handlers on `/payments`, `/commissions`, `/payouts`, `/walletTransactions`, or `/promotions`.
