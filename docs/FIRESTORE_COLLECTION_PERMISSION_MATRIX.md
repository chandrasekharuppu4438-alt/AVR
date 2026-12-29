# Firestore Collection & Subcollection Permission Matrix (`ajarealventures`)

**Audit Date:** 2026-12-29  
**Rules Source:** `firestore.rules` (709 lines, default-deny `match /{document=**} { allow read, write: if false; }`)  
**RTDB:** `database.rules.json` (`".read": false, ".write": false`) · **Storage:** Disabled on Spark.

---

## 1. Root & Active Workspace Collections (Supported by `firestore.rules`)

| Collection / Path | Match Block | Read Permissions by Role | Create / Update / Delete by Role | Backend-Only? | Blocked? | Context(s) | Query Compatible? |
|---|---|---|---|---|---|---|---|
| `/test/connection` | `match /test/connection` (`L329`) | `get`: `isSignedIn()`; `list`: `false` | `create, update, delete`: `false` | Read-only health check | No | `firebase.ts` | **VERIFIED** |
| `/users/{userId}` | `match /users/{userId}` (`L337`) | `get`: Owner or `isAdmin()`; `list`: `isAdmin()` | `create`: verified owner; `update`: owner (`displayName, photoURL, updatedAt`) or `isAdmin()`; `delete`: `false` | No | No | `firestoreSync.ts` | **VERIFIED** |
| `/roles/{userId}` | `match /roles/{userId}` (`L360`) | `get`: Owner or `isAdmin()`; `list`: `isAdmin()` | `create, update`: `isAdmin() && userId != uid`; `delete`: `false` | Admin / Backend | No | `roleAuthorization.ts` | **VERIFIED** |
| `/admins/{userId}` | `match /admins/{userId}` (`L395`) | `get`: Owner or `isAdmin()`; `list`: `isAdmin()` | `create, update, delete`: **`false`** (Console / IAM / Admin SDK only) | **Yes (Console/IAM)** | Browser writes blocked | `roleAuthorization.ts` | **VERIFIED** |
| `/workspaces/{workspaceId}` | `match /workspaces/{workspaceId}` (`L405`) | `get`: Active member or personal owner; `list`: personal owner | `create`: `isAdmin()` or personal owner; `update`: `isWsChairman` or personal owner prefs; `delete`: `false` | Org create = Admin/Backend | No | `firestoreSync.ts` | **VERIFIED** |
| `/workspaces/{wsId}/members/{userId}` | `match /members/{userId}` (`L442`) | `get`: Owner, `isAdmin()`, or Mgmt (`CH`/`SM`/`MGR` scoped); `list`: `isAdmin()` or Mgmt (`CH`/`SM`/`MGR` scoped). `AGENT`/`CUSTOMER` `list` denied. | `create, update`: `isAdmin() && userId != uid`; `delete`: `false` | Admin / Backend | Non-admin writes blocked | `roleAuthorization.ts`, `HierarchyContext` | **VERIFIED** |
| `/workspaces/{wsId}/ventures/{ventureId}` | `match /ventures/{ventureId}` (`L480`) | `get, list`: Active workspace member (`CH`, `SM`, `MGR`, `AGENT`, `CUSTOMER`) or personal owner | `create, update`: `isWsChairman(wsId)` only; `delete`: `false` | No (Chairman-only write) | Non-Chairman writes blocked | `AjaStoreContext`, `OperationsContext` | **VERIFIED** |
| `/workspaces/{wsId}/leads/{leadId}` | `match /leads/{leadId}` (`L506`) | `CH`: all; `SM`: `orgUnitId && seniorManagementUid`; `MGR`: `teamId && managerUid`; `AGENT`: `assignedAgentUid`; `CUSTOMER`: **DENIED** | `create`: Staff (`matchesOrgCreateScope`); `update`: Staff (`status, notes, updatedAt` only); `delete`: `false` | No | Customer access blocked | `AjaStoreContext`, `CrmContext` | **VERIFIED** |
| `/workspaces/{wsId}/customers/{customerId}` | `match /customers/{customerId}` (`L533`) | `CH`: all; `SM`: `orgUnitId && seniorManagementUid`; `MGR`: `teamId && managerUid`; `AGENT`: `assignedAgentUid`; `CUSTOMER`: `customerUid` | `create`: Staff; `update`: Mgmt (`CH`, `SM`, `MGR`) on `fullName, mobile, email, updatedAt` only; `delete`: `false` | No | Agent/Customer updates blocked | `CrmContext` | **VERIFIED** |
| `/workspaces/{wsId}/bookings/{bookingId}` | `match /bookings/{bookingId}` (`L560`) | `CH`: all; `SM`: `orgUnitId && seniorManagementUid`; `MGR`: `teamId && managerUid`; `AGENT`: `assignedAgentUid`; `CUSTOMER`: `customerUid` | `create`: Staff (`PENDING_APPROVAL` & `collectedAmount == 0` only); `update, delete`: **`false`** | **Updates backend-only** | Client approvals/edits blocked | `AjaStoreContext`, `BookingContext` | **VERIFIED** |
| `/workspaces/{wsId}/payments/{paymentId}` | `match /payments/{paymentId}` (`L587`) | `CH`: all; `SM`: `orgUnitId && seniorManagementUid`; `MGR`: `teamId && managerUid`; `AGENT`: `assignedAgentUid`; `CUSTOMER`: `customerUid` | `create`: Staff & Customer (`PENDING` only, linked to authorized booking); `update, delete`: **`false`** | **Verification backend-only** | Client verification blocked | `AjaStoreContext`, `BookingContext` | **VERIFIED** |
| `/workspaces/{wsId}/commissions/{commissionId}` | `match /commissions/{commissionId}` (`L613`) | `CH`, `SM`, `MGR` (scoped), `AGENT` (`recipientUid == uid`); `CUSTOMER`: **DENIED** | `create, update, delete`: **`false`** | **Yes (Backend-only)** | All client writes blocked | `AjaStoreContext` (read-only) | **VERIFIED** |
| `/workspaces/{wsId}/commissionLedger/{entryId}` | `match /commissionLedger/{entryId}` (`L621`) | Same as `commissions` | `create, update, delete`: **`false`** | **Yes (Backend-only)** | All client writes blocked | `FinancialContext` (local/backend-gated) | **VERIFIED** |
| `/workspaces/{wsId}/walletTransactions/{txId}` | `match /walletTransactions/{txId}` (`L629`) | Same as `commissions` | `create, update, delete`: **`false`** | **Yes (Backend-only)** | All client writes blocked | `FinancialContext` (local/backend-gated) | **VERIFIED** |
| `/workspaces/{wsId}/payouts/{payoutId}` | `match /payouts/{payoutId}` (`L637`) | Same as `commissions` | `create, update, delete`: **`false`** | **Yes (Backend-only)** | All client writes blocked | `FinancialContext` (local/backend-gated) | **VERIFIED** |
| `/workspaces/{wsId}/settlements/{settlementId}` | `match /settlements/{settlementId}` (`L645`) | `CH`, `SM`, `MGR` (scoped); `AGENT`, `CUSTOMER`: **DENIED** | `create, update, delete`: **`false`** | **Yes (Backend-only)** | All client writes blocked | `FinancialContext` (local/backend-gated) | **VERIFIED** |
| `/workspaces/{wsId}/financialAuditLogs/{logId}` | `match /financialAuditLogs/{logId}` (`L656`) | `CH`, `SM` (`orgUnitId && seniorManagementUid`); `MGR`, `AGENT`, `CUSTOMER`: **DENIED** | `create, update, delete`: **`false`** | **Yes (Backend-only)** | All client writes blocked | `GovernanceContext` / `FinancialContext` | **VERIFIED** |
| `/workspaces/{wsId}/securityAuditLogs/{logId}` | `match /securityAuditLogs/{logId}` (`L664`) | `CH` (`isWsChairman`) only; all other roles: **DENIED** | `create, update, delete`: **`false`** | **Yes (Backend-only)** | All client writes blocked | `ReadinessContext` (read-only) | **VERIFIED** |
| `/workspaces/{wsId}/auditLogs/{auditId}` | `match /auditLogs/{auditId}` (`L673`) | `CH`, `SM`, `MGR` (scoped); `AGENT`, `CUSTOMER`: **DENIED** for `list` | `create`: Staff (`CLIENT_APP`, 8-action allowlist); `update, delete`: `false` | Append-only | Non-allowlisted actions blocked | `AjaStoreContext`, `GovernanceContext`, `DevOpsContext` | **VERIFIED** |

