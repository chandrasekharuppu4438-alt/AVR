# AJA Real Estate (`ajarealventures`) — Phase 18, Stage 18.6 Production Security Validation

## 1. Public vs. Authenticated vs. Privileged Access Matrix

| Surface / Resource | Public (Unauthenticated) | Authenticated `CUSTOMER` | Privileged (`CHAIRMAN` / `SENIOR_MANAGEMENT` / `MANAGER` / `AGENT`) |
|---|---|---|---|
| **Public Website & Discovery Projections** | Read allowed (static/sanitized) | Read allowed | Read allowed |
| **Firestore `/workspaces/ws_aja_org/*`** | **DENIED (`PERMISSION_DENIED`)** | Own `customers`, `bookings`, `payments` (`customerUid == uid`) only | Strict role + `orgUnitId`/`teamId`/`assignedAgentUid` scope |
| **Backend `/api/v1/bookings` & `/payments`** | **DENIED (`401`)** | Read own / submit claim only; **cannot** approve/verify (`403`) | Scoped management only; anti-self-approval enforced |
| **Backend `/api/v1/commissions`, `/wallets`, `/settlements`, `/payouts`** | **DENIED (`401`)** | **DENIED (`403`)** | Scoped access; payout `/confirm` blocked (`422`) |
| **CORS, Headers, Secrets** | Explicit allowlist; security headers; zero secrets in `VITE_*` | Same | Same |
