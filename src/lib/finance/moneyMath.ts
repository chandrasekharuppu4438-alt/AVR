import type { PaiseAmount } from '../../types/finance';

/**
 * Chapter 8.1 — Deterministic Integer Paise Financial Math Utility
 *
 * Policy:
 * 1. All authoritative financial amounts are computed and persisted in integer paise
 *    (1 INR = 100 paise) using safe JavaScript integers (Number.isSafeInteger).
 * 2. Rounding policy: FLOOR_TO_PAISE_REMAINDER_TO_COMPANY.
 *    Every member allocation floors to an exact integer paise amount, and any
 *    sub-paise remainder is deterministically captured in `roundingRemainderPaise`
 *    and credited to the company-retained pool so:
 *       sum(memberAllocationsPaise) + companyRetainedBasePaise + roundingRemainderPaise === eligiblePoolPaise
 *    with ZERO floating-point drift.
 */

export const PAISE_PER_INR = 100;
export const BPS_DENOMINATOR = 10000; // 100.00% = 10000 basis points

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

/**
 * Computes `Math.floor((basePaise * percent) / 100)` using exact integer scaling
 * (supports up to 2 decimal places on percentage, e.g., 12.50% -> 1250 bps).
 */
export function floorPercentOfPaise(basePaise: PaiseAmount, percent: number): PaiseAmount {
  assertSafeIntegerPaise(basePaise, 'basePaise');
  if (!Number.isFinite(percent) || percent < 0) {
    throw new Error(`Invalid percentage: ${percent}`);
  }
  const bps = Math.round(percent * 100); // 100% = 10000 bps
  return Math.floor((basePaise * bps) / BPS_DENOMINATOR);
}

/**
 * Computes `Math.floor((basePaise * bps) / 10000)` using exact integer arithmetic.
 */
export function floorBpsOfPaise(basePaise: PaiseAmount, bps: number): PaiseAmount {
  assertSafeIntegerPaise(basePaise, 'basePaise');
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > BPS_DENOMINATOR) {
    throw new Error(`Invalid basis points: ${bps}`);
  }
  return Math.floor((basePaise * bps) / BPS_DENOMINATOR);
}

/**
 * Computes collection ratio in basis points (0..10000) capped at 10000 (100.00%).
 * Uses integer floor to guarantee collections never over-allocate above verified receipts.
 */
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

/**
 * Allocates an exact integer paise pool across weighted percentages using
 * FLOOR_TO_PAISE_REMAINDER_TO_COMPANY, guaranteeing strict conservation of funds:
 *   sum(allocated) + companyBase + roundingRemainder === poolPaise
 */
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
    const share = floorPercentOfPaise(poolPaise, slice.differentialPercent);
    allocationsPaise.push(share);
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
  const reconciled = totalAllocatedPaise + companyRetainedTotalPaise === poolPaise && roundingRemainderPaise >= 0;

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

/**
 * Formats integer paise in Indian numbering system (`₹1,23,456.78`).
 * Shows exact paise decimals when non-zero, or optionally always shows 2 decimals.
 */
export function formatPaiseINR(paise: PaiseAmount, alwaysShowPaise = false): string {
  const safe = Number.isFinite(paise) ? Math.trunc(paise) : 0;
  const negative = safe < 0;
  const absPaise = Math.abs(safe);
  const rupees = absPaise / PAISE_PER_INR;
  const hasPaise = absPaise % PAISE_PER_INR !== 0;

  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: alwaysShowPaise || hasPaise ? 2 : 0,
    maximumFractionDigits: alwaysShowPaise || hasPaise ? 2 : 0,
  }).format(rupees);

  return negative ? `-${formatted}` : formatted;
}

/**
 * Formula-safe CSV cell escaping (prevents spreadsheet formula injection =, +, -, @, \t, \r).
 */
export function escapeFinanceCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function getCurrentIndianFinancialYear(date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1; // 1..12
  if (month >= 4) {
    return `FY ${year}-${String(year + 1).slice(-2)}`;
  }
  return `FY ${year - 1}-${String(year).slice(-2)}`;
}