---

## 2. Planned Subcollections Currently Blocked by Default-Deny (`allow read, write: if false`)

None of the following domain subcollections have `match` blocks in `firestore.rules`. Per security policy, **no rules were weakened** and **no failing Firestore calls are issued against them**.

| Domain / Context | Blocked Subcollections | Status |
|---|---|---|
| **CRM (`CrmContext`)** | `leadAssignments`, `followUps`, `siteVisits`, `customerInteractions` *(plus `crmNotifications`, `crmImportJobs`, `crmConsents`)* | **BLOCKED BY SECURITY RULES** (and **REQUIRES TRUSTED BACKEND** for atomic transfers/imports) |
| **Booking (`BookingContext`)** | `propertyReservations`, `bookingApprovals`, `paymentReceipts`, `refundRequests`, `bookingDocuments` | **BLOCKED BY SECURITY RULES** & **REQUIRES TRUSTED BACKEND** |
| **Hierarchy (`HierarchyContext`)** | `kycReviews`, `hierarchyTransfers`, `promotionRequests`, `salesTargets`, `rewardApprovals`, `networkComplianceChecks`, `hierarchyAuditLogs` | **BLOCKED BY SECURITY RULES** & **REQUIRES TRUSTED BACKEND** |
| **Operations (`OperationsContext`)** | `projects`, `landSites`, `siteDocumentAccessLogs`, `projectLayouts`, `plotMasters`, `projectMilestones`, `vendors`, `contractorAssignments`, `procurementRequests`, `siteMaterialAssets`, `qualityInspections`, `maintenanceHandovers` | **BLOCKED BY SECURITY RULES** |
| **Governance (`GovernanceContext`)** | `legalComplianceRecords`, `privacyDataRequests`, `consentRecords`, `notificationTemplates`, `notificationDeliveries`, `policyDecisionSnapshots`, `executiveBiSnapshots`, `governanceAuditLogs` | **BLOCKED BY SECURITY RULES** |
| **Readiness (`ReadinessContext`)** | `securityAuditRuns`, `qaRegressionRuns`, `aiGuardrailPolicies`, `backupManifests`, `releaseChecklists`, `maintenanceLogs` | **BLOCKED BY SECURITY RULES** |
| **DevOps (`DevOpsContext`)** | `environmentSnapshots`, `deploymentRecords`, `firestoreMigrations`, `operationalLogs`, `backupJobs`, `restoreRequests`, `incidents`, `releases` | **BLOCKED BY SECURITY RULES** |
