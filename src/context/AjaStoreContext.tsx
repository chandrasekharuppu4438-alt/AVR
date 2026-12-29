import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  AuditLog,
  Booking,
  CadreRank,
  ChapterBlueprint,
  CommChannelPrefs,
  CommissionEntry,
  CommissionRateColumn,
  Lead,
  Member,
  NotificationItem,
  Payment,
  PayoutRequest,
  Plot,
  PlotStatus,
  RewardEntry,
  SalesTarget,
  UserRole,
  Venture,
  WalletTransaction,
} from '../types/aja';
import { auth } from '../lib/firebase';
import { isAllowedClientAuditAction } from '../lib/firestoreSync';
import {
  OrgActorContext,
  OrgCollectionName,
  appendOrgClientAuditLog,
  createOrgBookingDraft,
  createOrgLead,
  createOrgPaymentClaim,
  createOrgVenture,
  isOrgRoleStaff,
  mergeCloudAndLocalRecords,
  queryOrgCollection,
  resolveAuthorizedOrgWorkspace,
  updateOrgLeadStatus,
} from '../lib/orgFirestoreSync';
import { fetchTrustedUserRole } from '../lib/roleAuthorization';
import {
  calculateDifferentialCommission,
  getDefaultPercentagesMap,
} from '../lib/commissionEngine';
import { BLUEPRINT_CHAPTERS } from '../data/blueprintChapters';
import {
  DEFAULT_CHANNEL_PREFS,
  SEED_NOTIFICATIONS,
  SEED_REWARDS,
  SEED_SALES_TARGETS,
} from '../data/phase2Seeds';
import {
  SEED_AUDIT_LOGS,
  SEED_BOOKINGS,
  SEED_COMMISSIONS,
  SEED_LEADS,
  SEED_MEMBERS,
  SEED_PAYMENTS,
  SEED_PAYOUTS,
  SEED_PLOTS,
  SEED_TRANSACTIONS,
  SEED_VENTURES,
} from '../data/seedData';

const STORAGE_KEY = 'aja_real_estate_state_v1';

interface PersistedState {
  ventures: Venture[];
  plots: Plot[];
  members: Member[];
  leads: Lead[];
  bookings: Booking[];
  payments: Payment[];
  commissions: CommissionEntry[];
  transactions: WalletTransaction[];
  payouts: PayoutRequest[];
  auditLogs: AuditLog[];
  cadrePercentages: Record<CadreRank, number>;
  blueprintChapters: ChapterBlueprint[];
  salesTargets: SalesTarget[];
  rewards: RewardEntry[];
  notifications: NotificationItem[];
  channelPrefs: CommChannelPrefs;
}

interface ToastMessage {
  id: string;
  title: string;
  detail?: string;
  tone: 'success' | 'warning' | 'error' | 'info';
}

export type AjaStoreSyncMode =
  | 'LOCAL_DEMO'
  | 'ORG_FIRESTORE'
  | 'ORG_OFFLINE_FALLBACK'
  | 'RESTRICTED';

export interface OrgStoreSyncState {
  mode: AjaStoreSyncMode;
  workspaceId: string | null;
  actorUid: string | null;
  role: UserRole | null;
  syncing: boolean;
  offline: boolean;
  lastSyncedAt: string | null;
  error: string | null;
  conflictIds: string[];
  localOnlyCounts: {
    ventures: number;
    leads: number;
    bookings: number;
    payments: number;
    auditLogs: number;
  };
}

export const INITIAL_ORG_SYNC_STATE: OrgStoreSyncState = {
  mode: 'LOCAL_DEMO',
  workspaceId: null,
  actorUid: null,
  role: null,
  syncing: false,
  offline: false,
  lastSyncedAt: null,
  error: null,
  conflictIds: [],
  localOnlyCounts: {
    ventures: 0,
    leads: 0,
    bookings: 0,
    payments: 0,
    auditLogs: 0,
  },
};

export interface OrgCloudCollectionsPayload {
  ventures: Venture[];
  leads: Lead[];
  bookings: Booking[];
  payments: Payment[];
  commissions: CommissionEntry[];
  auditLogs: AuditLog[];
}

export function resolveOrgSyncEligibility(actor: OrgActorContext | null): {
  eligible: boolean;
  mode: AjaStoreSyncMode;
  workspaceId: string | null;
  reason?: string;
} {
  if (!actor) {
    return { eligible: false, mode: 'LOCAL_DEMO', workspaceId: null };
  }
  const wsRes = resolveAuthorizedOrgWorkspace(actor);
  if (!wsRes.ok || !wsRes.data) {
    return {
      eligible: false,
      mode: 'RESTRICTED',
      workspaceId: null,
      reason: wsRes.message,
    };
  }
  return {
    eligible: true,
    mode: 'ORG_FIRESTORE',
    workspaceId: wsRes.data,
  };
}

export function canExecuteClientFinancialMutationInOrgMode(mode: AjaStoreSyncMode): boolean {
  return mode === 'LOCAL_DEMO';
}

export function canCreateVentureInOrgMode(mode: AjaStoreSyncMode, role: UserRole): boolean {
  if (mode === 'LOCAL_DEMO') return true;
  if (mode === 'ORG_FIRESTORE') return role === 'CHAIRMAN';
  return false;
}

export function canWriteAuditActionInOrgMode(
  mode: AjaStoreSyncMode,
  role: UserRole,
  action: string
): boolean {
  if (mode === 'LOCAL_DEMO') return true;
  if (mode !== 'ORG_FIRESTORE') return false;
  return isOrgRoleStaff(role) && isAllowedClientAuditAction(action);
}

export function mapOrgDocsToStoreCollections(raw: {
  ventures?: Array<{ id: string; data: Record<string, unknown> }>;
  leads?: Array<{ id: string; data: Record<string, unknown> }>;
  bookings?: Array<{ id: string; data: Record<string, unknown> }>;
  payments?: Array<{ id: string; data: Record<string, unknown> }>;
  commissions?: Array<{ id: string; data: Record<string, unknown> }>;
  auditLogs?: Array<{ id: string; data: Record<string, unknown> }>;
}): OrgCloudCollectionsPayload {
  const ventures: Venture[] = (raw.ventures ?? []).map(({ id, data }) => ({
    id,
    ventureCode: String(data.ventureCode ?? id),
    name: String(data.name ?? 'Venture'),
    location: String(data.location ?? ''),
    district: String(data.district ?? ''),
    state: 'Andhra Pradesh',
    reraNumber: String(data.reraNumber ?? ''),
    developer: 'AJA Estates & Infra Pvt. Ltd.',
    totalAcres: Number(data.totalAcres ?? 0),
    totalPlots: Number(data.totalPlots ?? 0),
    defaultRateColumn: (Number(data.defaultRateColumn ?? 2000) as CommissionRateColumn),
    pricePerSqYd: Number(data.pricePerSqYd ?? 0),
    launchDate: String(data.launchDate ?? ''),
    status: (data.status as Venture['status']) ?? 'ACTIVE',
    tagline: String(data.tagline ?? ''),
    description: String(data.description ?? ''),
    highlights: Array.isArray(data.highlights) ? data.highlights.map(String) : [],
    accentTint: '#C9A45C',
  }));

  const leads: Lead[] = (raw.leads ?? []).map(({ id, data }) => ({
    id,
    leadId: String(data.leadId ?? id),
    customerName: String(data.customerName ?? 'Prospect'),
    mobile: String(data.mobile ?? ''),
    email: String(data.email ?? ''),
    ventureId: String(data.ventureId ?? ''),
    plotNumber: data.plotNumber ? String(data.plotNumber) : undefined,
    budget: Number(data.budget ?? 0),
    source: (data.source as Lead['source']) ?? 'WEBSITE',
    status: (data.status as Lead['status']) ?? 'NEW',
    assignedAgentId: String(data.assignedAgentUid ?? data.assignedAgentId ?? ''),
    notes: String(data.notes ?? ''),
    createdAt: String(data.createdAt ?? '').slice(0, 10),
  }));

  const bookings: Booking[] = (raw.bookings ?? []).map(({ id, data }) => ({
    id,
    bookingId: String(data.bookingId ?? id),
    ventureId: String(data.ventureId ?? ''),
    plotId: String(data.plotId ?? data.plotNumber ?? ''),
    plotNumber: String(data.plotNumber ?? ''),
    customerName: String(data.customerName ?? 'Customer'),
    customerMobile: String(data.customerMobile ?? ''),
    agentMemberId: String(data.agentMemberId ?? ''),
    sponsorChainIds: Array.isArray(data.sponsorChainIds) ? data.sponsorChainIds.map(String) : [],
    areaSqYd: Number(data.areaSqYd ?? 0),
    rateColumn: (Number(data.rateColumn ?? 2000) as CommissionRateColumn),
    agreementAmount: Number(data.agreementAmount ?? 0),
    advanceAmount: Number(data.advanceAmount ?? 0),
    collectedAmount: Number(data.collectedAmount ?? 0),
    status: (data.status as Booking['status']) ?? 'PENDING_APPROVAL',
    bookedAt: String(data.bookedAt ?? '').slice(0, 10),
  }));

  const payments: Payment[] = (raw.payments ?? []).map(({ id, data }) => ({
    id,
    paymentId: String(data.paymentId ?? id),
    bookingId: String(data.bookingId ?? ''),
    customerName: String(data.customerName ?? 'Customer'),
    amount: Number(data.amount ?? 0),
    method: (data.method as Payment['method']) ?? 'UPI',
    reference: String(data.reference ?? ''),
    status: (data.status as Payment['status']) ?? 'PENDING',
    paidAt: String(data.paidAt ?? '').slice(0, 10),
    verifiedBy: data.verifiedBy ? String(data.verifiedBy) : undefined,
  }));

  const commissions: CommissionEntry[] = (raw.commissions ?? []).map(({ id, data }) => ({
    id,
    commissionId: String(data.commissionId ?? id),
    bookingId: String(data.bookingId ?? ''),
    paymentId: String(data.paymentId ?? ''),
    recipientMemberId: String(data.recipientMemberId ?? data.recipientUid ?? ''),
    recipientName: String(data.recipientName ?? ''),
    rank: (data.rank as CadreRank) ?? 'MM',
    differentialPercent: Number(data.differentialPercent ?? 0),
    eligiblePoolAmount: Number(data.eligiblePoolAmount ?? 0),
    commissionAmount: Number(data.commissionAmount ?? 0),
    status: (data.status as CommissionEntry['status']) ?? 'PENDING',
    createdAt: String(data.createdAt ?? '').slice(0, 10),
    approvedAt: data.approvedAt ? String(data.approvedAt).slice(0, 10) : undefined,
  }));

  const auditLogs: AuditLog[] = (raw.auditLogs ?? []).map(({ id, data }) => ({
    id,
    timestamp: String(data.timestamp ?? ''),
    actorName: String(data.actorName ?? 'User'),
    actorRole: String(data.actorRole ?? 'ORG_MEMBER'),
    action: String(data.action ?? 'EVENT'),
    entityRef: String(data.entityRef ?? ''),
    details: String(data.details ?? ''),
  }));

  return { ventures, leads, bookings, payments, commissions, auditLogs };
}

