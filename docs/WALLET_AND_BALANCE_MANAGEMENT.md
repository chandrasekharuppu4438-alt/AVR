# Wallet and Balance Management (Chapter 8.4)

## 1. Authoritative Ledger-Derived Architecture (`src/lib/finance/walletService.ts`)
Mutable client-side balance fields (`member.walletAvailable`, `walletPending`, `walletReserved`) are **never** treated as the authoritative source of truth. Instead, `deriveWalletAccount` deterministically computes every wallet account from immutable records:
- `CommissionLedgerEntry` (pending, approved, settlement-eligible, settled, reversed, adjusted)
- `FinancialWalletTxn` (authorized credit/debit adjustments, reserves, payout debits, restores)
- `FinancialPayoutRecord` (active reserved payouts vs confirmed `PAID` payouts)

## 2. Six Authoritative Balance Categories (`WalletAccountDerived`)
1. `pendingPaise`: Pending, manager-reviewed, or returned-for-correction commission entries.
2. `approvedPaise`: Approved commissions not yet batched into a settlement.
3. `availableForSettlementPaise`: Net approved/settlement-eligible balance minus active payout reservations and confirmed disbursements.
4. `reservedForPayoutPaise`: Gross funds currently locked in `REQUESTED`, `APPROVED`, or `DISBURSEMENT_PENDING` payouts.
5. `paidSettledPaise`: Gross funds confirmed paid via real bank UTR disbursement or settled ledger records.
6. `reversedPaise` & `adjustedNetPaise`: Explicit reversal totals and net authorized adjustment impact.

## 3. Financial Safeguards
- **Anti-Self-Crediting**: `createAuthorizedWalletAdjustment` enforces `actorId !== targetMember.id` and restricts wallet adjustments to `SENIOR_MANAGEMENT` and `CHAIRMAN`.
- **Chairman Club Block**: `CC` accounts cannot receive commission wallet credits.
- **Negative Balance Protection**: Debits exceeding `availableForSettlementPaise` are blocked unless explicitly overridden by authorized management.
- **Idempotency & Mandatory Source References**: `createWalletTransactionEntry` rejects empty `sourceRefId` and duplicate `idempotencyKey` values.
- **Opening/Closing Statements**: `buildWalletStatement` computes exact opening balance, period credits, debits, reversals, and closing balance for any date range.
