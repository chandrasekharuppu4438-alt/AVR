# PHASE 36.0 — DISTRIBUTED RATE LIMITING TECHNICAL INVESTIGATION

**Project:** AJA Real Estate (`ajarealventures` — Firebase Spark Free)  
**Repository:** `AVR`  
**Branch / Verified Baseline SHA:** `main` @ `f8ee7360da7e54397969ceed9fd18b4bce2bacc7`  
**Governance Blocker Addressed (Design Only):** `OPS-01` (`docs/PHASE_35_2_GOVERNANCE_EVIDENCE_TRACKING_REGISTER.md`)  
**Mode:** Strictly read-only technical investigation & design plan. **Zero source code, tests, dependencies, configuration, or cloud infrastructure were modified or provisioned.**

---

## 1. Executive Summary

The AJA Real Estate trusted backend (`backend/`) already defines a clean, pluggable async `RateLimitStore` contract with fail-closed `HTTP 500` error handling (`backend/src/middleware/rateLimitMiddleware.ts`). However, direct inspection of the current implementation reveals **six concrete architectural gaps** that prevent safe multi-instance enforcement in production (Cloud Run / Render):

1. `InMemoryRateLimitStore` is single-process only and cannot synchronize limits across multiple replicas (`N` replicas effectively multiply the allowed rate by `N`).
2. `createApp()` (`backend/src/app.ts`) does **not** yet accept an injected `rateLimitStore?: RateLimitStore` dependency in `AppDependencies` (always instantiating `InMemoryRateLimitStore` by default).
3. The global rate-limit middleware executes **before** `authenticate`, so `(req as AuthenticatedRequest).authUser?.uid` is always `undefined` and every request falls back to IP-based keying.
4. Express `trust proxy` is not configured, creating load-balancer IP-collapsing (shared bucket false-positive `429`s) or header-spoofing risk behind cloud proxies.
5. `/health` liveness probes share the same global fail-closed limiter as `/api/v1/*`, meaning a Redis outage could trigger container crash-loops on orchestrator health checks unless liveness and API rate limiting are decoupled.
6. No Redis environment schema, TLS/ACL configuration, Secret Manager wiring, or multi-instance Redis integration test harness exists yet.

This document establishes the verified current-state audit, proposed Redis-backed architecture, 7-scenario test plan, security risk analysis, and infrastructure/cost dependencies required before authorizing Phase 36.1 implementation.

---

## 2. Existing Architecture Findings (Verified Against Source)

### 2.1 Inspected Files & Exact Locations

| File | Exact Findings |
| :--- | :--- |
| `backend/src/middleware/rateLimitMiddleware.ts` (L1–L103) | Defines `RateLimitDecision` (`allowed`, `limit`, `remaining`, `resetAtMs`), async `RateLimitStore` (`consume(key, windowMs, maxRequests)`), `InMemoryRateLimitStore`, and `createRateLimitMiddleware`. Sets `X-RateLimit-Limit` and `X-RateLimit-Remaining`, returns `ApiError(429, 'RATE_LIMITED', ...)` when disallowed, and fails closed with `ApiError(500, 'INTERNAL_ERROR', 'Rate limiter verification failed.')` on store exceptions (L96–L99). Does not yet emit `Retry-After` or `X-RateLimit-Reset`. |
| `backend/src/app.ts` (L35–L68, L95–L190) | `AppDependencies` omits `rateLimitStore?: RateLimitStore`. `createApp()` mounts `createRateLimitMiddleware({ windowMs, maxRequests })` globally at L62–L67 **before** route-level `authenticate` middleware (`v1.use('/bookings', authenticate, ...)`, etc.). `app.set('trust proxy', ...)` is not configured. |
| `backend/src/server.ts` (L1–L68) | Wires Firestore stores and Express services, starts HTTP listener, and handles `SIGTERM`/`SIGINT` via `server.close(...)`. Has no Redis client lifecycle initialization or graceful `redis.quit()` shutdown hook. |
| `backend/src/config/env.ts` (L1–L81) & `backend/.env.example` | Validates `RATE_LIMIT_WINDOW_MS` (`>= 1000`, default `60000`) and `RATE_LIMIT_MAX_REQUESTS` (`>= 1`, default `120`). Contains no Redis store selection, `REDIS_URL`, TLS, timeout, key prefix, or `TRUST_PROXY_HOPS` validation. |
| `backend/tests/stage15_2Integration.test.ts` (L1–L63) | Verifies HTTP `429` after 5 requests using default `InMemoryRateLimitStore` against `/health`. |
| `backend/tests/phase30E2E.emulator.test.ts` (L236–L238) | Tests a local `sharedStore` instance directly via `sharedStore.consume(...)`, not through `createApp()` or two concurrent Express instances. |
| `backend/package.json` | Contains `dotenv`, `express`, and `firebase-admin` only — zero Redis client dependency installed. |

