import { User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { CadreRank, UserRole } from '../types/aja';

/**
 * AJA Real Estate — Trusted Role Provisioning & Authorization Model
 *
 * SECURITY INVARIANTS (MED-03 aligned with firestore.rules):
 * 1. Firebase Authentication proves identity (UID + email_verified).
 * 2. Cloud Firestore `/roles/{uid}`, `/admins/{uid}`, and `/workspaces/{wsId}/members/{uid}`
 *    are the authoritative sources of role authorization — NEVER browser state or localStorage.
 * 3. Verified email (`user.emailVerified === true`) is mandatory before recognizing an Admin
 *    marker or activating any privileged organization role.
 * 4. If a role references a `workspaceId`, active matching workspace membership in
 *    `/workspaces/{workspaceId}/members/{uid}` is strictly verified; suspended, revoked,
 *    missing, or conflicting membership downgrades the UI to a safe restricted CUSTOMER state
 *    with a clear authorization notice.
 * 5. Self-promotion is impossible from the browser. First CHAIRMAN is provisioned via
 *    Firebase Console (docs/CHAIRMAN_PROVISIONING_RUNBOOK.md); zero hardcoded admin emails exist.
 */

export const VALID_USER_ROLES: readonly UserRole[] = [
  'CHAIRMAN',
  'SENIOR_MANAGEMENT',
  'MANAGER',
  'AGENT',
  'CUSTOMER',
] as const;

export const ROLE_HIERARCHY_RANK: Record<UserRole, number> = {
  CUSTOMER: 0,
  AGENT: 1,
  MANAGER: 2,
  SENIOR_MANAGEMENT: 3,
  CHAIRMAN: 4,
};

export type RoleResolutionSource =
  | 'FIRESTORE_ROLE_RECORD'
  | 'ADMIN_REGISTRY'
  | 'RESTRICTED_MEMBERSHIP'
  | 'DEFAULT_LOWEST_PRIVILEGE'
  | 'UNAUTHENTICATED_DEMO';

export interface TrustedRoleRecord {
  uid: string;
  email: string;
  role: UserRole;
  cadreRank?: CadreRank;
  memberId?: string;
  workspaceId?: string;
  orgUnitId?: string;
  teamId?: string;
  managerUid?: string | null;
  seniorManagementUid?: string | null;
  status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
  assignedBy: string;
}

export interface ResolvedAuthRole {
  role: UserRole;
  source: RoleResolutionSource;
  isAdmin: boolean;
  canPreviewSubordinateRoles: boolean;
  memberId?: string;
  cadreRank?: CadreRank;
  workspaceId?: string;
  orgUnitId?: string;
  teamId?: string;
  managerUid?: string;
  seniorManagementUid?: string;
  workspaceMemberVerified?: boolean;
  authorizationNotice?: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
}

export function isValidUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (VALID_USER_ROLES as readonly string[]).includes(value);
}

/**
 * Resolves whether an authenticated actor can preview another role in the UI.
 * Only verified CHAIRMAN users may enter read-only subordinate preview mode.
 */
export function canEnterReadOnlyRolePreview(
  trustedRole: UserRole | null,
  targetRole: UserRole
): boolean {
  if (trustedRole !== 'CHAIRMAN') return false;
  return targetRole !== 'CHAIRMAN';
}

/**
 * Pure validation helper for administrative role assignment requests.
 */
export function validateRoleAssignmentRequest(input: {
  actorUid: string;
  actorRole: UserRole;
  actorIsVerifiedAdmin: boolean;
  targetUid: string;
  targetEmail: string;
  targetRole: UserRole;
  cadreRank?: CadreRank;
}): { ok: boolean; error?: string } {
  if (!input.actorUid || !input.targetUid) {
    return { ok: false, error: 'Both actor UID and target UID are required.' };
  }
  if (!input.actorIsVerifiedAdmin || input.actorRole !== 'CHAIRMAN') {
    return {
      ok: false,
      error: 'Only a verified Chairman administrator may assign or modify user roles.',
    };
  }
  if (input.actorUid === input.targetUid && input.targetRole === 'CHAIRMAN') {
    return {
      ok: false,
      error: 'Self-promotion to Chairman is strictly forbidden. Use controlled administrative provisioning.',
    };
  }
  if (!isValidUserRole(input.targetRole)) {
    return { ok: false, error: `Invalid target role "${String(input.targetRole)}".` };
  }
  if (!input.targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.targetEmail.trim())) {
    return { ok: false, error: 'A valid target email address is required.' };
  }
  if (input.targetRole === 'CHAIRMAN' && input.cadreRank && input.cadreRank !== 'CC') {
    return { ok: false, error: 'CHAIRMAN role must map to CC (Chairman Club, 0% commission).' };
  }
  if (input.targetRole !== 'CHAIRMAN' && input.cadreRank === 'CC') {
    return { ok: false, error: 'Only CHAIRMAN may hold the CC cadre rank.' };
  }
  return { ok: true };
}

