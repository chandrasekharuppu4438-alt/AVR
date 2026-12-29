# AJA Real Estate — Layout Planning & Plot Master Management (Submodule 10.3)

## Purpose
Manages versioned masterplan layouts and operational plot master records while safely integrating with Chapter 5 Property Discovery and Chapter 7 Booking Inventory without overwriting active bookings or fabricating GPS coordinates.

## Implementation (`src/lib/operations/layoutPlotMasterService.ts` & `LayoutPlotMasterPanel.tsx`)
- **Versioned Layout Governance (`registerProjectLayout`, `transitionLayoutApproval`)**:
  - New layouts start in `DRAFT` with `publishableToDiscovery: false`.
  - Approving a layout requires executive authority (`CHAIRMAN` / `SENIOR_MANAGEMENT`), anti-self-approval, and a mandatory approved authority document reference (`approvedDocumentRef`).
- **Operational Plot Master Registry (`createPlotMasterRecord`)**:
  - Blocks duplicate plot numbers within the same layout and rejects non-positive width, length, or area values.
  - Strictly initializes `verifiedCoordinates: null` — GPS coordinates are never auto-invented.
  - Synchronizes plot `operationalStatus` read-only from live Chapter 7 `AjaStoreContext.plots` so operational views never overwrite active customer bookings or silently release reserved plots.

## Live 6-Class Inventory Reconciliation Engine (`runInventoryReconciliation`)
Detects and reports:
1. `DUPLICATE_PLOT_NUMBER`
2. `INVALID_DIMENSIONS`
3. `MISSING_LAYOUT_REF`
4. `INCONSISTENT_PROJECT_REF`
5. `CONFLICTING_BOOKING_STATUS`
6. `UNAPPROVED_LAYOUT_PUBLISHED`
