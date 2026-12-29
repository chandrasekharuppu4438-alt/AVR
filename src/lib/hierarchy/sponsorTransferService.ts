import { Booking, Member, UserRole } from '../../types/aja';
import { HierarchyActionResult, SponsorTransferRequest } from '../../types/hierarchy';
import {
  resolveMemberByKey,
  wouldCreateHierarchyCycle,
} from './hierarchyGraphService';
import {
  canActorApproveSponsorTransfer,
  getHierarchyCapabilities,
} from './hierarchyPermissions';

export interface CreateTransferInput {
  targetMemberId: string;
  proposedSponsorId: string;
  reason: string;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  members: Member[];
  existingRequests: SponsorTransferRequest[];
}

export function createSponsorTransferRequest(
  input: CreateTransferInput
): HierarchyActionResult<SponsorTransferRequest> {
  const cap = getHierarchyCapabilities(input.actorRole);
  if (!cap.canRequestSponsorTransfer) {
    return {
      ok: false,
      error: 'Your role is not permitted to initiate sponsor transfer requests.',
    };
  }

  const target = resolveMemberByKey(input.members, input.targetMemberId);
  if (!target) {
    return { ok: false, error: 'Target member was not found in the directory.' };
  }

  if (target.rank === 'CC') {
    return {
      ok: false,
      error: 'Chairman Club (CC) root account cannot be reassigned under another sponsor.',
    };
  }

  const proposed = resolveMemberByKey(input.members, input.proposedSponsorId);
  if (!proposed) {
    return { ok: false, error: 'Proposed new sponsor was not found.' };
  }

  if (proposed.accountStatus !== 'ACTIVE') {
    return {
      ok: false,
      error: `Proposed sponsor ${proposed.memberId} is ${proposed.accountStatus} and cannot accept transfers.`,
    };
  }

  if (target.parentMemberId === proposed.memberId) {
    return {
      ok: false,
      error: `${target.name} is already sponsored by ${proposed.name} (${proposed.memberId}).`,
    };
  }

  const cycleCheck = wouldCreateHierarchyCycle(
    input.members,
    target.memberId,
    proposed.memberId
  );
  if (cycleCheck.wouldCycle) {
    return { ok: false, error: cycleCheck.reason ?? 'Transfer would create a circular hierarchy.' };
  }

  if (!input.reason || input.reason.trim().length < 8) {
    return {
      ok: false,
      error: 'Provide a clear governance reason (at least 8 characters) for audit logging.',
    };
  }

  const hasOpenRequest = input.existingRequests.some(
    (r) => r.targetMemberId === target.memberId && r.status === 'PENDING'
  );
  if (hasOpenRequest) {
    return {
      ok: false,
      error: `${target.memberId} already has a pending sponsor transfer request awaiting review.`,
    };
  }

  const prevSponsor = resolveMemberByKey(input.members, target.parentMemberId);
  const now = new Date().toISOString();
  const transferId = `TRF-${String(1001 + input.existingRequests.length).padStart(4, '0')}`;

  const request: SponsorTransferRequest = {
    id: `trf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    transferId,
    targetMemberId: target.memberId,
    targetMemberName: target.name,
    targetRank: target.rank,
    previousSponsorId: target.parentMemberId,
    previousSponsorName: prevSponsor ? `${prevSponsor.name} (${prevSponsor.memberId})` : 'None (Root)',
    proposedSponsorId: proposed.memberId,
    proposedSponsorName: `${proposed.name} (${proposed.memberId})`,
    reason: input.reason.trim(),
    status: 'PENDING',
    requestedByMemberId: input.actorMemberId,
    requestedByName: input.actorName,
    requestedByRole: input.actorRole,
    requestedAt: now,
    historicalBookingsPreserved: true,
  };

  return { ok: true, data: request };
}

export interface DecideTransferInput {
  request: SponsorTransferRequest;
  approve: boolean;
  decisionNote: string;
  actorMemberId: string;
  actorName: string;
  actorRole: UserRole;
  members: Member[];
}

export interface TransferDecisionOutcome {
  updatedRequest: SponsorTransferRequest;
  updatedMembers: Member[];
}

/**
 * Approves or rejects a sponsor transfer request.
 * Re-validates anti-cycle and anti-self-approval invariants at decision time.
 * Explicitly NEVER mutates historical bookings.sponsorChainIds.
 */
export function decideSponsorTransferRequest(
  input: DecideTransferInput
): HierarchyActionResult<TransferDecisionOutcome> {
  const { request, approve, actorMemberId, actorName, actorRole, members } = input;

  if (request.status !== 'PENDING') {
    return {
      ok: false,
      error: `Transfer ${request.transferId} is already ${request.status}.`,
    };
  }

  const authCheck = canActorApproveSponsorTransfer(
    actorRole,
    actorMemberId,
    request.targetMemberId,
    request.requestedByMemberId
  );
  if (!authCheck.allowed) {
    return { ok: false, error: authCheck.reason };
  }

  const now = new Date().toISOString();

  if (!approve) {
    const rejected: SponsorTransferRequest = {
      ...request,
      status: 'REJECTED',
      decidedByMemberId: actorMemberId,
      decidedByName: actorName,
      decidedByRole: actorRole,
      decisionNote: input.decisionNote.trim() || 'Transfer request declined by governance review.',
      decidedAt: now,
    };
    return {
      ok: true,
      data: {
        updatedRequest: rejected,
        updatedMembers: members,
      },
    };
  }

  const target = resolveMemberByKey(members, request.targetMemberId);
  const proposed = resolveMemberByKey(members, request.proposedSponsorId);
  if (!target || !proposed) {
    return {
      ok: false,
      error: 'Target member or proposed sponsor no longer exists in the directory.',
    };
  }

  if (proposed.accountStatus !== 'ACTIVE') {
    return {
      ok: false,
      error: `Cannot approve: proposed sponsor ${proposed.memberId} is ${proposed.accountStatus}.`,
    };
  }

  const cycleCheck = wouldCreateHierarchyCycle(members, target.memberId, proposed.memberId);
  if (cycleCheck.wouldCycle) {
    return { ok: false, error: cycleCheck.reason };
  }

  const updatedMembers = members.map((m) =>
    m.memberId === target.memberId
      ? {
          ...m,
          parentMemberId: proposed.memberId,
          sponsorId: proposed.memberId,
        }
      : m
  );

  const approved: SponsorTransferRequest = {
    ...request,
    status: 'APPROVED',
    decidedByMemberId: actorMemberId,
    decidedByName: actorName,
    decidedByRole: actorRole,
    decisionNote:
      input.decisionNote.trim() ||
      'Approved. Historical booking sponsorChainIds remain immutably preserved.',
    decidedAt: now,
    historicalBookingsPreserved: true,
  };

  return {
    ok: true,
    data: {
      updatedRequest: approved,
      updatedMembers,
    },
  };
}

/**
 * Verification helper asserting that historical bookings keep their exact locked sponsorChainIds
 * across any sponsor reassignment.
 */
export function verifyHistoricalBookingChainsPreserved(
  beforeBookings: Booking[],
  afterBookings: Booking[]
): boolean {
  if (beforeBookings.length !== afterBookings.length) return false;
  const afterById = new Map(afterBookings.map((b) => [b.bookingId, b]));
  for (const prev of beforeBookings) {
    const next = afterById.get(prev.bookingId);
    if (!next) return false;
    if (prev.sponsorChainIds.length !== next.sponsorChainIds.length) return false;
    for (let i = 0; i < prev.sponsorChainIds.length; i++) {
      if (prev.sponsorChainIds[i] !== next.sponsorChainIds[i]) return false;
    }
  }
  return true;
}