/**
 * Pure deterministic role resolution engine shared by runtime `fetchTrustedUserRole`
 * and unit tests (ensures frontend resolution strictly mirrors firestore.rules).
 */
export function resolveRoleFromSnapshots(input: {
  emailVerified: boolean;
  hasAdminMarker: boolean;
  roleDoc: Partial<TrustedRoleRecord> | null;
  memberDoc: Partial<TrustedRoleRecord> | null;
}): ResolvedAuthRole {
  // MED-03: Unverified accounts NEVER receive admin or elevated organization roles.
  if (!input.emailVerified) {
    return {
      role: 'CUSTOMER',
      source: 'RESTRICTED_MEMBERSHIP',
      isAdmin: false,
      canPreviewSubordinateRoles: false,
      workspaceMemberVerified: false,
      status: 'ACTIVE',
      authorizationNotice:
        'Email address is not verified. Verify your email to activate your trusted organization role and Firestore access.',
    };
  }

  const isAdmin = Boolean(input.hasAdminMarker);

  if (input.roleDoc) {
    const status =
      input.roleDoc.status === 'SUSPENDED' || input.roleDoc.status === 'REVOKED'
        ? input.roleDoc.status
        : 'ACTIVE';

    if (status !== 'ACTIVE') {
      return {
        role: 'CUSTOMER',
        source: 'RESTRICTED_MEMBERSHIP',
        isAdmin: false,
        canPreviewSubordinateRoles: false,
        workspaceMemberVerified: false,
        status,
        authorizationNotice: `Your organization role is ${status}. Access has been restricted to standard Customer view.`,
      };
    }

    const resolvedRole: UserRole = isValidUserRole(input.roleDoc.role)
      ? input.roleDoc.role
      : 'CUSTOMER';
    const workspaceId =
      typeof input.roleDoc.workspaceId === 'string' && input.roleDoc.workspaceId.trim()
        ? input.roleDoc.workspaceId.trim()
        : undefined;

    // MED-03: If role references an organization workspace, active matching membership is mandatory
    if (workspaceId) {
      if (!input.memberDoc) {
        return {
          role: 'CUSTOMER',
          source: 'RESTRICTED_MEMBERSHIP',
          isAdmin: false,
          canPreviewSubordinateRoles: false,
          workspaceId,
          workspaceMemberVerified: false,
          status: 'REVOKED',
          authorizationNotice:
            'Organization workspace membership record is missing. Access restricted until an administrator provisions membership.',
        };
      }

      const memberStatus =
        input.memberDoc.status === 'SUSPENDED' || input.memberDoc.status === 'REVOKED'
          ? input.memberDoc.status
          : 'ACTIVE';

      if (memberStatus !== 'ACTIVE') {
        return {
          role: 'CUSTOMER',
          source: 'RESTRICTED_MEMBERSHIP',
          isAdmin: false,
          canPreviewSubordinateRoles: false,
          workspaceId,
          workspaceMemberVerified: false,
          status: memberStatus,
          authorizationNotice: `Workspace membership is ${memberStatus}. Elevated access is disabled until reinstated by an administrator.`,
        };
      }

      if (input.memberDoc.role !== resolvedRole) {
        return {
          role: 'CUSTOMER',
          source: 'RESTRICTED_MEMBERSHIP',
          isAdmin: false,
          canPreviewSubordinateRoles: false,
          workspaceId,
          workspaceMemberVerified: false,
          status: 'SUSPENDED',
          authorizationNotice:
            'Role and workspace membership conflict detected. Elevated access is blocked until reconciled by an administrator.',
        };
      }

      const teamId =
        typeof input.memberDoc.teamId === 'string'
          ? input.memberDoc.teamId
          : typeof input.roleDoc.teamId === 'string'
          ? input.roleDoc.teamId
          : undefined;
      const orgUnitId =
        typeof input.memberDoc.orgUnitId === 'string'
          ? input.memberDoc.orgUnitId
          : typeof input.roleDoc.orgUnitId === 'string'
          ? input.roleDoc.orgUnitId
          : undefined;

      return {
        role: resolvedRole,
        source: 'FIRESTORE_ROLE_RECORD',
        isAdmin,
        canPreviewSubordinateRoles: resolvedRole === 'CHAIRMAN',
        memberId: typeof input.memberDoc.memberId === 'string'
          ? input.memberDoc.memberId
          : typeof input.roleDoc.memberId === 'string'
          ? input.roleDoc.memberId
          : undefined,
        cadreRank: input.roleDoc.cadreRank,
        workspaceId,
        orgUnitId,
        teamId,
        managerUid:
          typeof input.memberDoc.managerUid === 'string'
            ? input.memberDoc.managerUid
            : typeof input.roleDoc.managerUid === 'string'
            ? input.roleDoc.managerUid
            : undefined,
        seniorManagementUid:
          typeof input.memberDoc.seniorManagementUid === 'string'
            ? input.memberDoc.seniorManagementUid
            : typeof input.roleDoc.seniorManagementUid === 'string'
            ? input.roleDoc.seniorManagementUid
            : undefined,
        workspaceMemberVerified: true,
        status: 'ACTIVE',
      };
    }

    // Role record without organization workspaceId (non-org / standalone role)
    return {
      role: resolvedRole,
      source: 'FIRESTORE_ROLE_RECORD',
      isAdmin,
      canPreviewSubordinateRoles: resolvedRole === 'CHAIRMAN',
      memberId: typeof input.roleDoc.memberId === 'string' ? input.roleDoc.memberId : undefined,
      cadreRank: input.roleDoc.cadreRank,
      workspaceMemberVerified: false,
      status: 'ACTIVE',
    };
  }

  // Verified Admin marker without a /roles/{uid} record:
  // Do not grant workspace Chairman UI until /roles/{uid} & workspace membership are provisioned;
  // allow operator awareness while keeping org role restricted.
  if (isAdmin) {
    return {
      role: 'CUSTOMER',
      source: 'ADMIN_REGISTRY',
      isAdmin: true,
      canPreviewSubordinateRoles: false,
      workspaceMemberVerified: false,
      status: 'ACTIVE',
      authorizationNotice:
        'Admin operator marker detected, but /roles/{uid} and organization workspace membership are not yet provisioned. Complete Chairman Runbook Steps 3–5.',
    };
  }

  return {
    role: 'CUSTOMER',
    source: 'DEFAULT_LOWEST_PRIVILEGE',
    isAdmin: false,
    canPreviewSubordinateRoles: false,
    workspaceMemberVerified: false,
    status: 'ACTIVE',
  };
}

