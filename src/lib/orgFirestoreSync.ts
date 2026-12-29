import {
  DocumentSnapshot,
  QueryConstraint,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  ALLOWED_CLIENT_AUDIT_ACTIONS,
  isAllowedClientAuditAction,
  sanitizeId,
} from './firestoreSync';
import { ResolvedAuthRole } from './roleAuthorization';
import { Booking, Lead, Payment, UserRole, Venture } from '../types/aja';

/**
 * AJA Real Estate — Shared Organization Firestore Adapter (`ws_aja_org`)
 *
 * Strictly mirrors `firestore.rules` for organization workspaces:
 * - Requires verified email (`emailVerified === true`) AND active matching workspace membership.
 * - Enforces conjunctive (`AND`) scope filters for SENIOR_MANAGEMENT and MANAGER.
 * - Enforces `assignedAgentUid` / `recipientUid` for AGENT and `customerUid` for CUSTOMER.
 * - Blocks all client writes to backend-only financial/audit collections.
 * - Uses bounded queries + cursor pagination to stay within Spark Free quotas.
 * - Never silently overwrites cloud data with local data.
 */

export const DEFAULT_ORG_WORKSPACE_ID = 'ws_aja_org';
export const DEFAULT_ORG_PAGE_SIZE = 25;
export const MAX_ORG_PAGE_SIZE = 100;

export type OrgCollectionName =
  | 'ventures'
  | 'leads'
  | 'customers'
  | 'bookings'
  | 'payments'
  | 'commissions'
  | 'commissionLedger'
  | 'walletTransactions'
  | 'payouts'
  | 'settlements'
  | 'financialAuditLogs'
  | 'securityAuditLogs'
  | 'auditLogs'
  | 'members';

export const BACKEND_ONLY_COLLECTIONS: readonly OrgCollectionName[] = [
  'commissions',
  'commissionLedger',
  'walletTransactions',
  'payouts',
  'settlements',
  'financialAuditLogs',
  'securityAuditLogs',
] as const;

export type OrgFirestoreErrorCode =
  | 'UNAUTHENTICATED'
  | 'UNVERIFIED_EMAIL'
  | 'MEMBERSHIP_INACTIVE'
  | 'INVALID_WORKSPACE_ID'
  | 'SCOPE_DENIED'
  | 'VALIDATION_ERROR'
  | 'BACKEND_ONLY_MUTATION'
  | 'PERMISSION_DENIED'
  | 'OFFLINE_UNAVAILABLE'
  | 'UNKNOWN_ERROR';

export interface OrgFirestoreResult<T> {
  ok: boolean;
  data?: T;
  nextCursor?: DocumentSnapshot | null;
  hasMore?: boolean;
  code?: OrgFirestoreErrorCode;
  message?: string;
}

export interface OrgScopeFilter {
  field: string;
  op: '==';
  value: string;
}

export interface OrgQueryPlan {
  allowed: boolean;
  workspaceId: string;
  collectionName: OrgCollectionName;
  filters: OrgScopeFilter[];
  pageSize: number;
  reason?: string;
  errorCode?: OrgFirestoreErrorCode;
}

export interface OrgActorContext {
  uid: string;
  emailVerified: boolean;
  resolvedRole: ResolvedAuthRole;
}

export interface HierarchyScopePayload {
  customerUid?: string;
  assignedAgentUid?: string;
  managerUid?: string;
  seniorManagementUid?: string;
  teamId?: string;
  orgUnitId?: string;
}

function isValidFirestoreId(id: string): boolean {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

function clampPageSize(requested?: number): number {
  if (typeof requested !== 'number' || !Number.isFinite(requested) || requested <= 0) {
    return DEFAULT_ORG_PAGE_SIZE;
  }
  return Math.min(MAX_ORG_PAGE_SIZE, Math.max(1, Math.floor(requested)));
}

function clampStr(raw: string | null | undefined, maxLen: number, fallback = ''): string {
  const val = (raw ?? fallback).trim();
  return val.slice(0, maxLen);
}

/**
 * Resolves and validates the authorized organization workspace ID from
 * `ResolvedAuthRole` membership metadata. Never falls back to unrestricted org reads.
 */
export function resolveAuthorizedOrgWorkspace(actor: OrgActorContext): OrgFirestoreResult<string> {
  if (!actor.uid || !isValidFirestoreId(actor.uid)) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      message: 'A valid authenticated user ID is required for organization workspace access.',
    };
  }
  if (!actor.emailVerified) {
    return {
      ok: false,
      code: 'UNVERIFIED_EMAIL',
      message: 'Email verification is required before accessing organization Firestore data.',
    };
  }

  const { resolvedRole } = actor;
  if (
    resolvedRole.status !== 'ACTIVE' ||
    !resolvedRole.workspaceMemberVerified ||
    resolvedRole.source !== 'FIRESTORE_ROLE_RECORD'
  ) {
    return {
      ok: false,
      code: 'MEMBERSHIP_INACTIVE',
      message:
        resolvedRole.authorizationNotice ??
        'Active verified organization workspace membership is required.',
    };
  }

  const wsId = resolvedRole.workspaceId?.trim() ?? '';
  if (!isValidFirestoreId(wsId) || wsId.startsWith('ws_' + actor.uid)) {
    return {
      ok: false,
      code: 'INVALID_WORKSPACE_ID',
      message: 'Organization workspace ID is missing or invalid in membership metadata.',
    };
  }

  return { ok: true, data: wsId };
}

