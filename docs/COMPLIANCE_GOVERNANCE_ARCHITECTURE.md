# Submodule 11.1 — Compliance, Governance & BI Architecture

## Objective
Establish a Firebase-first, workspace-scoped compliance, privacy, omnichannel governance, and executive business intelligence architecture for AJA Real Estate without introducing duplicate databases or breaking Chapters 1–10.

## Workspace-Scoped Firestore Collections (8)
Defined in `src/lib/governance/governanceFirestoreConfig.ts`:
- `workspaces/{workspaceId}/legalComplianceRecords`
- `workspaces/{workspaceId}/privacyDataRequests`
- `workspaces/{workspaceId}/consentRecords`
- `workspaces/{workspaceId}/notificationTemplates`
- `workspaces/{workspaceId}/notificationDeliveries`
- `workspaces/{workspaceId}/policyDecisionSnapshots`
- `workspaces/{workspaceId}/executiveBiSnapshots`
- `workspaces/{workspaceId}/governanceAuditLogs`

## Composite Indexes (8)
Indexed across `(category, status)`, `(ventureId, expiryDate)`, `(status, createdAt)`, `(subjectId, channel)`, `(category, createdAt)`, `(decisionId, updatedAt)`, `(periodKey, generatedAt)`, and `(action, timestamp)`.

## Immutable Governance Invariants
- `noFabricatedStatutoryCertificates: true`
- `statutoryFinancialRecordsNeverHardDeleted: true`
- `explicitConsentRequiredForExternalChannels: true`
- `deterministicBiCalculationsOnly: true`
- `aiLegalOrFinancialSignOffAllowed: false`
