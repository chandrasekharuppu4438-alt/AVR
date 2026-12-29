# Commission Approval and Settlement (Chapter 8.5)

## 1. Multi-Stage Approval Workflow (`src/lib/finance/settlementService.ts`)
Ledger entries advance through a governed state machine:
- `PENDING` → `MANAGER_REVIEWED` | `APPROVED` | `RETURNED_FOR_CORRECTION` | `REJECTED`
- `RETURNED_FOR_CORRECTION` → `PENDING` | `MANAGER_REVIEWED` | `APPROVED` | `REJECTED`
- `MANAGER_REVIEWED` → `APPROVED` | `RETURNED_FOR_CORRECTION` | `REJECTED`
- `APPROVED` → `SETTLEMENT_ELIGIBLE` | `REVERSED`
- `SETTLEMENT_ELIGIBLE` → `SETTLED` | `REVERSED`
- `SETTLED` → `REVERSED` (explicit audit reversal only)

## 2. Governance & Maker-Checker Controls
- **Anti-Self-Approval**: `checkFinanceApprovalAuth` strictly blocks any actor from reviewing, approving, or settling their own commission entries (`actorId !== entry.recipientMemberId`).
- **Manager Downline Scoping**: `MANAGER` can perform `MANAGER_REVIEWED` or `RETURNED_FOR_CORRECTION` transitions strictly for downline team members.
- **Mandatory Audit Notes**: Rejections, returns for correction, and reversals require explicit non-empty audit reasoning.
- **Immutable Approval Records**: Every decision emits a `FinancialApprovalRecord` recording previous status, next status, actor ID/name/role, notes, and timestamp.

## 3. Individual & Batch Settlements
- `createMemberSettlement` groups a member's `APPROVED` / `SETTLEMENT_ELIGIBLE` unsettled ledger entries, applies the active versioned `TaxRuleConfig` via `taxManagementService`, creates a linked `TaxDeductionRecord`, and sets the settlement status to `APPROVED_FOR_PAYOUT`.
- `createSettlementBatch` batches all eligible third-party members (automatically excluding the batch creator's own earnings under anti-self-approval).
- **Honest Disbursement Boundary**: Settlement creation never marks bank payouts as completed (`CONFIRMED_PAID` occurs strictly after real bank UTR confirmation in Chapter 8.7).
