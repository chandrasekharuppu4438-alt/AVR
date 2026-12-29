# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.5 Payout Workflow

## 1. Test-Only State Machine (`payoutService.ts`)
- `POST /api/v1/payouts/requests` → `PENDING_APPROVAL` (checks active membership, `rank !== 'CC'`, and `amountPaise <= netEarnedCommissionPaise - reservedPaise`).
- `POST /api/v1/payouts/:payoutId/approve` → `APPROVED` (`CHAIRMAN` / scoped `SENIOR_MANAGEMENT`, strict anti-self-approval; `bankExecutionStatus: 'PROCESSING_DISABLED_PENDING_DEC_02_DEC_03'`).
- `POST /api/v1/payouts/:payoutId/reference` → `CONFIRMATION_PENDING` (locks unique `utrReference` in `payoutReferences/{sha256(utr)}`; keeps `utrVerified: false`).
- `POST /api/v1/payouts/:payoutId/confirm` → **Blocked (`422 BUSINESS_VALIDATION_ERROR`)** until independent bank verification and statutory approvals `DEC-02`/`DEC-03` are completed.
- `POST /api/v1/payouts/:payoutId/reject` → `REJECTED`; `POST /api/v1/payouts/:payoutId/cancel` → `CANCELLED` (from `PENDING_APPROVAL` only).
