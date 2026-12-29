# AJA Real Estate (`ajarealventures`) — Phase 17, Stage 17.5 Production Access Matrix

**Deployment Status:** `NOT DEPLOYED` (Rules, indexes, and backend IAM remain undeployed)

---

## 1. Role-Based Production Access Matrix (`ws_aja_org`)

| Domain / Resource | `CHAIRMAN` (`CC`) | `SENIOR_MANAGEMENT` (`orgUnitId`) | `MANAGER` (`teamId`) | `AGENT` (`uid`) | `CUSTOMER` (`uid`) |
|---|---|---|---|---|---|
| **Firestore `/admins` & `/roles`** | Read own / Admin list | Read own | Read own | Read own | Read own |
| **Ventures** | Read + Chairman write (`firestore.rules`) | Read | Read | Read | Read |
| **CRM (Leads / Customers)** | Workspace-wide | `orgUnitId + seniorManagementUid` | `teamId + managerUid` | `assignedAgentUid` | Own `customers` only |
| **Booking Drafts & Approval** | Approve / Reject / Confirm (no self-approve) | Scoped Approve / Reject / Confirm (no self-approve) | Submit / Read team | Submit / Read assigned | Read own (`customerUid`) |
| **Payment Claims & Verification** | Verify / Reject (no self-verify) | Scoped Verify / Reject (no self-verify) | Submit / Read team | Submit / Read assigned | Submit `PENDING` / Read own |
| **Commission Ledger & Wallet** | Read all (`CC = 0%`); Reverse (no self) | Read/Reverse `orgUnitId` | Read team | Read own only | **DENIED (`403`)** |
| **Settlements & Payouts** | Approve / Reject / UTR (`confirm` blocked `422`) | Scoped Approve / Reject / UTR (`confirm` blocked `422`) | Request own payout | Request own payout | **DENIED (`403`)** |
| **Audit Logs (`financial` / `security`)** | Read `financialAuditLogs` + `securityAuditLogs` | Read scoped `financialAuditLogs` | Operational `auditLogs` only | **DENIED** | **DENIED** |

## 2. Infrastructure Access Controls
- **Backend Auth:** `verifyIdToken(token, true)` + `email_verified === true`.
- **CORS:** `ALLOWED_CORS_ORIGINS` explicit origin allowlist (`https://ajarealventures.web.app`).
- **IAM & Secrets:** Cloud Run Workload Identity / ADC (`roles/datastore.user`, `roles/firebaseauth.viewer`); zero JSON keys in repo.
