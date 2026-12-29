# Member Onboarding, Unique Member IDs & KYC Governance (Chapter 9.2)

## 1. Collision-Safe Unique Member ID Generation

`generateNextMemberId` (`src/lib/hierarchy/hierarchyGraphService.ts`) scans all existing `AJA######` suffixes and produces the next monotonic 6-digit identifier (e.g., `AJA000010`), preventing ID collisions even after imports or workspace restores.

## 2. Pre-Registration Validation (`validateMemberOnboarding`)

Every new member onboarding submission is deterministically validated before registration:
- Full name length ≥ 3 characters.
- Valid RFC-style email format and case-insensitive uniqueness across the workspace.
- Strictly 10-digit Indian mobile number with uniqueness enforcement.
- Non-empty city and valid `CadreRank` (excluding `CC` during standard onboarding).
- Valid, existing, `ACTIVE` sponsor assignment (Managers are additionally constrained to sponsors within their own downline).
- Masked bank account reference (minimum 6 characters; full unmasked account numbers are never stored in browser UI state).

All newly onboarded members enter with `kycStatus: 'PENDING'` and `accountStatus: 'ACTIVE'`.

## 3. KYC Governance & Account Lifecycle (`MemberOnboardingKycPanel.tsx`)

- **Role Restriction**: Only `CHAIRMAN` and `SENIOR_MANAGEMENT` can approve (`VERIFIED`) or reject (`REJECTED`) member KYC.
- **Anti-Self-Approval**: `canActorReviewKyc` blocks any member from approving or rejecting their own KYC record.
- **Mandatory Rejection Remarks**: Rejecting a KYC submission requires at least 5 characters of written rationale.
- **Account Status Controls**: Executive roles may toggle member accounts between `ACTIVE` and `SUSPENDED` (with anti-self-lockout and root `CC` protection).
- **Financial & Print Integration**: Each row displays the member's authoritative Chapter 8 ledger-derived available wallet balance and preserves one-click printable Differential Commission Statements via `DocumentPrintModal`.
