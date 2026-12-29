# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.4 Partial Collection Reconciliation

## 1. Incremental Delta Formula
1. Sum `amount` across all `VERIFIED` payments for the `bookingId` (`cumulativeVerifiedPaidRupees`).
2. Compute `collectionRatioBps = computeCollectionRatioBps(cumulativePaidPaise, agreementPaise)` (capped at `10000` bps).
3. Compute `cumulativeEligiblePoolPaise = floorBpsOfPaise(grossPoolTotalPaise, collectionRatioBps)`.
4. Allocate `cumulativeEligiblePoolPaise` across the resolved sponsor chain using `allocatePoolInPaise` (`FLOOR_TO_PAISE_REMAINDER_TO_COMPANY`).
5. Subtract prior non-reversed `COMMISSION_CREDIT` amounts for that booking (`deltaAllocatedPaise = Math.max(0, cumulativeAllocatedPaise - previouslyAllocatedPaise)`).

## 2. Verified Reconciliation Result (20k + 30k + 50k of 100k)
- Tested in both `stage15_4Unit.test.ts` and `stage15_4.emulator.test.ts` (`areaSqYd = 100`, `rateColumn = 1000`, chain `MM → DGM → CC`):
  - Payment 1 (`20,000` INR / `2000` bps): MM `+1,000,000` paise, DGM `+400,000` paise, CC `0`.
  - Payment 2 (`30,000` INR / `5000` bps): MM `+1,500,000` paise, DGM `+600,000` paise, CC `0`.
  - Payment 3 (`50,000` INR / `10000` bps): MM `+2,500,000` paise, DGM `+1,000,000` paise, CC `0`.
  - **Cumulative Total:** MM `5,000,000` paise (`₹50,000`), DGM `2,000,000` paise (`₹20,000`), CC `0` — exact match with single-shot 100% calculation.
