import { CadreRank, Member } from '../../types/aja';
import { CADRE_RANK_ORDER } from './hierarchyFirestoreConfig';
import {
  HierarchyGraphReport,
  HierarchyNodeMetrics,
  MemberOnboardingInput,
  MemberValidationResult,
  MissingCadreGap,
} from '../../types/hierarchy';

/**
 * Resolves a member whether callers pass memberId (e.g. 'AJA000008') or internal id ('mem-8').
 */
export function resolveMemberByKey(members: Member[], key: string | null | undefined): Member | undefined {
  if (!key) return undefined;
  return members.find((m) => m.memberId === key || m.id === key);
}

export function getDirectChildren(members: Member[], sponsorKey: string): Member[] {
  const sponsor = resolveMemberByKey(members, sponsorKey);
  const canonicalId = sponsor ? sponsor.memberId : sponsorKey;
  const internalId = sponsor ? sponsor.id : sponsorKey;

  const seen = new Set<string>();
  const children: Member[] = [];
  for (const m of members) {
    if (
      (m.parentMemberId === canonicalId || m.parentMemberId === internalId) &&
      m.memberId !== canonicalId &&
      !seen.has(m.memberId)
    ) {
      seen.add(m.memberId);
      children.push(m);
    }
  }
  return children;
}

/**
 * Breadth-first traversal returning all direct + indirect descendants safely (cycle-resistant).
 */
export function getAllDescendants(members: Member[], rootKey: string): Member[] {
  const root = resolveMemberByKey(members, rootKey);
  const canonicalRoot = root ? root.memberId : rootKey;

  const visited = new Set<string>([canonicalRoot]);
  const queue: string[] = [canonicalRoot];
  const descendants: Member[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const children = getDirectChildren(members, current);
    for (const child of children) {
      if (!visited.has(child.memberId)) {
        visited.add(child.memberId);
        descendants.push(child);
        queue.push(child.memberId);
      }
    }
  }

  return descendants;
}

/**
 * Walks upward from startKey to root, returning ordered Member[] [self, parent, ..., root].
 * Also flags if a cycle was detected while climbing.
 */
export function getUplineChain(
  members: Member[],
  startKey: string
): { chain: Member[]; cycleDetected: boolean } {
  const chain: Member[] = [];
  const visited = new Set<string>();
  let cursor = resolveMemberByKey(members, startKey);
  let cycleDetected = false;

  while (cursor) {
    if (visited.has(cursor.memberId)) {
      cycleDetected = true;
      break;
    }
    visited.add(cursor.memberId);
    chain.push(cursor);
    if (!cursor.parentMemberId) break;
    cursor = resolveMemberByKey(members, cursor.parentMemberId);
  }

  return { chain, cycleDetected };
}

/**
 * Strict anti-cycle guard:
 * Rejects self-sponsorship and any proposed sponsor that is currently a descendant of targetMember.
 */
export function wouldCreateHierarchyCycle(
  members: Member[],
  targetMemberKey: string,
  proposedSponsorKey: string | null
): { wouldCycle: boolean; reason?: string } {
  if (!proposedSponsorKey) return { wouldCycle: false };

  const target = resolveMemberByKey(members, targetMemberKey);
  const proposed = resolveMemberByKey(members, proposedSponsorKey);

  const canonicalTarget = target ? target.memberId : targetMemberKey;
  const canonicalProposed = proposed ? proposed.memberId : proposedSponsorKey;

  if (canonicalTarget === canonicalProposed) {
    return {
      wouldCycle: true,
      reason: `Self-sponsorship blocked: ${canonicalTarget} cannot sponsor themselves.`,
    };
  }

  const descendants = getAllDescendants(members, canonicalTarget);
  if (descendants.some((d) => d.memberId === canonicalProposed)) {
    return {
      wouldCycle: true,
      reason: `Circular hierarchy blocked: ${canonicalProposed} is already in ${canonicalTarget}'s downline.`,
    };
  }

  return { wouldCycle: false };
}

/**
 * Scans the entire member graph for any circular sponsor references.
 */
export function detectHierarchyCycles(members: Member[]): {
  hasCycles: boolean;
  cycleMemberIds: string[];
} {
  const cycleSet = new Set<string>();
  for (const m of members) {
    const { cycleDetected } = getUplineChain(members, m.memberId);
    if (cycleDetected) {
      cycleSet.add(m.memberId);
    }
  }
  return {
    hasCycles: cycleSet.size > 0,
    cycleMemberIds: Array.from(cycleSet),
  };
}

/**
 * Detects skipped intermediate cadres between a member and their immediate sponsor
 * so differential commission roll-ups are transparent in the org tree.
 */
