import type { CadreRank, Member, UserRole } from '../../types/aja';
import type {
  AgentEarningSummary,
  CommissionCalculation,
  CommissionLedgerEntry,
  FinanceActionResult,
  PaiseAmount,
} from '../../types/finance';
import { isFirestoreCommissionRankAllowed } from './financeFirestoreConfig';
import { escapeFinanceCsvCell, formatPaiseINR } from './moneyMath';

/**
 * Chapter 8.3 — Agent Commission Ledger and Earnings Service
 *
 * Guarantees:
 * - Ledger entries are immutable once created; corrections happen only via new
 *   RECALCULATION_ADJUSTMENT or REVERSAL entries referencing `sourceEntryId`.
 * - Deterministic idempotency key `${bookingId}::${paymentId}::${recipientMemberId}::${entryType}`
 *   prevents duplicate commission payouts.
 * - Strictly blocks Chairman Club (CC) entries from ever entering the commission ledger.
 */

export function buildLedgerIdempotencyKey(input: {
  bookingId: string;
  paymentId: string;
  recipientMemberId: string;
  entryType: CommissionLedgerEntry['entryType'];
  calculationId?: string;
}): string {
  if (input.entryType === 'COMMISSION_ALLOCATION') {
    return `${input.bookingId}::${input.paymentId}::${input.recipientMemberId}::ALLOC`;
  }
  return `${input.bookingId}::${input.paymentId}::${input.recipientMemberId}::${input.entryType}::${input.calculationId ?? Date.now()}`;
}

export function createLedgerEntriesFromCalculation(input: {
  calculation: CommissionCalculation;
  existingEntries: CommissionLedgerEntry[];
  actorId: string;
  actorName: string;
  actorRole: UserRole;
}): FinanceActionResult<CommissionLedgerEntry[]> {
  const { calculation, existingEntries } = input;
  const existingKeys = new Set(existingEntries.map((e) => e.idempotencyKey));
  const created: CommissionLedgerEntry[] = [];
  const now = new Date().toISOString();

  for (const alloc of calculation.allocations) {
    if (alloc.status === 'SKIPPED_CC' || alloc.rank === 'CC') continue;
    if (!isFirestoreCommissionRankAllowed(alloc.rank)) continue;
    if (alloc.deltaAllocatedPaise === 0) continue;

    const entryType: CommissionLedgerEntry['entryType'] =
      calculation.trigger === 'RECALCULATION_ADJUSTMENT'
        ? 'RECALCULATION_ADJUSTMENT'
        : 'COMMISSION_ALLOCATION';

    const idempotencyKey = buildLedgerIdempotencyKey({
      bookingId: calculation.bookingId,
      paymentId: calculation.paymentId,
      recipientMemberId: alloc.recipientMemberId,
      entryType,
      calculationId: calculation.id,
    });

    if (existingKeys.has(idempotencyKey)) {
      continue; // Idempotent guard: never create duplicate ledger allocation
    }

    const seq = existingEntries.length + created.length + 1;
    const entry: CommissionLedgerEntry = {
      id: `led_${Date.now()}_${seq}_${Math.random().toString(36).slice(2, 6)}`,
      ledgerRef: `LED-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`,
      idempotencyKey,
      workspaceId: calculation.workspaceId,
      calculationId: calculation.id,
      bookingId: calculation.bookingId,
      bookingRef: calculation.bookingRef,
      ventureId: calculation.ventureId,
      plotNumber: calculation.plotNumber,
      paymentId: calculation.paymentId,
      recipientMemberId: alloc.recipientMemberId,
      recipientName: alloc.recipientName,
      rank: alloc.rank,
      entryType,
      differentialPercent: alloc.differentialPercent,
      cumulativePercent: alloc.cumulativePercent,
      eligiblePoolDeltaPaise: calculation.incrementalEligiblePoolPaise,
      amountPaise: alloc.deltaAllocatedPaise,
      status: 'PENDING',
      statusHistory: [
        {
          id: `st_${Date.now()}_${seq}`,
          fromStatus: null,
          toStatus: 'PENDING',
          actorId: input.actorId,
          actorName: input.actorName,
          actorRole: input.actorRole,
          timestamp: now,
          reason:
            calculation.recalculationReason ??
            `Deterministic commission ledger allocation from ${calculation.calculationRef}`,
        },
      ],
      adjustmentReason: calculation.recalculationReason,
      createdByActorId: input.actorId,
      createdByActorName: input.actorName,
      createdByRole: input.actorRole,
      createdAt: now,
      updatedAt: now,
    };

    existingKeys.add(idempotencyKey);
    created.push(entry);
  }

  if (created.length === 0) {
    return {
      ok: false,
      error:
        'No new incremental commission allocations to record (either zero delta or already recorded idempotently).',
    };
  }

  return { ok: true, data: created };
}

