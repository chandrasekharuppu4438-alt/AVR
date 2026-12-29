# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.4 Reversal & Adjustment Policy

## 1. Append-Only Reversal Design
- Implemented in `AVR/backend/src/commission/commissionReversalService.ts` (`POST /api/v1/commissions/:ledgerEntryId/reverse`).
- **Original Entry Preserved:** The original `COMMISSION_CREDIT` document in `commissionLedger` is never deleted or overwritten.
- **Atomic Reversal:** Creates a new `rev_{originalLedgerEntryId}` entry (`entryType: 'COMMISSION_REVERSAL'`, negative `commissionAmountPaise`), a `commissionReversals/{originalLedgerEntryId}` lock preventing duplicate reversals (`409`), a `DEBIT` entry in `walletTransactions`, and a `COMMISSION_LEDGER_REVERSED` `financialAuditLogs` event.
- **Authorization:** Restricted to `CHAIRMAN` and scoped `SENIOR_MANAGEMENT` (`orgUnitId`); anti-self-reversal enforced (`actor.uid !== original.beneficiaryUid`).

## 2. Arbitrary Adjustments & Payouts Locked
- Arbitrary commission adjustments and payout/settlement execution remain disabled (`501 POLICY_LOCKED` on `/settlements` and `/payouts`) pending statutory approvals `DEC-01`, `DEC-02`, and `DEC-03`.
