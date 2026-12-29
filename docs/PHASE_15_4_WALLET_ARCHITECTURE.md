# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.4 Wallet Architecture

## 1. Derived-Balance Principle
- Implemented in `AVR/backend/src/wallet/`: `walletTypes.ts`, `walletErrors.ts`, `walletSchemas.ts`, `walletSummaryService.ts`, `walletService.ts`, `walletController.ts`.
- **No mutable wallet balance field exists.** Every summary (`totalCommissionCreditsPaise`, `totalReversalsPaise`, `totalAdjustmentsPaise`, `netEarnedCommissionPaise`, `reconciledWithLedger`) is computed dynamically from append-only `commissionLedger` and `walletTransactions`.
- Every `walletTransactions` credit/debit references a valid `ledgerEntryId` (`wtx_{sha256(wsId|ledgerEntryId).slice(0,28)}`).
- `availableAmountPaise` and `pendingAmountPaise` remain `null` (`LOCKED_PENDING_DEC_02_DEC_03`) until statutory & payout gates `DEC-02`/`DEC-03` are approved.

## 2. Role-Scoped Read Access
- `CHAIRMAN`: any member in workspace.
- `SENIOR_MANAGEMENT`: self or members in matching `orgUnitId`.
- `MANAGER`: self or downline team members (`teamId + managerUid`).
- `AGENT`: own wallet only (`me/summary`, `me/transactions`).
- `CUSTOMER`: `403 FORBIDDEN`.
