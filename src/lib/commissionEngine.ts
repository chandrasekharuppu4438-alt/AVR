import {
  CadreConfig,
  CadreRank,
  CommissionCalculationResult,
  CommissionPayoutItem,
  CommissionRateColumn,
} from '../types/aja';

export const COMMISSION_RATE_COLUMNS: CommissionRateColumn[] = [
  2000, 1800, 1500, 1200, 1000,
];

export const DEFAULT_CADRE_CONFIG: Record<CadreRank, CadreConfig> = {
  MM: {
    rank: 'MM',
    title: 'Marketing Manager',
    cumulativePercent: 50,
    promotionTarget: '3 verified plots to reach SMM',
    isCommissionEligible: true,
    level: 8,
  },
  SMM: {
    rank: 'SMM',
    title: 'Senior Marketing Manager',
    cumulativePercent: 60,
    promotionTarget: '3 MMs to reach DGM',
    isCommissionEligible: true,
    level: 7,
  },
  DGM: {
    rank: 'DGM',
    title: 'Deputy General Manager',
    cumulativePercent: 70,
    promotionTarget: '3 SMMs to reach GM',
    isCommissionEligible: true,
    level: 6,
  },
  GM: {
    rank: 'GM',
    title: 'General Manager',
    cumulativePercent: 80,
    promotionTarget: '2 GMs to reach CGM',
    isCommissionEligible: true,
    level: 5,
  },
  CGM: {
    rank: 'CGM',
    title: 'Chief General Manager',
    cumulativePercent: 85,
    promotionTarget: '2 CGMs to reach DED',
    isCommissionEligible: true,
    level: 4,
  },
  DED: {
    rank: 'DED',
    title: 'Deputy Executive Director',
    cumulativePercent: 90,
    promotionTarget: '2 DEDs to reach ED',
    isCommissionEligible: true,
    level: 3,
  },
  ED: {
    rank: 'ED',
    title: 'Executive Director',
    cumulativePercent: 95,
    promotionTarget: '1 ED to reach Sr ED',
    isCommissionEligible: true,
    level: 2,
  },
  SRED: {
    rank: 'SRED',
    title: 'Senior Executive Director',
    cumulativePercent: 100,
    promotionTarget: '1 Sr ED to reach Chairman Club',
    isCommissionEligible: true,
    level: 1,
  },
  CC: {
    rank: 'CC',
    title: 'Chairman Club',
    cumulativePercent: 0,
    promotionTarget: 'Executive Council (0% Commission)',
    isCommissionEligible: false,
    level: 0,
  },
};

export const CADRE_ORDER_ASC: CadreRank[] = [
  'MM',
  'SMM',
  'DGM',
  'GM',
  'CGM',
  'DED',
  'ED',
  'SRED',
  'CC',
];

export interface ChainMemberInput {
  memberId: string;
  name: string;
  rank: CadreRank;
}

/**
 * Exact AJA Real Estate differential commission calculation engine.
 * - Direct seller receives their cadre cumulative %
 * - Each eligible upline receives only the incremental gap above the highest paid %
 * - Missing cadres automatically roll their gap up to the next eligible higher cadre
 * - Same-rank or lower-rank uplines receive 0% (no duplicate payout)
 * - Chairman Club (CC) is strictly excluded and always receives ₹0
 * - Total allocated % can never exceed 100%
 * - Supports partial customer payment ratio (0..1)
 */
export function calculateDifferentialCommission(
  chain: ChainMemberInput[],
  ratePerSqYd: number,
  areaSqYd: number,
  collectedRatio = 1,
  cadrePercentages: Record<CadreRank, number> = getDefaultPercentagesMap()
): CommissionCalculationResult {
  const safeRatio = Math.max(0, Math.min(1, collectedRatio));
  const poolTotal = Math.round(areaSqYd * ratePerSqYd);
  const eligiblePool = Math.round(poolTotal * safeRatio);

  let previousPercentage = 0;
  const items: CommissionPayoutItem[] = [];
  let allocatedAmount = 0;

  for (const member of chain) {
    if (member.rank === 'CC') {
      items.push({
        memberId: member.memberId,
        memberName: member.name,
        rank: member.rank,
        cumulativePercent: 0,
        differentialPercent: 0,
        perSqYdAmount: 0,
        amount: 0,
        status: 'SKIPPED_CC',
        note: 'Chairman Club is explicitly excluded from commission distribution.',
      });
      continue;
    }

    const currentPercentage = Math.min(100, Math.max(0, cadrePercentages[member.rank] ?? 0));

    if (currentPercentage <= previousPercentage) {
      items.push({
        memberId: member.memberId,
        memberName: member.name,
        rank: member.rank,
        cumulativePercent: currentPercentage,
        differentialPercent: 0,
        perSqYdAmount: 0,
        amount: 0,
        status: 'SKIPPED_SAME_OR_LOWER',
        note:
          currentPercentage === previousPercentage
            ? `Same cadre (${currentPercentage}%) already allocated below; no duplicate payout.`
            : `Lower entitlement (${currentPercentage}% < ${previousPercentage}%) skipped.`,
      });
      continue;
    }

    const gap = currentPercentage - previousPercentage;
    const rawAmount = (eligiblePool * gap) / 100;
    const amount = Math.round(rawAmount);
    const perSqYdAmount = Math.round((ratePerSqYd * safeRatio * gap) / 100);

    const skippedText =
      previousPercentage === 0
        ? `Direct seller (${currentPercentage}% base entitlement)`
        : `Differential gap: ${currentPercentage}% − ${previousPercentage}% = ${gap}%`;

    items.push({
      memberId: member.memberId,
      memberName: member.name,
      rank: member.rank,
      cumulativePercent: currentPercentage,
      differentialPercent: gap,
      perSqYdAmount,
      amount,
      status: 'ELIGIBLE',
      note: skippedText,
    });

    allocatedAmount += amount;
    previousPercentage = currentPercentage;
  }

  const retainedByCompanyPercent = Math.max(0, 100 - previousPercentage);
  const retainedByCompanyAmount = Math.max(0, eligiblePool - allocatedAmount);
  const reconciled = allocatedAmount + retainedByCompanyAmount === eligiblePool && previousPercentage <= 100;

  return {
    poolTotal,
    eligiblePool,
    collectedRatio: safeRatio,
    allocatedPercent: previousPercentage,
    allocatedAmount,
    retainedByCompanyPercent,
    retainedByCompanyAmount,
    items,
    reconciled,
  };
}

export function getDefaultPercentagesMap(): Record<CadreRank, number> {
  return {
    MM: 50,
    SMM: 60,
    DGM: 70,
    GM: 80,
    CGM: 85,
    DED: 90,
    ED: 95,
    SRED: 100,
    CC: 0,
  };
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function formatINRCompact(amount: number): string {
  if (Math.abs(amount) >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2)} Cr`;
  }
  if (Math.abs(amount) >= 100000) {
    return `₹${(amount / 100000).toFixed(2)} L`;
  }
  return formatINR(amount);
}

export function formatNumberIN(num: number): string {
  return new Intl.NumberFormat('en-IN').format(Math.round(num));
}
