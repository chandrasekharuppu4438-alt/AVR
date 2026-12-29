# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.5 Settlement Architecture

## 1. Collections & Immutability
- `workspaces/{wsId}/settlementBatches/{batchId}` — Batch lifecycle state (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `CANCELLED`, `RECONCILIATION_REQUIRED`).
- `workspaces/{wsId}/settlementEntries/{batchId}_{uid}` — Append-only beneficiary-grouped totals referencing `ledgerEntryIds`.
- `workspaces/{wsId}/settlementEvents/{eventId}` — Append-only lifecycle event log created via `.create()`.
- `workspaces/{wsId}/settlementLedgerLocks/{ledgerEntryId}` — Atomic double-settlement prevention lock (deleted only when a batch is `REJECTED`).

## 2. State Machine
`DRAFT` → `PENDING_APPROVAL` → `APPROVED` (requires `reconciliationPassed === true` and anti-self-approval). Discrepancies move the batch to `RECONCILIATION_REQUIRED` and block submission/approval.