### 2.2 Limitations of `InMemoryRateLimitStore`
- **No cross-instance state:** Each container instance maintains an isolated JavaScript `Map<string, WindowBucket>`. Under horizontal autoscaling (`N` instances behind a load balancer), an attacker or runaway client can send up to `N × maxRequests` per window.
- **State loss on restart/scale-to-zero:** Cloud Run cold starts, deployments, or container recycles wipe all active counters immediately.
- **Fixed-window boundary burst:** Despite the comment referencing "sliding-window" (L65), `InMemoryRateLimitStore` uses a fixed window (`resetAt = now + windowMs`), permitting up to `2 × maxRequests` across a window boundary.
- **Lazy eviction only above 10,000 keys:** `if (this.buckets.size > 10_000)` only prunes expired buckets; active spoofed keys can still accumulate memory within a window.
- **Always-IP keying under current middleware order:** Because `createRateLimitMiddleware` runs before `authenticate`, `authUser?.uid` is never populated at L76. Authenticated users behind shared corporate/NAT IPs collide in one IP bucket, while an attacker rotating IPs bypasses per-UID controls.

---

## 3. Proposed Redis-Backed Distributed Architecture

### 3.1 Store Interface & Adapter Design
Preserve the existing `RateLimitStore` contract (`consume(key, windowMs, maxRequests): Promise<RateLimitDecision> | RateLimitDecision`) and optionally add a lifecycle `close?(): Promise<void>` method for clean shutdown:

- **`InMemoryRateLimitStore` (retained):** Default for `NODE_ENV=development` and `NODE_ENV=test` (zero external Redis dependency required for local unit tests or CI unless Redis mode is explicitly enabled).
- **`RedisRateLimitStore` (new module: `backend/src/middleware/redisRateLimitStore.ts`):**
  - Accepts an injected minimal Redis command client interface (`eval(...)`, `ping()`, `quit()`) so unit and two-instance integration tests can verify both real Redis AND deterministic in-process fake/fault-injection Redis servers without brittle mocks.
  - Namespaces every counter key deterministically:
    `aja:rl:{nodeEnv}:{workspaceId}:{scope}:{key}` (e.g., `aja:rl:production:ws_aja_org:uid:<uid>` or `aja:rl:production:ws_aja_org:ip:<ip>`).
  - Enforces strict production startup guard: when `NODE_ENV === 'production'` (or `'staging'`) and `RATE_LIMIT_STORE === 'redis'`, refuse startup if `REDIS_URL` is missing or non-TLS (`redis://` instead of `rediss://` unless explicitly overridden for local emulator testing).

### 3.2 Atomic Increment & Expiry Behavior (Lua Script)
A two-command sequence (`INCR` then `PEXPIRE`) is **unsafe** because a network drop or process crash between commands can create a permanent key without TTL, locking out a legitimate user indefinitely.

Use a **single atomic Redis Lua script** (`EVAL` / cached `EVALSHA`) executed in one round-trip with $O(1)$ time and $O(1)$ memory per key:

```lua
-- KEYS[1] = namespaced rate-limit key
-- ARGV[1] = windowMs (positive integer milliseconds)
-- ARGV[2] = maxRequests (positive integer)
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[1]))
end
local pttl = redis.call('PTTL', KEYS[1])
if pttl < 0 then
  -- Self-heal guard: never allow a counter key to persist without expiry
  redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[1]))
  pttl = tonumber(ARGV[1])
end
return { current, pttl }
```

