import { NextFunction, Request, Response } from 'express';
import { Firestore } from 'firebase-admin/firestore';
import { AuthenticatedRequest } from './authMiddleware.js';
import { ApiError } from './errorHandler.js';

export type TrustedOrgRole =
  | 'CHAIRMAN'
  | 'SENIOR_MANAGEMENT'
  | 'MANAGER'
  | 'AGENT'
  | 'CUSTOMER';

const VALID_ROLES: readonly TrustedOrgRole[] = [
  'CHAIRMAN',
  'SENIOR_MANAGEMENT',
  'MANAGER',
  'AGENT',
  'CUSTOMER',
];

export interface ServerOrgMembership {
  uid: string;
  workspaceId: string;
  role: TrustedOrgRole;
  status: 'ACTIVE';
  cadreRank?: string;
  memberId?: string;
  orgUnitId?: string;
  teamId?: string;
  managerUid?: string;
  seniorManagementUid?: string;
  isAdmin: boolean;
}

export type MembershipResolver = (
  uid: string,
  workspaceId: string
) => Promise<ServerOrgMembership | null>;

export interface OrgAuthorizedRequest extends AuthenticatedRequest {
  orgMember?: ServerOrgMembership;
}

/**
 * Default Firestore Admin SDK resolver reading `/admins/{uid}`, `/roles/{uid}`,
 * and `/workspaces/{workspaceId}/members/{uid}`. Never trusts client claims.
 */
export function createFirestoreMembershipResolver(db: Firestore): MembershipResolver {
  return async (uid: string, workspaceId: string): Promise<ServerOrgMembership | null> => {
    const [adminSnap, roleSnap, memberSnap] = await Promise.all([
      db.doc(`admins/${uid}`).get(),
      db.doc(`roles/${uid}`).get(),
      db.doc(`workspaces/${workspaceId}/members/${uid}`).get(),
    ]);

    if (!roleSnap.exists || !memberSnap.exists) {
      return null;
    }

    const roleData = roleSnap.data() ?? {};
    const memberData = memberSnap.data() ?? {};

    if (roleData.status !== 'ACTIVE' || memberData.status !== 'ACTIVE') {
      return null;
    }

    const role = roleData.role as TrustedOrgRole;
    if (!VALID_ROLES.includes(role) || memberData.role !== role) {
      return null;
    }

    return {
      uid,
      workspaceId,
      role,
      status: 'ACTIVE',
      cadreRank: typeof roleData.cadreRank === 'string' ? roleData.cadreRank : undefined,
      memberId:
        typeof memberData.memberId === 'string'
          ? memberData.memberId
          : typeof roleData.memberId === 'string'
          ? roleData.memberId
          : undefined,
      orgUnitId:
        typeof memberData.orgUnitId === 'string'
          ? memberData.orgUnitId
          : typeof roleData.orgUnitId === 'string'
          ? roleData.orgUnitId
          : undefined,
      teamId:
        typeof memberData.teamId === 'string'
          ? memberData.teamId
          : typeof roleData.teamId === 'string'
          ? roleData.teamId
          : undefined,
      managerUid:
        typeof memberData.managerUid === 'string'
          ? memberData.managerUid
          : typeof roleData.managerUid === 'string'
          ? roleData.managerUid
          : undefined,
      seniorManagementUid:
        typeof memberData.seniorManagementUid === 'string'
          ? memberData.seniorManagementUid
          : typeof roleData.seniorManagementUid === 'string'
          ? roleData.seniorManagementUid
          : undefined,
      isAdmin: adminSnap.exists,
    };
  };
}

export function createOrgMembershipMiddleware(
  workspaceId: string,
  resolveMembership: MembershipResolver
) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const authUser = (req as AuthenticatedRequest).authUser;
    if (!authUser) {
      next(new ApiError(401, 'UNAUTHENTICATED', 'Authentication required.'));
      return;
    }

    try {
      const membership = await resolveMembership(authUser.uid, workspaceId);
      if (!membership) {
        next(
          new ApiError(
            403,
            'FORBIDDEN',
            'Active, verified organization workspace membership is required.'
          )
        );
        return;
      }

      (req as OrgAuthorizedRequest).orgMember = membership;
      next();
    } catch {
      next(new ApiError(500, 'INTERNAL_ERROR', 'Unable to verify organization membership.'));
    }
  };
}

export function requireRoles(...allowedRoles: TrustedOrgRole[]) {
  const allowed = new Set<TrustedOrgRole>(allowedRoles);
  return (req: Request, _res: Response, next: NextFunction): void => {
    const member = (req as OrgAuthorizedRequest).orgMember;
    if (!member) {
      next(new ApiError(403, 'FORBIDDEN', 'Organization membership context missing.'));
      return;
    }
    if (!allowed.has(member.role)) {
      next(
        new ApiError(
          403,
          'FORBIDDEN',
          `Role "${member.role}" is not authorized to perform this operation.`
        )
      );
      return;
    }
    next();
  };
}

/**
 * Enforces anti-self-approval across all future financial/booking approval handlers.
 */
export function assertNotSelfApproval(
  actorUid: string,
  targetOwnerUid: string | undefined,
  actorMemberId?: string,
  targetMemberId?: string
): void {
  if (targetOwnerUid && actorUid === targetOwnerUid) {
    throw new ApiError(403, 'FORBIDDEN', 'Self-approval is strictly prohibited.');
  }
  if (actorMemberId && targetMemberId && actorMemberId === targetMemberId) {
    throw new ApiError(403, 'FORBIDDEN', 'Member self-approval is strictly prohibited.');
  }
}
