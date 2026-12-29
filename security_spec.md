# AJA Real Estate — Firestore Security Architecture & Specification (Project: ajarealventures)

## 1. Remediated Authorization Architecture (Post HIGH-01–04 & MED-01–03)
1. **Strict Default Deny**: Global fallback `match /{document=**} { allow read, write: if false; }` ensures zero unintended public access.
2. **Locked Admin Registry (HIGH-04 · Option C)**:
   - Zero hardcoded admin emails exist in `firestore.rules`.
   - `/admins/{userId}` enforces **`allow create, update, delete: if false;`** — admin membership can **only** be modified via Firebase Console, GCP IAM, or a trusted backend Admin SDK.
   - `/admins/{uid}` does **not** grant unrestricted global cross-workspace data bypass; organization workspace data access requires active workspace membership (`/workspaces/{wsId}/members/{uid}` + matching active `/roles/{uid}`).
   - Minimal operator `/admins/{uid}` access is preserved solely for `/roles/{uid}` and `/workspaces/{wsId}/members/{uid}` provisioning (for `userId != request.auth.uid`), `/workspaces/{wsId}` initialization, and `/users/{uid}` support.
3. **Dual-Layer Strict Conjunctive Organization Hierarchy (HIGH-01 & HIGH-02)**:
   - **Active Membership Guard (LOW-02):** `isActiveWorkspaceMember(workspaceId)` explicitly verifies `email_verified == true`, active `/workspaces/{wsId}/members/{uid}`, active `/roles/{uid}`, and matching `role` before any inner helper accesses membership fields.
   - **CHAIRMAN:** Active workspace Chairman accesses enterprise-wide records strictly inside their assigned workspace (cross-workspace access denied).
   - **SENIOR_MANAGEMENT:** Strict conjunctive scope `rec.orgUnitId == m.orgUnitId && rec.seniorManagementUid == uid` (prevents overlapping-unit leakage and immediately revokes stale access on reassignment).
   - **MANAGER:** Strict conjunctive scope `rec.teamId == m.teamId && rec.managerUid == uid` (prevents cross-manager access through overlapping `teamId` and immediately revokes stale access on reassignment).
   - **AGENT:** Strictly `rec.assignedAgentUid == uid` (leads, customers, bookings, payments) and `rec.recipientUid == uid` (commissions, commissionLedger, walletTransactions, payouts). **No `ownerId` fallback** — reassignment immediately revokes the prior Agent's read and update access.
   - **CUSTOMER:** Strictly `rec.customerUid == uid` on `customers`, `bookings`, and `payments` (plus `ventures` read). Zero access to internal leads, commissions, wallets, payouts, settlements, or audit logs.
   - **Create-Time Hierarchy Binding:** All hierarchy metadata supplied on `create` (`teamId`, `managerUid`, `orgUnitId`, `seniorManagementUid`, `assignedAgentUid`) is validated against the caller's trusted workspace membership record `m` and typed/length-checked (MED-02).
   - `workspaces/{wsId}.activeRoleLabel` and browser role switchers are **never** used for authorization.
4. **Strict Financial & Booking Boundaries (MED-01)**:
   - `commissions`, `commissionLedger`, `walletTransactions`, `payouts`, `settlements`: **Browser `create`, `update`, `delete` unconditionally `false`** (backend Admin SDK only).
   - `bookings`: Browser `create` restricted strictly to `status == 'PENDING_APPROVAL'` and `collectedAmount == 0`; `update` and `delete` unconditionally `false`.
   - `payments`: Browser `create` restricted strictly to `status == 'PENDING'` **AND** verified against an existing booking in the **same workspace** (`hasValidPaymentBookingLink`) belonging to the submitting customer/agent/manager/SM; `update` and `delete` unconditionally `false`.
   - `ccCommissionPercent` locked to `0`; `cadreRank == 'CC'` allowed exclusively for `CHAIRMAN`.
5. **Hardened Audit Logging (HIGH-03)**:
   - `financialAuditLogs` and `securityAuditLogs`: **100% backend-generated** (`create, update, delete: if false`).
   - `auditLogs`: Append-only (`update: if false`, `delete: if false`), verified `actorUid == request.auth.uid`, `source == 'CLIENT_APP'`, server timestamp `createdAt == request.time`, and **strict explicit action allowlist**:
     `['WORKSPACE_SYNCED', 'LEAD_CAPTURED', 'LEAD_STATUS_UPDATED', 'LEAD_NOTE_ADDED', 'SITE_VISIT_SCHEDULED', 'BOOKING_DRAFT_SUBMITTED', 'PAYMENT_CLAIM_SUBMITTED', 'DOCUMENT_METADATA_REGISTERED']`.
6. **Frontend Role Alignment (MED-03)**:
   - `src/lib/roleAuthorization.ts` requires `user.emailVerified === true` before recognizing `/admins/{uid}` or activating organization roles, and downgrades UI state to restricted `CUSTOMER` with an authorization notice whenever workspace membership is missing, suspended, revoked, or conflicting.
7. **Realtime Database Locked & Firebase Storage Disabled (Spark Plan)**:
   - `database.rules.json` enforces `{ ".read": false, ".write": false }`.
   - Firebase Storage is not enabled or initialized anywhere.

## 2. Adversarial Security Test Matrix (Verified Against Live Firestore Emulator)
1. Anonymous read/write denied on all collections.
2. Unverified (`email_verified == false`) user denied all writes and all org workspace reads.
3. Global `/admins/{uid}` create/update/delete denied for all browser clients (including existing verified admins); global admin without workspace membership denied org data access.
4. Self-promotion denied on `/roles/{uid}` and `/workspaces/{wsId}/members/{uid}`; non-Chairman `CC` rank denied; hard deletes denied.
5. Suspended global role, suspended workspace membership, revoked workspace membership, and conflicting role vs membership all denied.
6. Agent stale access after lead reassignment denied (read and update); reassigned Agent granted access.
7. Overlapping Manager `teamId` denied; reassigned Manager/SM stale access denied; Agent/Manager spoofed `teamId`/`orgUnitId` on `create` denied.
8. Customer cross-customer read denied; customer payment against unrelated or non-existent `bookingId` denied; valid linked `PENDING` payment allowed.
9. Customer `customerUid` and Agent `assignedAgentUid`/`teamId` tampering on `update` denied.
10. Invalid types in optional hierarchy fields and missing required/scope fields fail securely.
11. Browser-side writes to `commissions`, `commissionLedger`, `walletTransactions`, `payouts`, `settlements`, and updates to `bookings`/`payments` denied across all 5 roles.
12. Lowercase, reordered, whitespace-padded, unrecognized, and privileged client audit actions denied; audit log update/delete denied.
13. Cross-workspace reads/writes denied; personal workspace `ws_{uid}` sync verified without financial privileges.
