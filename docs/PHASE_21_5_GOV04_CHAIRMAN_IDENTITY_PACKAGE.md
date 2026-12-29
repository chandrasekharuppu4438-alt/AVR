# AJA Real Estate (`ajarealventures`) — Phase 21, Stage 21.5 GOV-04 Chairman Identity Package

**Status:** `PENDING` (Offline Checklist Only — Zero Credentials Stored; Account Not Provisioned)

## 1. Offline Identity Verification & Bootstrap Checklist
1. **Offline Identity Verification:** Project Owner verifies designated Chairman's government ID & corporate appointment offline (never store Aadhaar/PAN/passwords/OTPs in repo or Firestore public paths).
2. **Verified Auth Sign-In:** Chairman signs in via Google or verified Email/Password (`email_verified === true` confirmed in Firebase Auth Console).
3. **Bootstrap Execution (`docs/CHAIRMAN_PROVISIONING_RUNBOOK.md`):**
   - Create `/admins/<CHAIRMAN_UID>` via GCP IAM Firebase Console (`allow create, update, delete: if false` for browsers).
   - Create `/roles/<CHAIRMAN_UID>` (`role: "CHAIRMAN"`, `cadreRank: "CC"`, `workspaceId: "ws_aja_org"`, `status: "ACTIVE"`).
   - Create `/workspaces/ws_aja_org` (`ccCommissionPercent: 0`) and `/workspaces/ws_aja_org/members/<CHAIRMAN_UID>` (`ACTIVE`).
4. **Post-Bootstrap Security Check:** Confirm unprovisioned test user defaults to `CUSTOMER` and receives `PERMISSION_DENIED` on `/admins`, `/roles`, and `ws_aja_org`.

**Owner / IAM Admin Verification:** `_________________________` | **Date:** `_____________`
