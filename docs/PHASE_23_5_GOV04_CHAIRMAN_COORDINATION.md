# AJA Real Estate (`ajarealventures`) — Phase 23, Stage 23.5 GOV-04 Chairman Coordination

**Status:** `PENDING / NOT SCHEDULED` *(Zero accounts created; zero identity docs stored)*

## 1. Offline Verification & Bootstrap Coordination Checklist
- **Authorized Verifier:** Project Owner / designated executive authority verifies government & corporate identity offline.
- **Document Safeguard:** Identity documents are never stored in Git, source code, or public Firestore collections.
- **Firebase Prerequisites:** `email_verified === true` on designated account; `firestore.rules` deployed (`GOV-05`); Console bootstrap of `/admins/<UID>`, `/roles/<UID>` (`CHAIRMAN`, `CC`), `/workspaces/ws_aja_org`, and `/members/<UID>`.
- **Audit Evidence:** Record offline verification confirmation reference and post-bootstrap `securityAuditLogs` check without storing PII.
