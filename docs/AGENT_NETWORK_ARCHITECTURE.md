# Agent Network & Organizational Hierarchy Architecture (Chapter 9.1)

## 1. Overview

Chapter 9 implements the governed Agent Network, Organizational Hierarchy, Sponsor Reassignment, and Cadre Promotion Management system inside the existing Firebase-first **AJA Real Estate** platform.

- **Single Authoritative Cloud Database**: Firebase Firestore (`ai-studio-ajarealestate-c985159f-cf25-4c3f-8ac0-b0099a3d8111`). No MongoDB, PostgreSQL, or duplicate databases are introduced.
- **State Integration**: `HierarchyProvider` (`src/context/HierarchyContext.tsx`) wraps the application inside `FinancialProvider`, reading authoritative member, booking, payment, commission, sales target, and reward records from `AjaStoreContext` alongside ledger-derived wallet balances from `FinancialContext`.

## 2. Workspace-Scoped Firestore Collection Plan

Defined in `src/lib/hierarchy/hierarchyFirestoreConfig.ts`:

1. `workspaces/{workspaceId}/members` — Agent/member directory, cadre rank, sponsor link, KYC status, account status.
2. `workspaces/{workspaceId}/kycReviews` — Immutable KYC verification and rejection review records.
3. `workspaces/{workspaceId}/hierarchyTransfers` — Maker-checker sponsor reassignment requests and decisions.
4. `workspaces/{workspaceId}/promotionRequests` — Governed rank upgrade requests and executive approvals.
5. `workspaces/{workspaceId}/salesTargets` — Monthly, quarterly, and annual verified sales benchmarks.
6. `workspaces/{workspaceId}/rewardApprovals` — KYC-gated recognition and incentive progression records.
7. `workspaces/{workspaceId}/networkComplianceChecks` — Deterministic direct-selling and graph integrity audit snapshots.
8. `workspaces/{workspaceId}/hierarchyAuditLogs` — Append-only governance audit trail mirrored into `AjaStoreContext.auditLogs`.

Eight composite indexes are declared in `FIRESTORE_HIERARCHY_INDEX_PLAN` for fast direct downline lookups, KYC queue ordering, pending transfer/promotion review queues, and audit queries.

## 3. Five-Role RBAC Isolation (`src/lib/hierarchy/hierarchyPermissions.ts`)

| Role | Visibility Scope | Onboarding | KYC / Account Status | Sponsor Transfer | Promotion Approval | Compliance Audit |
| --- | --- | --- | --- | --- | --- | --- |
| `CHAIRMAN` | Full Enterprise (`ALL`) | Yes | Yes (Anti-self) | Request + Approve | Approve (Anti-self) | Yes |
| `SENIOR_MANAGEMENT` | Full Enterprise (`ALL`) | Yes | Yes (Anti-self) | Request + Approve | Approve (Anti-self) | Yes |
| `MANAGER` | Own Downline (`TEAM`) | Own Downline Only | No | Request Own Team | Nominate Only | No |
| `AGENT` | Self + Direct (`SELF`) | No | No | No | Self-Request Only | No |
| `CUSTOMER` | Zero Access (`NONE`) | No | No | No | No | No |

## 4. Immutable Governance Invariants

- Strictly acyclic sponsor graph (`strictlyAcyclicSponsorGraph = true`).
- Historical booking `sponsorChainIds` snapshots remain immutable across all sponsor transfers.
- Zero recruitment-only payouts (`rewardOnRecruitmentAlone = false`).
- Chairman Club (`CC`) permanently locked to `0%` commission.
- Zero AI authority over promotions, sponsor reassignments, KYC decisions, or rewards.
