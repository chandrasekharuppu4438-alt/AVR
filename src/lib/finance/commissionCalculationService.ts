import type {
  Booking,
  CadreRank,
  CommissionRateColumn,
  Member,
  Payment,
  UserRole,
} from '../../types/aja';
import type { EnrichedBooking, EnrichedBookingPayment } from '../../types/booking';
import type {
  CommissionAllocationItem,
  CommissionCalculation,
  CommissionLedgerEntry,
  FinanceActionResult,
  PaiseAmount,
} from '../../types/finance';
import {
  COMMISSION_RATE_COLUMNS,
  DEFAULT_CADRE_CONFIG,
  getDefaultPercentagesMap,
} from '../commissionEngine';
import { AJA_POLICY_FLAGS } from '../businessRules';
import {
  allocatePoolInPaise,
  computeCollectionRatioBps,
  floorBpsOfPaise,
  rupeesToPaise,
} from './moneyMath';

/**
 * Chapter 8.2 — Deterministic Integer-Paise Differential Commission Engine
 *
 * Strictly enforces AJA Real Estate Business Rules:
 * 1. Reuses DEFAULT_CADRE_CONFIG, COMMISSION_RATE_COLUMNS, and AJA_POLICY_FLAGS.
 * 2. Chairman Club (CC) is strictly locked at 0% (no commission allocation).
 * 3. Same-rank upline commission is disabled (DEC-01: sameRankUplineCommissionEnabled = false).
 * 4. Missing intermediate cadres roll up to the next higher eligible cadre automatically.
 * 5. Total distributed percentage can NEVER exceed 100%; remaining % + sub-paise rounding
 *    remainder is deterministically attributed to company-retained balance.
 * 6. Commission is ONLY calculated on verified bookings + verified customer payments.
 *    Unverified/cancelled/rejected bookings, pending/rejected/reversed payments,
 *    lead assignment, and recruitment-only actions are strictly blocked.
 * 7. Incremental partial collections compute exact deltas against previously allocated
 *    non-reversed ledger entries for that booking — guaranteeing zero duplicate payout.
 * 8. Zero AI involvement (`aiInvolved: false`, deterministic calculations only).
 */

export const COMMISSION_ENGINE_VERSION = 'AJA-DIFF-PAISE-v8.2';

export interface CalculateVerifiedCommissionInput {
  workspaceId: string;
  booking: Booking | EnrichedBooking;
  triggerPayment: Payment | EnrichedBookingPayment;
  allBookingPayments: Array<Payment | EnrichedBookingPayment>;
  existingLedgerEntries: CommissionLedgerEntry[];
  members: Member[];
  cadrePercentages?: Record<CadreRank, number>;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  calculationId?: string;
  calculationRef?: string;
  supersedesCalculationId?: string;
  recalculationReason?: string;
}

function isEnrichedBooking(b: Booking | EnrichedBooking): b is EnrichedBooking {
  return 'meta' in b && b.meta !== undefined;
}

function isEnrichedPayment(p: Payment | EnrichedBookingPayment): p is EnrichedBookingPayment {
  return 'meta' in p && p.meta !== undefined;
}

function isBookingEligibleForCommission(booking: Booking | EnrichedBooking): {
  eligible: boolean;
  reason?: string;
} {
  if (booking.status === 'CANCELLED') {
    return { eligible: false, reason: 'Cancelled bookings are ineligible for commission calculation.' };
  }
  if (isEnrichedBooking(booking)) {
    const ext = booking.meta.extendedStatus;
    const allowedStatuses = new Set([
      'APPROVED',
      'CONFIRMED',
      'PAYMENT_PENDING',
      'PARTIALLY_PAID',
      'FULLY_PAID',
    ]);
    if (!allowedStatuses.has(ext)) {
      return {
        eligible: false,
        reason: `Booking status '${ext}' is not verified/approved for commission eligibility.`,
      };
    }
  } else if (booking.status !== 'CONFIRMED') {
    return {
      eligible: false,
      reason: `Booking status '${booking.status}' must be CONFIRMED before commission calculation.`,
    };
  }
  return { eligible: true };
}

function isPaymentVerifiedForCommission(payment: Payment | EnrichedBookingPayment): {
  verified: boolean;
  reason?: string;
} {
  if (payment.status !== 'VERIFIED') {
    return {
      verified: false,
      reason: `Payment ${payment.paymentId} has status '${payment.status}'. Only VERIFIED payments may generate commissions.`,
    };
  }
  if (isEnrichedPayment(payment)) {
    if (payment.meta.extendedStatus !== 'VERIFIED') {
      return {
        verified: false,
        reason: `Payment ${payment.paymentId} extended status is '${payment.meta.extendedStatus}' (must be VERIFIED).`,
      };
    }
  }
  if (!Number.isFinite(payment.amount) || payment.amount <= 0) {
    return { verified: false, reason: 'Payment amount must be strictly positive.' };
  }
  return { verified: true };
}