export function detectMissingCadreGapForMember(
  members: Member[],
  member: Member
): MissingCadreGap | null {
  if (!member.parentMemberId) return null;
  const sponsor = resolveMemberByKey(members, member.parentMemberId);
  if (!sponsor) return null;

  const memberIdx = CADRE_RANK_ORDER.indexOf(member.rank);
  const sponsorIdx = CADRE_RANK_ORDER.indexOf(sponsor.rank);

  if (memberIdx < 0 || sponsorIdx <= memberIdx + 1) {
    return null;
  }

  const skippedCadres: CadreRank[] = CADRE_RANK_ORDER.filter((rank, idx) => {
    return idx > memberIdx && idx < sponsorIdx && rank !== 'CC';
  });

  if (skippedCadres.length === 0) return null;

  const rollupExplanation =
    sponsor.rank === 'CC'
      ? `Intermediate cadre(s) ${skippedCadres.join(', ')} absent below CC; unallocated margin stays with company (CC = 0%).`
      : `Intermediate cadre(s) ${skippedCadres.join(', ')} absent; differential rolls transparently up to ${sponsor.name} (${sponsor.rank}).`;

  return {
    memberId: member.memberId,
    memberName: member.name,
    memberRank: member.rank,
    sponsorMemberId: sponsor.memberId,
    sponsorName: sponsor.name,
    sponsorRank: sponsor.rank,
    skippedCadres,
    rollupExplanation,
  };
}

/**
 * Builds complete hierarchy graph metrics: depths, direct/indirect counts, root/orphan lists,
 * cycle audit, and missing-cadre gap catalog.
 */
export function computeHierarchyGraphReport(members: Member[]): HierarchyGraphReport {
  const memberById = new Map<string, Member>();
  members.forEach((m) => memberById.set(m.memberId, m));

  const rootMemberIds: string[] = [];
  const orphanMemberIds: string[] = [];
  const missingCadreGaps: MissingCadreGap[] = [];
  const nodesByMemberId: Record<string, HierarchyNodeMetrics> = {};
  let maxDepth = 0;

  const { hasCycles, cycleMemberIds } = detectHierarchyCycles(members);

  for (const m of members) {
    if (!m.parentMemberId) {
      rootMemberIds.push(m.memberId);
    } else if (!resolveMemberByKey(members, m.parentMemberId)) {
      orphanMemberIds.push(m.memberId);
    }

    const { chain } = getUplineChain(members, m.memberId);
    const depth = Math.max(0, chain.length - 1);
    if (depth > maxDepth) maxDepth = depth;

    const directChildren = getDirectChildren(members, m.memberId);
    const allDescendants = getAllDescendants(members, m.memberId);
    const indirectCount = Math.max(0, allDescendants.length - directChildren.length);
    const gap = detectMissingCadreGapForMember(members, m);
    if (gap) missingCadreGaps.push(gap);

    nodesByMemberId[m.memberId] = {
      memberId: m.memberId,
      name: m.name,
      rank: m.rank,
      role: m.role,
      parentMemberId: m.parentMemberId,
      depth,
      directDownlineCount: directChildren.length,
      indirectDownlineCount: indirectCount,
      totalDownlineCount: allDescendants.length,
      uplineChainIds: chain.map((c) => c.memberId),
      kycStatus: m.kycStatus,
      accountStatus: m.accountStatus,
      city: m.city,
      missingCadreGap: gap,
    };
  }

  return {
    totalMembers: members.length,
    rootMemberIds,
    orphanMemberIds,
    maxDepth,
    hasCycles,
    cycleMemberIds,
    missingCadreGaps,
    nodesByMemberId,
  };
}

/**
 * Generates collision-safe sequential AJA###### Member ID.
 */
export function generateNextMemberId(members: Member[]): string {
  let maxNum = 0;
  for (const m of members) {
    const match = /^AJA(\d+)$/i.exec(m.memberId.trim());
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (parsed > maxNum) maxNum = parsed;
    }
  }
  const next = Math.max(maxNum + 1, members.length + 1);
  return `AJA${String(next).padStart(6, '0')}`;
}

/**
 * Validates new member onboarding input against uniqueness, phone/email syntax,
 * active sponsor existence, and masked bank guidelines.
 */
export function validateMemberOnboarding(
  input: MemberOnboardingInput,
  existingMembers: Member[]
): MemberValidationResult {
  const errors: string[] = [];

  if (!input.name || input.name.trim().length < 3) {
    errors.push('Full name must be at least 3 characters.');
  }

  const email = (input.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push('Enter a valid email address.');
  } else if (existingMembers.some((m) => m.email.trim().toLowerCase() === email)) {
    errors.push('A member with this email address already exists.');
  }

  const digits = (input.mobile || '').replace(/\D/g, '');
  if (digits.length !== 10) {
    errors.push('Mobile number must contain exactly 10 digits.');
  } else if (existingMembers.some((m) => m.mobile.replace(/\D/g, '') === digits)) {
    errors.push('A member with this mobile number already exists.');
  }

  if (!input.city || input.city.trim().length < 2) {
    errors.push('City is required.');
  }

  if (!CADRE_RANK_ORDER.includes(input.rank)) {
    errors.push('Selected cadre rank is invalid.');
  }

  if (input.rank !== 'CC') {
    const sponsor = resolveMemberByKey(existingMembers, input.sponsorId);
    if (!sponsor) {
      errors.push('A valid existing sponsor must be assigned.');
    } else if (sponsor.accountStatus !== 'ACTIVE') {
      errors.push(`Selected sponsor ${sponsor.memberId} is ${sponsor.accountStatus} and cannot sponsor new members.`);
    }
  }

  if (input.bankMasked && input.bankMasked.trim().length < 6) {
    errors.push('Masked bank account reference must be at least 6 characters (e.g., HDFC •••• 4321).');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
