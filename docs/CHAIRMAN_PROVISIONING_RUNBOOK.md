# First Chairman & Organization Workspace Provisioning Runbook

**Project:** `ajarealventures` (AJAREALVENTURES)  
**Firestore Database:** `(default)`  
**Security Architecture:** Zero hardcoded admin emails (Option C) · Zero public Firestore access · Trusted `/admins/{uid}`, `/roles/{uid}`, and `/workspaces/{orgWsId}/members/{uid}` provisioning.

---

## Core Security Guarantees

1. **Zero Public Access:** Firestore rules stay in strict default-deny at all times. You **never** need to temporarily relax or open Firestore rules to provision the first Chairman.
2. **Zero Self-Promotion & Locked Admin Registry (HIGH-04):** `/admins/{uid}` enforces **`allow create, update, delete: if false;`** — no browser session (not even an existing admin) can mint or delete global admins. `/roles/{uid}` and `/workspaces/{wsId}/members/{uid}` require `isAdmin() && userId != request.auth.uid`.
3. **Firebase Console Admin Privilege:** The Firebase Console (Cloud Firestore Data Viewer) operates under GCP IAM administrative credentials outside client security rules, making it the controlled bootstrap channel for the first Chairman and any changes to `/admins/{uid}`.
4. **Dual-Layer Verification & No Global Admin Data Bypass:** Organization workspace data access requires BOTH an active global `/roles/{uid}` record AND an active `/workspaces/{workspaceId}/members/{uid}` membership record with matching `role` (and strict conjunctive `teamId + managerUid` for Managers, `orgUnitId + seniorManagementUid` for Senior Management, and `assignedAgentUid`/`recipientUid` for Agents). Even an `/admins/{uid}` operator must hold an active workspace membership in `/workspaces/ws_aja_org/members/{uid}` to access `ws_aja_org` data.

---

## Step-by-Step First Chairman Provisioning Procedure (Firebase Console)

### Step 1: Authenticate & Verify the Designated Chairman Account
1. Have the designated Chairman sign in once to the application using:
   * **Google Sign-In** *(automatically sets `email_verified = true`)*, OR
   * **Email/Password** *(must complete the verification email link so `email_verified = true`)*.
2. Open **Firebase Console → Project `ajarealventures` → Authentication → Users**.
3. Locate the Chairman account, verify the email status is **Verified**, and copy the exact **User UID** (`<CHAIRMAN_UID>`).

### Step 2: Create the Global Admin Marker (`/admins/<CHAIRMAN_UID>`)
1. Open **Firebase Console → Cloud Firestore → Data** (confirm database is **`(default)`**).
2. Create collection `admins` → Document ID: `<CHAIRMAN_UID>`:
   | Field | Type | Value |
   |---|---|---|
   | `uid` | `string` | `<CHAIRMAN_UID>` |
   | `email` | `string` | `<chairman-verified-email>` |
   | `grantedBy` | `string` | `"FIREBASE_CONSOLE_BOOTSTRAP"` |
   | `grantedAt` | `timestamp` | *Current UTC timestamp* |

### Step 3: Create the Global Trusted Role Record (`/roles/<CHAIRMAN_UID>`)
1. In **Cloud Firestore → Data**, create collection `roles` → Document ID: `<CHAIRMAN_UID>`:
   | Field | Type | Value |
   |---|---|---|
   | `uid` | `string` | `<CHAIRMAN_UID>` |
   | `email` | `string` | `<chairman-verified-email>` |
   | `role` | `string` | `"CHAIRMAN"` |
   | `cadreRank` | `string` | `"CC"` *(locked at 0% commission)* |
   | `workspaceId` | `string` | `"ws_aja_org"` *(primary organization workspace ID)* |
   | `status` | `string` | `"ACTIVE"` |
   | `assignedBy` | `string` | `"FIREBASE_CONSOLE_BOOTSTRAP"` |
   | `createdAt` | `timestamp` | *Current UTC timestamp* |
   | `updatedAt` | `timestamp` | *Current UTC timestamp* |

