# Incentives, Recognition & Direct-Selling Compliance Safeguards (Chapter 9.8)

## 1. Five-Check Deterministic Compliance Audit (`runNetworkComplianceAudit`)

Executable on demand by `CHAIRMAN` and `SENIOR_MANAGEMENT` via `NetworkComplianceAnalyticsPanel.tsx`:

1. **`NO_RECRUITMENT_ONLY_REWARDS` (CRITICAL)**: Verifies all 8 `PROMOTION_RULES` enforce `rewardOnRecruitmentAlone === false`.
2. **`CC_COMMISSION_LOCKED_ZERO` (CRITICAL)**: Confirms `cadrePercentages.CC === 0`, `AJA_POLICY_FLAGS.ccCommissionLockedZero === true`, and zero non-reversed commission entries exist for `CC` accounts.
3. **`ACYCLIC_SPONSOR_GRAPH` (CRITICAL)**: Runs `detectHierarchyCycles(members)` across the entire directory to guarantee zero circular sponsor pointers.
4. **`ACTIVE_VERIFIED_SPONSORS` (WARNING)**: Verifies all non-root members reference an existing, `ACTIVE` sponsor account.
5. **`KYC_GATED_REWARDS` (WARNING)**: Verifies all `APPROVED` and `AWARDED` incentives belong strictly to `ACTIVE`, `KYC VERIFIED` member accounts.

All compliance findings reflect live runtime data with zero fabricated regulatory certifications.

## 2. Governed Recognition & Reward Progression (`progressRewardWithGovernance`)

Advancing any `RewardEntry` (`ELIGIBLE → APPROVED → AWARDED`) enforces four server-grade client guards:
- Restricted to `CHAIRMAN` and `SENIOR_MANAGEMENT`.
- Strict anti-self-approval (`canActorApproveReward`).
- Recipient must be `ACTIVE` and `KYC VERIFIED`.
- `CC` accounts cannot receive commission-linked monetary bonuses.
- Every progression logs an immutable `REWARD_PROGRESSED` record mirrored into `AjaStoreContext.auditLogs`.