/**
 * Creates an immutable reversal ledger entry referencing an existing entry
 * (e.g., when a booking is cancelled or payment is reversed).
 */
export function createReversalLedgerEntry(input: {
  sourceEntry: CommissionLedgerEntry;
  existingEntries: CommissionLedgerEntry[];
  reason: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
}): FinanceActionResult<CommissionLedgerEntry> {
  if (!input.reason.trim()) {
    return { ok: false, error: 'A reversal reason is mandatory for audit compliance.' };
  }
  if (input.sourceEntry.entryType === 'REVERSAL') {
    return { ok: false, error: 'Cannot reverse an entry that is already a reversal.' };
  }
  const alreadyReversed = input.existingEntries.some(
    (e) => e.entryType === 'REVERSAL' && e.sourceEntryId === input.sourceEntry.id
  );
  if (alreadyReversed) {
    return { ok: false, error: `Ledger entry ${input.sourceEntry.ledgerRef} has already been reversed.` };
  }

  const now = new Date().toISOString();
  const seq = input.existingEntries.length + 1;
  const reversal: CommissionLedgerEntry = {
    id: `led_rev_${Date.now()}_${seq}`,
    ledgerRef: `REV-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`,
    idempotencyKey: `${input.sourceEntry.id}::REVERSAL`,
    workspaceId: input.sourceEntry.workspaceId,
    calculationId: input.sourceEntry.calculationId,
    bookingId: input.sourceEntry.bookingId,
    bookingRef: input.sourceEntry.bookingRef,
    ventureId: input.sourceEntry.ventureId,
    plotNumber: input.sourceEntry.plotNumber,
    paymentId: input.sourceEntry.paymentId,
    recipientMemberId: input.sourceEntry.recipientMemberId,
    recipientName: input.sourceEntry.recipientName,
    rank: input.sourceEntry.rank,
    entryType: 'REVERSAL',
    differentialPercent: input.sourceEntry.differentialPercent,
    cumulativePercent: input.sourceEntry.cumulativePercent,
    eligiblePoolDeltaPaise: -input.sourceEntry.eligiblePoolDeltaPaise,
    amountPaise: -Math.abs(input.sourceEntry.amountPaise),
    status: 'REVERSED',
    statusHistory: [
      {
        id: `st_rev_${Date.now()}`,
        fromStatus: input.sourceEntry.status,
        toStatus: 'REVERSED',
        actorId: input.actorId,
        actorName: input.actorName,
        actorRole: input.actorRole,
        timestamp: now,
        reason: input.reason.trim(),
      },
    ],
    sourceEntryId: input.sourceEntry.id,
    adjustmentReason: input.reason.trim(),
    createdByActorId: input.actorId,
    createdByActorName: input.actorName,
    createdByRole: input.actorRole,
    createdAt: now,
    updatedAt: now,
  };

  return { ok: true, data: reversal };
}

export function buildAgentEarningSummaries(
  entries: CommissionLedgerEntry[],
  members: Member[]
): AgentEarningSummary[] {
  const memberById = new Map(members.map((m) => [m.id, m]));
  const map = new Map<string, AgentEarningSummary>();

  for (const entry of entries) {
    let summary = map.get(entry.recipientMemberId);
    if (!summary) {
      const m = memberById.get(entry.recipientMemberId);
      summary = {
        memberId: entry.recipientMemberId,
        memberName: m?.name ?? entry.recipientName,
        rank: m?.rank ?? entry.rank,
        entryCount: 0,
        grossEarnedPaise: 0,
        pendingPaise: 0,
        managerReviewedPaise: 0,
        approvedPaise: 0,
        settlementEligiblePaise: 0,
        settledPaise: 0,
        reversedPaise: 0,
        adjustedNetPaise: 0,
        remainingPayablePaise: 0,
      };
      map.set(entry.recipientMemberId, summary);
    }

    summary.entryCount += 1;

    if (entry.entryType === 'REVERSAL' || entry.status === 'REVERSED') {
      summary.reversedPaise += Math.abs(entry.amountPaise);
      continue;
    }

    if (entry.status === 'REJECTED') {
      continue;
    }

    if (entry.entryType === 'RECALCULATION_ADJUSTMENT') {
      summary.adjustedNetPaise += entry.amountPaise;
    }

    if (entry.amountPaise > 0) {
      summary.grossEarnedPaise += entry.amountPaise;
    }

    switch (entry.status) {
      case 'PENDING':
      case 'RETURNED_FOR_CORRECTION':
        summary.pendingPaise += entry.amountPaise;
        break;
      case 'MANAGER_REVIEWED':
        summary.managerReviewedPaise += entry.amountPaise;
        break;
      case 'APPROVED':
        summary.approvedPaise += entry.amountPaise;
        break;
      case 'SETTLEMENT_ELIGIBLE':
        summary.settlementEligiblePaise += entry.amountPaise;
        break;
      case 'SETTLED':
        summary.settledPaise += entry.amountPaise;
        break;
    }
  }

  for (const summary of map.values()) {
    summary.remainingPayablePaise = Math.max(
      0,
      summary.approvedPaise + summary.settlementEligiblePaise
    );
  }

  return Array.from(map.values()).sort((a, b) => b.grossEarnedPaise - a.grossEarnedPaise);
}