Decision mapping from `{ current, pttl }`:
- `allowed = current <= maxRequests`
- `remaining = Math.max(0, maxRequests - current)`
- `resetAtMs = Date.now() + Math.max(0, pttl)`
- Emit standard headers: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` (epoch seconds), and `Retry-After` (seconds, on `429`).

*(Note: If stricter boundary-burst smoothing is later required, the same `RedisRateLimitStore` can be upgraded internally to an atomic sliding-window counter or sorted-set Lua script without changing `RateLimitStore` callers.)*

### 3.3 Multi-Instance Consistency & Two-Tier Middleware Wiring
1. **Inject `rateLimitStore?: RateLimitStore` into `AppDependencies`** (`backend/src/app.ts`) so `server.ts` and multi-instance tests can share a single `RedisRateLimitStore` across `>= 2` Express app instances.
2. **Two-tier rate limiting (fixes the pre-auth `uid` gap):**
   - **Pre-auth IP limiter** on public/unauthenticated ingress (excluding orchestrator liveness `/health` or giving `/health` a separate lightweight non-Redis liveness handler so Redis outages never cause Cloud Run crash-loops!).
   - **Post-auth UID limiter** mounted immediately after `authenticate` on `/api/v1/*` routes so authenticated financial/booking endpoints enforce true per-UID `uid:<uid>` quotas across all backend instances regardless of NAT/IP changes.
3. **Explicit `trust proxy` configuration:** Configure `app.set('trust proxy', config.trustProxyHops)` (e.g., `1` behind Cloud Run / single GCP External Load Balancer; `0` locally) so `req.ip` extracts the verified client IP without accepting arbitrary spoofed `X-Forwarded-For` headers.

### 3.4 Fail-Closed Behavior During Redis Outages
Preserve and harden the existing fail-closed security contract on sensitive `/api/v1/*` routes:
- Configure tight Redis client timeouts so an outage fails fast rather than exhausting Express connection pools:
  - `connectTimeout`: `2000ms`
  - `commandTimeout`: `500ms`
  - `maxRetriesPerRequest`: `1`
  - `enableOfflineQueue`: `false` (immediately reject queued commands while disconnected instead of buffering indefinitely)
- When `store.consume(...)` rejects or times out:
  - Return **`HTTP 500` (`INTERNAL_ERROR`, `"Rate limiter verification failed."`)** — never silently allow unthrottled requests to reach financial endpoints!
  - Emit a structured JSON error log (`level: "error"`, `event: "RATE_LIMIT_STORE_FAILURE"`, `correlationId`, error code — **zero Redis credentials or connection URLs logged**!) to trigger Cloud Monitoring / PagerDuty alerting (`OPS-03`).
- Keep `/health` liveness decoupled from Redis (and optionally report `rateLimitStore: "redis" | "memory"` in readiness metadata without failing liveness probes into a restart loop).

### 3.5 Redis Authentication, TLS & Secret Manager Integration
- **Transport Encryption:** Enforce TLS 1.2+ (`rediss://`) with strict certificate verification (`rejectUnauthorized: true`, pinned CA cert where required by Memorystore for Redis In-Transit Encryption).
- **Authentication:** Use Redis AUTH / ACL with a dedicated least-privilege application user restricted to the `aja:rl:*` key prefix and `EVAL`/`EVALSHA`/`INCR`/`PEXPIRE`/`PTTL`/`PING` commands only (no `FLUSHALL`, `CONFIG`, `KEYS`, or admin commands).
- **Google Cloud Secret Manager Integration:**
  - Store the Redis connection URL / password exclusively in **GCP Secret Manager** (`projects/<project>/secrets/backend-redis-url/versions/latest`).
  - Mount into Cloud Run / hosting runtime via IAM-bound secret environment injection (`REDIS_URL`).
  - **Never** commit `REDIS_URL`, passwords, or CA private material to `.env`, `.env.example`, or Git.
  - Validate in `backend/src/config/env.ts` without echoing `REDIS_URL` in startup logs or error messages.

---

## 4. Proposed Implementation Test Plan (7 Required Scenarios)

All 7 scenarios below are designed to run deterministically in CI (using an in-process Redis-protocol/script-faithful shared store harness AND optional live Redis container test when `REDIS_TEST_URL` is provided):

| # | Scenario | Setup & Execution | Expected Verified Outcome |
| :---: | :--- | :--- | :--- |
| **1** | **Normal requests** | Send `1..maxRequests` valid requests (`maxRequests = 5`, `windowMs = 2000`) within one window. | Every request returns `200`/`201`; `X-RateLimit-Limit = 5`; `X-RateLimit-Remaining` decrements strictly `4, 3, 2, 1, 0`. |
| **2** | **Threshold exceeded** | Send request `#(maxRequests + 1)` within the same window. | Returns `HTTP 429` (`error.code === 'RATE_LIMITED'`, `X-RateLimit-Remaining = 0`, `Retry-After >= 1`), and route handler is NOT invoked. |
| **3** | **Concurrent requests** | Fire `20` simultaneous `Promise.all` requests against `maxRequests = 5`. | Exactly `5` requests succeed and exactly `15` return `HTTP 429`; zero race-condition over-admission (`allowedCount === 5`), zero `HTTP 500`. |
| **4** | **Two simulated backend instances** | Instantiate **two independent Express servers** (`appA` on port A, `appB` on port B) both injected with the **same shared `RedisRateLimitStore`** (`maxRequests = 5`). Send `3` requests to `appA`, `2` to `appB`, then `1` to `appA` and `1` to `appB`. | First `5` requests across both instances succeed (`remaining`: `4→3→2→1→0`); requests `#6` (to `appA`) and `#7` (to `appB`) both return `HTTP 429` — proving shared cross-instance enforcement. |
| **5** | **Counter expiration** | Exhaust `maxRequests = 3` with short `windowMs = 1000`, verify `#4` returns `429`, wait `windowMs + 100ms`, then send request `#5`. | Key expires cleanly via `PEXPIRE`; request `#5` succeeds (`200`) with fresh `X-RateLimit-Remaining = 2`. |
| **6** | **Redis connection failure (fail-closed)** | Simulate Redis disconnect / command timeout (`ECONNREFUSED` / timeout > `500ms`) while calling a protected `/api/v1/*` route. | Middleware fails closed with `HTTP 500` (`INTERNAL_ERROR`), blocks the underlying financial route from executing, logs structured error without leaking `REDIS_URL`, and does NOT crash the Node process. |
| **7** | **Recovery after Redis outage** | Restore Redis connectivity after Scenario 6 without restarting the Express instances, then send fresh requests. | Subsequent requests immediately resume normal `200` + accurate `X-RateLimit-*` counting and `429` enforcement without requiring container restart. |

*(Additional verification during Phase 36.1 implementation: confirm per-UID isolation after `authenticate` so two different authenticated users behind the same IP do not block each other on `/api/v1/*`, and confirm `trust proxy` rejects spoofed `X-Forwarded-For` headers.)*

---

## 5. Security Risks & Mitigations

| Risk | Severity | Impact | Mitigation in Proposed Architecture |
| :--- | :---: | :--- | :--- |
| **IP spoofing via `X-Forwarded-For`** | **High** | Attacker rotates forged headers to bypass IP rate limits or DoS arbitrary IPs | Configure exact `trustProxyHops` matching cloud LB hops; enforce post-auth `uid:<uid>` limits on all `/api/v1/*` routes |
| **Non-atomic `INCR` + `PEXPIRE` leak** | **High** | Permanent key with `TTL = -1` locks out legitimate users indefinitely | Single atomic Lua script with `PTTL < 0` self-healing guard |
| **Unencrypted Redis traffic / weak AUTH** | **High** | Credential or session-key sniffing on network | Mandatory `rediss://` (TLS 1.2+), Redis ACL least-privilege user, GCP Secret Manager injection |
| **Redis URL / credential leakage in logs** | **High** | Exposed Redis credentials in Cloud Logging / CI output | Never log `REDIS_URL` or raw client config; redact URLs in error handlers and startup logs |
| **Fail-open bypass on Redis outage** | **Critical** | Brute-force or automated financial abuse during Redis downtime | Keep fail-closed `HTTP 500` on `/api/v1/*` with fast `500ms` command timeout and `enableOfflineQueue: false` |
| **Health-check crash loop during Redis outage** | **Medium** | Orchestrator kills healthy backend containers during transient Redis blips | Keep `/health` liveness separate from Redis-backed `/api/v1/*` fail-closed middleware |
| **Key-space exhaustion (IP flood)** | **Medium** | High-cardinality spoofed IPs fill Redis memory | Enforce `maxmemory-policy volatile-ttl` / `allkeys-lru` on Redis + Cloud Armor / WAF edge throttling in front of backend |

---

## 6. Performance, Infrastructure Dependencies & Indicative Cost Considerations

### 6.1 Performance Impact
- **Added latency per request:** `~1–3 ms` over VPC peering (Memorystore in same GCP region as Cloud Run) or `~5–15 ms` over managed TLS serverless Redis — negligible compared to Firestore writes (`30–150 ms`).
- **Memory footprint:** `~100–150 bytes` per active key; even `50,000` concurrent active keys uses `< 8 MB` RAM.

### 6.2 Infrastructure Options & Indicative Cost Considerations (Requires `GOV-05` Path B Approval)

> [!NOTE]
> **Cost Disclaimer:** Figures below are **indicative planning estimates only** (not binding cloud quotes). **No paid cloud service, Firebase Blaze upgrade, or Redis instance may be provisioned without signed `GOV-05` Path B budget approval.** Project remains strictly on **Firebase Spark Free** today.

| Option | Infrastructure Components | Multi-Instance Suitability | Indicative Monthly Cost (Planning Range) | Key Trade-Offs |
| :--- | :--- | :--- | :--- | :--- |
| **Option 1 — GCP Memorystore for Redis + Cloud Run (Recommended for GCP-native Path B)** | Memorystore for Redis Basic Tier (`1 GB`, In-Transit Encryption + AUTH) + Serverless VPC Access Connector (`2 × e2-micro` min) + Secret Manager | Excellent (`< 2 ms` private VPC latency, IAM/Secret Manager native) | ~\$35–\$60/mo (Redis 1 GB) + ~\$15–\$20/mo (VPC connector) ≈ **\$50–\$80/mo** *(Standard HA Tier doubles Redis cost)* | Requires GCP VPC connector; lowest latency and cleanest compliance boundary inside single GCP project |
| **Option 2 — Managed Serverless Redis (e.g., Upstash / Render Redis)** | TLS-enabled managed Redis (`rediss://`) over public TLS + Secret Manager | Good (no VPC connector required; pay-per-request or small fixed plan) | **\$0–\$20/mo** at low/pilot traffic (scales with command volume) | Slightly higher network latency (`5–15 ms`); adds a third-party data sub-processor requiring DPDP review under `DEC-02` |
| **Option 3 — Cloud Armor / WAF Edge Rate Limiting (Defense-in-Depth Complement)** | GCP External HTTPS Load Balancer + Cloud Armor rate-limit policy | Strong for L7/IP DDoS protection at edge | ~\$25–\$45+/mo (LB + Cloud Armor rules/requests) | Edge IP throttling only (cannot enforce per-Firebase-UID limits inside JWTs); best paired with Option 1/2 |

### 6.3 Dependencies Before Production Activation
1. **`GOV-05` Path B Budget & Infrastructure Sign-Off** (`EV-08B` in `docs/PHASE_35_2_GOVERNANCE_EVIDENCE_TRACKING_REGISTER.md`).
2. **`DEC-02` DPDP Sub-Processor Review** if a non-GCP third-party Redis provider (Option 2) is chosen.
3. **Production Backend Hosting Decision** (Cloud Run vs. Render) to align Redis region and VPC networking.
4. **Live Alerting Wiring (`OPS-03`)** on `RATE_LIMIT_STORE_FAILURE` error logs and Redis memory/latency metrics.

---

## 7. Recommended Phase 36.1 Implementation Sequence (Awaiting Authorization)

When authorized for Phase 36.1 (code & test PR on an isolated branch — still zero production deployment):
1. Add `rateLimitStore?: RateLimitStore` to `AppDependencies` in `backend/src/app.ts`, configure `trustProxyHops`, separate `/health` liveness from API rate limiting, and wire post-auth per-UID limiting on `/api/v1/*`.
2. Add optional `RATE_LIMIT_STORE`, `REDIS_URL`, `REDIS_COMMAND_TIMEOUT_MS`, and `TRUST_PROXY_HOPS` parsing/validation to `backend/src/config/env.ts` and placeholders to `backend/.env.example`.
3. Implement `backend/src/middleware/redisRateLimitStore.ts` using the atomic Lua script with `PTTL` self-healing, `X-RateLimit-Reset` + `Retry-After` headers, fail-closed error handling, and graceful `close()` hook in `backend/src/server.ts`.
4. Add `backend/tests/redisRateLimit.test.ts` covering all 7 test scenarios (including two simulated Express instances sharing one store, concurrent races, expiry, simulated outage fail-closed `500`, and outage recovery).
5. Preserve zero changes to `commissionEngine.ts`, `moneyMath.ts`, `firestore.rules`, and all existing financial workflows.