export function applyOrgSnapshotToStoreState(
  prevState: PersistedState,
  cloud: OrgCloudCollectionsPayload
): {
  nextState: PersistedState;
  conflictIds: string[];
  localOnlyCounts: OrgStoreSyncState['localOnlyCounts'];
} {
  const ventureMerge = mergeCloudAndLocalRecords(cloud.ventures, prevState.ventures, (v) => v.ventureCode);
  const leadMerge = mergeCloudAndLocalRecords(cloud.leads, prevState.leads, (l) => l.leadId);
  const bookingMerge = mergeCloudAndLocalRecords(cloud.bookings, prevState.bookings, (b) => b.bookingId);
  const paymentMerge = mergeCloudAndLocalRecords(cloud.payments, prevState.payments, (p) => p.paymentId);
  const auditMerge = mergeCloudAndLocalRecords(cloud.auditLogs, prevState.auditLogs, (a) => a.id);

  const conflictIds = Array.from(
    new Set([
      ...ventureMerge.conflictIds,
      ...leadMerge.conflictIds,
      ...bookingMerge.conflictIds,
      ...paymentMerge.conflictIds,
      ...auditMerge.conflictIds,
    ])
  );

  return {
    // Cloud is strictly authoritative for authenticated org members; local-only demo records
    // are NOT silently merged into or uploaded to ws_aja_org.
    nextState: {
      ...prevState,
      ventures: cloud.ventures,
      leads: cloud.leads,
      bookings: cloud.bookings,
      payments: cloud.payments,
      commissions: cloud.commissions,
      auditLogs: cloud.auditLogs,
    },
    conflictIds,
    localOnlyCounts: {
      ventures: ventureMerge.localOnlyIds.length,
      leads: leadMerge.localOnlyIds.length,
      bookings: bookingMerge.localOnlyIds.length,
      payments: paymentMerge.localOnlyIds.length,
      auditLogs: auditMerge.localOnlyIds.length,
    },
  };
}

interface AjaContextValue extends PersistedState {
  activeRole: UserRole;
  activeMemberId: string;
  setActiveRole: (role: UserRole) => void;
  orgSyncState: OrgStoreSyncState;
  refreshOrgWorkspace: () => Promise<void>;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  createBooking: (input: {
    plotId: string;
    customerName: string;
    customerMobile: string;
    agentMemberId: string;
    advanceAmount: number;
    rateColumn: CommissionRateColumn;
  }) => Booking | null;
  recordPayment: (input: {
    bookingId: string;
    amount: number;
    method: Payment['method'];
    reference: string;
  }) => Payment;
  verifyPayment: (paymentId: string, approve: boolean) => void;
  approveCommission: (commissionId: string) => void;
  approveAllPendingCommissions: () => void;
  requestPayout: (memberId: string, amount: number) => boolean;
  settlePayout: (payoutId: string, utrReference: string) => void;
  submitLead: (input: {
    customerName: string;
    mobile: string;
    email: string;
    ventureId: string;
    plotNumber?: string;
    budget: number;
    source: Lead['source'];
    notes: string;
    assignedAgentId?: string;
  }) => Lead;
  updateLeadStatus: (leadId: string, status: Lead['status']) => void;
  updateLeadAssignment: (leadId: string, assignedAgentId: string) => void;
  appendExternalAuditLog: (entry: {
    action: string;
    entityRef: string;
    details: string;
    actorName?: string;
  }) => void;
  promoteMember: (memberId: string, nextRank: CadreRank) => void;
  updateCadrePercentage: (rank: CadreRank, value: number) => void;
  toggleChapterStatus: (chapterNumber: number) => void;
  registerMember: (input: {
    name: string;
    email: string;
    mobile: string;
    city: string;
    rank: CadreRank;
    sponsorId: string;
    bankMasked: string;
  }) => Member;
  updateMemberKyc: (memberId: string, status: Member['kycStatus']) => void;
  createVenture: (input: {
    name: string;
    location: string;
    district: string;
    reraNumber: string;
    totalAcres: number;
    pricePerSqYd: number;
    defaultRateColumn: CommissionRateColumn;
  }) => Venture;
  setPlotStatus: (plotId: string, status: PlotStatus) => void;
  updateSalesTarget: (targetId: string, targetPlots: number, targetValue: number) => void;
  addSalesTarget: (input: {
    memberId: string;
    period: SalesTarget['period'];
    label: string;
    targetPlots: number;
    targetValue: number;
  }) => void;
  advanceRewardStatus: (rewardId: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  updateChannelPrefs: (partial: Partial<CommChannelPrefs>) => void;
  importBackupJson: (raw: string) => boolean;
  mergeCloudData: (incoming: {
    leads: {
      leadId: string;
      customerName: string;
      mobile: string;
      email?: string;
      ventureId: string;
      plotNumber?: string;
      budget: number;
      source: Lead['source'];
      status: Lead['status'];
      notes?: string;
    }[];
    auditLogs: {
      id: string;
      action: string;
      entityRef: string;
      details: string;
      actorName: string;
    }[];
  }) => void;
  resetDemoData: () => void;
  // Chapter 7 backward-compatible sync helpers (do not auto-mutate commissions)
  syncBookingFromChapter7: (
    booking: Booking,
    plotPatch?: {
      plotId: string;
      status: PlotStatus;
      customerName?: string;
      bookingId?: string;
      reservedByMemberId?: string;
    }
  ) => void;
  syncPlotReservationFromChapter7: (
    plotId: string,
    status: PlotStatus,
    patch?: {
      customerName?: string;
      reservedByMemberId?: string;
      bookingId?: string;
    }
  ) => void;
  addPaymentFromChapter7: (payment: Payment) => void;
  updatePaymentFromChapter7: (
    paymentId: string,
    status: Payment['status'],
    verifiedBy?: string,
    newBookingCollectedAmount?: number
  ) => void;
  // Chapter 9 hierarchy governance helpers (never mutate historical bookings.sponsorChainIds)
  reassignMemberSponsor: (memberId: string, newSponsorMemberId: string | null) => void;
  updateMemberAccountStatus: (memberId: string, status: Member['accountStatus']) => void;
}

const AjaStoreContext = createContext<AjaContextValue | null>(null);

function getInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (parsed.ventures && parsed.plots && parsed.members) {
        return {
          ventures: parsed.ventures,
          plots: parsed.plots,
          members: parsed.members,
          leads: parsed.leads ?? SEED_LEADS,
          bookings: parsed.bookings ?? SEED_BOOKINGS,
          payments: parsed.payments ?? SEED_PAYMENTS,
          commissions: parsed.commissions ?? SEED_COMMISSIONS,
          transactions: parsed.transactions ?? SEED_TRANSACTIONS,
          payouts: parsed.payouts ?? SEED_PAYOUTS,
          auditLogs: parsed.auditLogs ?? SEED_AUDIT_LOGS,
          cadrePercentages: parsed.cadrePercentages ?? getDefaultPercentagesMap(),
          blueprintChapters: parsed.blueprintChapters ?? BLUEPRINT_CHAPTERS,
          salesTargets: parsed.salesTargets ?? SEED_SALES_TARGETS,
          rewards: parsed.rewards ?? SEED_REWARDS,
          notifications: parsed.notifications ?? SEED_NOTIFICATIONS,
          channelPrefs: parsed.channelPrefs ?? DEFAULT_CHANNEL_PREFS,
        };
      }
    }
  } catch {
    // ignore storage read issues
  }
  return {
    ventures: SEED_VENTURES,
    plots: SEED_PLOTS,
    members: SEED_MEMBERS,
    leads: SEED_LEADS,
    bookings: SEED_BOOKINGS,
    payments: SEED_PAYMENTS,
    commissions: SEED_COMMISSIONS,
    transactions: SEED_TRANSACTIONS,
    payouts: SEED_PAYOUTS,
    auditLogs: SEED_AUDIT_LOGS,
    cadrePercentages: getDefaultPercentagesMap(),
    blueprintChapters: BLUEPRINT_CHAPTERS,
    salesTargets: SEED_SALES_TARGETS,
    rewards: SEED_REWARDS,
    notifications: SEED_NOTIFICATIONS,
    channelPrefs: DEFAULT_CHANNEL_PREFS,
  };
}

