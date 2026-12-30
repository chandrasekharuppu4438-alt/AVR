# PHASE 36.1B — REDIS DISTRIBUTED RATE LIMITING IMPLEMENTATION DESIGN

**Project:** AJA Real Estate (`ajarealventures` — Firebase Spark Free)  
**Repository:** `AVR`  
**Branch / Verified Baseline SHA:** `main` @ `f1eb9a480cfc1c0664a6314dfd00c351fc54953b`  
**Revision:** `1.1` (Updated in **Phase 36.1B.1 — Redis Design Review Corrections**)  
**Reference Investigation:** `docs/PHASE_36_0_DISTRIBUTED_RATE_LIMITING_INVESTIGATION.md`  
**Governance Blocker Addressed (Design Review Only):** `OPS-01` (`docs/PHASE_35_2_GOVERNANCE_EVIDENCE_TRACKING_REGISTER.md`)  
**Mode:** Strictly documentation-only design review. **Zero source files, tests, `package.json`, lockfiles, cloud resources, or deployments were modified.**

---

## 1. Current Repository Architecture (Verified Baseline)

### 1.1 Existing Rate Limiting & Request Pipeline
Verified across `backend/src/`:

| Component | Current Implementation & Exact Behavior |
| :--- | :--- |
| `backend/src/middleware/rateLimitMiddleware.ts` | Exports `RateLimitDecision`, async `RateLimitStore` (`consume(key, windowMs, maxRequests)`), `InMemoryRateLimitStore` (fixed-window `Map<string, WindowBucket>`, lazy eviction when `buckets.size > 10_000`), and `createRateLimitMiddleware({ windowMs, maxRequests, store? })`. Emits `X-RateLimit-Limit` and `X-RateLimit-Remaining`, rejects excess traffic with `ApiError(429, 'RATE_LIMITED', ...)`, and fails closed with `ApiError(500, 'INTERNAL_ERROR', 'Rate limiter verification failed.')` on store errors. |
| `backend/src/app.ts` | `AppDependencies` (L35–L50) does **not** include `rateLimitStore?: RateLimitStore`. `createApp()` mounts `createRateLimitMiddleware({ windowMs, maxRequests })` globally at L62–L67 **before** route-level `authenticate` middleware. `app.set('trust proxy', ...)` is not set. Mounts `/health`, `/api/v1/health`, `/api/v1/auth/session`, `/api/v1/admin/status`, `/api/v1/bookings`, `/api/v1/payments`, `/api/v1/webhooks/payments/:provider`, `/api/v1/commissions`, `/api/v1/wallets`, `/api/v1/settlements`, `/api/v1/payouts`, 404 fallback, and `errorHandler`. |
| `backend/src/middleware/authMiddleware.ts` | Verifies `Authorization: Bearer <token>` via `verifyIdToken(token, true)` (`checkRevoked = true`), enforces `decoded.email_verified === true` (returns `403 FORBIDDEN` otherwise), and attaches `req.authUser = { uid, email, emailVerified: true }`. |
| `backend/src/middleware/securityMiddleware.ts` | Sets security headers (`nosniff`, `DENY`, `no-store`) and strict origin allowlist CORS. Currently exposes only `X-Correlation-Id, X-Idempotency-Replayed` via `Access-Control-Expose-Headers`. |
| `backend/src/middleware/requestLogger.ts` | Emits single-line JSON logs (`level`, `correlationId`, `method`, `path`, `statusCode`, `durationMs`) when `NODE_ENV !== 'test'`, never logging `Authorization`, cookies, PII, or request bodies. |
| `backend/src/middleware/errorHandler.ts` | Formats `ApiError` into `{ success: false, error: { code, message, requestId, timestamp } }` and masks non-`ApiError` messages in `NODE_ENV === 'production'`. |
| `backend/src/config/env.ts` & `backend/.env.example` | Validates `NODE_ENV`, `PORT`, `FIREBASE_PROJECT_ID`, `FIRESTORE_DATABASE_ID`, `ORG_WORKSPACE_ID`, `ALLOWED_CORS_ORIGINS`, `RATE_LIMIT_WINDOW_MS` (`>= 1000`), and `RATE_LIMIT_MAX_REQUESTS` (`>= 1`). No Redis or `trust proxy` env vars exist yet. |
| `backend/src/server.ts` | Instantiates Firebase Admin + Firestore stores, calls `createApp(...)`, listens on `config.port`, and shuts down HTTP server on `SIGTERM`/`SIGINT` (`server.close(() => process.exit(0))`). No Redis client init or shutdown hook exists. |
| Existing Tests (`stage15_2Integration.test.ts`, `phase30E2E.emulator.test.ts`, `backendFoundation.test.ts`) | `stage15_2Integration.test.ts` explicitly expects `HTTP 429` on `/health` after exhausting `rateLimitMaxRequests: 5`. All 6 backend test suites construct `BackendEnvConfig` object literals directly without Redis fields. |

### 1.2 Architectural Constraints (Firebase Spark & Hosting)
- **Firebase Plan:** Strictly **Spark Free** (`ajarealventures`, Firestore `(default)`, Storage disabled, Realtime Database locked deny-all). No Blaze upgrade or paid Redis provisioning is permitted without signed `GOV-05` Path B approval.
- **Hosting Model:** Frontend static bundle deploys to Firebase Hosting (`dist/`); trusted Node.js 22 Express backend is designed for standalone container hosting (e.g., Cloud Run / Render) behind an HTTPS reverse proxy/load balancer.
- **Financial Invariants:** `commissionEngine.ts`, `moneyMath.ts`, `firestore.rules`, and all backend financial services remain completely untouched by rate-limiting work.

---

## 2. Proposed Distributed Rate-Limiting Architecture

