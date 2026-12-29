# Phase 15, Stage 15.2 — Idempotency Architecture & Transaction Design

**Collection:** `/workspaces/{workspaceId}/idempotencyKeys/{recordId}` (default-deny to browser clients; Admin SDK only)

---

## 1. Key Validation & Deterministic Hashing
- **Header:** `Idempotency-Key` (required on all state-changing financial routes).
- **Validation (`validateIdempotencyKey`):** Non-blank string, max length `128`, charset `^[a-zA-Z0-9_.:-]+$`.
- **Record ID (`computeIdempotencyRecordId`):** SHA-256 digest of `actorUid|workspaceId|operationScope|idempotencyKey`. Raw keys are never used as document IDs, and cross-user / cross-operation / cross-workspace reuse is strictly isolated.
- **Request Fingerprint (`computeRequestFingerprint`):** SHA-256 digest of `METHOD:/normalized/route|actorUid|canonicalJson(payload)` (recursively sorted keys). Client-supplied `actorUid` in JSON bodies is ignored in favor of `req.orgMember.uid`.

---

## 2. Lifecycle & State Machine

```text
  [None] ──(reserveIdempotencyKey in db.runTransaction)──> IN_PROGRESS
                                                               │
                 ┌──────────────────(2xx response)─────────────┤
                 ▼                                             ▼ (5xx / error)
             COMPLETED                                  FAILED_RETRYABLE
   (Replays stored response even                      (Next retry transitions
    after TTL expiry; 409 on                          back to IN_PROGRESS with
    different payload fingerprint)                     incremented attemptCount)
```

- **Concurrent Requests:** `db.runTransaction` serializes simultaneous reservations; only one request acquires `IN_PROGRESS`, while concurrent duplicates receive `409 CONFLICT` (`IN_PROGRESS_CONFLICT`).
- **Stale Lock Recovery:** If an `IN_PROGRESS` record exceeds `DEFAULT_IN_PROGRESS_LOCK_MS` (2 minutes) without completing, a subsequent retry safely re-acquires the lock.
- **Stage 15.3/15.4 Transaction Pattern:** Future financial handlers will execute business writes and `tx.update(idempotencyRef, { status: 'COMPLETED', ... })` inside a single atomic `db.runTransaction(...)` with zero external API calls inside the transaction callback.
