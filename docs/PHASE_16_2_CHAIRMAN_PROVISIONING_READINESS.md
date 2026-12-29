# AJA Real Estate (`ajarealventures`) — Phase 16, Stage 16.2 Chairman Provisioning Readiness

**Stage Status:** `CONDITIONALLY COMPLETE` (Runbook & rules verified; production Chairman account NOT yet provisioned)

---

## 1. Runbook Verification (`docs/CHAIRMAN_PROVISIONING_RUNBOOK.md`)

- **No Public Chairman Registration:** Verified in `firestore.rules` — `/admins/{userId}` enforces `allow create, update, delete: if false;`, and `/roles/{userId}` + `/workspaces/{wsId}/members/{userId}` require `isAdmin() && userId != request.auth.uid`.
- **Verified Identity Requirement:** Step 1 requires `email_verified === true` via Google Sign-In or verified Email/Password before bootstrap.
- **Dual-Layer Provisioning:** Requires creating `/admins/<CHAIRMAN_UID>`, `/roles/<CHAIRMAN_UID>` (`role: "CHAIRMAN"`, `cadreRank: "CC"`, `workspaceId: "ws_aja_org"`, `status: "ACTIVE"`), `/workspaces/ws_aja_org` (`ccCommissionPercent: 0`), and `/workspaces/ws_aja_org/members/<CHAIRMAN_UID>`.
- **Duplicate & Self-Promotion Prevention:** `firestore.rules` blocks self-promotion (`userId != request.auth.uid`) and enforces `data.role == 'CHAIRMAN' ? data.cadreRank == 'CC' : data.cadreRank != 'CC'`.
- **Backend Verification:** `orgRoleMiddleware.ts` (`createFirestoreMembershipResolver`) verifies both `/roles/{uid}` (`ACTIVE`) and `/workspaces/{wsId}/members/{uid}` (`ACTIVE`) with matching `role`.

## 2. Production Restriction
- No production Chairman account has been created or activated. Execution awaits explicit `GOV-04` and `GOV-05` authorization.
