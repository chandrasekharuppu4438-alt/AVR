import {
  PaiseAmount,
  allocatePoolInPaise,
  computeCollectionRatioBps,
  floorBpsOfPaise,
  rupeesToPaise,
} from '../finance/moneyMathAdapter.js';
import {
  CadreRank,
  CommissionMemberNode,
  CommissionRateColumn,
} from './commissionTypes.js';

export const COMMISSION_ENGINE_ADAPTER_VERSION = 'AJA-DIFF-PAISE-v8.2-BACKEND';

export const COMMISSION_RATE_COLUMNS: readonly CommissionRateColumn[] = [
  2000, 1800, 1500, 1200, 1000,
];

export const CADRE_CUMULATIVE_PERCENTAGES: Record<CadreRank, number> = {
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

export interface IncrementalAllocationItem {
  member: CommissionMemberNode;
  cumulativeEntitlement: number;
  previousEligibleEntitlement: number;
  differentialPercentage: number;
  cumulativeAllocatedPaise: PaiseAmount;
  previouslyAllocatedPaise: PaiseAmount;
  deltaAllocatedPaise: PaiseAmount;
  status: 'ELIGIBLE' | 'SKIPPED_CC' | 'SKIPPED_SAME_OR_LOWER' | 'ZERO_DELTA';
  note: string;
}

export interface IncrementalCommissionResult {
  calculationVersion: string;
  grossPoolTotalPaise: PaiseAmount;
  collectionRatioBps: number;
  cumulativeEligiblePoolPaise: PaiseAmount;
  companyRetainedTotalPaise: PaiseAmount;
  roundingRemainderPaise: PaiseAmount;
  totalDeltaDistributedPaise: PaiseAmount;
  reconciled: boolean;
  items: IncrementalAllocationItem[];
}

export function buildOrderedSponsorChain(
  sellingAgentMemberId: string,
  members: CommissionMemberNode[],
  explicitSponsorChainIds?: string[]
): CommissionMemberNode[] {
  const byMemberId = new Map<string, CommissionMemberNode>(
    members.map((m) => [m.memberId, m])
  );
  const chain: CommissionMemberNode[] = [];
  const seen = new Set<string>();

  if (explicitSponsorChainIds && explicitSponsorChainIds.length > 0) {
    for (const id of explicitSponsorChainIds) {
      const m = byMemberId.get(id);
      if (m && !seen.has(m.memberId)) {
        seen.add(m.memberId);
        chain.push(m);
      }
    }
    if (chain.length > 0) return chain;
  }

  let cursor = byMemberId.get(sellingAgentMemberId);
  while (cursor && !seen.has(cursor.memberId)) {
    seen.add(cursor.memberId);
    chain.push(cursor);
    cursor = cursor.parentMemberId ? byMemberId.get(cursor.parentMemberId) : undefined;
  }
  return chain;
}

/**
 * Deterministic differential & partial-collection commission adapter.
 * Preserves `commissionEngine.ts` + `moneyMath.ts` + `commissionCalculationService.ts`
 * rules exactly in integer paise:
 * - CC = 0% (never receives commission)
 * - Same-rank / lower-rank = 0% (DEC-01)
 * - Missing cadres automatically roll up to next eligible higher cadre
 * - Partial collection scales cumulative pool via `computeCollectionRatioBps`
 * - Incremental delta subtracts prior non-reversed ledger credits for that booking
 */
export function calculateIncrementalCommission(input: {
  areaSqYd: number;
  rateColumn: CommissionRateColumn;
  agreementAmountRupees: number;
  cumulativeVerifiedPaidRupees: number;
  orderedChain: CommissionMemberNode[];
  previouslyAllocatedByMemberId: Map<string, PaiseAmount>;
}): IncrementalCommissionResult {
  if (!COMMISSION_RATE_COLUMNS.includes(input.rateColumn)) {
    throw new Error(`Invalid rateColumn "${input.rateColumn}".`);
  }
  if (!Number.isFinite(input.areaSqYd) || input.areaSqYd <= 0) {
    throw new Error('areaSqYd must be strictly positive.');
  }
  if (input.orderedChain.length === 0) {
    throw new Error('Sponsor hierarchy chain cannot be empty.');
  }

  const agreementPaise = rupeesToPaise(input.agreementAmountRupees);
  const cumulativePaidPaise = rupeesToPaise(input.cumulativeVerifiedPaidRupees);
  const collectionRatioBps = computeCollectionRatioBps(cumulativePaidPaise, agreementPaise);

  const ratePerSqYdPaise = rupeesToPaise(input.rateColumn);
  const grossPoolTotalPaise = Math.round(input.areaSqYd * ratePerSqYdPaise);
  const cumulativeEligiblePoolPaise = floorBpsOfPaise(grossPoolTotalPaise, collectionRatioBps);

  let highestAwardedPercent = 0;
  const rawSlices: Array<{
    member: CommissionMemberNode;
    cumulativePercent: number;
    previousPercent: number;
    differentialPercent: number;
    status: 'ELIGIBLE' | 'SKIPPED_CC' | 'SKIPPED_SAME_OR_LOWER';
    note: string;
  }> = [];

  for (const member of input.orderedChain) {
    if (member.rank === 'CC') {
      rawSlices.push({
        member,
        cumulativePercent: 0,
        previousPercent: highestAwardedPercent,
        differentialPercent: 0,
        status: 'SKIPPED_CC',
        note: 'Chairman Club (CC) is strictly locked at 0% commission.',
      });
      continue;
    }

    const cumulativePercent = CADRE_CUMULATIVE_PERCENTAGES[member.rank] ?? 0;
    if (cumulativePercent <= highestAwardedPercent) {
      rawSlices.push({
        member,
        cumulativePercent,
        previousPercent: highestAwardedPercent,
        differentialPercent: 0,
        status: 'SKIPPED_SAME_OR_LOWER',
        note: `DEC-01: same or lower cadre (${cumulativePercent}% <= ${highestAwardedPercent}%) receives 0%.`,
      });
      continue;
    }

    const differentialPercent = cumulativePercent - highestAwardedPercent;
    const prevHighest = highestAwardedPercent;
    highestAwardedPercent = cumulativePercent;

    rawSlices.push({
      member,
      cumulativePercent,
      previousPercent: prevHighest,
      differentialPercent,
      status: 'ELIGIBLE',
      note:
        prevHighest === 0
          ? `Direct seller (${differentialPercent}% cumulative entitlement)`
          : `Differential gap: ${cumulativePercent}% - ${prevHighest}% = ${differentialPercent}%`,
    });
  }

  const cumulativeAlloc = allocatePoolInPaise(cumulativeEligiblePoolPaise, rawSlices);

  const items: IncrementalAllocationItem[] = [];
  let totalDeltaDistributedPaise = 0;

  rawSlices.forEach((slice, idx) => {
    const cumulativeAllocatedPaise = cumulativeAlloc.allocationsPaise[idx] ?? 0;
    const previouslyAllocatedPaise =
      input.previouslyAllocatedByMemberId.get(slice.member.memberId) ?? 0;
    const deltaAllocatedPaise = Math.max(0, cumulativeAllocatedPaise - previouslyAllocatedPaise);

    totalDeltaDistributedPaise += deltaAllocatedPaise;

    items.push({
      member: slice.member,
      cumulativeEntitlement: slice.cumulativePercent,
      previousEligibleEntitlement: slice.previousPercent,
      differentialPercentage: slice.differentialPercent,
      cumulativeAllocatedPaise,
      previouslyAllocatedPaise,
      deltaAllocatedPaise,
      status:
        slice.status === 'ELIGIBLE' && deltaAllocatedPaise === 0 ? 'ZERO_DELTA' : slice.status,
      note: slice.note,
    });
  });

  return {
    calculationVersion: COMMISSION_ENGINE_ADAPTER_VERSION,
    grossPoolTotalPaise,
    collectionRatioBps,
    cumulativeEligiblePoolPaise,
    companyRetainedTotalPaise: cumulativeAlloc.companyRetainedTotalPaise,
    roundingRemainderPaise: cumulativeAlloc.roundingRemainderPaise,
    totalDeltaDistributedPaise,
    reconciled: cumulativeAlloc.reconciled,
    items,
  };
}
