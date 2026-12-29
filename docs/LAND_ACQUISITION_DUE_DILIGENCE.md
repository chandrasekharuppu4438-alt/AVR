# AJA Real Estate — Land Acquisition, Site Onboarding & Due Diligence (Submodule 10.2)

## Purpose
Provides controlled parcel onboarding, an 11-item operational due-diligence checklist across 8 governed statuses, restricted ownership document masking, and explicit document-view audit logs.

## Implementation (`src/lib/operations/landDueDiligenceService.ts` & `LandDueDiligencePanel.tsx`)
- **Site Onboarding (`onboardLandSite`)**: Captures site parcel name, location, optional unverified/verified survey reference (never fabricated), land extent & unit, classification, acquisition status (`IDENTIFIED` → `ACQUIRED` / `ON_HOLD`), and boundary references.
- **11-Item Due-Diligence Checklist (`DUE_DILIGENCE_CATEGORIES`)**: Tracks `OWNERSHIP_DOCUMENTATION`, `TITLE_VERIFICATION`, `ENCUMBRANCE_VERIFICATION`, `SURVEY_BOUNDARY_VERIFICATION`, `LAND_USE_VERIFICATION`, `ACCESS_ROAD_VERIFICATION`, `LOCAL_AUTHORITY_APPROVALS`, `ENVIRONMENTAL_REQUIREMENTS`, `RERA_VERIFICATION`, `LEGAL_REVIEW`, and `OUTSTANDING_DOCUMENTATION`.
- **8 Controlled Statuses**: `NOT_STARTED`, `IN_PROGRESS`, `DOCUMENTS_PENDING`, `UNDER_REVIEW`, `VERIFIED`, `REJECTED`, `EXPIRED`, `NOT_APPLICABLE`.
- **Evidence & Rejection Gates**: `VERIFIED` requires an authorized supporting document reference; `REJECTED` requires a written rejection reason (≥ 6 chars).

## Security & Legal Safeguards
- **Restricted Ownership Documents**: `sanitizeSiteForRole()` strips ownership summaries and replaces restricted ownership/title deed refs with `[RESTRICTED_OWNERSHIP_DOC]` for `MANAGER` and `AGENT` roles.
- **Access Audit Trail**: Every explicit document view records a `SiteDocumentAccessLog` mirrored to the executive audit trail.
- **Non-Legal-Certification Invariant**: Every record enforces `internalChecklistNotLegalCertification: true` — completing the checklist tracks internal operational readiness only and never claims statutory or legal title clearance.
