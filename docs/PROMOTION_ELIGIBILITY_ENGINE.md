# Promotion & Rank Upgrade Eligibility Engine (Chapter 9.6)

## 1. Deterministic 8-Step Cadre Progression (`src/lib/hierarchy/promotionEngineService.ts`)

`evaluatePromotionEligibility` evaluates every member deterministically against `PROMOTION_RULES` from `src/lib/businessRules.ts`:

| Transition | Requirement | Verification Scope |
| --- | --- | --- |
| `MM → SMM` | 3 verified plot sales | Non-cancelled bookings with verified payments (plus baseline verified `directPlotsSold`) |
| `SMM → DGM` | 3 qualified `MM`s | Active, KYC-verified direct downline members |
| `DGM → GM` | 3 qualified `SMM`s | Active, KYC-verified direct downline members |
| `GM → CGM` | 2 qualified `GM`s | Active, KYC-verified downline leaders |
| `CGM → DED` | 2 qualified `CGM`s | Active, KYC-verified downline leaders |
| `DED → ED` | 2 qualified `DED`s | Active, KYC-verified downline leaders |
| `ED → SRED` | 1 qualified `ED` | Active, KYC-verified downline leader |
| `SRED → CC` | 1 qualified `SRED` | Active, KYC-verified downline leader + mandatory `0%` commission acknowledgement |

## 2. Hard Governance & Direct-Selling Gates

- **KYC & Active Status Prerequisite**: Any member with `kycStatus !== 'VERIFIED'` or `accountStatus !== 'ACTIVE'` is automatically blocked from promotion eligibility.
- **Zero Recruitment-Only Promotions**: Every transition verifies real estate sales backing (`rewardOnRecruitmentAlone: false`).
- **Chairman Club (`CC`) 0% Commission Confirmation**: Promoting `SRED → CC` raises `zeroCommissionTransitionNotice: true` and blocks submission and approval until the requester and approver explicitly confirm that `CC` permanently receives `0%` differential commission.
- **Maker-Checker & Anti-Self-Promotion**: Eligible requests are submitted into the `PromotionRequestRecord` queue and require `CHAIRMAN` or `SENIOR_MANAGEMENT` approval (`canActorApprovePromotion` strictly blocks self-approval).
- **Re-Evaluation at Decision Time**: Eligibility is recomputed at decision time before mutating the member's rank so stale requests cannot bypass reverted KYC or cancelled sales.
