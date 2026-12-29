# Financial Reconciliation and Audit Controls (Chapter 8.8)

## 1. Cross-Ledger Deterministic Reconciliation (`src/lib/finance/reconciliationService.ts`)
`runFinancialReconciliation` inspects all active financial sub-ledgers in exact integer paise and produces an immutable `ReconciliationRecord` (`BALANCED` or `DISCREPANCY_DETECTED`).

## 2. Automated Verification Checks
1. **Calculation Conservation (`POOL_VS_ALLOCATION_MISMATCH`)**: Confirms for every `CommissionCalculation` that `sum(cumulativeEligiblePaise) + companyRetainedTotalPaise === cumulativeEligiblePoolPaise` and `reconciled === true`.
2. **Chairman Club Zero-Commission Invariant (`CC_NONZERO_VIOLATION`)**: Flags any non-zero `CC` allocation across calculations, ledger entries, or payouts.
3. **Ledger vs Derived Wallet Parity (`LEDGER_VS_WALLET_MISMATCH`)**: Confirms that the aggregate sum of derived wallet categories (`pending + available + reserved + paid`) equals active non-reversed commission ledger entries plus net authorized wallet adjustments.
4. **Tax Net-Payable Arithmetic (`TAX_NET_PAYABLE_MISMATCH`)**: Verifies `grossCommissionPaise - tdsAmountPaise + totalGstPaise === netPayablePaise` for every `TaxDeductionRecord`.
5. **Settlement vs Confirmed Payouts (`SETTLEMENT_VS_PAYOUT_MISMATCH`)**: Verifies every confirmed `PAID` payout linked to a settlement matches `settlement.netPayablePaise`.

## 3. Immutable Financial Audit Trail (`FinancialAuditRecord`)
Every calculation, recalculation, ledger reversal, approval decision, settlement creation, tax configuration version, payout state transition, wallet adjustment, and reconciliation run appends an immutable `FinancialAuditRecord` and mirrors it into the workspace audit log (`AjaStoreContext.auditLogs`).
