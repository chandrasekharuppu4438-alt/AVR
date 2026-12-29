# Submodule 12.1 — Security, QA & Deployment Architecture

## Objective
Provide deterministic application security verification, 5-column financial QA regression proofs, isolated read-only AI advisory boundaries, checksummed disaster recovery backups, Firestore quota efficiency auditing, and honest Go-Live sign-off gates on AJA Real Estate's Firebase-first stack.

## Workspace-Scoped Firestore Collections (6)
Defined in `src/lib/readiness/readinessFirestoreConfig.ts`:
- `workspaces/{workspaceId}/securityAuditRuns/{runId}`
- `workspaces/{workspaceId}/qaRegressionRuns/{runId}`
- `workspaces/{workspaceId}/aiGuardrailPolicies/{policyId}`
- `workspaces/{workspaceId}/backupManifests/{manifestId}`
- `workspaces/{workspaceId}/releaseChecklists/{releaseId}`
- `workspaces/{workspaceId}/maintenanceLogs/{logId}`

## Immutable Readiness Invariants
- `authoritativeDatabase: 'FIREBASE_FIRESTORE'`
- `aiFinancialApprovalAllowed: false`
- `clientSideSecretsAllowed: false`
- `rpoTargetHours: 24`, `rtoTargetHours: 4`
