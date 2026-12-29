# Agent Payouts and Disbursement Management (Chapter 8.7)

## 1. Payout Queue & Disbursement Service (`src/lib/finance/payoutService.ts`)
Manages the end-to-end lifecycle of agent commission payouts from request/settlement queuing to verified treasury bank confirmation:
`REQUESTED` → `APPROVED` → `DISBURSEMENT_PENDING` → `PAID` (or `FAILED` / `REJECTED` / `REVERSED`).

## 2. Honest Bank Adapter Boundary
- `getBankDisbursementAdapterStatus()` explicitly returns `{ providerType: 'BANK_DISBURSEMENT', status: 'PROVIDER_NOT_CONFIGURED', configured: false }`.
- The platform **never** simulates bank transfer completion, never generates fake UTR numbers, and never auto-marks payouts as `PAID`.

## 3. Treasury & Security Controls
- **Ledger-Derived Balance Verification**: Standalone payout requests validate strictly against `derivedWallet.availableForSettlementPaise`, never mutable client balance fields.
- **Chairman Club Block**: `CC` accounts are strictly blocked from requesting or receiving commission payouts.
- **Mandatory Real Bank UTR**: `transitionPayoutStatus(..., action: 'CONFIRM_PAID')` requires an authorized executive (`SENIOR_MANAGEMENT` or `CHAIRMAN`), anti-self-approval (`actorId !== payout.memberId`), and a non-empty real bank UTR/NEFT/RTGS reference (minimum 6 characters).
- **Failure & Reversal Safety**: Marking a payout `FAILED`, `REJECTED`, or `REVERSED` requires an explicit reason and emits a `PAYOUT_FAILURE_RESTORE` wallet transaction restoring reserved balances cleanly.