### Step 4: Initialize the Organization Workspace (`/workspaces/ws_aja_org`)
1. In **Cloud Firestore → Data**, create collection `workspaces` → Document ID: `ws_aja_org`:
   | Field | Type | Value |
   |---|---|---|
   | `ownerId` | `string` | `<CHAIRMAN_UID>` |
   | `name` | `string` | `"AJA Real Ventures Enterprise"` |
   | `activeRoleLabel` | `string` | `"CHAIRMAN"` *(display metadata only; never used for authorization)* |
   | `ccCommissionPercent` | `number` | `0` *(immutable 0% Chairman Club lock)* |
   | `emailEnabled` | `boolean` | `false` |
   | `smsEnabled` | `boolean` | `false` |
   | `whatsappConsent` | `boolean` | `false` |
   | `createdAt` | `timestamp` | *Current UTC timestamp* |
   | `updatedAt` | `timestamp` | *Current UTC timestamp* |

### Step 5: Provision the Chairman's Workspace Membership (`/workspaces/ws_aja_org/members/<CHAIRMAN_UID>`)
1. Inside `/workspaces/ws_aja_org`, click **Start collection** → Collection ID: `members` → Document ID: `<CHAIRMAN_UID>`:
   | Field | Type | Value |
   |---|---|---|
   | `uid` | `string` | `<CHAIRMAN_UID>` |
   | `workspaceId` | `string` | `"ws_aja_org"` |
   | `role` | `string` | `"CHAIRMAN"` |
   | `status` | `string` | `"ACTIVE"` |
   | `assignedBy` | `string` | `"FIREBASE_CONSOLE_BOOTSTRAP"` |
   | `createdAt` | `timestamp` | *Current UTC timestamp* |
   | `updatedAt` | `timestamp` | *Current UTC timestamp* |

### Step 6: Post-Provisioning Verification
1. Sign out and sign back in with the Chairman account.
2. Confirm the portal resolves **Trusted Role: CHAIRMAN** and enables read-only subordinate preview.
3. Sign in with a separate unprovisioned test user and confirm:
   * They default strictly to **`CUSTOMER`** with the role switcher locked/hidden.
   * Writing to `/admins/{uid}`, `/roles/{uid}`, or `/workspaces/ws_aja_org/members/{uid}` returns `PERMISSION_DENIED`.
   * Reading any document inside `/workspaces/ws_aja_org` returns `PERMISSION_DENIED`.

---

## Ongoing Organizational Hierarchy Provisioning

After initial Chairman bootstrap, only a verified admin (`/admins/{uid}`) or trusted backend Admin SDK may provision subordinate staff into BOTH `/roles/{targetUid}` and `/workspaces/ws_aja_org/members/{targetUid}`:

| Role | Required Hierarchy Scope Fields | Allowed `cadreRank` | Permitted Workspace Data Scope |
|---|---|---|---|
| `CHAIRMAN` | `workspaceId` | `CC` (0% commission) | Authorized enterprise-wide records in workspace |
| `SENIOR_MANAGEMENT` | `workspaceId`, `orgUnitId` | `SRED`, `ED`, `DED` | Records matching `orgUnitId` or `seniorManagementUid == uid` |
| `MANAGER` | `workspaceId`, `teamId`, `seniorManagementUid` | `CGM`, `GM`, `DGM` | Records matching `teamId` or `managerUid == uid` |
| `AGENT` | `workspaceId`, `teamId`, `managerUid`, `seniorManagementUid`, `memberId` | `SMM`, `MM` | Assigned leads/customers/bookings (`assignedAgentUid == uid`) & own commissions/payouts (`recipientUid == uid`) |
| `CUSTOMER` | `workspaceId` | *(none)* | Own `customers`, `bookings`, `payments` (`customerUid == uid`); zero access to leads, commissions, payouts, or audit logs |

> **Never** share, commit, or paste Firebase service-account private keys into source code, `.env.local`, or chat. For future automated backend provisioning, use GCP Workload Identity / Application Default Credentials on a trusted server.
