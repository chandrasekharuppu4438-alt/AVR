# AJA Real Estate — Project Portfolio & Lifecycle Management (Submodule 10.1)

## Purpose
Establishes an authoritative 12-stage operational lifecycle for real estate development projects inside AJA Real Estate, strictly separated from public venture discovery status, plot inventory availability, and customer booking state.

## 12-Stage Lifecycle State Machine (`src/lib/operations/projectLifecycleService.ts`)
- **Stages**: `INITIATION`, `LAND_DUE_DILIGENCE`, `PLANNING`, `APPROVAL_PENDING`, `APPROVED`, `DEVELOPMENT`, `INFRASTRUCTURE_EXECUTION`, `QUALITY_INSPECTION`, `READY_FOR_HANDOVER`, `COMPLETED`, `ON_HOLD`, `CANCELLED`.
- **Authoritative Transition Validator (`transitionProjectLifecycleStage`)**:
  - Validates current stage against `ALLOWED_PROJECT_TRANSITIONS`.
  - Requires a mandatory audit reason (≥ 8 chars) and supporting governance/document reference (≥ 3 chars).
  - Enforces executive-only authority (`CHAIRMAN` / `SENIOR_MANAGEMENT`, with anti-self-approval) for `APPROVED`, `COMPLETED`, and `CANCELLED`.
  - Enforces operational readiness gates: authorized due-diligence checklist completion before `APPROVED`, at least one `APPROVED` layout before `DEVELOPMENT`, and zero open `CRITICAL` quality snags before `READY_FOR_HANDOVER` or `COMPLETED`.

## Strict Module Separation
- Transitioning a project to `COMPLETED` never auto-marks plots `AVAILABLE` or `SOLD` and never mutates Chapter 7 customer bookings or Chapter 8 financial ledgers.
- Workspace collection model: `/workspaces/{workspaceId}/projects` (`FIRESTORE_OPERATIONS_COLLECTIONS.projects`).