function getSponsorChainIds(startMemberId: string, members: Member[]): string[] {
  const chain: string[] = [];
  const visited = new Set<string>();
  let cursor = members.find((m) => m.memberId === startMemberId);
  while (cursor && !visited.has(cursor.memberId)) {
    visited.add(cursor.memberId);
    chain.push(cursor.memberId);
    if (!cursor.parentMemberId) break;
    cursor = members.find((m) => m.memberId === cursor!.parentMemberId);
  }
  return chain;
}

const ROLE_DEFAULT_MEMBER: Record<UserRole, string> = {
  CHAIRMAN: 'AJA000001',
  SENIOR_MANAGEMENT: 'AJA000002',
  MANAGER: 'AJA000006',
  AGENT: 'AJA000009',
  CUSTOMER: 'AJA000009',
};

export function AjaStoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(getInitialState);
  const [activeRole, setActiveRoleState] = useState<UserRole>('CHAIRMAN');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [orgSyncState, setOrgSyncState] = useState<OrgStoreSyncState>(INITIAL_ORG_SYNC_STATE);
  const orgActorRef = useRef<OrgActorContext | null>(null);

  useEffect(() => {
    if (orgSyncState.mode !== 'LOCAL_DEMO') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota failures
    }
  }, [state, orgSyncState.mode]);

  const loadOrgWorkspaceSnapshot = useCallback(async (actor: OrgActorContext) => {
    const eligibility = resolveOrgSyncEligibility(actor);
    if (!eligibility.eligible || !eligibility.workspaceId) {
      setOrgSyncState({
        ...INITIAL_ORG_SYNC_STATE,
        mode: eligibility.mode,
        actorUid: actor.uid,
        role: actor.resolvedRole.role,
        error: eligibility.reason ?? null,
      });
      // Restricted/unverified/suspended users must never retain prior org-scoped records
      if (eligibility.mode === 'RESTRICTED') {
        setState((prev) => ({
          ...prev,
          leads: [],
          bookings: [],
          payments: [],
          commissions: [],
          auditLogs: [],
        }));
      }
      return;
    }

    setOrgSyncState((prev) => ({
      ...prev,
      mode: 'ORG_FIRESTORE',
      workspaceId: eligibility.workspaceId,
      actorUid: actor.uid,
      role: actor.resolvedRole.role,
      syncing: true,
      offline: false,
      error: null,
    }));

    const role = actor.resolvedRole.role;
    const isStaff = isOrgRoleStaff(role);
    const isManagement = role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT' || role === 'MANAGER';

    const queryIfPermitted = async (col: OrgCollectionName, permitted: boolean) => {
      if (!permitted) return { ok: true as const, data: [] as Array<{ id: string; data: Record<string, unknown> }> };
      return queryOrgCollection<Record<string, unknown>>(actor, col);
    };

    const [venturesRes, leadsRes, bookingsRes, paymentsRes, commissionsRes, auditsRes] =
      await Promise.all([
        queryIfPermitted('ventures', true),
        queryIfPermitted('leads', isStaff),
        queryIfPermitted('bookings', true),
        queryIfPermitted('payments', true),
        queryIfPermitted('commissions', isStaff),
        queryIfPermitted('auditLogs', isManagement),
      ]);

    const firstFailure = [venturesRes, leadsRes, bookingsRes, paymentsRes, commissionsRes, auditsRes].find(
      (r) => !r.ok
    );

    if (firstFailure && !firstFailure.ok) {
      const isOffline = firstFailure.code === 'OFFLINE_UNAVAILABLE';
      setOrgSyncState((prev) => ({
        ...prev,
        mode: isOffline ? 'ORG_OFFLINE_FALLBACK' : 'RESTRICTED',
        syncing: false,
        offline: isOffline,
        error: firstFailure.message ?? 'Unable to load organization workspace.',
      }));
      return;
    }

    const mapped = mapOrgDocsToStoreCollections({
      ventures: venturesRes.data ?? [],
      leads: leadsRes.data ?? [],
      bookings: bookingsRes.data ?? [],
      payments: paymentsRes.data ?? [],
      commissions: commissionsRes.data ?? [],
      auditLogs: auditsRes.data ?? [],
    });

    setState((prev) => {
      const applied = applyOrgSnapshotToStoreState(prev, mapped);
      setOrgSyncState((syncPrev) => ({
        ...syncPrev,
        mode: 'ORG_FIRESTORE',
        syncing: false,
        offline: false,
        lastSyncedAt: new Date().toLocaleTimeString(),
        error: null,
        conflictIds: applied.conflictIds,
        localOnlyCounts: applied.localOnlyCounts,
      }));
      return applied.nextState;
    });
  }, []);

  const refreshOrgWorkspace = useCallback(async () => {
    const currentActor = orgActorRef.current;
    if (!currentActor) return;
    await loadOrgWorkspaceSnapshot(currentActor);
  }, [loadOrgWorkspaceSnapshot]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        orgActorRef.current = null;
        setOrgSyncState(INITIAL_ORG_SYNC_STATE);
        setState(getInitialState());
        return;
      }
      try {
        const resolvedRole = await fetchTrustedUserRole(nextUser);
        const actor: OrgActorContext = {
          uid: nextUser.uid,
          emailVerified: nextUser.emailVerified,
          resolvedRole,
        };
        orgActorRef.current = actor;
        await loadOrgWorkspaceSnapshot(actor);
      } catch (err) {
        orgActorRef.current = null;
        setOrgSyncState({
          ...INITIAL_ORG_SYNC_STATE,
          mode: 'RESTRICTED',
          actorUid: nextUser.uid,
          error: err instanceof Error ? err.message : 'Unable to resolve organization role.',
        });
      }
    });
    return unsub;
  }, [loadOrgWorkspaceSnapshot]);

  const pushToast = (title: string, detail?: string, tone: ToastMessage['tone'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, detail, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const setActiveRole = (role: UserRole) => {
    setActiveRoleState(role);
    pushToast(`Switched workspace view`, `Now viewing as ${role.replace('_', ' ')}`, 'info');
  };

  const nowStamp = () => {
    const d = new Date();
    return `${d.toISOString().slice(0, 10)} ${d.toTimeString().slice(0, 5)}`;
  };

  const createBooking: AjaContextValue['createBooking'] = ({
    plotId,
    customerName,
    customerMobile,
    agentMemberId,
    advanceAmount,
    rateColumn,
  }) => {
    const plot = state.plots.find((p) => p.id === plotId);
    if (!plot || plot.status !== 'AVAILABLE') {
      pushToast('Plot unavailable', 'Only AVAILABLE plots can be reserved or booked.', 'error');
      return null;
    }

    const bookingNumber = `AJA-BKG-${String(101 + state.bookings.length).padStart(6, '0')}`;
    if (state.bookings.some((b) => b.bookingId === bookingNumber)) {
      pushToast('Duplicate booking', `${bookingNumber} already exists.`, 'warning');
      return null;
    }
    const sponsorChainIds = getSponsorChainIds(agentMemberId, state.members);
    const agent = state.members.find((m) => m.memberId === agentMemberId);
    const isOrgMode = orgSyncState.mode === 'ORG_FIRESTORE';

    const newBooking: Booking = {
      id: `bkg-${Date.now()}`,
      bookingId: bookingNumber,
      ventureId: plot.ventureId,
      plotId: plot.id,
      plotNumber: plot.plotNumber,
      customerName: customerName.trim(),
      customerMobile: customerMobile.trim(),
      agentMemberId,
      sponsorChainIds,
      areaSqYd: plot.areaSqYd,
      rateColumn,
      agreementAmount: plot.totalPrice,
      advanceAmount,
      collectedAmount: 0,
      status: isOrgMode ? 'PENDING_APPROVAL' : 'CONFIRMED',
      bookedAt: new Date().toISOString().slice(0, 10),
    };

    const newPayment: Payment = {
      id: `pay-${Date.now()}`,
      paymentId: `PAY-${2001 + state.payments.length}`,
      bookingId: bookingNumber,
      customerName: customerName.trim(),
      amount: advanceAmount,
      method: 'UPI',
      reference: `ADV-${Date.now().toString().slice(-6)}`,
      status: 'PENDING',
      paidAt: new Date().toISOString().slice(0, 10),
    };

    if (isOrgMode && orgActorRef.current) {
      const actor = orgActorRef.current;
      void createOrgBookingDraft(actor, newBooking).then((res) => {
        if (!res.ok) {
          pushToast('Booking draft failed', res.message ?? 'Could not save booking draft to Firestore.', 'error');
          return;
        }
        void createOrgPaymentClaim(actor, newPayment);
        void appendOrgClientAuditLog(actor, {
          id: `aud-${Date.now()}`,
          action: 'BOOKING_DRAFT_SUBMITTED',
          entityRef: bookingNumber,
          details: `Submitted booking draft for Plot ${plot.plotNumber} (${plot.areaSqYd} sq yd).`,
          actorName: actor.resolvedRole.memberId ?? actor.uid,
        });
      });
    }

    setState((prev) => ({
      ...prev,
      plots: prev.plots.map((p) =>
        p.id === plot.id
          ? {
              ...p,
              status: 'RESERVED',
              reservedByMemberId: agentMemberId,
              customerName: customerName.trim(),
              bookingId: bookingNumber,
            }
          : p
      ),
      bookings: [newBooking, ...prev.bookings],
      payments: [newPayment, ...prev.payments],
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStamp(),
          actorName: agent?.name ?? agentMemberId,
          actorRole: agent?.role ?? 'AGENT',
          action: 'BOOKING_CREATED',
          entityRef: bookingNumber,
          details: `Reserved Plot ${plot.plotNumber} (${plot.areaSqYd} sq yd) for ${customerName}. Rate ₹${rateColumn}/sq yd. Sponsor chain locked.`,
        },
        ...prev.auditLogs,
      ],
    }));

    pushToast('Booking created', `${bookingNumber} reserved Plot ${plot.plotNumber}. Advance awaiting verification.`);
    return newBooking;
  };

  const recordPayment: AjaContextValue['recordPayment'] = ({
    bookingId,
    amount,
    method,
    reference,
  }) => {
    const booking = state.bookings.find((b) => b.bookingId === bookingId);
    const paymentId = `PAY-${2001 + state.payments.length}`;
    const payment: Payment = {
      id: `pay-${Date.now()}`,
      paymentId,
      bookingId,
      customerName: booking?.customerName ?? 'Customer',
      amount,
      method,
      reference: reference.trim() || `REF-${Date.now().toString().slice(-6)}`,
      status: 'PENDING',
      paidAt: new Date().toISOString().slice(0, 10),
    };

    if (orgSyncState.mode === 'ORG_FIRESTORE' && orgActorRef.current) {
      const actor = orgActorRef.current;
      void createOrgPaymentClaim(actor, payment).then((res) => {
        if (!res.ok) {
          pushToast('Payment claim blocked', res.message ?? 'Could not submit payment claim.', 'error');
        } else {
          void appendOrgClientAuditLog(actor, {
            id: `aud-${Date.now()}`,
            action: 'PAYMENT_CLAIM_SUBMITTED',
            entityRef: payment.paymentId,
            details: `Submitted PENDING claim of ₹${amount.toLocaleString('en-IN')} against ${bookingId}.`,
            actorName: actor.resolvedRole.memberId ?? actor.uid,
          });
        }
      });
    }

    setState((prev) => ({
      ...prev,
      payments: [payment, ...prev.payments],
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStamp(),
          actorName: 'Accounts Desk',
          actorRole: activeRole,
          action: 'PAYMENT_LOGGED',
          entityRef: payment.paymentId,
          details: `Recorded ₹${amount.toLocaleString('en-IN')} (${method}) against ${bookingId}.`,
        },
        ...prev.auditLogs,
      ],
    }));

    pushToast('Payment recorded', `${payment.paymentId} submitted for admin verification.`);
    return payment;
  };

  const verifyPayment = (paymentId: string, approve: boolean) => {
    if (!canExecuteClientFinancialMutationInOrgMode(orgSyncState.mode)) {
      pushToast(
        'Backend approval required',
        'Payment verification and differential commission generation are backend-only in organization mode.',
        'warning'
      );
      return;
    }
    const payment = state.payments.find((p) => p.paymentId === paymentId);
    if (!payment || payment.status !== 'PENDING') return;

    if (!approve) {
      setState((prev) => ({
        ...prev,
        payments: prev.payments.map((p) =>
          p.paymentId === paymentId ? { ...p, status: 'REJECTED' } : p
        ),
        auditLogs: [
          {
            id: `aud-${Date.now()}`,
            timestamp: nowStamp(),
            actorName: 'Chairman Office',
            actorRole: activeRole,
            action: 'PAYMENT_REJECTED',
            entityRef: paymentId,
            details: `Rejected payment ${paymentId} against ${payment.bookingId}. No commission generated.`,
          },
          ...prev.auditLogs,
        ],
      }));
      pushToast('Payment rejected', `${paymentId} marked rejected.`, 'warning');
      return;
    }

    const booking = state.bookings.find((b) => b.bookingId === payment.bookingId);
    if (!booking) return;

    const alreadyHasForPayment = state.commissions.some((c) => c.paymentId === paymentId);
    const ratio = Math.min(1, payment.amount / Math.max(1, booking.agreementAmount));
    const chainMembers = booking.sponsorChainIds
      .map((id) => state.members.find((m) => m.memberId === id))
      .filter((m): m is Member => Boolean(m))
      .map((m) => ({ memberId: m.memberId, name: m.name, rank: m.rank }));

    const calc = calculateDifferentialCommission(
      chainMembers,
      booking.rateColumn,
      booking.areaSqYd,
      ratio,
      state.cadrePercentages
    );

    const newCommissions: CommissionEntry[] = alreadyHasForPayment
      ? []
      : calc.items
          .filter((item) => item.status === 'ELIGIBLE' && item.amount > 0)
          .map((item, i) => ({
            id: `com-${Date.now()}-${i}`,
            commissionId: `COM-${5001 + state.commissions.length + i}`,
            bookingId: booking.bookingId,
            paymentId,
            recipientMemberId: item.memberId,
            recipientName: item.memberName,
            rank: item.rank,
            differentialPercent: item.differentialPercent,
            eligiblePoolAmount: calc.eligiblePool,
            commissionAmount: item.amount,
            status: 'PENDING' as const,
            createdAt: new Date().toISOString().slice(0, 10),
          }));

    const newCollected = booking.collectedAmount + payment.amount;
    const fullyPaid = newCollected >= booking.agreementAmount * 0.98;

    setState((prev) => ({
      ...prev,
      payments: prev.payments.map((p) =>
        p.paymentId === paymentId
          ? { ...p, status: 'VERIFIED', verifiedBy: ROLE_DEFAULT_MEMBER[activeRole] }
          : p
      ),
      bookings: prev.bookings.map((b) =>
        b.bookingId === booking.bookingId ? { ...b, collectedAmount: newCollected } : b
      ),
      plots: fullyPaid
        ? prev.plots.map((pl) => (pl.id === booking.plotId ? { ...pl, status: 'SOLD' } : pl))
        : prev.plots,
      commissions: [...newCommissions, ...prev.commissions],
      members: prev.members.map((m) => {
        const added = newCommissions
          .filter((c) => c.recipientMemberId === m.memberId)
          .reduce((s, c) => s + c.commissionAmount, 0);
        const directPlotInc = m.memberId === booking.agentMemberId && fullyPaid ? 1 : 0;
        const personalSalesInc = m.memberId === booking.agentMemberId ? payment.amount : 0;
        return {
          ...m,
          walletPending: m.walletPending + added,
          directPlotsSold: m.directPlotsSold + directPlotInc,
          personalSalesValue: m.personalSalesValue + personalSalesInc,
        };
      }),
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStamp(),
          actorName: 'Chairman Office',
          actorRole: activeRole,
          action: 'PAYMENT_VERIFIED',
          entityRef: paymentId,
          details: `Verified ₹${payment.amount.toLocaleString('en-IN')}. Generated ${newCommissions.length} differential commission entries (pool ₹${calc.eligiblePool.toLocaleString('en-IN')}, CC excluded).`,
        },
        ...prev.auditLogs,
      ],
    }));

    pushToast(
      'Payment verified & commission calculated',
      `${newCommissions.length} differential entries queued for approval (CC excluded).`
    );
  };

  const approveCommission = (commissionId: string) => {
    if (!canExecuteClientFinancialMutationInOrgMode(orgSyncState.mode)) {
      pushToast(
        'Backend approval required',
        'Commission ledger approvals and wallet credits are backend-only in organization mode.',
        'warning'
      );
      return;
    }
    const entry = state.commissions.find((c) => c.commissionId === commissionId);
    if (!entry || entry.status !== 'PENDING') return;

    const recipient = state.members.find((m) => m.memberId === entry.recipientMemberId);
    const balanceAfter = (recipient?.walletAvailable ?? 0) + entry.commissionAmount;
    const tx: WalletTransaction = {
      id: `wt-${Date.now()}`,
      transactionId: `WT-${9001 + state.transactions.length}`,
      memberId: entry.recipientMemberId,
      type: 'COMMISSION_CREDIT',
      amount: entry.commissionAmount,
      referenceId: entry.commissionId,
      balanceAfter,
      description: `${entry.rank} ${entry.differentialPercent}% differential — ${entry.bookingId}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    setState((prev) => ({
      ...prev,
      commissions: prev.commissions.map((c) =>
        c.commissionId === commissionId
          ? { ...c, status: 'APPROVED', approvedAt: new Date().toISOString().slice(0, 10) }
          : c
      ),
      members: prev.members.map((m) =>
        m.memberId === entry.recipientMemberId
          ? {
              ...m,
              walletAvailable: m.walletAvailable + entry.commissionAmount,
              walletPending: Math.max(0, m.walletPending - entry.commissionAmount),
            }
          : m
      ),
      transactions: [tx, ...prev.transactions],
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStamp(),
          actorName: 'Chairman Office',
          actorRole: activeRole,
          action: 'COMMISSION_APPROVED',
          entityRef: commissionId,
          details: `Credited ₹${entry.commissionAmount.toLocaleString('en-IN')} to ${entry.recipientName} (${entry.rank}).`,
        },
        ...prev.auditLogs,
      ],
    }));

    pushToast('Commission credited', `₹${entry.commissionAmount.toLocaleString('en-IN')} added to ${entry.recipientName}'s wallet.`);
  };

  const approveAllPendingCommissions = () => {
    if (!canExecuteClientFinancialMutationInOrgMode(orgSyncState.mode)) {
      pushToast(
        'Backend approval required',
        'Batch commission approvals are backend-only in organization mode.',
        'warning'
      );
      return;
    }
    const pending = state.commissions.filter((c) => c.status === 'PENDING');
    if (pending.length === 0) return;

    const addMap = new Map<string, number>();
    pending.forEach((c) => {
      addMap.set(c.recipientMemberId, (addMap.get(c.recipientMemberId) ?? 0) + c.commissionAmount);
    });

    const today = new Date().toISOString().slice(0, 10);
    const newTxs: WalletTransaction[] = pending.map((entry, idx) => {
      const m = state.members.find((mem) => mem.memberId === entry.recipientMemberId);
      return {
        id: `wt-${Date.now()}-${idx}`,
        transactionId: `WT-${9001 + state.transactions.length + idx}`,
        memberId: entry.recipientMemberId,
        type: 'COMMISSION_CREDIT',
        amount: entry.commissionAmount,
        referenceId: entry.commissionId,
        balanceAfter: (m?.walletAvailable ?? 0) + entry.commissionAmount,
        description: `${entry.rank} ${entry.differentialPercent}% differential — ${entry.bookingId}`,
        createdAt: today,
      };
    });

    setState((prev) => ({
      ...prev,
      commissions: prev.commissions.map((c) =>
        c.status === 'PENDING' ? { ...c, status: 'APPROVED', approvedAt: today } : c
      ),
      members: prev.members.map((m) => {
        const credit = addMap.get(m.memberId) ?? 0;
        if (!credit) return m;
        return {
          ...m,
          walletAvailable: m.walletAvailable + credit,
          walletPending: Math.max(0, m.walletPending - credit),
        };
      }),
      transactions: [...newTxs, ...prev.transactions],
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStamp(),
          actorName: 'Chairman Office',
          actorRole: activeRole,
          action: 'BATCH_COMMISSION_APPROVED',
          entityRef: `${pending.length} ENTRIES`,
          details: `Batch approved ${pending.length} commission entries into immutable wallet ledgers.`,
        },
        ...prev.auditLogs,
      ],
    }));

    pushToast('Batch approval complete', `${pending.length} commission entries credited to member wallets.`);
  };

  const requestPayout = (memberId: string, amount: number): boolean => {
    if (!canExecuteClientFinancialMutationInOrgMode(orgSyncState.mode)) {
      pushToast(
        'Backend approval required',
        'Payout requests and wallet reservations are backend-only in organization mode.',
        'warning'
      );
      return false;
    }
    const member = state.members.find((m) => m.memberId === memberId);
    if (!member || member.rank === 'CC') {
      pushToast('Not eligible', 'Chairman Club members are excluded from commissions and payouts.', 'error');
      return false;
    }
    if (amount <= 0 || amount > member.walletAvailable) {
      pushToast('Insufficient balance', 'Requested withdrawal exceeds available wallet balance.', 'error');
      return false;
    }
    const tdsAmount = Math.round(amount * 0.05);
    const payout: PayoutRequest = {
      id: `po-${Date.now()}`,
      payoutId: `PO-${7001 + state.payouts.length}`,
      memberId: member.memberId,
      memberName: member.name,
      rank: member.rank,
      amount,
      tdsAmount,
      netPayable: amount - tdsAmount,
      bankMasked: member.bankMasked,
      status: 'REQUESTED',
      requestedAt: new Date().toISOString().slice(0, 10),
    };

    setState((prev) => ({
      ...prev,
      payouts: [payout, ...prev.payouts],
      members: prev.members.map((m) =>
        m.memberId === memberId
          ? {
              ...m,
              walletAvailable: m.walletAvailable - amount,
              walletReserved: m.walletReserved + amount,
            }
          : m
      ),
      transactions: [
        {
          id: `wt-${Date.now()}`,
          transactionId: `WT-${9001 + prev.transactions.length}`,
          memberId,
          type: 'RESERVE',
          amount: -amount,
          referenceId: payout.payoutId,
          balanceAfter: member.walletAvailable - amount,
          description: `Funds reserved for payout request ${payout.payoutId}`,
          createdAt: new Date().toISOString().slice(0, 10),
        },
        ...prev.transactions,
      ],
    }));

    pushToast('Payout requested', `${payout.payoutId} reserved ₹${amount.toLocaleString('en-IN')} pending settlement.`);
    return true;
  };

  const settlePayout = (payoutId: string, utrReference: string) => {
    if (!canExecuteClientFinancialMutationInOrgMode(orgSyncState.mode)) {
      pushToast(
        'Backend approval required',
        'Payout settlement is backend-only in organization mode.',
        'warning'
      );
      return;
    }
    const payout = state.payouts.find((p) => p.payoutId === payoutId);
    if (!payout || payout.status === 'PAID') return;

    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      payouts: prev.payouts.map((p) =>
        p.payoutId === payoutId
          ? { ...p, status: 'PAID', utrReference: utrReference || `UTR${Date.now().toString().slice(-8)}`, processedAt: today }
          : p
      ),
      members: prev.members.map((m) =>
        m.memberId === payout.memberId
          ? { ...m, walletReserved: Math.max(0, m.walletReserved - payout.amount) }
          : m
      ),
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStamp(),
          actorName: 'Chairman Office',
          actorRole: activeRole,
          action: 'PAYOUT_SETTLED',
          entityRef: payoutId,
          details: `Settled net ₹${payout.netPayable.toLocaleString('en-IN')} (TDS ₹${payout.tdsAmount.toLocaleString('en-IN')}) via ${utrReference}.`,
        },
        ...prev.auditLogs,
      ],
    }));

    pushToast('Payout settled', `${payoutId} marked PAID with bank UTR reference.`);
  };

  const submitLead: AjaContextValue['submitLead'] = (input) => {
    const { assignedAgentId, ...rest } = input;
    const leadId = `LEAD-${1001 + state.leads.length}`;
    const lead: Lead = {
      id: `lead-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      leadId,
      ...rest,
      status: 'NEW',
      assignedAgentId: assignedAgentId ?? 'AJA000009',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    if (orgSyncState.mode === 'ORG_FIRESTORE' && orgActorRef.current) {
      const actor = orgActorRef.current;
      if (!isOrgRoleStaff(actor.resolvedRole.role)) {
        pushToast('Permission denied', 'Customers cannot create CRM leads in organization mode.', 'error');
        return lead;
      }
      if (state.leads.some((l) => l.leadId === leadId)) {
        pushToast('Duplicate lead', `${leadId} already exists.`, 'warning');
        return lead;
      }
      void createOrgLead(actor, lead).then((res) => {
        if (!res.ok) {
          pushToast('Lead sync failed', res.message ?? 'Could not save lead to organization workspace.', 'error');
        } else {
          void appendOrgClientAuditLog(actor, {
            id: `aud-${Date.now()}`,
            action: 'LEAD_CAPTURED',
            entityRef: lead.leadId,
            details: `Captured ${input.source} lead for venture ${input.ventureId}.`,
            actorName: actor.resolvedRole.memberId ?? actor.uid,
          });
        }
      });
    }
    setState((prev) => ({
      ...prev,
      leads: [lead, ...prev.leads],
      auditLogs: [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowStamp(),
          actorName: input.customerName,
          actorRole: 'CUSTOMER',
          action: 'LEAD_SUBMITTED',
          entityRef: lead.leadId,
          details: `New ${input.source} enquiry received for venture ${input.ventureId}${input.plotNumber ? ` (Plot ${input.plotNumber})` : ''}.`,
        },
        ...prev.auditLogs,
      ],
    }));
    pushToast('Enquiry received', `${lead.leadId} recorded in CRM leads queue.`);
    return lead;
  };

  const updateLeadStatus = (leadId: string, status: Lead['status']) => {
    if (orgSyncState.mode === 'ORG_FIRESTORE' && orgActorRef.current) {
      const actor = orgActorRef.current;
      void updateOrgLeadStatus(actor, leadId, { status }).then((res) => {
        if (!res.ok) {
          pushToast('Lead update failed', res.message ?? 'Could not update lead status in Firestore.', 'error');
        } else {
          void appendOrgClientAuditLog(actor, {
            id: `aud-${Date.now()}`,
            action: 'LEAD_STATUS_UPDATED',
            entityRef: leadId,
            details: `Lead ${leadId} moved to ${status}.`,
            actorName: actor.resolvedRole.memberId ?? actor.uid,
          });
        }
      });
    }
    setState((prev) => ({
      ...prev,
      leads: prev.leads.map((l) => (l.leadId === leadId ? { ...l, status } : l)),
    }));
    pushToast('Lead updated', `${leadId} moved to ${status.replace('_', ' ')}.`, 'info');
  };

  const updateLeadAssignment = (leadId: string, assignedAgentId: string) => {
    setState((prev) => ({
      ...prev,
      leads: prev.leads.map((l) => (l.leadId === leadId ? { ...l, assignedAgentId } : l)),
    }));
  };

  const appendExternalAuditLog: AjaContextValue['appendExternalAuditLog'] = (entry) => {
    if (orgSyncState.mode !== 'LOCAL_DEMO') {
      if (!canWriteAuditActionInOrgMode(orgSyncState.mode, activeRole, entry.action)) {
        return;
      }
      if (orgActorRef.current) {
        void appendOrgClientAuditLog(orgActorRef.current, {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          action: entry.action,
          entityRef: entry.entityRef,
          details: entry.details,
          actorName: entry.actorName ?? activeRole,
        });
      }
    }
    setState((prev) => ({
      ...prev,
      auditLogs: [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: nowStamp(),
          actorName: entry.actorName ?? (prev.members.find((m) => m.memberId === ROLE_DEFAULT_MEMBER[activeRole])?.name ?? activeRole),
          actorRole: activeRole,
          action: entry.action,
          entityRef: entry.entityRef,
          details: entry.details,
        },
        ...prev.auditLogs,
      ],
    }));
  };

  const promoteMember = (memberId: string, nextRank: CadreRank) => {
    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.memberId === memberId ? { ...m, rank: nextRank } : m)),
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStamp(),
          actorName: 'Chairman Office',
          actorRole: activeRole,
          action: 'RANK_PROMOTION',
          entityRef: memberId,
          details: `Approved promotion to ${nextRank}.${nextRank === 'CC' ? ' Note: Chairman Club receives 0% commission.' : ''}`,
        },
        ...prev.auditLogs,
      ],
    }));
    pushToast('Promotion approved', `${memberId} upgraded to ${nextRank}.`);
  };

  const updateCadrePercentage = (rank: CadreRank, value: number) => {
    if (rank === 'CC') {
      pushToast('Protected rule', 'Chairman Club must remain locked at 0% commission.', 'warning');
      return;
    }
    const clamped = Math.max(0, Math.min(100, Math.round(value)));
    setState((prev) => ({
      ...prev,
      cadrePercentages: { ...prev.cadrePercentages, [rank]: clamped },
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStamp(),
          actorName: 'Chairman Office',
          actorRole: activeRole,
          action: 'COMMISSION_RULE_UPDATED',
          entityRef: rank,
          details: `Updated ${rank} cumulative entitlement to ${clamped}%.`,
        },
        ...prev.auditLogs,
      ],
    }));
  };

  const toggleChapterStatus = (chapterNumber: number) => {
    const order: ChapterBlueprint['status'][] = ['PLANNED', 'IN_PROGRESS', 'COMPLETE'];
    setState((prev) => ({
      ...prev,
      blueprintChapters: prev.blueprintChapters.map((ch) => {
        if (ch.chapter !== chapterNumber) return ch;
        const next = order[(order.indexOf(ch.status) + 1) % order.length];
        return { ...ch, status: next };
      }),
    }));
  };

  const registerMember: AjaContextValue['registerMember'] = (input) => {
    const nextNum = state.members.length + 1;
    const memberId = `AJA${String(nextNum).padStart(6, '0')}`;
    const role: UserRole =
      input.rank === 'CC'
        ? 'CHAIRMAN'
        : input.rank === 'SRED' || input.rank === 'ED' || input.rank === 'DED'
        ? 'SENIOR_MANAGEMENT'
        : input.rank === 'CGM' || input.rank === 'GM' || input.rank === 'DGM' || input.rank === 'SMM'
        ? 'MANAGER'
        : 'AGENT';

    const newMember: Member = {
      id: `mem-${Date.now()}`,
      memberId,
      name: input.name.trim(),
      email: input.email.trim(),
      mobile: input.mobile.trim(),
      role,
      rank: input.rank,
      parentMemberId: input.sponsorId || 'AJA000006',
      sponsorId: input.sponsorId || 'AJA000006',
      kycStatus: 'PENDING',
      accountStatus: 'ACTIVE',
      joiningDate: new Date().toISOString().slice(0, 10),
      city: input.city.trim() || 'Vijayawada',
      directPlotsSold: 0,
      teamSalesValue: 0,
      personalSalesValue: 0,
      bankMasked: input.bankMasked.trim() || 'XXXX-XXXX-0000',
      walletAvailable: 0,
      walletPending: 0,
      walletReserved: 0,
    };

    const notif: NotificationItem = {
      id: `ntf-${Date.now()}`,
      title: 'New member onboarded',
      message: `${newMember.name} (${memberId} · ${newMember.rank}) registered under ${newMember.sponsorId}. KYC review pending.`,
      category: 'KYC',
      timestamp: nowStamp(),
      read: false,
      refId: memberId,
    };

    setState((prev) => ({
      ...prev,
      members: [...prev.members, newMember],
      notifications: [notif, ...prev.notifications],
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStamp(),
          actorName: 'Chairman Office',
          actorRole: activeRole,
          action: 'MEMBER_REGISTERED',
          entityRef: memberId,
          details: `Onboarded ${newMember.name} as ${newMember.rank} under sponsor ${newMember.sponsorId}.`,
        },
        ...prev.auditLogs,
      ],
    }));
    pushToast('Member registered', `${memberId} added with pending KYC status.`);
    return newMember;
  };

  const updateMemberKyc = (memberId: string, status: Member['kycStatus']) => {
    setState((prev) => {
      const target = prev.members.find((m) => m.memberId === memberId);
      const notif: NotificationItem = {
        id: `ntf-${Date.now()}`,
        title: `KYC ${status.toLowerCase()}`,
        message: `${target?.name ?? memberId} (${memberId}) KYC marked as ${status}.`,
        category: 'KYC',
        timestamp: nowStamp(),
        read: false,
        refId: memberId,
      };
      return {
        ...prev,
        members: prev.members.map((m) => (m.memberId === memberId ? { ...m, kycStatus: status } : m)),
        notifications: [notif, ...prev.notifications],
        auditLogs: [
          {
            id: `aud-${Date.now()}`,
            timestamp: nowStamp(),
            actorName: 'Compliance Desk',
            actorRole: activeRole,
            action: 'KYC_STATUS_UPDATED',
            entityRef: memberId,
            details: `Updated KYC status for ${target?.name ?? memberId} to ${status}.`,
          },
          ...prev.auditLogs,
        ],
      };
    });
    pushToast('KYC updated', `${memberId} marked as ${status}.`, status === 'VERIFIED' ? 'success' : 'warning');
  };

  const createVenture: AjaContextValue['createVenture'] = (input) => {
    const idx = state.ventures.length + 1;
    const ventureId = `ven-${idx}-${Date.now().toString().slice(-4)}`;
    const prefix = input.name.trim().charAt(0).toUpperCase() || 'V';
    const ventureCode = `AJA-${prefix}${String(idx).padStart(2, '0')}`;
    const newVenture: Venture = {
      id: ventureId,
      ventureCode,
      name: input.name.trim(),
      location: input.location.trim(),
      district: input.district.trim(),
      state: 'Andhra Pradesh',
      reraNumber: input.reraNumber.trim() || `P062600${9000 + idx}`,
      developer: 'AJA Estates & Infra Pvt. Ltd.',
      totalAcres: input.totalAcres,
      totalPlots: 36,
      defaultRateColumn: input.defaultRateColumn,
      pricePerSqYd: input.pricePerSqYd,
      launchDate: new Date().toISOString().slice(0, 10),
      status: 'PRE_LAUNCH',
      tagline: 'Newly registered gated villa plotting community.',
      description: 'Masterplanned layout ready for 3D inspection, booking allocation, and verified differential commission accounting.',
      highlights: ['RERA Ready', '60 ft Avenue Spine', 'Underground Utilities', 'Clubhouse Reserve'],
      accentTint: '#C9A45C',
    };

    if (orgSyncState.mode === 'ORG_FIRESTORE') {
      if (!canCreateVentureInOrgMode(orgSyncState.mode, activeRole)) {
        pushToast('Chairman required', 'Only an active workspace Chairman may create ventures.', 'error');
        return newVenture;
      }
      if (orgActorRef.current) {
        void createOrgVenture(orgActorRef.current, newVenture).then((res) => {
          if (!res.ok) {
            pushToast('Venture sync failed', res.message ?? 'Could not create venture in Firestore.', 'error');
          }
        });
      }
    }

    const rowLetters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const facings: Plot['facing'][] = ['East', 'North', 'North-East', 'West', 'South', 'Corner'];
    const generatedPlots: Plot[] = [];
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        const isCorner = (r === 0 || r === 5) && (c === 0 || c === 5);
        const widthFt = isCorner ? 40 : 33;
        const lengthFt = isCorner ? 55 : 50;
        const areaSqYd = Math.round((widthFt * lengthFt) / 9);
        const pricePerSqYd = isCorner ? input.pricePerSqYd + 1500 : input.pricePerSqYd;
        generatedPlots.push({
          id: `${ventureId}-p-${r}-${c}`,
          plotNumber: `${prefix}${rowLetters[r]}-${String(c + 1).padStart(2, '0')}`,
          ventureId,
          row: r,
          col: c,
          widthFt,
          lengthFt,
          areaSqYd,
          facing: isCorner ? 'Corner' : facings[(r + c) % 5],
          pricePerSqYd,
          commissionRateColumn: input.defaultRateColumn,
          totalPrice: areaSqYd * pricePerSqYd,
          status: 'AVAILABLE',
          isCorner,
        });
      }
    }

    setState((prev) => ({
      ...prev,
      ventures: [...prev.ventures, newVenture],
      plots: [...prev.plots, ...generatedPlots],
      notifications: [
        {
          id: `ntf-${Date.now()}`,
          title: 'New venture published',
          message: `${newVenture.name} (${ventureCode}) created with 36 interactive 3D plots.`,
          category: 'SYSTEM',
          timestamp: nowStamp(),
          read: false,
          refId: ventureCode,
        },
        ...prev.notifications,
      ],
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStamp(),
          actorName: 'Chairman Office',
          actorRole: activeRole,
          action: 'VENTURE_CREATED',
          entityRef: ventureCode,
          details: `Registered ${newVenture.name} (RERA ${newVenture.reraNumber}) with 36 plots at ₹${newVenture.defaultRateColumn} column.`,
        },
        ...prev.auditLogs,
      ],
    }));
    pushToast('Venture registered', `${newVenture.name} is live with 36 plots in 3D.`);
    return newVenture;
  };

  const setPlotStatus = (plotId: string, status: PlotStatus) => {
    const plot = state.plots.find((p) => p.id === plotId);
    if (!plot) return;
    if (plot.status === 'SOLD' && status !== 'SOLD') {
      pushToast('Protected plot', 'Sold plots require cancellation workflow before reopening.', 'warning');
      return;
    }
    setState((prev) => ({
      ...prev,
      plots: prev.plots.map((p) => (p.id === plotId ? { ...p, status } : p)),
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStamp(),
          actorName: 'Chairman Office',
          actorRole: activeRole,
          action: 'PLOT_STATUS_CHANGED',
          entityRef: plot.plotNumber,
          details: `Plot ${plot.plotNumber} transitioned from ${plot.status} to ${status}.`,
        },
        ...prev.auditLogs,
      ],
    }));
    pushToast('Plot status updated', `${plot.plotNumber} is now ${status}.`, 'info');
  };

  const updateSalesTarget = (targetId: string, targetPlots: number, targetValue: number) => {
    setState((prev) => ({
      ...prev,
      salesTargets: prev.salesTargets.map((t) =>
        t.id === targetId
          ? {
              ...t,
              targetPlots: Math.max(1, Math.round(targetPlots)),
              targetValue: Math.max(1000000, Math.round(targetValue)),
            }
          : t
      ),
    }));
    pushToast('Target updated', 'Sales period benchmark saved.', 'info');
  };

  const addSalesTarget: AjaContextValue['addSalesTarget'] = (input) => {
    const member = state.members.find((m) => m.memberId === input.memberId);
    const newTarget: SalesTarget = {
      id: `tgt-${Date.now()}`,
      memberId: input.memberId,
      period: input.period,
      label: input.label.trim() || 'Q1 2027',
      targetPlots: Math.max(1, Math.round(input.targetPlots)),
      achievedPlots: member?.directPlotsSold ?? 0,
      targetValue: Math.max(1000000, Math.round(input.targetValue)),
      achievedValue: member?.personalSalesValue ?? 0,
    };
    setState((prev) => ({
      ...prev,
      salesTargets: [newTarget, ...prev.salesTargets],
    }));
    pushToast('Sales target assigned', `${newTarget.label} target set for ${member?.name ?? input.memberId}.`);
  };

  const advanceRewardStatus = (rewardId: string) => {
    setState((prev) => {
      const target = prev.rewards.find((r) => r.rewardId === rewardId);
      if (!target || target.status === 'AWARDED') return prev;
      const nextStatus: RewardEntry['status'] =
        target.status === 'ELIGIBLE' ? 'APPROVED' : 'AWARDED';
      const notif: NotificationItem = {
        id: `ntf-${Date.now()}`,
        title: `Reward ${nextStatus.toLowerCase()}`,
        message: `${target.memberName} (${target.rewardId}) — ${target.title} moved to ${nextStatus}.`,
        category: 'PROMOTION',
        timestamp: nowStamp(),
        read: false,
        refId: target.rewardId,
      };
      return {
        ...prev,
        rewards: prev.rewards.map((r) =>
          r.rewardId === rewardId
            ? {
                ...r,
                status: nextStatus,
                awardedAt: nextStatus === 'AWARDED' ? new Date().toISOString().slice(0, 10) : r.awardedAt,
              }
            : r
        ),
        notifications: [notif, ...prev.notifications],
        auditLogs: [
          {
            id: `aud-${Date.now()}`,
            timestamp: nowStamp(),
            actorName: 'Chairman Office',
            actorRole: activeRole,
            action: 'REWARD_UPDATED',
            entityRef: rewardId,
            details: `${target.title} for ${target.memberName} moved to ${nextStatus}.`,
          },
          ...prev.auditLogs,
        ],
      };
    });
    pushToast('Reward updated', `${rewardId} progressed in recognition ledger.`);
  };

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const markAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
    pushToast('Inbox cleared', 'All notifications marked as read.', 'info');
  };

  const updateChannelPrefs = (partial: Partial<CommChannelPrefs>) => {
    setState((prev) => ({
      ...prev,
      channelPrefs: { ...prev.channelPrefs, ...partial },
    }));
    pushToast('Preferences saved', 'Communication channel readiness updated.', 'info');
  };

  const importBackupJson = (raw: string): boolean => {
    try {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (!Array.isArray(parsed.ventures) || !Array.isArray(parsed.plots) || !Array.isArray(parsed.members)) {
        pushToast('Invalid backup', 'File does not contain valid AJA workspace records.', 'error');
        return false;
      }
      setState({
        ventures: parsed.ventures,
        plots: parsed.plots,
        members: parsed.members,
        leads: parsed.leads ?? SEED_LEADS,
        bookings: parsed.bookings ?? SEED_BOOKINGS,
        payments: parsed.payments ?? SEED_PAYMENTS,
        commissions: parsed.commissions ?? SEED_COMMISSIONS,
        transactions: parsed.transactions ?? SEED_TRANSACTIONS,
        payouts: parsed.payouts ?? SEED_PAYOUTS,
        auditLogs: parsed.auditLogs ?? SEED_AUDIT_LOGS,
        cadrePercentages: parsed.cadrePercentages ?? getDefaultPercentagesMap(),
        blueprintChapters: parsed.blueprintChapters ?? BLUEPRINT_CHAPTERS,
        salesTargets: parsed.salesTargets ?? SEED_SALES_TARGETS,
        rewards: parsed.rewards ?? SEED_REWARDS,
        notifications: parsed.notifications ?? SEED_NOTIFICATIONS,
        channelPrefs: parsed.channelPrefs ?? DEFAULT_CHANNEL_PREFS,
      });
      pushToast('Backup restored', 'Workspace state loaded from JSON snapshot.');
      return true;
    } catch {
      pushToast('Import failed', 'Could not parse JSON backup file.', 'error');
      return false;
    }
  };

  const mergeCloudData: AjaContextValue['mergeCloudData'] = (incoming) => {
    let addedLeads = 0;
    let addedAudits = 0;
    setState((prev) => {
      const existingLeadIds = new Set(prev.leads.map((l) => l.leadId));
      const newLeads: Lead[] = incoming.leads
        .filter((l) => l.leadId && !existingLeadIds.has(l.leadId))
        .map((l) => ({
          id: `cloud-${l.leadId}`,
          leadId: l.leadId,
          customerName: l.customerName,
          mobile: l.mobile,
          email: l.email ?? '',
          ventureId: l.ventureId,
          plotNumber: l.plotNumber,
          budget: l.budget,
          source: l.source,
          status: l.status,
          assignedAgentId: 'AJA000009',
          notes: l.notes ?? '',
          createdAt: new Date().toISOString().slice(0, 10),
        }));
      addedLeads = newLeads.length;

      const existingAuditIds = new Set(prev.auditLogs.map((a) => a.id));
      const newAudits: AuditLog[] = incoming.auditLogs
        .filter((a) => a.id && !existingAuditIds.has(a.id))
        .map((a) => ({
          id: a.id,
          timestamp: nowStamp(),
          actorName: a.actorName,
          actorRole: 'CLOUD_SYNC',
          action: a.action,
          entityRef: a.entityRef,
          details: a.details,
        }));
      addedAudits = newAudits.length;

      return {
        ...prev,
        leads: [...newLeads, ...prev.leads],
        auditLogs: [...newAudits, ...prev.auditLogs],
      };
    });
    pushToast(
      'Pulled from cloud',
      addedLeads || addedAudits
        ? `Merged ${addedLeads} lead(s) and ${addedAudits} audit entry(s).`
        : 'Local workspace is already up to date with Firestore.',
      'info'
    );
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState({
      ventures: SEED_VENTURES,
      plots: SEED_PLOTS,
      members: SEED_MEMBERS,
      leads: SEED_LEADS,
      bookings: SEED_BOOKINGS,
      payments: SEED_PAYMENTS,
      commissions: SEED_COMMISSIONS,
      transactions: SEED_TRANSACTIONS,
      payouts: SEED_PAYOUTS,
      auditLogs: SEED_AUDIT_LOGS,
      cadrePercentages: getDefaultPercentagesMap(),
      blueprintChapters: BLUEPRINT_CHAPTERS,
      salesTargets: SEED_SALES_TARGETS,
      rewards: SEED_REWARDS,
      notifications: SEED_NOTIFICATIONS,
      channelPrefs: DEFAULT_CHANNEL_PREFS,
    });
    pushToast('Workspace restored', 'Sample data has been reset to defaults.', 'info');
  };

  const syncBookingFromChapter7: AjaContextValue['syncBookingFromChapter7'] = (
    booking,
    plotPatch
  ) => {
    setState((prev) => {
      const exists = prev.bookings.some((b) => b.bookingId === booking.bookingId);
      const nextBookings = exists
        ? prev.bookings.map((b) => (b.bookingId === booking.bookingId ? booking : b))
        : [booking, ...prev.bookings];

      const nextPlots = plotPatch
        ? prev.plots.map((p) =>
            p.id === plotPatch.plotId
              ? {
                  ...p,
                  status: plotPatch.status,
                  customerName: plotPatch.customerName,
                  bookingId: plotPatch.bookingId,
                  reservedByMemberId: plotPatch.reservedByMemberId,
                }
              : p
          )
        : prev.plots;

      return {
        ...prev,
        bookings: nextBookings,
        plots: nextPlots,
      };
    });
  };

  const syncPlotReservationFromChapter7: AjaContextValue['syncPlotReservationFromChapter7'] = (
    plotId,
    status,
    patch
  ) => {
    setState((prev) => ({
      ...prev,
      plots: prev.plots.map((p) =>
        p.id === plotId
          ? {
              ...p,
              status,
              customerName: patch?.customerName,
              reservedByMemberId: patch?.reservedByMemberId,
              bookingId: patch?.bookingId,
            }
          : p
      ),
    }));
  };

  const addPaymentFromChapter7: AjaContextValue['addPaymentFromChapter7'] = (payment) => {
    setState((prev) => ({
      ...prev,
      payments: [payment, ...prev.payments],
    }));
  };

  // Commission Protection Rule: updates payment status and verified collectedAmount
  // WITHOUT auto-mutating commission entries or wallets.
  const updatePaymentFromChapter7: AjaContextValue['updatePaymentFromChapter7'] = (
    paymentId,
    status,
    verifiedBy,
    newBookingCollectedAmount
  ) => {
    setState((prev) => {
      const target = prev.payments.find((p) => p.paymentId === paymentId);
      const nextPayments = prev.payments.map((p) =>
        p.paymentId === paymentId
          ? { ...p, status, verifiedBy: verifiedBy ?? p.verifiedBy }
          : p
      );
      const nextBookings =
        target && typeof newBookingCollectedAmount === 'number'
          ? prev.bookings.map((b) =>
              b.bookingId === target.bookingId
                ? {
                    ...b,
                    collectedAmount: Math.min(b.agreementAmount, Math.max(0, newBookingCollectedAmount)),
                  }
                : b
            )
          : prev.bookings;

      return {
        ...prev,
        payments: nextPayments,
        bookings: nextBookings,
      };
    });
  };

  // Chapter 9: Reassign sponsor without retroactively altering historical booking sponsorChainIds
  const reassignMemberSponsor: AjaContextValue['reassignMemberSponsor'] = (
    memberId,
    newSponsorMemberId
  ) => {
    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.memberId === memberId
          ? {
              ...m,
              parentMemberId: newSponsorMemberId,
              sponsorId: newSponsorMemberId,
            }
          : m
      ),
    }));
  };

  const updateMemberAccountStatus: AjaContextValue['updateMemberAccountStatus'] = (
    memberId,
    status
  ) => {
    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.memberId === memberId ? { ...m, accountStatus: status } : m
      ),
    }));
  };

  return (
    <AjaStoreContext.Provider
      value={{
        ...state,
        activeRole,
        activeMemberId: ROLE_DEFAULT_MEMBER[activeRole],
        setActiveRole,
        orgSyncState,
        refreshOrgWorkspace,
        toasts,
        dismissToast,
        createBooking,
        recordPayment,
        verifyPayment,
        approveCommission,
        approveAllPendingCommissions,
        requestPayout,
        settlePayout,
        submitLead,
        updateLeadStatus,
        updateLeadAssignment,
        appendExternalAuditLog,
        promoteMember,
        updateCadrePercentage,
        toggleChapterStatus,
        registerMember,
        updateMemberKyc,
        createVenture,
        setPlotStatus,
        updateSalesTarget,
        addSalesTarget,
        advanceRewardStatus,
        markNotificationRead,
        markAllNotificationsRead,
        updateChannelPrefs,
        importBackupJson,
        mergeCloudData,
        resetDemoData,
        syncBookingFromChapter7,
        syncPlotReservationFromChapter7,
        addPaymentFromChapter7,
        updatePaymentFromChapter7,
        reassignMemberSponsor,
        updateMemberAccountStatus,
      }}
    >
      {children}
    </AjaStoreContext.Provider>
  );
}

export function useAjaStore(): AjaContextValue {
  const ctx = useContext(AjaStoreContext);
  if (!ctx) throw new Error('useAjaStore must be used inside AjaStoreProvider');
  return ctx;
}