/**
 * Pure role-to-query planner that maps (actor, collectionName) to the exact
 * conjunctive `where(...)` filters required by `firestore.rules`.
 */
export function buildOrgQueryPlan(
  actor: OrgActorContext,
  collectionName: OrgCollectionName,
  requestedPageSize?: number
): OrgQueryPlan {
  const wsRes = resolveAuthorizedOrgWorkspace(actor);
  const pageSize = clampPageSize(requestedPageSize);

  if (!wsRes.ok || !wsRes.data) {
    return {
      allowed: false,
      workspaceId: '',
      collectionName,
      filters: [],
      pageSize,
      reason: wsRes.message,
      errorCode: wsRes.code,
    };
  }

  const workspaceId = wsRes.data;
  const { role, orgUnitId, teamId } = actor.resolvedRole;
  const uid = actor.uid;

  // Ventures: readable by all active workspace members
  if (collectionName === 'ventures') {
    return { allowed: true, workspaceId, collectionName, filters: [], pageSize };
  }

  // securityAuditLogs: Chairman only
  if (collectionName === 'securityAuditLogs') {
    if (role !== 'CHAIRMAN') {
      return {
        allowed: false,
        workspaceId,
        collectionName,
        filters: [],
        pageSize,
        errorCode: 'SCOPE_DENIED',
        reason: 'Only an active workspace Chairman may read securityAuditLogs.',
      };
    }
    return { allowed: true, workspaceId, collectionName, filters: [], pageSize };
  }

  // financialAuditLogs: Chairman & Senior Management only (allowManagerTeam = false)
  if (collectionName === 'financialAuditLogs') {
    if (role === 'CHAIRMAN') {
      return { allowed: true, workspaceId, collectionName, filters: [], pageSize };
    }
    if (role === 'SENIOR_MANAGEMENT') {
      if (!orgUnitId) {
        return {
          allowed: false,
          workspaceId,
          collectionName,
          filters: [],
          pageSize,
          errorCode: 'SCOPE_DENIED',
          reason: 'Senior Management membership is missing required orgUnitId.',
        };
      }
      return {
        allowed: true,
        workspaceId,
        collectionName,
        filters: [
          { field: 'orgUnitId', op: '==', value: orgUnitId },
          { field: 'seniorManagementUid', op: '==', value: uid },
        ],
        pageSize,
      };
    }
    return {
      allowed: false,
      workspaceId,
      collectionName,
      filters: [],
      pageSize,
      errorCode: 'SCOPE_DENIED',
      reason: `Role ${role} is not permitted to list financialAuditLogs.`,
    };
  }

  // settlements, auditLogs, members: Management scope (Chairman, SM, Manager)
  if (
    collectionName === 'settlements' ||
    collectionName === 'auditLogs' ||
    collectionName === 'members'
  ) {
    if (role === 'CHAIRMAN') {
      return { allowed: true, workspaceId, collectionName, filters: [], pageSize };
    }
    if (role === 'SENIOR_MANAGEMENT') {
      if (!orgUnitId) {
        return {
          allowed: false,
          workspaceId,
          collectionName,
          filters: [],
          pageSize,
          errorCode: 'SCOPE_DENIED',
          reason: 'Senior Management membership is missing required orgUnitId.',
        };
      }
      return {
        allowed: true,
        workspaceId,
        collectionName,
        filters: [
          { field: 'orgUnitId', op: '==', value: orgUnitId },
          { field: 'seniorManagementUid', op: '==', value: uid },
        ],
        pageSize,
      };
    }
    if (role === 'MANAGER') {
      if (!teamId) {
        return {
          allowed: false,
          workspaceId,
          collectionName,
          filters: [],
          pageSize,
          errorCode: 'SCOPE_DENIED',
          reason: 'Manager membership is missing required teamId.',
        };
      }
      return {
        allowed: true,
        workspaceId,
        collectionName,
        filters: [
          { field: 'teamId', op: '==', value: teamId },
          { field: 'managerUid', op: '==', value: uid },
        ],
        pageSize,
      };
    }
    return {
      allowed: false,
      workspaceId,
      collectionName,
      filters: [],
      pageSize,
      errorCode: 'SCOPE_DENIED',
      reason: `Role ${role} is not permitted to list ${collectionName}.`,
    };
  }

  // Commissions, commissionLedger, walletTransactions, payouts:
  // Customer DENIED; Agent uses recipientUid == uid; Manager/SM use conjunctive AND
  const isRecipientScoped =
    collectionName === 'commissions' ||
    collectionName === 'commissionLedger' ||
    collectionName === 'walletTransactions' ||
    collectionName === 'payouts';

  if (isRecipientScoped) {
    if (role === 'CUSTOMER') {
      return {
        allowed: false,
        workspaceId,
        collectionName,
        filters: [],
        pageSize,
        errorCode: 'SCOPE_DENIED',
        reason: `Customers are strictly isolated from ${collectionName}.`,
      };
    }
    if (role === 'CHAIRMAN') {
      return { allowed: true, workspaceId, collectionName, filters: [], pageSize };
    }
    if (role === 'SENIOR_MANAGEMENT') {
      if (!orgUnitId) {
        return {
          allowed: false,
          workspaceId,
          collectionName,
          filters: [],
          pageSize,
          errorCode: 'SCOPE_DENIED',
          reason: 'Senior Management membership is missing required orgUnitId.',
        };
      }
      return {
        allowed: true,
        workspaceId,
        collectionName,
        filters: [
          { field: 'orgUnitId', op: '==', value: orgUnitId },
          { field: 'seniorManagementUid', op: '==', value: uid },
        ],
        pageSize,
      };
    }
    if (role === 'MANAGER') {
      if (!teamId) {
        return {
          allowed: false,
          workspaceId,
          collectionName,
          filters: [],
          pageSize,
          errorCode: 'SCOPE_DENIED',
          reason: 'Manager membership is missing required teamId.',
        };
      }
      return {
        allowed: true,
        workspaceId,
        collectionName,
        filters: [
          { field: 'teamId', op: '==', value: teamId },
          { field: 'managerUid', op: '==', value: uid },
        ],
        pageSize,
      };
    }
    // AGENT
    return {
      allowed: true,
      workspaceId,
      collectionName,
      filters: [{ field: 'recipientUid', op: '==', value: uid }],
      pageSize,
    };
  }

  // Leads: Customer DENIED; Staff scoped by hierarchy
  if (collectionName === 'leads' && role === 'CUSTOMER') {
    return {
      allowed: false,
      workspaceId,
      collectionName,
      filters: [],
      pageSize,
      errorCode: 'SCOPE_DENIED',
      reason: 'Customers are not permitted to read CRM leads.',
    };
  }

  // Remaining operational collections: leads, customers, bookings, payments
  if (role === 'CHAIRMAN') {
    return { allowed: true, workspaceId, collectionName, filters: [], pageSize };
  }
  if (role === 'SENIOR_MANAGEMENT') {
    if (!orgUnitId) {
      return {
        allowed: false,
        workspaceId,
        collectionName,
        filters: [],
        pageSize,
        errorCode: 'SCOPE_DENIED',
        reason: 'Senior Management membership is missing required orgUnitId.',
      };
    }
    return {
      allowed: true,
      workspaceId,
      collectionName,
      filters: [
        { field: 'orgUnitId', op: '==', value: orgUnitId },
        { field: 'seniorManagementUid', op: '==', value: uid },
      ],
      pageSize,
    };
  }
  if (role === 'MANAGER') {
    if (!teamId) {
      return {
        allowed: false,
        workspaceId,
        collectionName,
        filters: [],
        pageSize,
        errorCode: 'SCOPE_DENIED',
        reason: 'Manager membership is missing required teamId.',
      };
    }
    return {
      allowed: true,
      workspaceId,
      collectionName,
      filters: [
        { field: 'teamId', op: '==', value: teamId },
        { field: 'managerUid', op: '==', value: uid },
      ],
      pageSize,
    };
  }
  if (role === 'AGENT') {
    return {
      allowed: true,
      workspaceId,
      collectionName,
      filters: [{ field: 'assignedAgentUid', op: '==', value: uid }],
      pageSize,
    };
  }

  // CUSTOMER on customers, bookings, payments
  return {
    allowed: true,
    workspaceId,
    collectionName,
    filters: [{ field: 'customerUid', op: '==', value: uid }],
    pageSize,
  };
}

