# Chapter 6.8 — Customer Interaction History and Immutable Audit Trail

## 1. Chronological Customer Journey Timeline
`src/components/portal/crm/InteractionTimelinePanel.tsx` and `CrmContext.tsx` maintain an append-only timeline covering 18 lifecycle event types (`CustomerInteractionType`):
- `CUSTOMER_REGISTERED`, `ENQUIRY_RECEIVED`, `LEAD_CREATED`, `LEAD_ASSIGNED`, `LEAD_REASSIGNED`
- `AGENT_CONTACT`, `REQUIREMENT_UPDATED`, `PROPERTY_VIEWED_CRM`
- `FOLLOW_UP_SCHEDULED`, `FOLLOW_UP_COMPLETED`
- `SITE_VISIT_SCHEDULED`, `SITE_VISIT_COMPLETED`
- `NEGOTIATION_STARTED`, `BOOKING_INITIATED`, `BOOKING_VERIFIED`, `LEAD_LOST`
- `PROFILE_ARCHIVED`, `PROFILE_RESTORED`

Timeline views support filtering by customer, activity type, start date, and full-text search across authorized records.

## 2. Internal Staff Notes vs. Customer-Visible Updates
- Staff can attach **Internal Staff Notes** (`internalNotes`) and optional attachment metadata (`attachmentRefs`) for advisor/manager handoff.
- Publishing a note to the Customer Portal requires explicit authorization (`customerVisibleAuthorized: true` + `customerVisibleNote`).
- `filterInteractionsForRole` strictly enforces privacy isolation: when `role === 'CUSTOMER'`, it returns only records matching `customerSelfId` where `customerVisibleAuthorized === true`, and strips `internalNotes` (`undefined`) before rendering.

## 3. Immutable CRM Audit History
- Every CRM write operation (customer create/edit/archive/restore, consent update, document attachment, lead capture, priority override, assignment/reassignment/approval, pipeline transition, SLA update, follow-up lifecycle, site visit lifecycle, and CSV import) appends an immutable `CrmAuditRecord` (`immutable: true`) with `actorMemberId`, `actorName`, `actorRole`, `action`, `targetType`, `targetId`, `previousValue`, `newValue`, `reason`, and ISO `timestamp`.
- CRM audit entries are also mirrored into `AjaStoreContext.auditLogs` via `appendExternalAuditLog` so signed-in workspaces include CRM audit events in existing two-way Firestore cloud synchronization.
- `filterAuditLogsForRole` grants `CHAIRMAN` and `SENIOR_MANAGEMENT` global read-only access, scopes `MANAGER` and `AGENT` to their authorized team/self records, and returns `[]` (complete denial) for `CUSTOMER`.
