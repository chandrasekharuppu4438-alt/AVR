# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.3 Security Validation

## 1. Authentication & Server-Side Authorization
- Every booking and payment API route requires `createAuthMiddleware(verifyIdToken)` (`checkRevoked = true`, `email_verified === true`) and `createOrgMembershipMiddleware` (`/roles/{uid}` + `/workspaces/{wsId}/members/{uid}` active status).
- Management operations (`approve`, `reject`, `confirm`, `verify`) are restricted to `CHAIRMAN` or `SENIOR_MANAGEMENT` matching `orgUnitId` and `seniorManagementUid`.
- Anti-self-approval rejects `actor.uid === ownerId`, `actor.uid === assignedAgentUid`, and `actor.memberId === agentMemberId`.

## 2. Financial & Data Integrity Controls
- Client-submitted financial values cannot override authoritative booking/payment records.
- External payment references are locked atomically in `workspaces/{wsId}/paymentReferences/{refHash}` inside Firestore transactions.
- `commissionEngine.ts` and `moneyMath.ts` remain completely unmodified; commission ledger posting and wallet mutations remain locked at `501 POLICY_LOCKED`.
- All Firestore reads execute before writes inside `db.runTransaction(...)`, committing business state, `financialAuditLogs`, and `idempotencyKeys` atomically.

## 3. Remaining Security Blockers Before Production
- Live Firebase ID token verification requires deployed `/roles/{uid}` and `/workspaces/ws_aja_org/members/{uid}` records and Chairman provisioning (`docs/CHAIRMAN_PROVISIONING_RUNBOOK.md`).
- Statutory gates `DEC-01`, `DEC-02`, and `DEC-03` remain required prior to live money / payout activation.