/**
 * Validates and normalizes hierarchy scope fields on outgoing client create payloads
 * to match `matchesOrgCreateScope` and `hasValidOptionalHierarchyFields` in `firestore.rules`.
 */
export function buildAndValidateCreateHierarchyScope(
  actor: OrgActorContext,
  collectionName: 'leads' | 'customers' | 'bookings' | 'payments' | 'auditLogs',
  inputScope: HierarchyScopePayload = {}
): OrgFirestoreResult<HierarchyScopePayload> {
  const wsRes = resolveAuthorizedOrgWorkspace(actor);
  if (!wsRes.ok) {
    return { ok: false, code: wsRes.code, message: wsRes.message };
  }

  const { role, orgUnitId, teamId, managerUid, seniorManagementUid } = actor.resolvedRole;
  const uid = actor.uid;

  if (role === 'CUSTOMER') {
    if (collectionName !== 'payments') {
      return {
        ok: false,
        code: 'SCOPE_DENIED',
        message: `Customers cannot create ${collectionName} records in the organization workspace.`,
      };
    }
    if (inputScope.customerUid && inputScope.customerUid !== uid) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Customer payment claim customerUid must match the authenticated user.',
      };
    }
    return { ok: true, data: { customerUid: uid } };
  }

  const sanitized: HierarchyScopePayload = {};
  if (inputScope.customerUid) {
    if (inputScope.customerUid.length > 128) {
      return { ok: false, code: 'VALIDATION_ERROR', message: 'customerUid exceeds 128 characters.' };
    }
    sanitized.customerUid = inputScope.customerUid;
  }

  if (role === 'CHAIRMAN') {
    if (inputScope.assignedAgentUid) sanitized.assignedAgentUid = clampStr(inputScope.assignedAgentUid, 128);
    if (inputScope.managerUid) sanitized.managerUid = clampStr(inputScope.managerUid, 128);
    if (inputScope.seniorManagementUid) sanitized.seniorManagementUid = clampStr(inputScope.seniorManagementUid, 128);
    if (inputScope.teamId) sanitized.teamId = clampStr(inputScope.teamId, 64);
    if (inputScope.orgUnitId) sanitized.orgUnitId = clampStr(inputScope.orgUnitId, 64);
    return { ok: true, data: sanitized };
  }

  if (role === 'SENIOR_MANAGEMENT') {
    if (!orgUnitId) {
      return { ok: false, code: 'SCOPE_DENIED', message: 'Senior Management membership requires orgUnitId.' };
    }
    if (inputScope.orgUnitId && inputScope.orgUnitId !== orgUnitId) {
      return { ok: false, code: 'VALIDATION_ERROR', message: 'Cannot spoof a different orgUnitId.' };
    }
    if (inputScope.seniorManagementUid && inputScope.seniorManagementUid !== uid) {
      return { ok: false, code: 'VALIDATION_ERROR', message: 'Cannot spoof a different seniorManagementUid.' };
    }
    sanitized.orgUnitId = orgUnitId;
    sanitized.seniorManagementUid = uid;
    if (inputScope.teamId) sanitized.teamId = clampStr(inputScope.teamId, 64);
    if (inputScope.managerUid) sanitized.managerUid = clampStr(inputScope.managerUid, 128);
    if (inputScope.assignedAgentUid) sanitized.assignedAgentUid = clampStr(inputScope.assignedAgentUid, 128);
    return { ok: true, data: sanitized };
  }

  if (role === 'MANAGER') {
    if (!teamId) {
      return { ok: false, code: 'SCOPE_DENIED', message: 'Manager membership requires teamId.' };
    }
    if (inputScope.teamId && inputScope.teamId !== teamId) {
      return { ok: false, code: 'VALIDATION_ERROR', message: 'Cannot spoof a different teamId.' };
    }
    if (inputScope.managerUid && inputScope.managerUid !== uid) {
      return { ok: false, code: 'VALIDATION_ERROR', message: 'Cannot spoof a different managerUid.' };
    }
    if (orgUnitId && inputScope.orgUnitId && inputScope.orgUnitId !== orgUnitId) {
      return { ok: false, code: 'VALIDATION_ERROR', message: 'orgUnitId does not match membership.' };
    }
    if (
      seniorManagementUid &&
      inputScope.seniorManagementUid &&
      inputScope.seniorManagementUid !== seniorManagementUid
    ) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'seniorManagementUid does not match membership.',
      };
    }
    sanitized.teamId = teamId;
    sanitized.managerUid = uid;
    if (orgUnitId) sanitized.orgUnitId = orgUnitId;
    if (seniorManagementUid) sanitized.seniorManagementUid = seniorManagementUid;
    if (inputScope.assignedAgentUid) sanitized.assignedAgentUid = clampStr(inputScope.assignedAgentUid, 128);
    return { ok: true, data: sanitized };
  }

  // AGENT
  if (!teamId || !managerUid) {
    return {
      ok: false,
      code: 'SCOPE_DENIED',
      message: 'Agent membership requires both teamId and managerUid.',
    };
  }
  if (inputScope.assignedAgentUid && inputScope.assignedAgentUid !== uid) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'Agent cannot assign create payload to another agent.' };
  }
  if (inputScope.teamId && inputScope.teamId !== teamId) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'teamId does not match Agent membership.' };
  }
  if (inputScope.managerUid && inputScope.managerUid !== managerUid) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'managerUid does not match Agent membership.' };
  }
  sanitized.assignedAgentUid = uid;
  sanitized.teamId = teamId;
  sanitized.managerUid = managerUid;
  if (orgUnitId) sanitized.orgUnitId = orgUnitId;
  if (seniorManagementUid) sanitized.seniorManagementUid = seniorManagementUid;

  return { ok: true, data: sanitized };
}

