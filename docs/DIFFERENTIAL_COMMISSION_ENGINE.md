# Differential Commission Calculation Engine (Chapter 8.2)

## 1. Deterministic Calculation Service (`src/lib/finance/commissionCalculationService.ts`)
Reuses `DEFAULT_CADRE_CONFIG`, `COMMISSION_RATE_COLUMNS`, `getDefaultPercentagesMap`, and `AJA_POLICY_FLAGS` from `src/lib/commissionEngine.ts` and `src/lib/businessRules.ts` while upgrading all authoritative computations to exact integer paise (`AJA-DIFF-PAISE-v8.2`).

## 2. Preserved AJA Business Rules
- **Cadre Cumulative Entitlements**: `MM 50%`, `SMM 60%`, `DGM 70%`, `GM 80%`, `CGM 85%`, `DED 90%`, `ED 95%`, `SRED 100%`, `CC 0%`.
- **Chairman Club (CC) Lock**: `CC` is strictly locked at `0%` (`SKIPPED_CC`) and excluded from commission ledger entries and payouts.
- **Same-Rank Upline Disabled (DEC-01)**: Any upline member with cumulative percentage `<= highestAwardedPercent` receives `0%` (`SKIPPED_SAME_OR_LOWER`).
- **Missing Cadre Automatic Roll-Up**: Absent intermediate cadres automatically roll up to the next higher eligible cadre in the sponsor chain.
- **Five Approved Rate Columns**: `₹2,000`, `₹1,800`, `₹1,500`, `₹1,200`, `₹1,000` per sq yd.
- **100% Pool Ceiling**: Total distributed percentage never exceeds `100%`; any unallocated percentage plus sub-paise rounding remainder belongs to the company-retained pool.

## 3. Verified Booking & Payment Eligibility Gating
- Calculations are strictly gated on:
  - Verified/confirmed bookings (`CONFIRMED`, `APPROVED`, `PARTIALLY_PAID`, `FULLY_PAID`) — `CANCELLED`, `DRAFT`, and `REJECTED` bookings are blocked.
  - `VERIFIED` customer payments — `PENDING`, `REJECTED`, `FAILED`, and `REVERSED` payments are blocked.
  - `validateCommissionTriggerContext` explicitly blocks `LEAD_ASSIGNMENT`, `RECRUITMENT`, `AGENT_ONBOARDING`, `RESERVATION_ONLY`, `UNVERIFIED_PAYMENT`, and `AI_SUGGESTION`.

## 4. Incremental Partial Collection Delta Calculation
- When a booking receives staggered verified installments (e.g., 40% then +30% = 70% cumulative):
  1. Engine computes cumulative eligible pool at 70% in basis points (`collectionRatioBps = 7000`).
  2. Engine subtracts previously allocated non-reversed ledger paise per recipient for that booking.
  3. Only the exact incremental delta (`deltaAllocatedPaise`) is emitted, preventing duplicate commission payouts.

## 5. Governed Recalculation Workflow
- Recalculations preserve prior `CommissionCalculation` records immutable, store `supersedesCalculationId` and mandatory `recalculationReason`, and emit `RECALCULATION_ADJUSTMENT` ledger entries.
