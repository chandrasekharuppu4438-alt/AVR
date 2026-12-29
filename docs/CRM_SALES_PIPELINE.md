# Chapter 6.5 — CRM Sales Pipeline, Priority Scoring & SLA Ageing

## 1. Twelve-Stage Sales Pipeline
`CRM_PIPELINE_STAGES` (`src/lib/crm/crmPipeline.ts`) models the complete real estate lifecycle from enquiry to verified booking:
1. `NEW`
2. `CONTACT_PENDING`
3. `CONTACTED`
4. `QUALIFIED`
5. `REQUIREMENT_COLLECTED`
6. `SITE_VISIT_SCHEDULED`
7. `SITE_VISIT_COMPLETED`
8. `NEGOTIATION`
9. `BOOKING_IN_PROGRESS`
10. `CONVERTED`
11. `ON_HOLD`
12. `LOST`

Lossless mapping to live Firestore rules (`mapCrmStageToFirestoreLeadStatus`) ensures backward compatibility with existing cloud sync.

## 2. Unified Stage Transition Validation (Drag-and-Drop & Stage Actions)
- `SalesPipelinePanel.tsx` supports both Kanban drag-and-drop and dropdown/button stage actions.
- **Both paths call the exact same authoritative validator** (`validateStageTransition` via `transitionLeadStage` in `CrmContext.tsx`):
  - Enforces `ALLOWED_STAGE_TRANSITIONS` (no invalid stage skipping).
  - Moving to `LOST` requires a mandatory `lostReason` (minimum 4 characters).
  - Moving to `CONVERTED` requires a verified `convertedBookingId` matching an existing `CONFIRMED` booking in `AjaStoreContext.bookings`.
  - Reopening from `LOST` or `ON_HOLD` requires a documented `reopenReason` and authorization.
  - Every transition records `StageHistoryEntry` with `via: 'DRAG_AND_DROP' | 'STAGE_ACTION'`, actor identity, and timestamp.

## 3. Deterministic Explainable Lead Priority Scoring
`calculateLeadPriority` computes a transparent 0–100 priority score and tier (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) with itemized `PriorityReasonFactor[]` explanations based strictly on operational signals:
- Pipeline stage advancement
- Purchase timeframe urgency
- Stated property budget tier
- Completed or confirmed site visits
- Overdue follow-up escalation risk
- **Fairness Guarantee**: `protectedAttributesExcluded: true` — demographic, caste, religion, gender, and other protected personal attributes are never collected or used in scoring.

## 4. Configurable SLA & Lead Ageing Metrics
- `DEFAULT_CRM_SLA_CONFIG` (`isOfficialBusinessSla: false`) provides workspace-configurable thresholds (`firstContactHours`, `unassignedHours`, `stageStaleDays`, `overdueFollowUpGraceHours`) editable by `CHAIRMAN` and `SENIOR_MANAGEMENT`.
- `calculateLeadAgeing` computes `hoursSinceEnquiry`, `daysSinceEnquiry`, `hoursToFirstContact`, `daysInCurrentStage`, `hoursUnassigned`, `overdueFollowUpHours`, and boolean breach flags surfaced cleanly on pipeline cards and the Lead Ageing report.