/**
 * Classifies Firebase/Firestore errors into deterministic, user-safe adapter codes.
 */
export function classifyOrgFirestoreError(err: unknown): {
  code: OrgFirestoreErrorCode;
  message: string;
} {
  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  const rawMsg = err instanceof Error ? err.message : String(err ?? 'Unknown Firestore error');

  if (rawCode === 'permission-denied' || /permission-denied|Missing or insufficient permissions/i.test(rawMsg)) {
    return {
      code: 'PERMISSION_DENIED',
      message: 'Access denied by Firestore security rules for your current role and scope.',
    };
  }
  if (
    rawCode === 'unavailable' ||
    rawCode === 'failed-precondition' ||
    /offline|unavailable|network/i.test(rawMsg)
  ) {
    return {
      code: 'OFFLINE_UNAVAILABLE',
      message: 'Cloud Firestore is currently unavailable or offline. Local fallback remains intact.',
    };
  }
  if (rawCode === 'unauthenticated') {
    return {
      code: 'UNAUTHENTICATED',
      message: 'Your session expired. Sign in again to access organization records.',
    };
  }
  return { code: 'UNKNOWN_ERROR', message: rawMsg };
}

/**
 * Conflict-aware merge helper: cloud records are authoritative on ID collisions.
 * Local-only records are preserved as `localOnly` without silently overwriting cloud state.
 */
