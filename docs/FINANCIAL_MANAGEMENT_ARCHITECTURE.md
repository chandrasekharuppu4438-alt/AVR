# Financial Management Architecture (Chapter 8.1)

## 1. Architectural Overview
Chapter 8 extends AJA Real Estate's Firebase-first architecture with an authoritative, deterministic, integer-paise financial management layer covering commission calculations, immutable ledgers, ledger-derived agent wallets, multi-stage approvals and settlements, configurable TDS/GST tax governance, agent payouts, cross-ledger reconciliation, and executive financial statements.

## 2. Authoritative Database & Single Source of Truth
- **Database**: Firebase Firestore (`ai-studio-ajarealestate-c985159f-cf25-4c3f-8ac0-b0099a3d8111`) remains the sole authoritative production database. No MongoDB, PostgreSQL, or duplicate database engines are introduced.
- **Workspace-Scoped Collections (`FIRESTORE_FINANCE_COLLECTIONS`)**:
  - `workspaces/{wsId}/commissionCalculations`
  - `workspaces/{wsId}/commissionLedger`
  - `workspaces/{wsId}/commissions` (preserved legacy collection compatible with live `firestore.rules`)
  - `workspaces/{wsId}/walletTransactions`
  - `workspaces/{wsId}/settlements`
  - `workspaces/{wsId}/settlementBatches`
  - `workspaces/{wsId}/taxConfigs`
  - `workspaces/{wsId}/taxDeductions`
  - `workspaces/{wsId}/payouts`
  - `workspaces/{wsId}/reconciliationRecords`
  - `workspaces/{wsId}/financialAuditLogs`
- **Composite Indexes**: 9 composite indexes documented in `FIRESTORE_FINANCE_INDEX_PLAN` (`src/lib/finance/financeFirestoreConfig.ts`).

## 3. Integer Paise Arithmetic & Rounding Policy
- All authoritative monetary figures are stored and computed in exact integer paise (`PaiseAmount`, `1 INR = 100 paise`) via `src/lib/finance/moneyMath.ts`.
- **Rounding Policy (`FLOOR_TO_PAISE_REMAINDER_TO_COMPANY`)**:
  - Every member commission allocation floors to integer paise using `floorPercentOfPaise`.
  - Any sub-paise remainder is explicitly captured in `roundingRemainderPaise` and credited to `companyRetainedTotalPaise`, guaranteeing strict conservation:
    `sum(memberAllocationsPaise) + companyRetainedBasePaise + roundingRemainderPaise === eligiblePoolPaise`.
- **Zero Floating-Point Drift**: No float rounding errors accumulate across partial payments, settlements, or reconciliations.

## 4. Governance & Role-Based Access Control (`src/lib/finance/financePermissions.ts`)
- **Zero AI Financial Authority**: `AJA_POLICY_FLAGS.aiFinancialApprovalAllowed = false` and `CommissionCalculation.aiInvolved = false`.
- **5-Role Matrix (`FINANCE_ROLE_MATRIX`)**:
  - `CHAIRMAN` & `SENIOR_MANAGEMENT`: Calculation execution, final approvals, settlement batches, tax configuration, payout confirmation, reconciliation, and executive analytics (with strict anti-self-approval).
  - `MANAGER`: Downline team-scoped ledger/wallet visibility and manager review only; cannot approve own earnings or configure tax rules.
  - `AGENT`: Strictly own earnings ledger, derived wallet, and own payout requests.
  - `CUSTOMER`: Zero access to internal commission, wallet, settlement, or payout systems.