### 2.1 High-Level Design Principles
1. **Clean Store Abstraction (`RateLimitStore` + `RedisScriptClient`):** Decouple rate-limiting logic (`RedisRateLimitStore`) from the concrete Redis npm driver (`ioredis`) via a 3-method `RedisScriptClient` interface (`eval`, `ping`, `quit`).
2. **Atomic Server-Side Lua Execution:** Execute `INCR` + `PEXPIRE` + `PTTL < 0` self-healing in a single atomic Redis Lua round-trip — eliminating non-expiring lockout keys and race over-admission.
3. **Strict Path Isolation (Public Webhooks vs. Authenticated API Routes):** Mount public payment webhooks (`POST /api/v1/webhooks/payments/:provider`) on a dedicated IP-only middleware path that preserves HMAC verification and Firestore replay protection without ever entering Firebase `authenticate` or verified-UID rate limiting; mount authenticated `/api/v1/*` routes on a separate authenticated middleware path that applies verified-UID limiting strictly after `authenticate`.
4. **Liveness vs. Readiness Probe Separation:** Register `GET /health/live` and `GET /health/ready` **before** all Redis-dependent middleware; keep `GET /health/live` zero-dependency (always `200`, preventing crash-loops during Redis outages) while `GET /health/ready` enforces a bounded Redis `ping()` timeout (`<= 500ms`) and returns `503` without exposing any connection metadata; keep existing `GET /health` and `GET /api/v1/health` backward-compatible with `stage15_2Integration.test.ts`.
5. **Deterministic Redis Lifecycle, Bounded Timeouts & No Silent Fallback:** Enforce bounded connection (`2000ms`) and command (`500ms`) timeouts, disable offline command queueing (`enableOfflineQueue: false`), fail closed (`HTTP 500`) on protected routes during outages, reconnect automatically in-process without container restarts, and **never** silently fall back to `InMemoryRateLimitStore` in `staging` or `production`.
6. **Zero-Friction Dev & CI Mode:** Only in explicit `development` and `test` environments does `RATE_LIMIT_STORE` default to `'memory'` (`InMemoryRateLimitStore`), keeping all existing `200+` unit and emulator tests fast and self-contained without requiring an external Redis daemon.

---

## 3. Interface Definitions & Atomic Lua Specification

### 3.1 Extended `RateLimitStore` & `RedisScriptClient` Interfaces
```ts
// backend/src/middleware/rateLimitMiddleware.ts (backward-compatible extension)
export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
}

export interface RateLimitStore {
  consume(
    key: string,
    windowMs: number,
    maxRequests: number
  ): Promise<RateLimitDecision> | RateLimitDecision;
  ping?(): Promise<boolean>;
  close?(): Promise<void>;
}

export type RateLimitKeyMode = 'ip' | 'verified-uid';
```

```ts
// backend/src/middleware/redisRateLimitStore.ts (proposed new module)
export interface RedisScriptClient {
  eval(
    script: string,
    numKeys: number,
    ...args: Array<string | number>
  ): Promise<unknown>;
  ping(): Promise<string>;
  quit(): Promise<string | void>;
}

export interface RedisRateLimitStoreOptions {
  client: RedisScriptClient;
  keyPrefix: string; // e.g., "aja:rl:production:ws_aja_org"
}
```

### 3.2 Atomic Lua Script (Single Round-Trip, Self-Healing Expiry)
```lua
-- KEYS[1] = namespaced counter key
-- ARGV[1] = windowMs (positive integer milliseconds)
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[1]))
end
local pttl = redis.call('PTTL', KEYS[1])
if pttl < 0 then
  redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[1]))
  pttl = tonumber(ARGV[1])
end
return { current, pttl }
```

**Return Validation & Mapping:**
- Validate Redis reply is a 2-element numeric tuple `[current, pttl]` with finite `current >= 1` and `pttl >= 0`; throw an Error on malformed replies so middleware fails closed (`500`).
- `allowed = current <= maxRequests`
- `remaining = Math.max(0, maxRequests - current)`
- `resetAtMs = Date.now() + pttl`
- Key format: `${keyPrefix}:${key}` (e.g. `aja:rl:production:ws_aja_org:ip:203.0.113.10` or `aja:rl:production:ws_aja_org:uid:firebaseUid123`), with key component sanitized (`[^a-zA-Z0-9._:-]` stripped/truncated to `<= 128` chars to prevent key-injection or oversized-key attacks).

### 3.3 Updated `AppDependencies` (Backward-Compatible)
```ts
// backend/src/app.ts
export interface AppDependencies {
  config: BackendEnvConfig;
  verifyIdToken: TokenVerifier;
  resolveMembership: MembershipResolver;
  rateLimitStore?: RateLimitStore; // NEW — defaults to InMemoryRateLimitStore when omitted
  idempotencyStore?: IdempotencyStore;
  // ...existing services unchanged
}
```

---

## 4. Middleware Execution Sequence, Webhook Isolation & Route Mounting Order