export function mergeCloudAndLocalRecords<T>(
  cloudRecords: T[],
  localRecords: T[],
  getId: (item: T) => string
): {
  merged: T[];
  cloudIds: string[];
  localOnlyIds: string[];
  conflictIds: string[];
} {
  const cloudMap = new Map<string, T>();
  for (const item of cloudRecords) {
    const id = getId(item);
    if (id) cloudMap.set(id, item);
  }

  const localOnly: T[] = [];
  const conflictIds: string[] = [];

  for (const item of localRecords) {
    const id = getId(item);
    if (!id) continue;
    if (cloudMap.has(id)) {
      conflictIds.push(id);
    } else {
      localOnly.push(item);
    }
  }

  return {
    merged: [...cloudRecords, ...localOnly],
    cloudIds: Array.from(cloudMap.keys()),
    localOnlyIds: localOnly.map(getId),
    conflictIds,
  };
}

/**
 * Reads the authenticated user's own `/workspaces/{wsId}/members/{uid}` document.
 * Permitted for any verified active member (including AGENT) via `isOwner(userId)` in `firestore.rules`.
 */
export async function getOwnOrgMemberProfile<T = Record<string, unknown>>(
  actor: OrgActorContext
): Promise<OrgFirestoreResult<{ id: string; data: T } | null>> {
  const wsRes = resolveAuthorizedOrgWorkspace(actor);
  if (!wsRes.ok || !wsRes.data) {
    return { ok: false, code: wsRes.code, message: wsRes.message };
  }
  try {
    const snap = await getDoc(doc(db, 'workspaces', wsRes.data, 'members', actor.uid));
    if (!snap.exists()) {
      return { ok: true, data: null };
    }
    return { ok: true, data: { id: snap.id, data: snap.data() as T } };
  } catch (err) {
    const classified = classifyOrgFirestoreError(err);
    return { ok: false, code: classified.code, message: classified.message };
  }
}

/**
 * Executes a role-scoped, bounded, paginated read against an organization subcollection.
 */
export async function queryOrgCollection<T = Record<string, unknown>>(
  actor: OrgActorContext,
  collectionName: OrgCollectionName,
  options?: {
    pageSize?: number;
    cursor?: DocumentSnapshot | null;
  }
): Promise<OrgFirestoreResult<Array<{ id: string; data: T }>>> {
  const plan = buildOrgQueryPlan(actor, collectionName, options?.pageSize);
  if (!plan.allowed) {
    return {
      ok: false,
      code: plan.errorCode ?? 'SCOPE_DENIED',
      message: plan.reason ?? 'Query denied by organization scope.',
    };
  }

  try {
    const constraints: QueryConstraint[] = plan.filters.map((f) =>
      where(f.field, f.op, f.value)
    );
    if (options?.cursor) {
      constraints.push(startAfter(options.cursor));
    }
    constraints.push(limit(plan.pageSize + 1));

    const q = query(collection(db, 'workspaces', plan.workspaceId, collectionName), ...constraints);
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > plan.pageSize;
    const docs = hasMore ? snap.docs.slice(0, plan.pageSize) : snap.docs;
    const nextCursor = docs.length > 0 ? docs[docs.length - 1] : null;

    return {
      ok: true,
      data: docs.map((d) => ({ id: d.id, data: d.data() as T })),
      nextCursor,
      hasMore,
    };
  } catch (err) {
    const classified = classifyOrgFirestoreError(err);
    return { ok: false, code: classified.code, message: classified.message };
  }
}

/**
 * Guards against any client-side write to backend-only financial or security collections.
 */
