/**
 * Backend Integer Paise Math Adapter
 * Mirrors `AVR/src/lib/finance/moneyMath.ts` exactly without altering the frontend module.
 * All authoritative monetary calculations run in integer paise (1 INR = 100 paise).
 */

export type PaiseAmount = number;

export const PAISE_PER_INR = 100;
export const BPS_DENOMINATOR = 10000;

export function assertSafeIntegerPaise(value: number, label = 'amountPaise'): PaiseAmount {
  if (!Number.isFinite(value) || !Number.isSafeInteger(value)) {
    throw new Error(`${label} must be a finite safe integer in paise (received ${value}).`);
  }
  return value;
}

export function rupeesToPaise(rupees: number): PaiseAmount {
  if (!Number.isFinite(rupees)) {
    throw new Error(`Invalid INR amount: ${rupees}`);
  }
  return Math.round(rupees * PAISE_PER_INR);
}

export function paiseToRupees(paise: PaiseAmount): number {
  assertSafeIntegerPaise(paise, 'paise');
  return paise / PAISE_PER_INR;
}

export function computeCollectionRatioBps(
  verifiedPaidPaise: PaiseAmount,
  agreementAmountPaise: PaiseAmount
): number {
  assertSafeIntegerPaise(verifiedPaidPaise, 'verifiedPaidPaise');
  assertSafeIntegerPaise(agreementAmountPaise, 'agreementAmountPaise');
  if (agreementAmountPaise <= 0 || verifiedPaidPaise <= 0) {
    return 0;
  }
  if (verifiedPaidPaise >= agreementAmountPaise) {
    return BPS_DENOMINATOR;
  }
  return Math.floor((verifiedPaidPaise * BPS_DENOMINATOR) / agreementAmountPaise);
}

export function floorPercentOfPaise(basePaise: PaiseAmount, percent: number): PaiseAmount {
  assertSafeIntegerPaise(basePaise, 'basePaise');
  if (!Number.isFinite(percent) || percent < 0) {
    throw new Error(`Invalid percentage: ${percent}`);
  }
  const bps = Math.round(percent * 100);
  return Math.floor((basePaise * bps) / BPS_DENOMINATOR);
}

export function floorBpsOfPaise(basePaise: PaiseAmount, bps: number): PaiseAmount {
  assertSafeIntegerPaise(basePaise, 'basePaise');
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > BPS_DENOMINATOR) {
    throw new Error(`Invalid basis points: ${bps}`);
  }
  return Math.floor((basePaise * bps) / BPS_DENOMINATOR);
}

export function allocatePoolInPaise<T extends { differentialPercent: number }>(
  poolPaise: PaiseAmount,
  slices: T[]
): {
  allocationsPaise: PaiseAmount[];
  totalAllocatedPercent: number;
  totalAllocatedPaise: PaiseAmount;
  companyRetainedPercent: number;
  companyRetainedBasePaise: PaiseAmount;
  roundingRemainderPaise: PaiseAmount;
  companyRetainedTotalPaise: PaiseAmount;
  reconciled: boolean;
} {
  assertSafeIntegerPaise(poolPaise, 'poolPaise');
  if (poolPaise < 0) {
    throw new Error('Commission pool cannot be negative.');
  }

  let totalAllocatedPercent = 0;
  const allocationsPaise: PaiseAmount[] = [];

  for (const slice of slices) {
    if (slice.differentialPercent < 0) {
      throw new Error('Negative differential percentage is forbidden.');
    }
    totalAllocatedPercent += slice.differentialPercent;
    allocationsPaise.push(floorPercentOfPaise(poolPaise, slice.differentialPercent));
  }

  if (totalAllocatedPercent > 100) {
    throw new Error(
      `Total differential allocation (${totalAllocatedPercent}%) exceeds strict 100% pool ceiling.`
    );
  }

  const totalAllocatedPaise = allocationsPaise.reduce((sum, v) => sum + v, 0);
  const companyRetainedPercent = Math.max(0, 100 - totalAllocatedPercent);
  const companyRetainedBasePaise = floorPercentOfPaise(poolPaise, companyRetainedPercent);
  const roundingRemainderPaise = poolPaise - totalAllocatedPaise - companyRetainedBasePaise;
  const companyRetainedTotalPaise = companyRetainedBasePaise + roundingRemainderPaise;
  const reconciled =
    totalAllocatedPaise + companyRetainedTotalPaise === poolPaise && roundingRemainderPaise >= 0;

  return {
    allocationsPaise,
    totalAllocatedPercent,
    totalAllocatedPaise,
    companyRetainedPercent,
    companyRetainedBasePaise,
    roundingRemainderPaise,
    companyRetainedTotalPaise,
    reconciled,
  };
}