```text
Incoming HTTP Request
  │
  ├─► [0] Express `trust proxy` = config.trustProxyHops (default 0 locally; 1 behind single Cloud LB)
  ├─► [1] correlationIdMiddleware            (assigns/validates X-Correlation-Id)
  ├─► [2] requestLogger                      (structured JSON log; zero secrets/PII)
  ├─► [3] securityHeadersMiddleware          (nosniff, DENY, no-store)
  │
  ├─► [4] GET /health/live                   ◄── REGISTERED BEFORE ALL REDIS MIDDLEWARE
  │                                              Zero external I/O; always HTTP 200 { status: "ALIVE" }
  ├─► [5] GET /health/ready                  ◄── REGISTERED BEFORE ALL REDIS MIDDLEWARE
  │                                              Bounded Redis ping() (<= 500ms); HTTP 200 or 503;
  │                                              ZERO Redis URL, hostname, port, or credential output
  │
  ├─► [6] createCorsMiddleware               (strict origin allowlist + exposes X-RateLimit-* & Retry-After)
  ├─► [7] express.json({ limit: '64kb', verify: captureRawBody })
  │                                          (captures Buffer rawBody required for webhook HMAC)
  │
  ├─► PATH A — Backward-Compatible Health Endpoints (stage15_2Integration.test.ts preserved)
  │     └─► GET /health & GET /api/v1/health
  │           ├─► [A1] preAuthIpRateLimitMiddleware (mode: 'ip', shared RateLimitStore)
  │           └─► [A2] healthPayload() (non-sensitive metadata only; preserves 429 test expectation)
  │
  ├─► PATH B — Isolated Public Payment Webhook Router (NO Firebase auth, NO UID rate limit)
  │     └─► POST /api/v1/webhooks/payments/:provider
  │           ├─► [B1] webhookIpRateLimitMiddleware (mode: 'ip', bucket prefix 'webhook-ip:<ip>',
  │           │        shared RateLimitStore, fail-closed HTTP 500 on Redis error/timeout)
  │           ├─► [B2] validateWebhookProvider      (allowlisted provider check)
  │           ├─► [B3] verifyWebhookSignatureAndTimestamp (HMAC-SHA256 over rawBody + timestamp window)
  │           ├─► [B4] validateWebhookPayload       (strict schema validation)
  │           └─► [B5] webhookReplayStore.claimAndProcessWebhook
  │                    (Firestore atomic tx.getAll() replay protection — unchanged)
  │
  ├─► PATH C — Authenticated Enterprise API Router (/api/v1/*)
  │     (/auth/session, /admin/status, /bookings, /payments, /commissions, /wallets, /settlements, /payouts)
  │     ├─► [C1] preAuthIpRateLimitMiddleware       (mode: 'ip', coarse ingress DoS guard, fail-closed 500)
  │     ├─► [C2] authenticate                       (verifyIdToken(token, true) + email_verified === true)
  │     ├─► [C3] postAuthUidRateLimitMiddleware     (mode: 'verified-uid', key = 'uid:' + req.authUser.uid,
  │     │                                            shared RateLimitStore, fail-closed 500)
  │     ├─► [C4] requireOrgMember                   (verifies Firestore /roles/{uid} & workspace membership)
  │     ├─► [C5] requireIdempotency                 (on state-changing routes)
  │     └─► [C6] Route Controller / Service
  │
  └─► 404 Handler ─► errorHandler
```

### 4.1 Webhook Isolation Guarantees (Phase 36.1B.1 Refinement)
- **Dedicated Router Separation:** `POST /api/v1/webhooks/payments/:provider` is mounted on its own isolated `webhookRouter` (or dedicated route chain before the authenticated `v1AuthRouter`) so authenticated middleware (`authenticate`, `postAuthUidRateLimitMiddleware`, `requireOrgMember`) can **never** accidentally intercept or break payment gateway callbacks.
- **IP-Only Rate Limiting on Webhooks:** Webhooks carry provider HMAC headers rather than Firebase Bearer tokens. They are restricted strictly by trusted proxy-resolved IP (`webhook-ip:<ip>`) using `keyMode: 'ip'`. They never look up or create `uid:*` buckets and never trust any user/customer ID inside the unverified webhook body.
- **Zero Weakening of Payment Security:** The existing verification chain in `backend/src/app.ts` (`rawBody` capture → `validateWebhookProvider` → `verifyWebhookSignatureAndTimestamp` → `validateWebhookPayload` → `webhookReplayStore.claimAndProcessWebhook` with Phase 34C atomic `tx.getAll()`) remains completely intact. During a Redis outage, `[B1]` fails closed with `HTTP 500`, causing legitimate payment providers to retry via standard webhook backoff while preventing unthrottled flood bypass.
- **Verified-UID Limiting Strictly on Authenticated Routes:** Path C mounts `postAuthUidRateLimitMiddleware` strictly **after** `authenticate`. If `req.authUser?.emailVerified !== true` or `req.authUser?.uid` is missing, the middleware rejects closed (`401`/`500`) and never reads any UID from headers, query parameters, or request bodies.

### 4.2 Health Check & Proxy Guarantees
1. **`/health/live` and `/health/ready` registered BEFORE Redis middleware:** Neither liveness nor readiness probes traverse `preAuthIpRateLimitMiddleware`, preventing Redis outages from causing liveness restart loops and preventing probe traffic from consuming API rate-limit quotas.
2. **Backward-Compatible `/health` & `/api/v1/health`:** Both routes remain attached to `preAuthIpRateLimitMiddleware`, preserving the existing `stage15_2Integration.test.ts` assertion that `/health` returns `HTTP 429` once `rateLimitMaxRequests` is exceeded.
3. **Strict `trust proxy` Bounds:** `app.set('trust proxy', config.trustProxyHops ?? 0)` ensures `req.ip` ignores spoofed `X-Forwarded-For` headers locally (`0`) and strips only the exact single load-balancer hop (`1`) in Cloud Run / Render. `trust proxy = true` is explicitly forbidden.

---

## 5. File-by-File Implementation Plan (For Future Authorized Phase 36.1C)