export function buildSponsorChainFromMembers(
  sellingAgentId: string,
  members: Member[]
): Member[] {
  const memberById = new Map<string, Member>(members.map((m) => [m.id, m]));
  const chain: Member[] = [];
  const visited = new Set<string>();
  let cursor = memberById.get(sellingAgentId);

  while (cursor && !visited.has(cursor.id)) {
    visited.add(cursor.id);
    chain.push(cursor);
    cursor = cursor.parentMemberId ? memberById.get(cursor.parentMemberId) : undefined;
  }
  return chain;
}

/**
 * Computes deterministic differential commission in exact integer paise for a verified
 * booking and verified payment, accounting for any prior partial collection allocations.
 */
export function calculateVerifiedBookingCommission(
  input: CalculateVerifiedCommissionInput
): FinanceActionResult<CommissionCalculation> {
  // 1. Policy checks
  if (!AJA_POLICY_FLAGS.deterministicCalculationsOnly || AJA_POLICY_FLAGS.aiFinancialApprovalAllowed) {
    return { ok: false, error: 'Governance policy violation: deterministic-only financial engine required.' };
  }

  const bookingCheck = isBookingEligibleForCommission(input.booking);
  if (!bookingCheck.eligible) {
    return { ok: false, error: bookingCheck.reason };
  }

  const paymentCheck = isPaymentVerifiedForCommission(input.triggerPayment);
  if (!paymentCheck.verified) {
    return { ok: false, error: paymentCheck.reason };
  }

  if (input.triggerPayment.bookingId !== input.booking.id) {
    return {
      ok: false,
      error: `Payment ${input.triggerPayment.paymentId} does not belong to booking ${input.booking.bookingId}.`,
    };
  }

  if (!COMMISSION_RATE_COLUMNS.includes(input.booking.rateColumn)) {
    return {
      ok: false,
      error: `Rate column ₹${input.booking.rateColumn} is not in the five approved AJA rate columns.`,
    };
  }

  if (!Number.isFinite(input.booking.areaSqYd) || input.booking.areaSqYd <= 0) {
    return { ok: false, error: 'Booking plot area (sq yd) must be positive.' };
  }

  // 2. Resolve sponsor hierarchy chain (selling agent -> upline)
  const memberById = new Map<string, Member>(input.members.map((m) => [m.id, m]));
  let orderedChain: Member[] = [];

  if (input.booking.sponsorChainIds && input.booking.sponsorChainIds.length > 0) {
    const seen = new Set<string>();
    for (const id of input.booking.sponsorChainIds) {
      const m = memberById.get(id);
      if (m && !seen.has(m.id)) {
        seen.add(m.id);
        orderedChain.push(m);
      }
    }
  }
  if (orderedChain.length === 0) {
    orderedChain = buildSponsorChainFromMembers(input.booking.agentMemberId, input.members);
  }
  if (orderedChain.length === 0) {
    return { ok: false, error: 'Unable to resolve selling agent or upline hierarchy for booking.' };
  }

  // 3. Verified collections in integer paise
  const verifiedPaymentsForBooking = input.allBookingPayments.filter(
    (p) => p.bookingId === input.booking.id && isPaymentVerifiedForCommission(p).verified
  );

  // Include triggerPayment if caller passed it outside allBookingPayments
  const hasTriggerInList = verifiedPaymentsForBooking.some((p) => p.id === input.triggerPayment.id);
  const effectiveVerifiedPayments = hasTriggerInList
    ? verifiedPaymentsForBooking
    : [...verifiedPaymentsForBooking, input.triggerPayment];

  const agreementAmountInr = isEnrichedBooking(input.booking)
    ? input.booking.meta.agreedPrice
    : input.booking.agreementAmount;
  const agreementAmountPaise = rupeesToPaise(agreementAmountInr);
  if (agreementAmountPaise <= 0) {
    return { ok: false, error: 'Booking agreement amount must be strictly positive.' };
  }

  const verifiedPaymentAmountPaise = rupeesToPaise(input.triggerPayment.amount);
  const cumulativeVerifiedPaidPaise = effectiveVerifiedPayments.reduce(
    (sum, p) => sum + rupeesToPaise(p.amount),
    0
  );
  const collectionRatioBps = computeCollectionRatioBps(
    cumulativeVerifiedPaidPaise,
    agreementAmountPaise
  );

  // 4. Gross pool & cumulative eligible pool in integer paise
  const ratePerSqYdPaise = rupeesToPaise(input.booking.rateColumn);
  const grossPoolTotalPaise = Math.round(input.booking.areaSqYd * ratePerSqYdPaise);
  const cumulativeEligiblePoolPaise = floorBpsOfPaise(grossPoolTotalPaise, collectionRatioBps);

  // 5. Differential percentages with strict CC=0% & same-rank disabled rules
  const defaults = getDefaultPercentagesMap();
  const effectivePercentages: Record<CadreRank, number> = {
    ...defaults,
    ...(input.cadrePercentages ?? {}),
    CC: 0, // Always locked at 0% per AJA_POLICY_FLAGS.ccCommissionLockedZero
  };

  let highestAwardedPercent = 0;
  const rawSlices: Array<{
    member: Member;
    cumulativePercent: number;
    differentialPercent: number;
    status: 'ELIGIBLE' | 'SKIPPED_CC' | 'SKIPPED_SAME_OR_LOWER';
    note: string;
  }> = [];

  for (const member of orderedChain) {
    const cfg = DEFAULT_CADRE_CONFIG[member.rank];
    const cumulativePercent = member.rank === 'CC' ? 0 : effectivePercentages[member.rank] ?? 0;

    if (member.rank === 'CC' || (cfg && !cfg.isCommissionEligible)) {
      rawSlices.push({
        member,
        cumulativePercent: 0,
        differentialPercent: 0,
        status: 'SKIPPED_CC',
        note: 'Chairman Club (CC) is strictly locked at 0% commission per AJA governance rules.',
      });
      continue;
    }

    if (cumulativePercent <= highestAwardedPercent) {
      rawSlices.push({
        member,
        cumulativePercent,
        differentialPercent: 0,
        status: 'SKIPPED_SAME_OR_LOWER',
        note: `DEC-01 rule: same or lower cadre (${cumulativePercent}% <= ${highestAwardedPercent}%) receives 0% differential.`,
      });
      continue;
    }

    const differentialPercent = cumulativePercent - highestAwardedPercent;
    const prevHighest = highestAwardedPercent;
    highestAwardedPercent = cumulativePercent;

    rawSlices.push({
      member,
      cumulativePercent,
      differentialPercent,
      status: 'ELIGIBLE',
      note:
        prevHighest === 0
          ? `Direct selling cadre entitlement (${differentialPercent}% of verified pool).`
          : `Differential override: ${cumulativePercent}% - ${prevHighest}% = ${differentialPercent}% (includes any absent intermediate cadres).`,
    });
  }

  // 6. Allocate cumulative eligible pool in integer paise (FLOOR + remainder to company)
  const cumulativeAlloc = allocatePoolInPaise(cumulativeEligiblePoolPaise, rawSlices);

  // 7. Compute previously allocated net paise per member for this booking (excluding REVERSED/REJECTED)
  const activeBookingLedger = input.existingLedgerEntries.filter(
    (entry) =>
      entry.bookingId === input.booking.id &&
      entry.status !== 'REVERSED' &&
      entry.status !== 'REJECTED'
  );

  const prevAllocatedByMember = new Map<string, PaiseAmount>();
  for (const entry of activeBookingLedger) {
    const prev = prevAllocatedByMember.get(entry.recipientMemberId) ?? 0;
    prevAllocatedByMember.set(entry.recipientMemberId, prev + entry.amountPaise);
  }

  // Also track prior eligible pool already accounted for across prior calculations
  const totalPreviouslyAllocatedPaise = Array.from(prevAllocatedByMember.values()).reduce(
    (sum, v) => sum + v,
    0
  );

  // 8. Build exact incremental delta allocations (preventing duplicate payouts on partial collections)
  const allocations: CommissionAllocationItem[] = rawSlices.map((slice, idx) => {
    const cumulativeMemberPaise = cumulativeAlloc.allocationsPaise[idx];
    const previouslyAllocatedPaise = prevAllocatedByMember.get(slice.member.id) ?? 0;
    const rawDelta = cumulativeMemberPaise - previouslyAllocatedPaise;
    const deltaAllocatedPaise = input.supersedesCalculationId
      ? rawDelta
      : Math.max(0, rawDelta);

    const effectiveStatus =
      slice.status === 'ELIGIBLE' && deltaAllocatedPaise === 0 ? 'ZERO_DELTA' : slice.status;

    const perSqYdPaise = Math.floor((ratePerSqYdPaise * slice.differentialPercent) / 100);

    return {
      id: `alloc_${slice.member.id}_${idx}`,
      recipientMemberId: slice.member.id,
      recipientName: slice.member.name,
      rank: slice.member.rank,
      cumulativePercent: slice.cumulativePercent,
      differentialPercent: slice.differentialPercent,
      ratePerSqYdPaise: perSqYdPaise,
      cumulativeEligiblePaise: cumulativeMemberPaise,
      previouslyAllocatedPaise,
      deltaAllocatedPaise,
      status: effectiveStatus,
      note:
        effectiveStatus === 'ZERO_DELTA'
          ? 'Already allocated from prior verified collection(s); zero incremental delta.'
          : slice.note,
    };
  });

  const deltaAllocatedTotalPaise = allocations.reduce((sum, a) => sum + a.deltaAllocatedPaise, 0);

  // Compute incremental eligible pool and incremental company retained
  const previousEligiblePoolPaise =
    totalPreviouslyAllocatedPaise === 0
      ? 0
      : Math.min(
          cumulativeEligiblePoolPaise,
          cumulativeAlloc.totalAllocatedPercent > 0
            ? Math.floor(
                (totalPreviouslyAllocatedPaise * 100) / cumulativeAlloc.totalAllocatedPercent
              )
            : 0
        );

  const incrementalEligiblePoolPaise = Math.max(
    0,
    cumulativeEligiblePoolPaise - previousEligiblePoolPaise
  );

  // For incremental conservation check:
  // Cumulative conservation is ALWAYS exact:
  //   cumulativeAlloc.totalAllocatedPaise + cumulativeAlloc.companyRetainedTotalPaise === cumulativeEligiblePoolPaise
  const isFirstCalculationForBooking = activeBookingLedger.length === 0;
  const trigger = input.supersedesCalculationId
    ? 'RECALCULATION_ADJUSTMENT'
    : isFirstCalculationForBooking
      ? 'VERIFIED_PAYMENT'
      : 'INCREMENTAL_COLLECTION';

  const now = new Date().toISOString();
  const id = input.calculationId ?? `calc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const calculationRef =
    input.calculationRef ?? `CALC-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;

  const calculation: CommissionCalculation = {
    id,
    calculationRef,
    workspaceId: input.workspaceId,
    bookingId: input.booking.id,
    bookingRef: input.booking.bookingId,
    ventureId: input.booking.ventureId,
    plotNumber: input.booking.plotNumber,
    paymentId: input.triggerPayment.id,
    paymentRef: input.triggerPayment.paymentId,
    trigger,
    areaSqYd: input.booking.areaSqYd,
    rateColumnInr: input.booking.rateColumn,
    agreementAmountPaise,
    verifiedPaymentAmountPaise,
    cumulativeVerifiedPaidPaise,
    collectionRatioBps,
    grossPoolTotalPaise,
    cumulativeEligiblePoolPaise,
    previousEligiblePoolPaise,
    incrementalEligiblePoolPaise,
    totalAllocatedPercent: cumulativeAlloc.totalAllocatedPercent,
    totalAllocatedPaise: deltaAllocatedTotalPaise,
    companyRetainedPercent: cumulativeAlloc.companyRetainedPercent,
    companyRetainedBasePaise: cumulativeAlloc.companyRetainedBasePaise,
    roundingRemainderPaise: cumulativeAlloc.roundingRemainderPaise,
    companyRetainedTotalPaise: cumulativeAlloc.companyRetainedTotalPaise,
    roundingPolicy: {
      mode: 'FLOOR_TO_PAISE_REMAINDER_TO_COMPANY',
      roundingRemainderPaise: cumulativeAlloc.roundingRemainderPaise,
      reconciled: cumulativeAlloc.reconciled,
    },
    allocations,
    reconciled: cumulativeAlloc.reconciled,
    aiInvolved: false,
    deterministicEngineVersion: COMMISSION_ENGINE_VERSION,
    supersedesCalculationId: input.supersedesCalculationId,
    recalculationReason: input.recalculationReason,
    createdByActorId: input.actorId,
    createdByActorName: input.actorName,
    createdByRole: input.actorRole,
    createdAt: now,
  };

  return { ok: true, data: calculation };
}

/**
 * Pure helper to validate that lead assignment or recruitment alone can NEVER trigger commission.
 */
export function validateCommissionTriggerContext(triggerSource: string): {
  allowed: boolean;
  reason?: string;
} {
  const blockedSources = new Set([
    'LEAD_ASSIGNMENT',
    'RECRUITMENT',
    'AGENT_ONBOARDING',
    'RESERVATION_ONLY',
    'UNVERIFIED_PAYMENT',
    'AI_SUGGESTION',
  ]);
  if (blockedSources.has(triggerSource.toUpperCase())) {
    return {
      allowed: false,
      reason: `Commission trigger '${triggerSource}' is prohibited. Only verified property bookings with verified customer payments generate commissions.`,
    };
  }
  return { allowed: true };
}
