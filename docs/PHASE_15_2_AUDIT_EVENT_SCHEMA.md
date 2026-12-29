# Phase 15, Stage 15.2 — Immutable Audit Event Schema

**Schema Version:** `1.0.0`  
**Collections (aligned with `firestore.rules`):**
- `FINANCIAL` → `/workspaces/{workspaceId}/financialAuditLogs/{eventId}`
- `SECURITY` → `/workspaces/{workspaceId}/securityAuditLogs/{eventId}`

Both collections enforce `allow create, update, delete: if false;` in `firestore.rules` and are written exclusively by the trusted backend via Admin SDK `.create()` (append-only).

---

## 1. Event Record Fields

| Field | Type | Source | Notes |
|---|---|---|---|
| `eventId` | `string` | Server (`evt_<sha256_32>`) | Deterministic hash of `workspaceId + eventType + idempotencyRecordId/correlationId + targetId` for retry safety. |
| `eventType` | `AuditEventType` | Validated enum (17 types) | Covers booking, payment, commission, wallet, settlement, payout, auth denial, and idempotency events. |
| `category` | `'FINANCIAL' \| 'SECURITY'` | Validated enum | Routes to `financialAuditLogs` or `securityAuditLogs`. |
| `actorUid` | `string` | Verified token `uid` | Never trusted from client body. |
| `actorRole` | `TrustedOrgRole \| 'SYSTEM' \| 'UNAUTHENTICATED'` | Server membership | Resolved from `/roles/{uid}` + `/members/{uid}`. |
| `workspaceId` | `string` | Server config | Scoped to `ws_aja_org`. |
| `targetType` / `targetId` | `string` | Validated input | Target entity reference. |
| `action` / `outcome` | `string` / `AuditOutcome` | Validated enum | `ALLOWED`, `DENIED`, `FAILED`, `REPLAYED`, `CONFLICT`. |
| `timestamp` | `FieldValue.serverTimestamp()` | Firestore server | Never client clock. |
| `correlationId` | `string` | `correlationIdMiddleware` | Propagated across logs, responses, and audits. |
| `idempotencyRecordId` | `string?` | `IdempotencyContext` | Optional link to idempotency digest. |
| `metadata` | `Record<string, primitive>` | `sanitizeAuditMetadata` | Max 20 keys; rejects `password`, `token`, `secret`, `aadhaar`, `pan`, `cvv`, `bankAccount`, and secret regexes. |
| `schemaVersion` | `'1.0.0'` | Constant | Versioned schema marker. |

---

## 2. Immutability Guarantees
- `createAuditService` exposes **only** `recordAuditEvent(...)` — no update or delete methods exist.
- `createFirestoreAuditStore` uses `.create()` exclusively; duplicate `eventId` returns `ALREADY_EXISTS` (or throws `409 CONFLICT` when `rejectDuplicate: true`) without overwriting existing events.