| # | File | Action | Exact Planned Changes |
| :---: | :--- | :--- | :--- |
| **1** | `backend/package.json` & `backend/package-lock.json` | Modify (requires dependency approval) | Add `ioredis` (`^6.2.0` — see verified Node 22 / `NodeNext` analysis in Section 9) to `dependencies` (zero frontend changes; zero changes to root `package.json`). |
| **2** | `backend/src/config/env.ts` | Modify | Add optional fields to `BackendEnvConfig` (keeping existing test literals valid): `rateLimitStore?: 'memory' \| 'redis'`, `redisUrl?: string`, `redisKeyPrefix?: string`, `redisConnectTimeoutMs?: number`, `redisCommandTimeoutMs?: number`, `redisReadyPingTimeoutMs?: number`, `redisRequireReadyOnStartup?: boolean`, `redisTlsCaBase64?: string`, `trustProxyHops?: number`. Enforce strict validation in `parseBackendEnv` (fail fast if `RATE_LIMIT_STORE=redis` without valid `REDIS_URL`; reject plaintext `redis://` in `staging`/`production`; never allow silent fallback to `memory` when `RATE_LIMIT_STORE=redis`; never include `REDIS_URL` in thrown error messages). |
| **3** | `backend/.env.example` | Modify | Document placeholder-only vars (`RATE_LIMIT_STORE="memory"`, `REDIS_URL=""`, `REDIS_KEY_PREFIX="aja:rl"`, `REDIS_CONNECT_TIMEOUT_MS="2000"`, `REDIS_COMMAND_TIMEOUT_MS="500"`, `REDIS_READY_PING_TIMEOUT_MS="500"`, `REDIS_REQUIRE_READY_ON_STARTUP="true"`, `TRUST_PROXY_HOPS="0"`). Zero real secrets. |
| **4** | `backend/src/middleware/redisRateLimitStore.ts` | Create | Implement `RedisRateLimitStore` (`consume`, `ping` with bounded timeout guard, `close`), atomic Lua script, strict reply validation, and key sanitization. |
| **5** | `backend/src/config/redisClient.ts` | Create | Thin factory wrapping `import { Redis } from 'ioredis'` (ESM `NodeNext`-safe named import) with `connectTimeout: 2000`, `commandTimeout: 500`, `maxRetriesPerRequest: 0`, `enableOfflineQueue: false`, `enableReadyCheck: true`, mandatory TLS (`rejectUnauthorized: true`, optional pinned CA), capped reconnect `retryStrategy`, and redacted error logging (never logs URL/password/hostname). |
| **6** | `backend/src/middleware/rateLimitMiddleware.ts` | Modify | Add `ping?(timeoutMs?: number)`/`close?()` to `RateLimitStore`, add `keyMode?: 'ip' \| 'verified-uid'` and optional `keyNamespace?: string` (e.g., `'webhook-ip'` for webhooks vs `'ip'`/`'uid'` for APIs), emit `X-RateLimit-Reset` & `Retry-After` (on `429`), and emit sanitized structured JSON error log (`RATE_LIMIT_STORE_FAILURE`) on fail-closed `500`. |
| **7** | `backend/src/middleware/securityMiddleware.ts` | Modify | Append `X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After` to `Access-Control-Expose-Headers`. |
| **8** | `backend/src/app.ts` | Modify | Add `rateLimitStore?: RateLimitStore` to `AppDependencies`, configure `app.set('trust proxy', config.trustProxyHops ?? 0)`, register `/health/live` & `/health/ready` (bounded `ping()` timeout `<= 500ms`, zero connection detail leakage) **before** Redis middleware, split isolated `webhookRouter` (IP-only limiter + HMAC + replay) from authenticated `v1` routes (IP guard → `authenticate` → verified-UID limiter), and keep `/health` & `/api/v1/health` backward-compatible with `stage15_2Integration.test.ts`. |
| **9** | `backend/src/server.ts` | Modify | Construct `RedisRateLimitStore` when `config.rateLimitStore === 'redis'` (never silently falling back to `InMemoryRateLimitStore` in `staging`/`production`), perform startup readiness verification per `REDIS_REQUIRE_READY_ON_STARTUP` policy, pass store into `createApp`, and invoke `await rateLimitStore.close?.()` cleanly during `SIGTERM`/`SIGINT` graceful shutdown before `process.exit(0)`. |
| **10** | `backend/tests/redisRateLimit.test.ts` | Create | Implement all 7 Phase 36.0 scenarios (`RL-1`–`RL-7`, including in-process recovery without app restart) plus `RL-8`–`RL-13`: verified-UID isolation, `trust proxy` spoof rejection, env/TLS validation, webhook isolation, startup Redis failure (no silent fallback), and health endpoint behavior during Redis outage. |
| **11** | `backend/package.json` (`test` script) | Modify | Wire `tests/redisRateLimit.test.ts` into `backend` `npm test` (runs automatically in CI without needing live Redis!). |

*Explicitly untouched:* `src/lib/commissionEngine.ts`, `src/lib/finance/moneyMath.ts`, `backend/src/commission/*`, `backend/src/settlement/*`, `backend/src/payout/*`, `backend/src/booking/*`, `backend/src/payment/*`, `firestore.rules`, `database.rules.json`, `firebase.json`.

---

## 6. Environment Variable Specifications (Placeholders Only)

| Variable | Type / Allowed Values | Default (`dev`/`test`) | Production Requirement (`staging`/`production`) | Validation & Redaction Rules |
| :--- | :--- | :--- | :--- | :--- |
| `RATE_LIMIT_STORE` | `'memory'` \| `'redis'` | `'memory'` | `'redis'` (recommended for `>= 2` instances; fail-fast warning/error if misconfigured) | Reject unknown values |
| `RATE_LIMIT_WINDOW_MS` | Integer `>= 1000` | `60000` | `60000` (existing) | Existing validation preserved |
| `RATE_LIMIT_MAX_REQUESTS` | Integer `>= 1` | `120` | Per policy (existing) | Existing validation preserved |
| `RATE_LIMIT_UID_MAX_REQUESTS` | Integer `>= 1` *(optional)* | Equals `RATE_LIMIT_MAX_REQUESTS` | Tunable per-UID cap (optional override) | Positive integer if supplied |
| `REDIS_URL` | `rediss://[user]:[pass]@host:port[/db]` | `""` (unused in `memory` mode) | **Required** via **GCP Secret Manager** runtime injection; must use **`rediss://`** (TLS) | **NEVER log or echo `REDIS_URL`** in stdout, stderr, or error messages; parse with `new URL()` and validate protocol only |
| `REDIS_KEY_PREFIX` | `/^[a-zA-Z0-9:_-]{1,64}$/` | `'aja:rl'` | `'aja:rl'` (combined with `nodeEnv` + `orgWorkspaceId`) | Prevents cross-environment key collisions |
| `REDIS_CONNECT_TIMEOUT_MS` | Integer `500..10000` | `2000` | `2000` | Bounds TCP/TLS handshake during startup and reconnect |
| `REDIS_COMMAND_TIMEOUT_MS` | Integer `100..5000` | `500` | `500` | Bounds every Redis command (`EVAL`, `PING`); prevents hung Express handlers |
| `REDIS_READY_PING_TIMEOUT_MS` | Integer `100..2000` | `500` | `500` | Explicit upper bound on `/health/ready` `ping()` via `Promise.race` + timer cleanup |
| `REDIS_REQUIRE_READY_ON_STARTUP` | `'true'` \| `'false'` | `'true'` | `'true'` (fail-fast deploy protection) | When `'true'`, startup requires initial bounded `ping()` to succeed; even if `'false'`, **never** falls back to in-memory store |
| `REDIS_TLS_CA_BASE64` | Optional base64 PEM CA cert | `""` | Optional when GCP Memorystore In-Transit Encryption uses Google-managed CA cert | Decoded in memory only; never logged |
| `TRUST_PROXY_HOPS` | Integer `0..5` | `0` | `1` (single Cloud Run / HTTPS LB hop) | Never accept `true` (trust-all) to block `X-Forwarded-For` spoofing |

