# AJA Real Estate — Quality Inspections, Snag Lists & Compliance Sign-Off (Submodule 10.7)

## Purpose
Provides structured site and milestone quality assurance (QA) inspections, defect/snag remediation tracking, and evidence-gated executive sign-off.

## Implementation (`src/lib/operations/qualityHandoverAnalyticsService.ts` & `QualityHandoverPanel.tsx`)
- **Quality Inspections (`createQualityInspection`, `signOffQualityInspection`)**:
  - Links inspections to parent projects, optional infrastructure milestones, and contractors.
  - Executive sign-off (`PASSED` or `FAILED_WITH_SNAGS`) requires non-empty supporting evidence (`evidenceRefs`), a findings summary (≥ 6 chars), and passes anti-self-approval against `inspectorMemberId`.
  - Enforces `internalQaNotStatutoryCertification: true` — internal engineering QA records never claim government or statutory occupancy certification.
- **Snag Remediation Lifecycle (`logSnagDefect`, `transitionSnagStatus`)**:
  - Enforces `OPEN → IN_REMEDIATION → RE_INSPECTION → CLOSED` (with return to `IN_REMEDIATION` if re-inspection fails).
  - Closing a snag requires executive authorization (`canSignOffQualityAndHandover`) and a mandatory `remediationEvidenceRef`.
  - Live open `CRITICAL` snags automatically block project transitions to `READY_FOR_HANDOVER`/`COMPLETED` (10.1) and handover readiness sign-offs (10.8).