export interface MonthlyEarningBucket {
  monthKey: string; // YYYY-MM
  entryCount: number;
  earnedPaise: PaiseAmount;
  approvedOrSettledPaise: PaiseAmount;
  reversedPaise: PaiseAmount;
}

export function buildMonthlyEarningSummary(entries: CommissionLedgerEntry[]): MonthlyEarningBucket[] {
  const buckets = new Map<string, MonthlyEarningBucket>();

  for (const e of entries) {
    const monthKey = e.createdAt.slice(0, 7) || 'UNKNOWN';
    let b = buckets.get(monthKey);
    if (!b) {
      b = {
        monthKey,
        entryCount: 0,
        earnedPaise: 0,
        approvedOrSettledPaise: 0,
        reversedPaise: 0,
      };
      buckets.set(monthKey, b);
    }
    b.entryCount += 1;
    if (e.entryType === 'REVERSAL' || e.status === 'REVERSED') {
      b.reversedPaise += Math.abs(e.amountPaise);
    } else if (e.status !== 'REJECTED') {
      b.earnedPaise += e.amountPaise;
      if (e.status === 'APPROVED' || e.status === 'SETTLEMENT_ELIGIBLE' || e.status === 'SETTLED') {
        b.approvedOrSettledPaise += e.amountPaise;
      }
    }
  }

  return Array.from(buckets.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
}

export interface CadreEarningBucket {
  rank: CadreRank;
  entryCount: number;
  totalEarnedPaise: PaiseAmount;
  settledPaise: PaiseAmount;
  pendingPaise: PaiseAmount;
}

export function buildCadreEarningSummary(entries: CommissionLedgerEntry[]): CadreEarningBucket[] {
  const buckets = new Map<CadreRank, CadreEarningBucket>();
  for (const e of entries) {
    if (e.status === 'REJECTED' || e.status === 'REVERSED' || e.entryType === 'REVERSAL') {
      continue;
    }
    let b = buckets.get(e.rank);
    if (!b) {
      b = {
        rank: e.rank,
        entryCount: 0,
        totalEarnedPaise: 0,
        settledPaise: 0,
        pendingPaise: 0,
      };
      buckets.set(e.rank, b);
    }
    b.entryCount += 1;
    b.totalEarnedPaise += e.amountPaise;
    if (e.status === 'SETTLED') {
      b.settledPaise += e.amountPaise;
    } else {
      b.pendingPaise += e.amountPaise;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => b.totalEarnedPaise - a.totalEarnedPaise);
}

/**
 * Formula-safe CSV export for the agent commission ledger.
 */
export function buildCommissionLedgerCsv(entries: CommissionLedgerEntry[]): string {
  const headers = [
    'Ledger Ref',
    'Booking Ref',
    'Plot',
    'Payment Ref',
    'Recipient',
    'Cadre',
    'Entry Type',
    'Differential %',
    'Amount (INR)',
    'Amount (Paise)',
    'Status',
    'Created At',
  ];
  const rows = entries.map((e) =>
    [
      e.ledgerRef,
      e.bookingRef,
      e.plotNumber,
      e.paymentId,
      e.recipientName,
      e.rank,
      e.entryType,
      `${e.differentialPercent}%`,
      formatPaiseINR(e.amountPaise, true),
      e.amountPaise,
      e.status,
      e.createdAt,
    ]
      .map(escapeFinanceCsvCell)
      .join(',')
  );
  return [headers.map(escapeFinanceCsvCell).join(','), ...rows].join('\n');
}