---

## 7. Error-Handling, Logging & Graceful Lifecycle Design

### 7.1 Error Handling Matrix
| Condition | HTTP Status | Error Code | Response Message | Underlying Route Executed? | Structured Log Event |
| :--- | :---: | :--- | :--- | :---: | :--- |
| Within quota | Route status | N/A | Normal response + `X-RateLimit-*` | Yes | Normal `requestLogger` |
| Quota exceeded | `429` | `RATE_LIMITED` | `Too many requests. Please wait before retrying.` (+ `Retry-After`) | **NO** | `statusCode: 429` |
| Redis disconnect / timeout / Lua reply error on `/api/v1/*` | **`500`** | `INTERNAL_ERROR` | `Rate limiter verification failed.` | **NO (Fail-Closed)** | `level: "error"`, `event: "RATE_LIMIT_STORE_FAILURE"`, `correlationId`, `errorName` *(no URL/secrets)* |
| Redis down during `GET /health/live` | **`200`** | N/A | `{ status: "ALIVE" }` | Liveness only | Normal |
| Redis down during `GET /health/ready` | **`503`** | `NOT_CONFIGURED` / degraded | `{ ready: false, rateLimitStore: "degraded" }` | Readiness only | `statusCode: 503` |
| Missing/unverified `req.authUser` in UID limiter | `401` / `500` | `UNAUTHENTICATED` / `INTERNAL_ERROR` | Rejects without trusting body/headers | **NO** | Sanitized error |

### 7.2 Redis Lifecycle, Startup Behavior, Reconnect & Recovery (Phase 36.1B.1 Refinement)

1. **Strict Prohibition on Silent Fallback in `staging` and `production`:**
   - When `RATE_LIMIT_STORE=redis` is configured, the backend MUST **never** catch a Redis configuration or connection error and silently substitute `InMemoryRateLimitStore`.
   - Furthermore, in `staging` or `production`, `parseBackendEnv` should warn or reject misconfigured `RATE_LIMIT_STORE=redis` missing a valid `rediss://` URL before the HTTP server binds. In-memory limiting is allowed only when explicitly configured (`RATE_LIMIT_STORE=memory` in `development`/`test` or during an explicit single-instance emergency rollback per Section 11).

2. **Deterministic Startup Behavior When Redis Is Unavailable:**
   - **Invalid Configuration / Non-TLS URL (`staging`/`production`):** `parseBackendEnv` throws immediately with a sanitized error (zero URL/secret leakage) and exits non-zero before binding the HTTP port.
   - **Valid `rediss://` URL, Redis Unreachable at Boot:**
     - **Default (`REDIS_REQUIRE_READY_ON_STARTUP=true` — Recommended for `staging`/`production`):** `server.ts` invokes `await rateLimitStore.ping(config.redisConnectTimeoutMs)` before calling `app.listen()`. If Redis does not answer within `REDIS_CONNECT_TIMEOUT_MS` (`2000ms`), `server.ts` logs a sanitized `REDIS_STARTUP_UNAVAILABLE` event, calls `await rateLimitStore.close()`, and exits with code `1`. This causes Cloud Run / container orchestrators to reject a broken rollout and preserve the previous healthy revision instead of serving degraded traffic.
     - **Optional Degraded-Boot Mode (`REDIS_REQUIRE_READY_ON_STARTUP=false`):** If an operator explicitly enables degraded boot for maintenance windows, the server binds its HTTP port with `RedisRateLimitStore` attached (still **zero** fallback to `InMemoryRateLimitStore`). While Redis remains unreachable, `GET /health/live` returns `200`, `GET /health/ready` returns `503` within `<= 500ms`, and **all protected routes (Paths A, B, and C) fail closed with `HTTP 500`** until background reconnection succeeds.

3. **Bounded Timeouts & Fail-Closed Runtime Semantics:**
   - `connectTimeout: 2000` (ms): bounds TCP + TLS handshake attempts.
   - `commandTimeout: 500` (ms): bounds every `EVAL` and `PING` command; rejects on timeout so Express returns `HTTP 500` promptly instead of exhausting worker sockets.
   - `enableOfflineQueue: false`: commands issued while disconnected reject immediately rather than buffering unbounded promises in memory.
   - `maxRetriesPerRequest: 0`: prevents per-request retry amplification inside a single HTTP call (combined with `enableOfflineQueue: false` and `commandTimeout: 500`, each protected request fails closed in `<= 500ms` during an outage).
   - **Readiness Bounded Guard:** `GET /health/ready` wraps `rateLimitStore.ping()` in a `Promise.race` timeout (`config.redisReadyPingTimeoutMs ?? 500` ms) with explicit `clearTimeout` cleanup so even a stalled TCP socket cannot hang readiness probes. The `503` response returns only `{ success: false, error: { code: "NOT_CONFIGURED", message: "Service readiness check failed." }, data: { ready: false, rateLimitStore: "degraded" } }` — **never** exposing Redis URLs, hostnames, ports, usernames, passwords, TLS details, or raw driver error messages.

