# AJA Real Estate — Security, Performance & Scalability (Submodule 2.8)

## Defense-in-Depth Security Controls

### Active Today
- **Declarative Database Security**: `firestore.rules` audited via `@firebase/eslint-plugin-security-rules` (`npx eslint firestore.rules`, exit code 0) and deployed to `protean-cairn-24flp`.
- **Owner Isolation**: All `list` queries enforce `ownerId == request.auth.uid || isAdmin()`.
- **Immutable Financial Trails**: `auditLogs` are strictly append-only; `payments` lock upon `VERIFIED`/`REJECTED`; `commissions` lock upon `APPROVED`/`REVERSED`.
- **CC 0% Enforcement**: `workspaces.ccCommissionPercent == 0`, `commissions.rank` enum excludes `'CC'`, and `commissionEngine.ts` forces `CC = 0%`.
- **XSS & Injection Safety**: React automatic escaping (no raw HTML injection); parameterized Firestore queries (no string-concatenated SQL).
- **Secret Hygiene**: `.env.example` holds placeholders only; no private keys embedded in client bundles.
- **AI Governance Firewall**: `AJA_POLICY_FLAGS.aiFinancialApprovalAllowed === false`.

### Planned Hardening (Ch. 3+ & Production Rollout)
- **Firebase App Check** (reCAPTCHA Enterprise) to curb automated scraping and public lead-form abuse.
- **Trusted Backend Rate Limiting** (Public `30 rpm`, Auth `120 rpm`, Financial `20 rpm`, AI `15 rpm`).
- **Idempotency-Key Persistence** on all booking, payment, commission, and payout mutations.
- **WAF, HSTS, strict CSP headers**, and automated daily Firestore PITR backups.
- **Structured Logging & Alerting** without leaking PII, PAN, or bank account numbers.

## Performance Architecture
- **Bounded Reads**: Cloud sync fetches use `limit(50)` scoped by `ownerId`.
- **Idempotent Batched Writes**: `pushSnapshotToCloud` pre-reads existing document IDs and batches only new records (`<= 8` docs/subcollection per click) to preserve Firestore quota and prevent append-only conflicts.
- **Sub-Millisecond Financial Math**: `calculateDifferentialCommission()` runs in pure `O(chain depth)` memory with zero network round-trips during simulation.
- **Frontend Asset Strategy**: Pre-bundled React deps in `vite.config.ts`, `tabular-nums` avoiding layout shift on financial tables, reduced-motion CSS respected, and roadmap for `React.lazy()` code-splitting on heavy Three.js / Recharts tabs.

## Safe Caching Policy
| Data Category | Caching Rule |
|---|---|
| Static JS/CSS/Fonts | Immutable CDN cache via Vite content hashes |
| Public Venture Catalogue | Short TTL cache safe (refresh on update) |
| 3D Plot Availability | Short-lived cache; **re-verify transactionally on booking** |
| Payment Verification Status | **NEVER serve stale cache as authoritative** |
| Commission Balances / Payout Approvals | **NEVER serve stale cache as authoritative** |
| Audit Logs | Fresh owner-scoped read on demand |

## Scalability Path
- **0–10K users**: Single Firestore Enterprise DB + CDN frontend scales effortlessly at near-zero idle cost.
- **10K–100K users**: Composite indexes + pre-aggregated summary docs (`ventureMetrics`, `memberKpis`) updated transactionally by trusted backend.
- **100K+ / BI Analytics**: Stream Firestore changes to **BigQuery** for heavy ad-hoc SQL analytics while keeping Firestore as the single transactional source of truth.