export function assertClientWritableCollection(
  collectionName: OrgCollectionName
): OrgFirestoreResult<true> {
  if ((BACKEND_ONLY_COLLECTIONS as readonly string[]).includes(collectionName)) {
    return {
      ok: false,
      code: 'BACKEND_ONLY_MUTATION',
      message: `Collection "${collectionName}" is strictly backend-only and cannot be mutated from the browser.`,
    };
  }
  if (collectionName === 'members') {
    return {
      ok: false,
      code: 'BACKEND_ONLY_MUTATION',
      message: 'Workspace membership provisioning is restricted to verified administrators.',
    };
  }
  return { ok: true, data: true };
}

/**
 * Creates a new organization lead document matching `isValidLead` & `matchesOrgCreateScope`.
 */
export async function createOrgLead(
  actor: OrgActorContext,
  lead: Lead,
  scope: HierarchyScopePayload = {}
): Promise<OrgFirestoreResult<{ id: string }>> {
  const wsRes = resolveAuthorizedOrgWorkspace(actor);
  if (!wsRes.ok || !wsRes.data) {
    return { ok: false, code: wsRes.code, message: wsRes.message };
  }
  const scopeRes = buildAndValidateCreateHierarchyScope(actor, 'leads', scope);
  if (!scopeRes.ok || !scopeRes.data) {
    return { ok: false, code: scopeRes.code, message: scopeRes.message };
  }

  const id = sanitizeId(lead.leadId, 'lead');
  try {
    const now = serverTimestamp();
    await setDoc(doc(db, 'workspaces', wsRes.data, 'leads', id), {
      ownerId: actor.uid,
      leadId: sanitizeId(lead.leadId).slice(0, 40),
      customerName: clampStr(lead.customerName, 120, 'Prospect'),
      mobile: clampStr(lead.mobile, 24, '9848000000'),
      ...(lead.email ? { email: clampStr(lead.email, 200) } : {}),
      ventureId: sanitizeId(lead.ventureId).slice(0, 64),
      ...(lead.plotNumber ? { plotNumber: clampStr(lead.plotNumber, 32) } : {}),
      budget: Math.max(0, Math.min(1000000000, Number(lead.budget) || 0)),
      source: lead.source,
      status: lead.status,
      ...(lead.notes ? { notes: clampStr(lead.notes, 500) } : {}),
      ...scopeRes.data,
      createdAt: now,
      updatedAt: now,
    });
    return { ok: true, data: { id } };
  } catch (err) {
    const classified = classifyOrgFirestoreError(err);
    return { ok: false, code: classified.code, message: classified.message };
  }
}

/**
 * Creates a new organization customer document matching `isValidCustomer` & `matchesOrgCreateScope`.
 */
export async function createOrgCustomer(
  actor: OrgActorContext,
  customer: {
    customerId: string;
    fullName: string;
    mobile: string;
    email?: string;
  },
  scope: HierarchyScopePayload = {}
): Promise<OrgFirestoreResult<{ id: string }>> {
  const wsRes = resolveAuthorizedOrgWorkspace(actor);
  if (!wsRes.ok || !wsRes.data) {
    return { ok: false, code: wsRes.code, message: wsRes.message };
  }
  const scopeRes = buildAndValidateCreateHierarchyScope(actor, 'customers', scope);
  if (!scopeRes.ok || !scopeRes.data) {
    return { ok: false, code: scopeRes.code, message: scopeRes.message };
  }

  const id = sanitizeId(customer.customerId, 'cust');
  try {
    const now = serverTimestamp();
    await setDoc(doc(db, 'workspaces', wsRes.data, 'customers', id), {
      ownerId: actor.uid,
      customerId: sanitizeId(customer.customerId).slice(0, 40),
      fullName: clampStr(customer.fullName, 120, 'Customer'),
      mobile: clampStr(customer.mobile, 24, '9848000000'),
      ...(customer.email ? { email: clampStr(customer.email, 200) } : {}),
      ...scopeRes.data,
      createdAt: now,
      updatedAt: now,
    });
    return { ok: true, data: { id } };
  } catch (err) {
    const classified = classifyOrgFirestoreError(err);
    return { ok: false, code: classified.code, message: classified.message };
  }
}

/**
 * Updates only `fullName`, `mobile`, `email`, and `updatedAt` on an existing customer.
 * Strictly restricted to Management roles (`CHAIRMAN`, `SENIOR_MANAGEMENT`, `MANAGER`)
 * matching `canReadManagementScope` in `firestore.rules`.
 */