4. **Automatic Reconnection & In-Process Recovery (No Restart Required):**
   - `retryStrategy(times)`: capped exponential/linear backoff `Math.min(times * 200, 2000)` ms. It **never** returns `null`, ensuring `ioredis` continues reconnecting in the background across multi-minute Redis restarts or Memorystore failovers.
   - `enableReadyCheck: true`: marks the connection ready only after Redis responds to `INFO`/`PING` post-reconnect (avoiding `LOADING` errors during Redis recovery).
   - Once Redis recovers, the existing `RedisRateLimitStore` and Express instance resume `200`/`429` enforcement and `GET /health/ready` transitions back from `503` to `200` **automatically without restarting the application process**.

5. **Graceful Shutdown (`server.ts`):**
   - On `SIGTERM`/`SIGINT`, stop accepting new HTTP requests (`server.close(...)`), then invoke `await rateLimitStore.close?.()` (bounded by a `3000ms` shutdown guard; falling back to `disconnect()` if `quit()` hangs during an outage) before `process.exit(0)`.

6. **Development & CI Without Redis:**
   - Default `RATE_LIMIT_STORE=memory` in `development`/`test` requires zero external services. CI continues running `npm test` (including `redisRateLimit.test.ts` backed by a faithful atomic Lua/TTL test double and fault-injection hooks) cleanly on `ubuntu-latest` with zero Docker/Redis overhead, while optionally supporting a live Redis test run when `REDIS_TEST_URL` is explicitly set.

---

## 8. Comprehensive Test Matrix (All 7 Phase 36.0 Scenarios + Security Extensions)

| Test ID | Scenario | Test Architecture | Exact Assertions |
| :---: | :--- | :--- | :--- |
| **RL-1** | Normal requests | Express app + `RedisRateLimitStore` (`maxRequests=5, windowMs=2000`) | Requests `1..5` return `200`; `X-RateLimit-Limit=5`; `X-RateLimit-Remaining` = `4,3,2,1,0`; `X-RateLimit-Reset` present |
| **RL-2** | Threshold exceeded | Request `#6` in same window | `HTTP 429`, `error.code === 'RATE_LIMITED'`, `X-RateLimit-Remaining=0`, `Retry-After >= 1`, downstream handler call count unchanged |
| **RL-3** | Concurrent requests | `Promise.all` of `20` simultaneous requests (`maxRequests=5`) | Exactly `5` succeed (`200`), exactly `15` return `429`, `0` return `500`, zero race over-admission |
| **RL-4** | Two simulated backend instances | **Two separate Express servers** (`appA`, `appB`) on distinct localhost ports sharing one `RedisRateLimitStore` (`maxRequests=5`) | `3` to `appA` + `2` to `appB` succeed; next request to `appA` AND next request to `appB` both return `429` |
| **RL-5** | Counter expiration | Short `windowMs=300` (or injected clock), exhaust `maxRequests=3`, verify `429`, advance/wait `> 300ms`, send request `#5` | Key expires via `PEXPIRE`; request `#5` returns `200` with `X-RateLimit-Remaining=2` |
| **RL-6** | Redis connection failure (fail-closed) | Fault-inject `ECONNREFUSED` / timeout on `client.eval` during protected `/api/v1/*` request | Returns `HTTP 500` (`INTERNAL_ERROR`), downstream financial route NOT invoked, zero credentials in logs, `/health/live` still returns `200`, `/health/ready` returns `503` |
| **RL-7** | Recovery after Redis outage **(no app restart)** | Inject Redis outage (confirm `500` on protected API + `503` on `/health/ready`), then clear fault on the **same running `appA`/`appB` and `RedisRateLimitStore` instances without restarting** | Immediate in-process recovery to `200`, accurate remaining counts, `/health/ready` transitions `503 -> 200`, subsequent limit breach returns `429` |
| **RL-8** | Post-auth verified UID isolation | Two authenticated users (`chair_1`, `ag_1`) behind the same IP calling `/api/v1/auth/session` | User 1 exhausting UID quota (`429`) does NOT block User 2 (`200`); unverified token returns `403` and never creates a UID bucket |
| **RL-9** | `trust proxy` spoofing protection | `trustProxyHops=0` with spoofed rotating `X-Forwarded-For` headers | Rotating `X-Forwarded-For` headers are ignored; client still hits `429` on actual socket IP |
| **RL-10** | Env validation & TLS enforcement | `parseBackendEnv` unit cases | Rejects `RATE_LIMIT_STORE=redis` with empty `REDIS_URL`, rejects plaintext `redis://` in `production`/`staging`, rejects invalid `TRUST_PROXY_HOPS`, never echoes `REDIS_URL` in thrown error |
| **RL-11** | **Webhook isolation** | `POST /api/v1/webhooks/payments/razorpay` with valid & invalid HMAC signatures, replay events, and burst IP load | Protected strictly by IP-only bucket (`webhook-ip:<ip>`); never invokes Firebase `authenticate` or `uid:*` limiter; invalid HMAC still returns `401`/`403`; duplicate event still blocked by Firestore replay protection; exceeding webhook IP cap returns `429`; Redis outage returns `500` without invoking `webhookReplayStore` |
| **RL-12** | **Startup Redis failure & no silent fallback** | Startup initializer tests with `NODE_ENV='production'`/`'staging'`, `RATE_LIMIT_STORE='redis'`, and unreachable/invalid Redis | Rejects invalid/missing/non-TLS config before bind; fails startup when `REDIS_REQUIRE_READY_ON_STARTUP=true` and `ping()` fails; when `REDIS_REQUIRE_READY_ON_STARTUP=false`, boots with `RedisRateLimitStore` (fail-closed `500`, `/health/ready=503`) and **never** instantiates or falls back to `InMemoryRateLimitStore` |
| **RL-13** | **Health endpoints during Redis outage** | Simulate both instant `ECONNREFUSED` and hung-socket `ping()` (`> 500ms`) | `GET /health/live` returns `200` immediately; `GET /health/ready` returns `503` within bounded `<= 500ms` timeout; response body & logs contain **zero** Redis URL, hostname, port, password, or stack trace; existing `stage15_2Integration.test.ts` `/health` `429` expectation remains 100% preserved |

