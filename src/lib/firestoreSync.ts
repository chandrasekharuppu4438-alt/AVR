import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AuditLog,
  Booking,
  CommChannelPrefs,
  CommissionEntry,
  Lead,
  Payment,
  UserRole,
  Venture,
} from '../types/aja';

export const ALLOWED_CLIENT_AUDIT_ACTIONS = [
  'WORKSPACE_SYNCED',
  'LEAD_CAPTURED',
  'LEAD_STATUS_UPDATED',
  'LEAD_NOTE_ADDED',
  'SITE_VISIT_SCHEDULED',
  'BOOKING_DRAFT_SUBMITTED',
  'PAYMENT_CLAIM_SUBMITTED',
  'DOCUMENT_METADATA_REGISTERED',
] as const;

export function isAllowedClientAuditAction(action: string): boolean {
  return (ALLOWED_CLIENT_AUDIT_ACTIONS as readonly string[]).includes(action);
}

export function sanitizeId(raw: string, fallback = 'item'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
  return cleaned || fallback;
}

function clampStr(raw: string | null | undefined, maxLen: number, fallback = ''): string {
  const val = (raw ?? fallback).trim();
  return val.slice(0, maxLen);
}

export interface CloudWorkspaceCounts {
  ventures: number;
  leads: number;
  bookings: number;
  payments: number;
  commissions: number;
  auditLogs: number;
}