/**
 * Fetches the authenticated user's authoritative role from Firestore `/roles/{uid}`,
 * `/admins/{uid}`, and (when assigned) `/workspaces/{workspaceId}/members/{uid}`.
 */
export async function fetchTrustedUserRole(user: User): Promise<ResolvedAuthRole> {
  if (!user.emailVerified) {
    return resolveRoleFromSnapshots({
      emailVerified: false,
      hasAdminMarker: false,
      roleDoc: null,
      memberDoc: null,
    });
  }

  let hasAdminMarker = false;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    hasAdminMarker = adminSnap.exists();
  } catch {
    hasAdminMarker = false;
  }

  let roleDoc: Partial<TrustedRoleRecord> | null = null;
  try {
    const roleSnap = await getDoc(doc(db, 'roles', user.uid));
    if (roleSnap.exists()) {
      roleDoc = roleSnap.data() as Partial<TrustedRoleRecord>;
    }
  } catch {
    roleDoc = null;
  }

  let memberDoc: Partial<TrustedRoleRecord> | null = null;
  const workspaceId =
    roleDoc && typeof roleDoc.workspaceId === 'string' && roleDoc.workspaceId.trim()
      ? roleDoc.workspaceId.trim()
      : undefined;

  if (workspaceId) {
    try {
      const memberSnap = await getDoc(doc(db, 'workspaces', workspaceId, 'members', user.uid));
      if (memberSnap.exists()) {
        memberDoc = memberSnap.data() as Partial<TrustedRoleRecord>;
      }
    } catch {
      memberDoc = null;
    }
  }

  return resolveRoleFromSnapshots({
    emailVerified: user.emailVerified,
    hasAdminMarker,
    roleDoc,
    memberDoc,
  });
}