---

## 9. Dependency Selection & Verified Compatibility (No Package Installed)

### 9.1 Verified Registry & Repository Compatibility Evidence
Read-only verification against the npm registry (`https://registry.npmjs.org/ioredis/latest` and `/-/package/ioredis/dist-tags`) and local `backend/package.json` + `backend/tsconfig.json` (no packages were installed):

| Check | Repository Setting (Verified) | `ioredis@6.2.0` (`latest`, Verified) | Compatibility Verdict |
| :--- | :--- | :--- | :--- |
| **Node.js Runtime** | `backend/package.json`: `"engines": { "node": ">=22.0.0" }` (CI runs Node.js 22 LTS) | `"engines": { "node": ">=20.0.0" }` | **Compatible** |
| **License & Footprint** | Enterprise commercial repository | `MIT`; 5 lightweight runtime deps (`debug`, `denque`, `redis-errors`, `@ioredis/commands`, `standard-as-callback`) | **Compatible** |
| **TypeScript & Module System** | `backend/package.json`: `"type": "module"`, `typescript: ^5.8.2`, `tsx: ^4.21.0`; `backend/tsconfig.json`: `"target": "ES2022"`, `"module": "NodeNext"`, `"moduleResolution": "NodeNext"`, `"strict": true`, `"esModuleInterop": true`, `"skipLibCheck": true` | Ships CommonJS (`"main": "./built/index.js"`) with bundled types (`"types": "./built/index.d.ts"`), no `"type": "module"` / ESM `"exports"` field | **Compatible WITH required named import:** `import { Redis } from 'ioredis';` |
| **npm Release Tracks** | N/A | `latest: 6.2.0`, `next: 5.0.4`, `release-v4: 4.31.0` | Recommend pinning `^6.2.0` (current `latest` targeting Node `>=20`); `^5.x` remains viable if preferred |

**Critical `NodeNext` + `"type": "module"` Import Rule:**
Because `backend/` compiles with `"type": "module"` and `"module": "NodeNext"` while `ioredis` publishes a CommonJS entry point (`./built/index.js`), writing `import Redis from 'ioredis'` can fail strict TypeScript compilation (`TS2349: This expression is not constructable`). `backend/src/config/redisClient.ts` MUST use the named import **`import { Redis } from 'ioredis';`** and validate all three execution paths (`npm run lint` / `tsc --noEmit`, `npm run build` / `tsc`, and `tsx --test` + `node dist/server.js`) immediately upon authorized installation in Phase 36.1C.

### 9.2 Verified `ioredis` Timeout & Reconnect Option Behavior
| Option | Planned Value | Exact Runtime Behavior |
| :--- | :--- | :--- |
| `connectTimeout` | `2000` (ms) | Aborts TCP/TLS connection attempt if handshake exceeds `2000ms`, emits error, and invokes `retryStrategy`. |
| `commandTimeout` | `500` (ms) | Rejects any individual Redis command (`eval`, `ping`) with `Command timed out` after `500ms`, ensuring Express middleware fails closed (`500`) without stalling workers. |
| `enableOfflineQueue` | `false` | Immediately rejects commands issued while socket is disconnected instead of queueing them in process memory (prevents OOM and guarantees immediate fail-closed `500`). |
| `maxRetriesPerRequest` | `0` | Disables in-flight per-command retry loops so a failed command surfaces immediately to fail-closed middleware rather than multiplying request latency; background reconnection remains handled solely by `retryStrategy`. |
| `retryStrategy` | `(times) => Math.min(times * 200, 2000)` | Retries background TCP/TLS reconnection with capped backoff up to `2000ms`; never returns `null`, enabling automatic recovery without restarting the app. |
| `enableReadyCheck` | `true` | Waits for Redis ready verification after TCP connect before transitioning client status to `ready`, avoiding transient `LOADING` errors during failover. |
| `lazyConnect` | `false` | Begins connecting at client construction time so startup readiness checks (`REDIS_REQUIRE_READY_ON_STARTUP`) can validate connectivity deterministically. |
| `tls` | `{ rejectUnauthorized: true, ...(ca ? { ca } : {}) }` | Mandatory when `REDIS_URL` uses `rediss://` in `staging`/`production`; verifies server certificate against trusted/pinned CA. |

### 9.3 Candidate Comparison & Driver Isolation
| Candidate | Compatibility (Node 22 + ESM + TS) | Atomic Lua / Timeout / Fail-Closed Ergonomics | Maintenance & Ecosystem | Recommendation |
| :--- | :--- | :--- | :--- | :--- |
| **`ioredis` (`^6.2.0`)** | Native TypeScript types (`./built/index.d.ts`), Node `>=20` (tested for Node 22), requires named `import { Redis } from 'ioredis'` under `NodeNext`, MIT license | First-class `commandTimeout`, `connectTimeout`, `maxRetriesPerRequest: 0`, `enableOfflineQueue: false`, native `eval`, explicit TLS CA support | Widely deployed in GCP Cloud Run / Memorystore production stacks; active `latest` (`6.2.0`) | **RECOMMENDED** |
| **`redis` (`node-redis` `^4.7` / `^5.x`)** | Native TypeScript types, official Redis Inc. client, MIT license | Supports `eval`, `disableOfflineQueue`, and TLS; per-command timeouts require `AbortSignal.timeout` wrappers and multi-package `@redis/*` tree | Official client, well-maintained | Viable alternative (driver is isolated behind `RedisScriptClient` interface) |
| Custom raw TCP RESP client | Zero npm deps | High maintenance burden, brittle TLS/reconnect/RESP3 edge cases | Not recommended for security-critical auth/financial path | **Rejected** |

**Isolation Guarantee:** Because `RedisRateLimitStore` depends strictly on the 3-method `RedisScriptClient` interface, switching between `ioredis` and `redis` later requires changing only the ~40-line `backend/src/config/redisClient.ts` factory.

