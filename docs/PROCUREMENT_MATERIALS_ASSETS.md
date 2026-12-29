# AJA Real Estate — Procurement, Materials & Site Asset Management (Submodule 10.6)

## Purpose
Controls end-to-end site material requisitions, partial and full delivery receipts, and on-site equipment/stock registers with strict separation from Chapter 8 financial disbursements.

## Workflow State Machine (`src/lib/operations/vendorProcurementService.ts`)
- **Authoritative Transitions (`ALLOWED_PROCUREMENT_TRANSITIONS`)**:
  `DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED | REJECTED → ORDERED → PARTIALLY_RECEIVED → RECEIVED → CLOSED`
- **Approval Governance**: `APPROVED` and `REJECTED` transitions require executive authority (`CHAIRMAN` / `SENIOR_MANAGEMENT`) and enforce anti-self-approval against `requestedByMemberId`. Rejections require a written decision note.
- **Receipt Controls**: Partial and full receipts validate `receivedQuantityIncrement > 0` and block over-receiving beyond `quantityOrdered`. Each valid receipt automatically updates `SiteMaterialAssetRecord` stock quantities (`applySiteStockReceipt`).
- **Site Equipment Register**: Tracks on-site equipment assets with condition states (`GOOD`, `MAINTENANCE_DUE`, `DAMAGED`).
- **Financial Isolation Invariant**: Every `ProcurementRequest` enforces `triggersFinancialPayout: false` — procurement workflows never disburse funds or write to Chapter 8 wallet/commission ledgers.
