# AJA Real Estate — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every `/users/{userId}` document and `/workspaces/{workspaceId}` document is strictly scoped to `request.auth.uid` (or a verified admin via `/admins/{uid}` or bootstrapped verified email `chandrasekharuppu4438@gmail.com`).
2. **Master Gate Subcollection Sync**: All operational subcollections (`ventures`, `leads`, `bookings`, `payments`, `commissions`, `auditLogs`) verify ownership against the parent `/workspaces/{workspaceId}` document via `get()` and enforce matching `ownerId`.
3. **Chairman Club Zero-Commission Law**: `Workspace.ccCommissionPercent` must equal `0`. `CommissionRecord.rank` enum strictly excludes `'CC'` so Chairman Club can never receive a commission payout entry in Firestore.
4. **Temporal & Immutability Integrity**: `createdAt` must equal `request.time` on creation and remain immutable on update. `ownerId` is immutable after creation.
5. **Terminal State Locking**: Once a `BookingRecord` is `CANCELLED`, a `PaymentRecord` is `VERIFIED`/`REJECTED`, or a `CommissionRecord` is `APPROVED`/`REVERSED`, non-admin clients cannot mutate those records.
6. **Append-Only Audit Trail**: `/workspaces/{workspaceId}/auditLogs/{auditId}` allows create and owner read only; update and delete are denied to non-admins.
7. **ID & Size Hardening**: Every single-doc path variable uses `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), and every string field enforces explicit `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Spoofed Owner**: `POST /workspaces/ws1` with `ownerId: "victim-uid"`.
2. **Shadow Field Injection**: `POST /workspaces/ws1/leads/l1` containing extra ghost field `isVerified: true`.
3. **Chairman Club Commission Bypass**: `POST /workspaces/ws1/commissions/c1` with `rank: "CC"` and `commissionAmount: 50000`.
4. **CC Entitlement Tampering**: `PATCH /workspaces/ws1` setting `ccCommissionPercent: 10`.
5. **Unverified Admin Email Spoof**: Request with `token.email: "chandrasekharuppu4438@gmail.com"` and `email_verified: false`.
6. **Self-Assigned Admin Marker**: Non-admin `POST /admins/attacker-uid`.
7. **Cross-Tenant PII Read**: Authenticated user B attempting `GET /users/userA` or `LIST /workspaces/wsA/leads`.
8. **Invalid Path Variable Injection**: `POST /workspaces/ws1/ventures/bad$id!with/junk`.
9. **Client-Forged Timestamp**: `POST /workspaces/ws1/auditLogs/a1` with backdated `createdAt` != `request.time`.
10. **Terminal Payment Reversal**: Non-admin `PATCH /workspaces/ws1/payments/p1` changing `VERIFIED` back to `PENDING`.
11. **Oversized String Exhaustion**: `POST /workspaces/ws1/leads/l2` with `notes` of 10,000 characters (`> 500`).
12. **Audit Log Tampering**: Non-admin `DELETE /workspaces/ws1/auditLogs/a1`.

## 3. Master Source of Truth
- **Auth Root**: `/users/{uid}` and `/admins/{uid}`.
- **Workspace Root**: `/workspaces/{workspaceId}` owns `ventures`, `leads`, `bookings`, `payments`, `commissions`, and `auditLogs`.