---

## 10. Security Risks & Mitigations Summary

| Risk | Mitigation in Design |
| :--- | :--- |
| **Unverified UID trust** | UID limiter mounts strictly after `authenticate` and verifies `req.authUser?.emailVerified === true`; never reads UID from headers/body/query |
| **Arbitrary `X-Forwarded-For` spoofing** | Explicit integer `TRUST_PROXY_HOPS` (`0` local, `1` single Cloud LB); `trust proxy = true` is forbidden |
| **Redis credential exposure in logs/errors/health** | `REDIS_URL` injected only via GCP Secret Manager; `/health/live`, `/health/ready`, `/health`, parser errors, and structured logs explicitly omit all Redis URLs, hostnames, ports, passwords, and raw driver messages |
| **Webhook / auth middleware collision** | Public payment webhooks (`POST /api/v1/webhooks/payments/:provider`) run on a dedicated IP-only router isolated from Firebase `authenticate` and UID limiting, preserving HMAC and Firestore replay protection |
| **Silent fallback to in-memory limiting** | Strictly prohibited in `staging` and `production` when `RATE_LIMIT_STORE=redis`; startup either fails fast (`REDIS_REQUIRE_READY_ON_STARTUP=true`) or stays fail-closed `500` with `/health/ready=503` until Redis reconnects |
| **Fail-open bypass on Redis outage** | Protected `/api/v1/*` and webhook routes strictly return `HTTP 500` on Redis error/timeout (`enableOfflineQueue: false`, `maxRetriesPerRequest: 0`, `commandTimeout: 500ms`) |
| **Liveness probe restart loop during Redis outage** | Dedicated zero-dependency `GET /health/live` (`200`) and bounded-timeout `GET /health/ready` (`<= 500ms`, `503` on outage) registered strictly before Redis-dependent middleware |
| **Non-expiring counter lockouts** | Atomic Lua script guarantees `INCR` + `PEXPIRE` + `PTTL < 0` self-healing in one transaction |
| **Financial logic regression** | Zero edits to `commissionEngine.ts`, `moneyMath.ts`, `firestore.rules`, or any financial ledger/settlement/payout service |

---

## 11. Rollback Strategy

If any issue arises after deploying Phase 36.1 in a future authorized staging/production phase:
1. **Configuration-only instant fallback (zero code deploy):** Set `RATE_LIMIT_STORE="memory"` in Cloud Run/Render revision env vars (only for emergency single-instance mitigation with `max-instances=1`, accompanied by security incident review since multi-instance enforcement is disabled).
2. **Container revision rollback:** Route 100% traffic back to the prior verified Cloud Run/Render revision.
3. **Git rollback:** Standard non-destructive `git revert <merge-sha>` on a `fix/revert-*` PR per `docs/PHASE_33_5_GIT_COLLABORATION_STANDARDS.md` (never `git reset --hard` or force-push on `main`).

---

## 12. Explicit Implementation Prerequisites (Before Authorizing Phase 36.1C)

1. **User approval of this Phase 36.1B / 36.1B.1 refined design** and explicit authorization to create an isolated feature branch (`feature/backend/phase-36-1-redis-rate-limit`) from `main`.
2. **Explicit authorization to add `ioredis` (`^6.2.0`)** to `backend/package.json` and update `backend/package-lock.json` (and verify `import { Redis } from 'ioredis'` under `NodeNext` `tsc` + `tsx`).
3. **Confirmation of two-tier rate-limit defaults and startup readiness mode** (`RATE_LIMIT_UID_MAX_REQUESTS` default and `REDIS_REQUIRE_READY_ON_STARTUP=true` default in `staging`/`production`).
4. **No cloud provisioning in Phase 36.1C:** Live GCP Memorystore / Redis provisioning and Secret Manager setup remain strictly blocked until `GOV-05` Path B (`EV-08B`) budget and infrastructure approval are signed.

---

## 13. Revision History

| Revision | Phase | Baseline SHA | Summary of Changes |
| :---: | :---: | :--- | :--- |
| **1.0** | Phase 36.1B | `f1eb9a480cfc1c0664a6314dfd00c351fc54953b` | Initial Redis distributed rate-limiting implementation design covering `RedisRateLimitStore`, atomic Lua script, two-tier IP + verified-UID limiting, `trust proxy`, `/health/live` vs `/health/ready`, env validation, and 10 test scenarios. |
| **1.1** | Phase 36.1B.1 | `f1eb9a480cfc1c0664a6314dfd00c351fc54953b` | Applied five technical design review corrections: (1) **Webhook Isolation** — separated public `POST /api/v1/webhooks/payments/:provider` IP-only path (preserving HMAC + Firestore replay protection) from authenticated verified-UID API routes; (2) **Redis Lifecycle & Recovery** — defined deterministic fail-fast startup policy (`REDIS_REQUIRE_READY_ON_STARTUP`), prohibited silent fallback to `InMemoryRateLimitStore` in `staging`/`production`, bounded timeouts (`connectTimeout: 2000ms`, `commandTimeout: 500ms`, `maxRetriesPerRequest: 0`, `enableOfflineQueue: false`), and automatic in-process reconnect without app restart; (3) **Health Checks** — guaranteed `/health/live` & `/health/ready` registration before Redis middleware, bounded `ping()` timeout (`<= 500ms`), zero connection-detail leakage, and backward-compatible `/health` for `stage15_2Integration.test.ts`; (4) **Dependency Validation** — verified `ioredis@6.2.0` (`latest`, MIT, `node >=20.0.0`) against `backend/tsconfig.json` (`NodeNext` + `"type": "module"`, requiring `import { Redis } from 'ioredis'`) and documented exact timeout/reconnect options without installing packages; (5) **Test Plan Expansion** — added `RL-11` (webhook isolation), `RL-12` (startup Redis failure / no silent fallback), `RL-13` (health endpoints during Redis outage), and explicit no-restart assertion in `RL-7`. |