export async function ensureUserAndWorkspace(
  user: User,
  activeRole: UserRole,
  prefs: CommChannelPrefs
): Promise<string> {
  const workspaceId = `ws_${sanitizeId(user.uid, 'owner')}`;
  const userRef = doc(db, 'users', user.uid);
  const wsRef = doc(db, 'workspaces', workspaceId);

  try {
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: clampStr(user.displayName, 120, 'AJA Member'),
        email: clampStr(user.email ?? 'member@ajarealestate.in', 200),
        photoURL: clampStr(user.photoURL ?? '', 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }

  try {
    const wsSnap = await getDoc(wsRef);
    if (!wsSnap.exists()) {
      await setDoc(wsRef, {
        ownerId: user.uid,
        name: clampStr(`${user.displayName ?? 'AJA'} Workspace`, 100, 'AJA Real Estate'),
        activeRoleLabel: activeRole,
        ccCommissionPercent: 0,
        emailEnabled: Boolean(prefs.emailEnabled),
        smsEnabled: Boolean(prefs.smsEnabled),
        whatsappConsent: Boolean(prefs.whatsappConsent),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}`);
  }

  return workspaceId;
}

export async function fetchCloudWorkspaceCounts(user: User): Promise<CloudWorkspaceCounts> {
  const workspaceId = `ws_${sanitizeId(user.uid, 'owner')}`;
  const countSub = async (sub: string): Promise<number> => {
    const path = `workspaces/${workspaceId}/${sub}`;
    try {
      const q = query(
        collection(db, 'workspaces', workspaceId, sub),
        where('ownerId', '==', user.uid),
        limit(50)
      );
      const snap = await getDocs(q);
      return snap.size;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  };

  const [ventures, leads, bookings, payments, commissions, auditLogs] = await Promise.all([
    countSub('ventures'),
    countSub('leads'),
    countSub('bookings'),
    countSub('payments'),
    countSub('commissions'),
    countSub('auditLogs'),
  ]);

  return { ventures, leads, bookings, payments, commissions, auditLogs };
}

export interface CloudPulledData {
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
  counts: CloudWorkspaceCounts;
}

export async function pullCloudWorkspaceData(user: User): Promise<CloudPulledData> {
  const workspaceId = `ws_${sanitizeId(user.uid, 'owner')}`;
  const loadSub = async (sub: string) => {
    const path = `workspaces/${workspaceId}/${sub}`;
    try {
      const q = query(
        collection(db, 'workspaces', workspaceId, sub),
        where('ownerId', '==', user.uid),
        limit(50)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  };

  const [ventures, leadsDocs, bookings, payments, commissions, auditDocs] = await Promise.all([
    loadSub('ventures'),
    loadSub('leads'),
    loadSub('bookings'),
    loadSub('payments'),
    loadSub('commissions'),
    loadSub('auditLogs'),
  ]);

  const leads = leadsDocs.map(({ data }) => ({
    leadId: String(data.leadId ?? ''),
    customerName: String(data.customerName ?? 'Prospect'),
    mobile: String(data.mobile ?? ''),
    email: data.email ? String(data.email) : undefined,
    ventureId: String(data.ventureId ?? ''),
    plotNumber: data.plotNumber ? String(data.plotNumber) : undefined,
    budget: Number(data.budget ?? 0),
    source: (data.source as Lead['source']) ?? 'WEBSITE',
    status: (data.status as Lead['status']) ?? 'NEW',
    notes: data.notes ? String(data.notes) : undefined,
  }));

  const auditLogs = auditDocs.map(({ id, data }) => ({
    id,
    action: String(data.action ?? 'EVENT'),
    entityRef: String(data.entityRef ?? ''),
    details: String(data.details ?? ''),
    actorName: String(data.actorName ?? 'User'),
  }));

  return {
    leads,
    auditLogs,
    counts: {
      ventures: ventures.length,
      leads: leadsDocs.length,
      bookings: bookings.length,
      payments: payments.length,
      commissions: commissions.length,
      auditLogs: auditDocs.length,
    },
  };
}

export async function pushSnapshotToCloud(
  user: User,
  payload: {
    activeRole: UserRole;
    isTrustedAdmin?: boolean;
    prefs: CommChannelPrefs;
    ventures: Venture[];
    leads: Lead[];
    bookings: Booking[];
    payments: Payment[];
    commissions: CommissionEntry[];
    auditLogs: AuditLog[];
  }
): Promise<CloudWorkspaceCounts> {
  const workspaceId = await ensureUserAndWorkspace(user, payload.activeRole, payload.prefs);
  const path = `workspaces/${workspaceId}`;
  const allowPrivilegedSync = Boolean(payload.isTrustedAdmin);

  try {
    const getExistingIds = async (sub: string): Promise<Set<string>> => {
      const q = query(
        collection(db, 'workspaces', workspaceId, sub),
        where('ownerId', '==', user.uid),
        limit(50)
      );
      const snap = await getDocs(q);
      return new Set(snap.docs.map((d) => d.id));
    };

    const [
      existingVentures,
      existingLeads,
      existingBookings,
      existingPayments,
      existingComms,
      existingAudits,
    ] = await Promise.all([
      getExistingIds('ventures'),
      getExistingIds('leads'),
      getExistingIds('bookings'),
      getExistingIds('payments'),
      getExistingIds('commissions'),
      getExistingIds('auditLogs'),
    ]);

    const batch = writeBatch(db);
    const now = serverTimestamp();
    let writesQueued = 0;

    // Only trusted verified admins may write venture master records from the client
    if (allowPrivilegedSync) {
      payload.ventures.slice(0, 8).forEach((v) => {
        const id = sanitizeId(v.ventureCode);
        if (existingVentures.has(id)) return;
        batch.set(doc(db, 'workspaces', workspaceId, 'ventures', id), {
          ownerId: user.uid,
          ventureCode: sanitizeId(v.ventureCode).slice(0, 32),
          name: clampStr(v.name, 120, 'Venture'),
          location: clampStr(v.location, 160, 'Andhra Pradesh'),
          district: clampStr(v.district, 80, 'Guntur'),
          reraNumber: clampStr(v.reraNumber, 64, 'RERA-REF'),
          totalAcres: Math.max(1, Math.min(10000, Number(v.totalAcres) || 10)),
          pricePerSqYd: Math.max(100, Math.min(500000, Number(v.pricePerSqYd) || 15000)),
          defaultRateColumn: v.defaultRateColumn,
          status: v.status,
          createdAt: now,
          updatedAt: now,
        });
        existingVentures.add(id);
        writesQueued++;
      });
    }

    payload.leads.slice(0, 8).forEach((l) => {
      const id = sanitizeId(l.leadId);
      if (existingLeads.has(id)) return;
      batch.set(doc(db, 'workspaces', workspaceId, 'leads', id), {
        ownerId: user.uid,
        leadId: sanitizeId(l.leadId).slice(0, 40),
        customerName: clampStr(l.customerName, 120, 'Prospect'),
        mobile: clampStr(l.mobile, 24, '9848000000'),
        email: clampStr(l.email, 200),
        ventureId: sanitizeId(l.ventureId).slice(0, 64),
        plotNumber: clampStr(l.plotNumber, 32),
        budget: Math.max(0, Math.min(1000000000, Number(l.budget) || 0)),
        source: l.source,
        status: l.status,
        notes: clampStr(l.notes, 500),
        createdAt: now,
        updatedAt: now,
      });
      existingLeads.add(id);
      writesQueued++;
    });

    // Non-admin browsers may only submit PENDING_APPROVAL bookings with collectedAmount == 0
    // (booking confirmations and ownership changes require trusted backend authorization).
    payload.bookings
      .filter((b) => b.status === 'PENDING_APPROVAL')
      .slice(0, 8)
      .forEach((b) => {
        const id = sanitizeId(b.bookingId);
        if (existingBookings.has(id)) return;
        const agreementAmount = Math.max(1, Number(b.agreementAmount) || 1);
        batch.set(doc(db, 'workspaces', workspaceId, 'bookings', id), {
          ownerId: user.uid,
          bookingId: sanitizeId(b.bookingId).slice(0, 40),
          ventureId: sanitizeId(b.ventureId).slice(0, 64),
          plotNumber: clampStr(b.plotNumber, 32, 'A-01'),
          customerName: clampStr(b.customerName, 120, 'Buyer'),
          agentMemberId: sanitizeId(b.agentMemberId).slice(0, 32),
          areaSqYd: Math.max(1, Math.min(100000, Number(b.areaSqYd) || 183)),
          rateColumn: b.rateColumn,
          agreementAmount,
          collectedAmount: 0,
          status: 'PENDING_APPROVAL',
          createdAt: now,
          updatedAt: now,
        });
        existingBookings.add(id);
        writesQueued++;
      });

    // Browsers may only submit PENDING payment claims; payment verification, rejections,
    // and commission ledger entries are strictly restricted to trusted backend Admin SDK writes.
    payload.payments
      .filter((p) => p.status === 'PENDING')
      .slice(0, 8)
      .forEach((p) => {
        const id = sanitizeId(p.paymentId);
        if (existingPayments.has(id)) return;
        batch.set(doc(db, 'workspaces', workspaceId, 'payments', id), {
          ownerId: user.uid,
          paymentId: sanitizeId(p.paymentId).slice(0, 40),
          bookingId: sanitizeId(p.bookingId).slice(0, 40),
          customerName: clampStr(p.customerName, 120, 'Buyer'),
          amount: Math.max(1, Math.min(500000000, Number(p.amount) || 1)),
          method: p.method,
          reference: clampStr(p.reference, 64, 'REF-001'),
          status: 'PENDING',
          createdAt: now,
          updatedAt: now,
        });
        existingPayments.add(id);
        writesQueued++;
      });

    // Commission entries are intentionally NOT written from browser clients.
    // firestore.rules enforces backend-only writes for commissions, commissionLedger,
    // walletTransactions, settlements, and payouts (with CC strictly 0% / excluded).

    // Only non-privileged client operational audit logs may be created from the browser.
    // Security-critical and financial audit events are strictly backend-generated.
    payload.auditLogs
      .filter((a) => isAllowedClientAuditAction(a.action))
      .slice(0, 6)
      .forEach((a) => {
        const id = sanitizeId(a.id);
        if (existingAudits.has(id)) return;
        batch.set(doc(db, 'workspaces', workspaceId, 'auditLogs', id), {
          ownerId: user.uid,
          actorUid: user.uid,
          source: 'CLIENT_APP',
          action: clampStr(a.action, 64, 'EVENT'),
          entityRef: clampStr(a.entityRef, 64, 'REF'),
          details: clampStr(a.details, 500, 'Synced to cloud'),
          actorName: clampStr(a.actorName, 120, 'User'),
          createdAt: now,
        });
        existingAudits.add(id);
        writesQueued++;
      });

    if (writesQueued > 0) {
      await batch.commit();
    }

    return {
      ventures: existingVentures.size,
      leads: existingLeads.size,
      bookings: existingBookings.size,
      payments: existingPayments.size,
      commissions: existingComms.size,
      auditLogs: existingAudits.size,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
