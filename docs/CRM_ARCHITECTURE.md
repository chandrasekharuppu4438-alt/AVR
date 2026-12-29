# Chapter 6.1 — Customer Management & CRM Architecture

## 1. Objective & Firebase-First Reuse
Chapter 6 establishes a centralized Customer Management and Advanced CRM platform inside the existing **AJA Real Estate** React/TypeScript/Vite/Firebase application. It reuses Firebase Authentication, the authoritative workspace-scoped Firestore database, existing `Lead`, `Member`, `Venture`, `Plot`, and `Booking` models, and existing two-way Firestore cloud synchronization without introducing MongoDB or duplicating databases.

## 2. Architecture Layers
- **Domain Types** (`src/types/crm.ts`): Strongly typed entities for `Customer`, `CustomerPropertyRequirements`, `CRMConsent`, `CrmLeadMeta`, `EnrichedCrmLead`, `LeadAssignmentRecord`, `AgentAvailabilityConfig`, `CrmSlaConfig`, `FollowUpRecord`, `CommunicationTemplate`, `SiteVisitRecord`, `CustomerInteractionRecord`, `CrmAuditRecord`, `CRMNotification`, and `CRMImportJob`.
- **Service Layer** (`src/lib/crm/`):
  - `crmFirestoreConfig.ts` — Submodule manifest (`6.1`–`6.9`), workspace-scoped Firestore collection map, 8 composite index definitions, and lossless backward-compatible mappers between the 12 Chapter 6 pipeline stages / 12 lead sources and the existing `firestore.rules` allowlists (`NEW`, `CONTACTED`, `SITE_VISIT`, `CONVERTED`, `LOST` and `WEBSITE`, `3D_MASTERPLAN`, `REFERRAL`, `AGENT_APPLICATION`).
  - `crmPermissions.ts` — Exact 5-role RBAC matrix (`CHAIRMAN`, `SENIOR_MANAGEMENT`, `MANAGER`, `AGENT`, `CUSTOMER`), BFS team-hierarchy resolver (`getAuthorizedTeamMemberIds`), assignment guards, and role-scoped data filters.
  - `crmValidation.ts` — Phone/email normalization, customer & lead schema validation, manual-review duplicate detection, idempotency key builder, CSV formula-injection sanitization, and preview-before-confirm CSV parsers.
  - `crmPipeline.ts` — 12-stage transition table, unified drag-and-drop & action transition validator, deterministic explainable lead priority scoring (excluding protected traits), configurable SLA/ageing calculator, and 7-dimension customer segmentation.
  - `crmAssignment.ts` — Manual, workload-balanced, and round-robin allocation engine with inactive/CC/Customer/cross-team enforcement and zero-commission guarantee.
  - `crmCommunications.ts` — 9 follow-up categories, schedule classification, 7 approved communication templates, and honest external provider adapter interfaces (`WHATSAPP`, `SMS`, `EMAIL`) that never simulate delivery.
  - `crmSiteVisits.ts` — 60-minute conflict detector (agent & plot), window filters, and post-visit follow-up cadence recommendations.
  - `crmAnalytics.ts` — Role-scoped analytics snapshot across 6 domains (A–F) plus 8 dedicated operational reports strictly separated from commission/financial reconciliation.
- **State Orchestration** (`src/context/CrmContext.tsx`): Persists extended CRM state in browser storage (`aja_crm_state_v1`), automatically syncs new `AjaStoreContext` leads (including public website and 3D masterplan enquiries) into linked customer profiles, mirrors CRM audit entries into `AjaStoreContext.auditLogs` for Firestore cloud sync, and keeps zero fabricated site visits, follow-ups, or metrics.

## 3. Workspace-Scoped Firestore Collections & Indexes
All collections follow `/workspaces/{workspaceId}/...`:
- `customers`, `leads` (existing), `leadAssignments`, `followUps`, `siteVisits`, `customerInteractions`, `crmAuditLogs`, `crmNotifications`, `crmImportJobs`, `crmConsents`.
- 8 composite indexes are defined in `FIRESTORE_CRM_INDEX_PLAN` (`src/lib/crm/crmFirestoreConfig.ts`) supporting paginated, indexed queries by `archived + updatedAt`, `assignedAgentId + classification`, `crmStage + updatedAt`, `leadId + timestamp`, `ownerAgentId + status + scheduledDate`, `assignedAgentId + visitDate`, `customerId + timestamp`, and `recipientMemberId + read + createdAt`.

## 4. Compatibility & Security Boundaries
- Existing live `firestore.rules` remain intact and unweakened.
- Unauthenticated public enquiries stay honestly labeled `LOCAL_QUEUE_ONLY` / `LOCAL_DEMO_QUEUE` until signed-in cloud sync runs.
- Every CRM mutation appends an immutable `CrmAuditRecord` and `CustomerInteractionRecord` (no hard deletes; soft archival requires a documented reason).