export async function updateOrgCustomerProfile(
  actor: OrgActorContext,
  customerId: string,
  patch: { fullName?: string; mobile?: string; email?: string }
): Promise<OrgFirestoreResult<{ id: string }>> {
  const wsRes = resolveAuthorizedOrgWorkspace(actor);
  if (!wsRes.ok || !wsRes.data) {
    return { ok: false, code: wsRes.code, message: wsRes.message };
  }
  const role = actor.resolvedRole.role;
  if (role !== 'CHAIRMAN' && role !== 'SENIOR_MANAGEMENT' && role !== 'MANAGER') {
    return {
      ok: false,
      code: 'SCOPE_DENIED',
      message: `Role ${role} is not permitted to update organization customer profiles in Firestore.`,
    };
  }

  const id = sanitizeId(customerId);
  const updatePayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof patch.fullName === 'string') {
    updatePayload.fullName = clampStr(patch.fullName, 120, 'Customer');
  }
  if (typeof patch.mobile === 'string') {
    updatePayload.mobile = clampStr(patch.mobile, 24, '9848000000');
  }
  if (typeof patch.email === 'string') {
    updatePayload.email = clampStr(patch.email, 200);
  }

  try {
    await updateDoc(doc(db, 'workspaces', wsRes.data, 'customers', id), updatePayload);
    return { ok: true, data: { id } };
  } catch (err) {
    const classified = classifyOrgFirestoreError(err);
    return { ok: false, code: classified.code, message: classified.message };
  }
}

/**
 * Updates only `status`, `notes`, and `updatedAt` on an existing lead (matching `firestore.rules`).
 */
export async function updateOrgLeadStatus(
  actor: OrgActorContext,
  leadId: string,
  patch: { status: Lead['status']; notes?: string }
): Promise<OrgFirestoreResult<{ id: string }>> {
  const wsRes = resolveAuthorizedOrgWorkspace(actor);
  if (!wsRes.ok || !wsRes.data) {
    return { ok: false, code: wsRes.code, message: wsRes.message };
  }
  if (actor.resolvedRole.role === 'CUSTOMER') {
    return { ok: false, code: 'SCOPE_DENIED', message: 'Customers cannot update CRM leads.' };
  }
  const id = sanitizeId(leadId);
  try {
    await updateDoc(doc(db, 'workspaces', wsRes.data, 'leads', id), {
      status: patch.status,
      notes: clampStr(patch.notes, 500),
      updatedAt: serverTimestamp(),
    });
    return { ok: true, data: { id } };
  } catch (err) {
    const classified = classifyOrgFirestoreError(err);
    return { ok: false, code: classified.code, message: classified.message };
  }
}

/**
 * Creates a PENDING_APPROVAL booking draft with `collectedAmount: 0`.
 */
export async function createOrgBookingDraft(
  actor: OrgActorContext,
  booking: Booking,
  scope: HierarchyScopePayload = {}
): Promise<OrgFirestoreResult<{ id: string }>> {
  const wsRes = resolveAuthorizedOrgWorkspace(actor);
  if (!wsRes.ok || !wsRes.data) {
    return { ok: false, code: wsRes.code, message: wsRes.message };
  }
  const scopeRes = buildAndValidateCreateHierarchyScope(actor, 'bookings', scope);
  if (!scopeRes.ok || !scopeRes.data) {
    return { ok: false, code: scopeRes.code, message: scopeRes.message };
  }

  const id = sanitizeId(booking.bookingId, 'booking');
  const agreementAmount = Math.max(1, Number(booking.agreementAmount) || 1);
  try {
    const now = serverTimestamp();
    await setDoc(doc(db, 'workspaces', wsRes.data, 'bookings', id), {
      ownerId: actor.uid,
      bookingId: sanitizeId(booking.bookingId).slice(0, 40),
      ventureId: sanitizeId(booking.ventureId).slice(0, 64),
      plotNumber: clampStr(booking.plotNumber, 32, 'A-01'),
      customerName: clampStr(booking.customerName, 120, 'Buyer'),
      agentMemberId: sanitizeId(booking.agentMemberId).slice(0, 32),
      areaSqYd: Math.max(1, Math.min(100000, Number(booking.areaSqYd) || 183)),
      rateColumn: booking.rateColumn,
      agreementAmount,
      collectedAmount: 0,
      status: 'PENDING_APPROVAL',
      ...scopeRes.data,
      createdAt: now,
      updatedAt: now,
    });
    return { ok: true, data: { id } };
  } catch (err) {
    const classified = classifyOrgFirestoreError(err);
    return { ok: false, code: classified.code, message: classified.message };
  }
}

/**
 * Submits a PENDING payment claim linked to an existing booking in the same workspace.
 * Payment verification/rejection remains strictly backend-only.
 */
export async function createOrgPaymentClaim(
  actor: OrgActorContext,
  payment: Payment,
  scope: HierarchyScopePayload = {}
): Promise<OrgFirestoreResult<{ id: string }>> {
  const wsRes = resolveAuthorizedOrgWorkspace(actor);
  if (!wsRes.ok || !wsRes.data) {
    return { ok: false, code: wsRes.code, message: wsRes.message };
  }
  const scopeRes = buildAndValidateCreateHierarchyScope(actor, 'payments', scope);
  if (!scopeRes.ok || !scopeRes.data) {
    return { ok: false, code: scopeRes.code, message: scopeRes.message };
  }

  const id = sanitizeId(payment.paymentId, 'pay');
  try {
    const now = serverTimestamp();
    await setDoc(doc(db, 'workspaces', wsRes.data, 'payments', id), {
      ownerId: actor.uid,
      paymentId: sanitizeId(payment.paymentId).slice(0, 40),
      bookingId: sanitizeId(payment.bookingId).slice(0, 40),
      customerName: clampStr(payment.customerName, 120, 'Buyer'),
      amount: Math.max(1, Math.min(500000000, Number(payment.amount) || 1)),
      method: payment.method,
      reference: clampStr(payment.reference, 64, 'REF-001'),
      status: 'PENDING',
      ...scopeRes.data,
      createdAt: now,
      updatedAt: now,
    });
    return { ok: true, data: { id } };
  } catch (err) {
    const classified = classifyOrgFirestoreError(err);
    return { ok: false, code: classified.code, message: classified.message };
  }
}

