# Firestore Composite Index Audit (`ajarealventures`)

**Audit Date:** 2026-12-29  
**Index File:** `firestore.indexes.json` (created locally; **NOT deployed**)

---

## 1. Inspected Queries in `src/`

All live Firestore queries in `src/` are centralized in three modules:
1. `src/lib/roleAuthorization.ts` (`getDoc` on `/admins/{uid}`, `/roles/{uid}`, `/workspaces/{wsId}/members/{uid}`) — **0 indexes needed**.
2. `src/lib/firestoreSync.ts` (personal `ws_{uid}`: `where('ownerId', '==', uid)`, `limit(50)`) — **single-field equality only; automatic single-field indexes suffice**.
3. `src/lib/orgFirestoreSync.ts` (`ws_aja_org` via `queryOrgCollection`):
   - **Chairman**: 0 `where()` filters + `limit(pageSize + 1)` — **0 composite indexes needed**.
   - **Agent**: Single-field `where('assignedAgentUid', '==', uid)` or `where('recipientUid', '==', uid)` + `limit(pageSize + 1)` — **automatic single-field indexes suffice**.
   - **Customer**: Single-field `where('customerUid', '==', uid)` + `limit(pageSize + 1)` — **automatic single-field indexes suffice**.
   - **Senior Management**: Conjunctive 2-field equality `where('orgUnitId', '==', orgUnitId)` + `where('seniorManagementUid', '==', uid)` + `limit(pageSize + 1)`.
   - **Manager**: Conjunctive 2-field equality `where('teamId', '==', teamId)` + `where('managerUid', '==', uid)` + `limit(pageSize + 1)`.

---

## 2. Composite Index Inventory (`firestore.indexes.json`)

| Collection Group | Fields | Role Scope | Status |
|---|---|---|---|
| `leads`, `customers`, `bookings`, `payments`, `commissions`, `commissionLedger`, `walletTransactions`, `payouts`, `settlements`, `auditLogs`, `members` (11 collections) | `orgUnitId (ASC)` + `seniorManagementUid (ASC)` | `SENIOR_MANAGEMENT` | **Added to `firestore.indexes.json` (not deployed)** |
| `leads`, `customers`, `bookings`, `payments`, `commissions`, `commissionLedger`, `walletTransactions`, `payouts`, `settlements`, `auditLogs`, `members` (11 collections) | `teamId (ASC)` + `managerUid (ASC)` | `MANAGER` | **Added to `firestore.indexes.json` (not deployed)** |
| `financialAuditLogs` (1 collection) | `orgUnitId (ASC)` + `seniorManagementUid (ASC)` | `SENIOR_MANAGEMENT` | **Added to `firestore.indexes.json` (not deployed)** |

Total composite indexes defined in `firestore.indexes.json`: **23** (all strictly derived from actual `buildOrgQueryPlan` queries; zero speculative indexes for blocked collections).

---

## 3. Queries Requiring Redesign & Quota / Read-Cost Assessment

- **Queries Requiring Redesign:** **None** among active collections. All `queryOrgCollection` queries match `firestore.rules` conjunctive scopes and use `limit(pageSize + 1)` (`DEFAULT_ORG_PAGE_SIZE = 25`, `MAX_ORG_PAGE_SIZE = 100`) with `startAfter` cursor pagination.
- **Spark Free Quota Assessment:**
  - Cloud Firestore Spark Free tier allows **50,000 reads / 20,000 writes / 20,000 deletes per day**.
  - Because `queryOrgCollection` uses bounded `getDocs` + `limit(25)` (not unbounded `onSnapshot` listeners across entire collections), a typical portal session consumes ~150–300 reads on initial hydration, remaining well within Spark Free limits.
  - **Recommendation:** Keep `onSnapshot` disabled for `ws_aja_org` list queries until user count grows or Blaze is adopted; use explicit `refresh*OrgWorkspace()` calls.
