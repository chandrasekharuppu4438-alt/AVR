# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.5 Reconciliation Report

## 1. Reconciliation Rules (`settlementReconciliationService.ts`)
- Verifies every source `ledgerEntryId` exists in the same workspace, has `entryType === 'COMMISSION_CREDIT'`, `beneficiaryCadre !== 'CC'`, `commissionAmountPaise > 0`, is not reversed (`commissionReversals/{id}` / `status === 'REVERSED'`), and is not locked by another batch.
- Verifies `sum(includedCreditsPaise) === batch.totalGrossAmountPaise`.
- Any discrepancy produces `passed: false`, transitions the batch to `RECONCILIATION_REQUIRED`, and records `SETTLEMENT_RECONCILIATION_FAILED`.