/**
 * Appends an operational client audit log using the strict 8-action allowlist.
 */
export async function appendOrgClientAuditLog(
  actor: OrgActorContext,
  entry: {
    id: string;
    action: string;
    entityRef: string;
    details: string;
    actorName: string;
  },
  scope: HierarchyScopePayload = {}
): Promise<OrgFirestoreResult<{ id: string }>> {
  if (!isAllowedClientAuditAction(entry.action)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: `Audit action "${entry.action}" is not in the permitted client allowlist (${ALLOWED_CLIENT_AUDIT_ACTIONS.join(', ')}).`,
    };
  }
  const wsRes = resolveAuthorizedOrgWorkspace(actor);
  if (!wsRes.ok || !wsRes.data) {
    return { ok: false, code: wsRes.code, message: wsRes.message };
  }
  if (actor.resolvedRole.role === 'CUSTOMER') {
    return {
      ok: false,
      code: 'SCOPE_DENIED',
      message: 'Customers are not permitted to write organization audit logs.',
    };
  }

  const scopeRes = buildAndValidateCreateHierarchyScope(actor, 'auditLogs', scope);
  if (!scopeRes.ok || !scopeRes.data) {
    return { ok: false, code: scopeRes.code, message: scopeRes.message };
  }

  const id = sanitizeId(entry.id, 'audit');
  const { teamId, orgUnitId, managerUid, seniorManagementUid } = scopeRes.data;
  try {
    await setDoc(doc(db, 'workspaces', wsRes.data, 'auditLogs', id), {
      ownerId: actor.uid,
      actorUid: actor.uid,
      source: 'CLIENT_APP',
      action: entry.action,
      entityRef: clampStr(entry.entityRef, 64, 'REF'),
      details: clampStr(entry.details, 500, 'Operational event'),
      actorName: clampStr(entry.actorName, 120, 'User'),
      ...(teamId ? { teamId } : {}),
      ...(orgUnitId ? { orgUnitId } : {}),
      ...(managerUid ? { managerUid } : {}),
      ...(seniorManagementUid ? { seniorManagementUid } : {}),
      createdAt: serverTimestamp(),
    });
    return { ok: true, data: { id } };
  } catch (err) {
    const classified = classifyOrgFirestoreError(err);
    return { ok: false, code: classified.code, message: classified.message };
  }
}

/**
 * Creates a venture record (Chairman only, matching `isWsChairman`).
 */
export async function createOrgVenture(
  actor: OrgActorContext,
  venture: Venture
): Promise<OrgFirestoreResult<{ id: string }>> {
  const wsRes = resolveAuthorizedOrgWorkspace(actor);
  if (!wsRes.ok || !wsRes.data) {
    return { ok: false, code: wsRes.code, message: wsRes.message };
  }
  if (actor.resolvedRole.role !== 'CHAIRMAN') {
    return {
      ok: false,
      code: 'SCOPE_DENIED',
      message: 'Only an active workspace Chairman may create organization ventures.',
    };
  }
  const id = sanitizeId(venture.ventureCode, 'venture');
  try {
    const now = serverTimestamp();
    await setDoc(doc(db, 'workspaces', wsRes.data, 'ventures', id), {
      ownerId: actor.uid,
      ventureCode: sanitizeId(venture.ventureCode).slice(0, 32),
      name: clampStr(venture.name, 120, 'Venture'),
      location: clampStr(venture.location, 160, 'Andhra Pradesh'),
      district: clampStr(venture.district, 80, 'Guntur'),
      reraNumber: clampStr(venture.reraNumber, 64, 'RERA-REF'),
      totalAcres: Math.max(1, Math.min(10000, Number(venture.totalAcres) || 10)),
      pricePerSqYd: Math.max(100, Math.min(500000, Number(venture.pricePerSqYd) || 15000)),
      defaultRateColumn: venture.defaultRateColumn,
      status: venture.status,
      createdAt: now,
      updatedAt: now,
    });
    return { ok: true, data: { id } };
  } catch (err) {
    const classified = classifyOrgFirestoreError(err);
    return { ok: false, code: classified.code, message: classified.message };
  }
}

export function isOrgRoleStaff(role: UserRole): boolean {
  return role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT' || role === 'MANAGER' || role === 'AGENT';
}
