import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Lead, UserRole } from '../types/aja';
import { auth } from '../lib/firebase';
import {
  OrgActorContext,
  appendOrgClientAuditLog,
  createOrgCustomer,
  isOrgRoleStaff,
  mergeCloudAndLocalRecords,
  queryOrgCollection,
  resolveAuthorizedOrgWorkspace,
  updateOrgCustomerProfile,
} from '../lib/orgFirestoreSync';
import { fetchTrustedUserRole } from '../lib/roleAuthorization';
import {
  AgentAvailabilityConfig,
  AllocationMode,
  CommunicationDispatchResult,
  CommunicationPreference,
  CrmAuditRecord,
  CRMImportJob,
  CrmLeadMeta,
  CrmLeadSource,
  CRMNotification,
  CrmNotificationType,
  CrmPipelineStage,
  CrmSlaConfig,
  Customer,
  CustomerClassification,
  CustomerInteractionRecord,
  CustomerInteractionType,
  EnrichedCrmLead,
  FollowUpCategory,
  FollowUpRecord,
  LeadAssignmentRecord,
  LeadPriorityLevel,
  LeadSubmissionState,
  PurchasePurpose,
  PurchaseTimeframe,
  PaymentPreference,
  SiteVisitOutcome,
  SiteVisitRecord,
  SiteVisitStatus,
} from '../types/crm';
import { useAjaStore } from './AjaStoreContext';
import { useFirebaseAuth } from './FirebaseAuthContext';
import {
  mapCrmSourceToFirestoreLeadSource,
  mapCrmStageToFirestoreLeadStatus,
  mapFirestoreLeadSourceToCrmSource,
  mapFirestoreLeadStatusToCrmStage,
} from '../lib/crm/crmFirestoreConfig';
import {
  buildLeadIdempotencyKey,
  normalizeEmail,
  normalizePhone,
  validateCustomerInput,
  validateLeadCaptureInput,
} from '../lib/crm/crmValidation';
import { DEFAULT_CRM_SLA_CONFIG, validateStageTransition } from '../lib/crm/crmPipeline';
import { executeLeadAssignment } from '../lib/crm/crmAssignment';
import {
  CRM_COMMUNICATION_TEMPLATES,
  getCommunicationAdapter,
  renderCommunicationTemplate,
} from '../lib/crm/crmCommunications';
import { detectSiteVisitConflicts, recommendNextFollowUpDays } from '../lib/crm/crmSiteVisits';
import { getCrmCapabilities } from '../lib/crm/crmPermissions';

const CRM_STORAGE_KEY = 'aja_crm_state_v1';

/**
 * Subcollections modeled in Chapter 6 (`crmFirestoreConfig.ts`) that do NOT yet
 * have `match` blocks in `firestore.rules` (they hit default-deny `allow read, write: if false`).
 * We explicitly document them as blocked rather than weakening `firestore.rules`.
 */
export const CRM_BLOCKED_SUBCOLLECTIONS = [
  'leadAssignments',
  'followUps',
  'siteVisits',
  'customerInteractions',
] as const;

export type CrmOrgSyncMode =
  | 'LOCAL_DEMO'
  | 'ORG_FIRESTORE'
  | 'ORG_OFFLINE_FALLBACK'
  | 'RESTRICTED';

export interface CrmOrgSyncState {
  mode: CrmOrgSyncMode;
  workspaceId: string | null;
  actorUid: string | null;
  role: UserRole | null;
  syncing: boolean;
  offline: boolean;
  lastSyncedAt: string | null;
  error: string | null;
  conflictIds: string[];
  localOnlyCustomerCount: number;
  blockedSubcollections: readonly string[];
}

export const INITIAL_CRM_ORG_SYNC_STATE: CrmOrgSyncState = {
  mode: 'LOCAL_DEMO',
  workspaceId: null,
  actorUid: null,
  role: null,
  syncing: false,
  offline: false,
  lastSyncedAt: null,
  error: null,
  conflictIds: [],
  localOnlyCustomerCount: 0,
  blockedSubcollections: CRM_BLOCKED_SUBCOLLECTIONS,
};

export function canUpdateOrgCustomerInFirestore(mode: CrmOrgSyncMode, role: UserRole): boolean {
  if (mode === 'LOCAL_DEMO') return true;
  if (mode !== 'ORG_FIRESTORE') return false;
  return role === 'CHAIRMAN' || role === 'SENIOR_MANAGEMENT' || role === 'MANAGER';
}

export function isDuplicateCustomerInCrm(
  customers: Customer[],
  candidate: { customerId?: string; mobile: string; email?: string }
): boolean {
  const normMobile = normalizePhone(candidate.mobile);
  const normEmail = normalizeEmail(candidate.email ?? '');
  return customers.some(
    (c) =>
      (candidate.customerId && c.customerId === candidate.customerId) ||
      (normMobile.length >= 10 && c.normalizedMobile === normMobile) ||
      (normEmail.length > 0 && c.normalizedEmail === normEmail)
  );
}

export function mapOrgDocsToCustomers(
  rawDocs: Array<{ id: string; data: Record<string, unknown> }>,
  workspaceId: string
): Customer[] {
  return rawDocs.map(({ id, data }) => {
    const mobile = String(data.mobile ?? '');
    const email = String(data.email ?? '');
    const customerId = String(data.customerId ?? id);
    const createdAt = String(data.createdAt ?? '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    const updatedAt = String(data.updatedAt ?? '').slice(0, 10) || createdAt;
    return {
      id,
      customerId,
      workspaceId,
      fullName: String(data.fullName ?? 'Customer'),
      mobile,
      normalizedMobile: normalizePhone(mobile),
      email,
      normalizedEmail: normalizeEmail(email),
      preferredLanguage: 'Telugu / English',
      city: String(data.city ?? 'Amaravati'),
      district: String(data.district ?? 'Guntur'),
      communicationPreference: 'PHONE',
      requirements: {
        propertyCategory: 'Residential Villa Plots',
        preferredLocation: 'Andhra Pradesh',
        budgetMin: 0,
        budgetMax: 0,
        paymentPreference: 'FLEXIBLE',
        purchasePurpose: 'SELF_USE',
        purchaseTimeframe: 'EXPLORING',
      },
      classification: 'NEW',
      assignedAgentId: data.assignedAgentUid ? String(data.assignedAgentUid) : null,
      assignedManagerId: data.managerUid ? String(data.managerUid) : null,
      linkedLeadIds: [],
      linkedBookingIds: [],
      documents: [],
      consent: {
        customerId,
        marketingOptIn: true,
        phoneAllowed: true,
        whatsappAllowed: true,
        smsAllowed: true,
        emailAllowed: Boolean(email),
        preferredChannel: 'PHONE',
        consentCapturedAt: createdAt,
        consentSource: 'ORG_FIRESTORE',
        updatedBy: 'Organization Sync',
        updatedAt,
      },
      tags: [],
      version: 1,
      archived: false,
      createdAt,
      updatedAt,
    };
  });
}

export function applyOrgCustomersToCrmState(
  prevCrm: PersistedCrmState,
  cloudCustomers: Customer[]
): {
  nextState: PersistedCrmState;
  conflictIds: string[];
  localOnlyCustomerCount: number;
} {
  const merged = mergeCloudAndLocalRecords(
    cloudCustomers,
    prevCrm.customers,
    (c) => c.customerId
  );
  return {
    nextState: {
      ...prevCrm,
      customers: cloudCustomers,
    },
    conflictIds: merged.conflictIds,
    localOnlyCustomerCount: merged.localOnlyIds.length,
  };
}

interface PersistedCrmState {
  customers: Customer[];
  leadMetaByLeadId: Record<string, CrmLeadMeta>;
  assignments: LeadAssignmentRecord[];
  availabilityByMemberId: Record<string, AgentAvailabilityConfig>;
  followUps: FollowUpRecord[];
  siteVisits: SiteVisitRecord[];
  interactions: CustomerInteractionRecord[];
  auditLogs: CrmAuditRecord[];
  crmNotifications: CRMNotification[];
  importJobs: CRMImportJob[];
  slaConfig: CrmSlaConfig;
}

export interface CrmActionResult<T = unknown> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface CrmContextValue {
  customers: Customer[];
  enrichedLeads: EnrichedCrmLead[];
  assignments: LeadAssignmentRecord[];
  availabilityByMemberId: Record<string, AgentAvailabilityConfig>;
  followUps: FollowUpRecord[];
  siteVisits: SiteVisitRecord[];
  interactions: CustomerInteractionRecord[];
  crmAuditLogs: CrmAuditRecord[];
  crmNotifications: CRMNotification[];
  importJobs: CRMImportJob[];
  slaConfig: CrmSlaConfig;
  customerSelfId: string;
  crmOrgSyncState: CrmOrgSyncState;
  refreshCrmOrgWorkspace: () => Promise<void>;

  // 6.2 Customer management
  createCustomer: (input: {
    fullName: string;
    mobile: string;
    alternateMobile?: string;
    email: string;
    preferredLanguage: string;
    city: string;
    district: string;
    communicationPreference: CommunicationPreference;
    interestedVentureId?: string;
    interestedPlotNumber?: string;
    propertyCategory?: string;
    preferredLocation?: string;
    plotSizeSqYdMin?: number;
    plotSizeSqYdMax?: number;
    budgetMin?: number;
    budgetMax?: number;
    paymentPreference?: PaymentPreference;
    purchasePurpose?: PurchasePurpose;
    purchaseTimeframe?: PurchaseTimeframe;
    classification?: CustomerClassification;
    assignedAgentId?: string | null;
    marketingOptIn?: boolean;
  }) => CrmActionResult<Customer>;
  updateCustomerProfile: (
    customerId: string,
    patch: Partial<Pick<Customer, 'fullName' | 'mobile' | 'alternateMobile' | 'email' | 'preferredLanguage' | 'city' | 'district' | 'communicationPreference' | 'classification' | 'requirements' | 'tags'>>
  ) => CrmActionResult<Customer>;
  updateCustomerConsent: (
    customerId: string,
    patch: Partial<Pick<Customer['consent'], 'marketingOptIn' | 'phoneAllowed' | 'whatsappAllowed' | 'smsAllowed' | 'emailAllowed' | 'preferredChannel'>>
  ) => CrmActionResult;
  addCustomerDocumentMeta: (customerId: string, label: string, fileName: string, mimeType: string) => CrmActionResult;
  archiveCustomer: (customerId: string, reason: string) => CrmActionResult;
  restoreCustomer: (customerId: string, reason: string) => CrmActionResult;

  // 6.3 Lead capture
  captureCrmLead: (input: {
    customerName: string;
    mobile: string;
    email: string;
    ventureId: string;
    plotNumber?: string;
    budget: number;
    crmSource: CrmLeadSource;
    requirementSummary: string;
    notes: string;
    purchaseTimeframe?: PurchaseTimeframe;
    assignedAgentId?: string;
    referralSourceType?: 'AGENT_REFERRAL' | 'CUSTOMER_REFERRAL' | 'NONE';
    referrerId?: string;
    referrerName?: string;
    customerId?: string;
    submissionState?: LeadSubmissionState;
  }) => CrmActionResult<EnrichedCrmLead>;
  addLeadAttachmentMeta: (leadId: string, label: string, fileName: string) => CrmActionResult;
  setLeadPriorityOverride: (leadId: string, priority: LeadPriorityLevel | undefined) => CrmActionResult;

  // 6.4 Assignment & availability
  assignLeadToAgent: (input: {
    leadId: string;
    targetAgentId: string;
    mode: AllocationMode;
    reason: string;
    notes?: string;
  }) => CrmActionResult<LeadAssignmentRecord>;
  approvePendingAssignment: (assignmentId: string, approve: boolean) => CrmActionResult;
  updateAgentAvailability: (memberId: string, patch: Partial<Pick<AgentAvailabilityConfig, 'availableForLeads' | 'maxActiveLeads'>>) => CrmActionResult;

  // 6.5 Sales pipeline (shared by BOTH drag-and-drop and dropdown/buttons)
  transitionLeadStage: (input: {
    leadId: string;
    targetStage: CrmPipelineStage;
    via: 'STAGE_ACTION' | 'DRAG_AND_DROP';
    lostReason?: string;
    convertedBookingId?: string;
    reopenReason?: string;
  }) => CrmActionResult;
  updateSlaConfig: (patch: Partial<Pick<CrmSlaConfig, 'firstContactHours' | 'unassignedHours' | 'stageStaleDays' | 'overdueFollowUpGraceHours'>>) => CrmActionResult;

  // 6.6 Follow-ups & communications
  scheduleFollowUp: (input: {
    customerId: string;
    leadId: string;
    ownerAgentId: string;
    category: FollowUpCategory;
    scheduledDate: string;
    scheduledTime: string;
    priority: LeadPriorityLevel;
    notes: string;
  }) => CrmActionResult<FollowUpRecord>;
  rescheduleFollowUp: (followUpId: string, nextDate: string, nextTime: string, reason: string) => CrmActionResult;
  completeFollowUp: (followUpId: string, outcome: string, nextActionRecommendation?: string) => CrmActionResult;
  cancelFollowUp: (followUpId: string, reason: string) => CrmActionResult;
  attemptExternalTemplateDispatch: (input: {
    customerId: string;
    templateId: string;
    variables: Record<string, string>;
  }) => CommunicationDispatchResult;

  // 6.7 Site visits
  scheduleSiteVisit: (input: {
    customerId: string;
    leadId?: string;
    ventureId: string;
    plotNumber?: string;
    assignedAgentId: string;
    visitDate: string;
    visitTime: string;
    meetingPoint: string;
    instructions: string;
  }) => CrmActionResult<SiteVisitRecord>;
  updateSiteVisitStatus: (input: {
    visitId: string;
    status: SiteVisitStatus;
    visitDate?: string;
    visitTime?: string;
    cancellationReason?: string;
    customerConfirmed?: boolean;
    reminderNoted?: boolean;
    feedback?: string;
    interestRating?: 1 | 2 | 3 | 4 | 5;
    outcome?: SiteVisitOutcome;
    autoCreateNextFollowUp?: boolean;
  }) => CrmActionResult<SiteVisitRecord>;

  // 6.8 Interactions & notes
  logCustomerInteraction: (input: {
    customerId: string;
    leadId?: string;
    type: CustomerInteractionType;
    summary: string;
    internalNotes?: string;
    customerVisibleNote?: string;
    customerVisibleAuthorized?: boolean;
    attachmentRefs?: string[];
  }) => CrmActionResult<CustomerInteractionRecord>;

  // Notifications & CSV Imports
  markCrmNotificationRead: (id: string) => void;
  markAllCrmNotificationsRead: () => void;
  executeConfirmedCsvImport: (input: {
    entityType: 'CUSTOMER' | 'LEAD';
    fileName: string;
    fieldMapping: Record<string, string>;
    rowsToImport: Record<string, string>[];
    totalRows: number;
    skippedDuplicateRows: number;
    errorRows: number;
  }) => CrmActionResult<CRMImportJob>;
  resetCrmState: () => void;
}

const CrmContext = createContext<CrmContextValue | null>(null);

function deriveInitialCrmState(existingLeads: Lead[], existingBookings: { bookingId: string; customerName: string; customerMobile: string }[]): PersistedCrmState {
  // Deterministically hydrate linked customer profiles ONLY from existing workspace leads —
  // never invent extra customers, fake site visits, fake follow-ups, or fake performance metrics.
  const customers: Customer[] = [];
  const leadMetaByLeadId: Record<string, CrmLeadMeta> = {};
  const interactions: CustomerInteractionRecord[] = [];
  const phoneToCustomerId = new Map<string, string>();

  existingLeads.forEach((lead, index) => {
    const normPhone = normalizePhone(lead.mobile);
    const normEmail = normalizeEmail(lead.email);
    let customerId = phoneToCustomerId.get(normPhone);

    const matchingBookings = existingBookings
      .filter((b) => normalizePhone(b.customerMobile) === normPhone)
      .map((b) => b.bookingId);

    if (!customerId) {
      customerId = `CUST-${String(1001 + customers.length).padStart(4, '0')}`;
      phoneToCustomerId.set(normPhone, customerId);
      const classification: CustomerClassification =
        lead.status === 'CONVERTED'
          ? 'CONVERTED'
          : lead.status === 'SITE_VISIT'
          ? 'QUALIFIED'
          : lead.status === 'CONTACTED'
          ? 'ACTIVE'
          : 'NEW';

      customers.push({
        id: `cust-${lead.id}`,
        customerId,
        workspaceId: 'ws_local',
        fullName: lead.customerName,
        mobile: lead.mobile,
        normalizedMobile: normPhone,
        email: lead.email,
        normalizedEmail: normEmail,
        preferredLanguage: 'Telugu / English',
        city: 'Amaravati',
        district: 'Guntur',
        communicationPreference: 'PHONE',
        requirements: {
          interestedVentureId: lead.ventureId,
          interestedPlotNumber: lead.plotNumber,
          propertyCategory: 'Residential Villa Plots',
          preferredLocation: 'Andhra Pradesh',
          budgetMin: Math.max(0, Math.round(lead.budget * 0.85)),
          budgetMax: lead.budget,
          paymentPreference: 'FLEXIBLE',
          purchasePurpose: 'SELF_USE',
          purchaseTimeframe: lead.status === 'SITE_VISIT' ? 'SHORT_1_3_MONTHS' : 'MEDIUM_3_6_MONTHS',
        },
        classification,
        assignedAgentId: lead.assignedAgentId || null,
        assignedManagerId: 'AJA000006',
        linkedLeadIds: [lead.leadId],
        linkedBookingIds: matchingBookings,
        documents: [],
        consent: {
          customerId,
          marketingOptIn: true,
          phoneAllowed: true,
          whatsappAllowed: true,
          smsAllowed: true,
          emailAllowed: Boolean(normEmail),
          preferredChannel: 'PHONE',
          consentCapturedAt: lead.createdAt,
          consentSource: lead.source,
          updatedBy: 'System Migration',
          updatedAt: lead.createdAt,
        },
        tags: [],
        version: 1,
        archived: false,
        createdAt: lead.createdAt,
        updatedAt: lead.createdAt,
      });
    } else {
      const existing = customers.find((c) => c.customerId === customerId);
      if (existing && !existing.linkedLeadIds.includes(lead.leadId)) {
        existing.linkedLeadIds.push(lead.leadId);
      }
    }

    const crmStage = mapFirestoreLeadStatusToCrmStage(lead.status);
    const crmSource = mapFirestoreLeadSourceToCrmSource(lead.source);

    leadMetaByLeadId[lead.leadId] = {
      leadId: lead.leadId,
      customerId,
      crmSource,
      crmStage,
      stageEnteredAt: lead.createdAt,
      firstContactedAt: crmStage !== 'NEW' ? lead.createdAt : undefined,
      stageHistory: [
        {
          fromStage: null,
          toStage: crmStage,
          changedByMemberId: lead.assignedAgentId || 'SYSTEM',
          changedByName: 'CRM Workspace Sync',
          changedByRole: 'CHAIRMAN',
          changedAt: lead.createdAt,
          via: 'SYSTEM_INIT',
        },
      ],
      requirementSummary: lead.notes || 'Standard venture enquiry',
      budgetMax: lead.budget,
      purchaseTimeframe: crmStage === 'SITE_VISIT_SCHEDULED' ? 'SHORT_1_3_MONTHS' : 'MEDIUM_3_6_MONTHS',
      convertedBookingId: matchingBookings[0],
      referralAttribution: {
        sourceType: crmSource === 'CUSTOMER_REFERRAL' ? 'CUSTOMER_REFERRAL' : 'NONE',
        commissionEntitlementAssumed: false,
      },
      submissionState: 'LOCAL_QUEUE_ONLY',
      idempotencyKey: buildLeadIdempotencyKey({
        mobile: lead.mobile,
        ventureId: lead.ventureId,
        plotNumber: lead.plotNumber,
        crmSource,
        dateKey: lead.createdAt,
      }),
      attachments: [],
      assignedManagerId: 'AJA000006',
      version: 1,
      updatedAt: lead.createdAt,
    };

    interactions.push({
      id: `int-init-${index + 1}`,
      interactionId: `INT-${String(1001 + index).padStart(4, '0')}`,
      customerId,
      leadId: lead.leadId,
      relatedEntityType: 'LEAD',
      relatedEntityRef: lead.leadId,
      type: 'ENQUIRY_RECEIVED',
      actorMemberId: lead.assignedAgentId || 'SYSTEM',
      actorName: lead.customerName,
      actorRole: 'CUSTOMER',
      summary: `Enquiry ${lead.leadId} linked to customer profile ${customerId}.`,
      timestamp: `${lead.createdAt}T09:00:00.000Z`,
      immutable: true,
    });
  });

  return {
    customers,
    leadMetaByLeadId,
    assignments: [],
    availabilityByMemberId: {},
    followUps: [],
    siteVisits: [],
    interactions,
    auditLogs: [],
    crmNotifications: [],
    importJobs: [],
    slaConfig: DEFAULT_CRM_SLA_CONFIG,
  };
}

function loadInitialCrmState(
  leads: Lead[],
  bookings: { bookingId: string; customerName: string; customerMobile: string }[]
): PersistedCrmState {
  try {
    const raw = localStorage.getItem(CRM_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedCrmState>;
      if (Array.isArray(parsed.customers) && parsed.leadMetaByLeadId) {
        return {
          customers: parsed.customers,
          leadMetaByLeadId: parsed.leadMetaByLeadId,
          assignments: parsed.assignments ?? [],
          availabilityByMemberId: parsed.availabilityByMemberId ?? {},
          followUps: parsed.followUps ?? [],
          siteVisits: parsed.siteVisits ?? [],
          interactions: parsed.interactions ?? [],
          auditLogs: parsed.auditLogs ?? [],
          crmNotifications: parsed.crmNotifications ?? [],
          importJobs: parsed.importJobs ?? [],
          slaConfig: parsed.slaConfig ?? DEFAULT_CRM_SLA_CONFIG,
        };
      }
    }
  } catch {
    // ignore storage read error
  }
  return deriveInitialCrmState(leads, bookings);
}

export function CrmProvider({ children }: { children: React.ReactNode }) {
  const store = useAjaStore();
  const { user } = useFirebaseAuth();

  const [crm, setCrm] = useState<PersistedCrmState>(() =>
    loadInitialCrmState(store.leads, store.bookings)
  );
  const [crmOrgSyncState, setCrmOrgSyncState] = useState<CrmOrgSyncState>(
    INITIAL_CRM_ORG_SYNC_STATE
  );
  const crmActorRef = useRef<OrgActorContext | null>(null);

  const loadCrmOrgWorkspace = useCallback(async (actor: OrgActorContext) => {
    const wsRes = resolveAuthorizedOrgWorkspace(actor);
    if (!wsRes.ok || !wsRes.data) {
      setCrmOrgSyncState({
        ...INITIAL_CRM_ORG_SYNC_STATE,
        mode: 'RESTRICTED',
        actorUid: actor.uid,
        role: actor.resolvedRole.role,
        error: wsRes.message ?? 'Organization CRM access restricted.',
      });
      setCrm((prev) => ({
        ...prev,
        customers: [],
        leadMetaByLeadId: {},
        assignments: [],
        followUps: [],
        siteVisits: [],
        interactions: [],
        auditLogs: [],
      }));
      return;
    }

    const workspaceId = wsRes.data;
    setCrmOrgSyncState((prev) => ({
      ...prev,
      mode: 'ORG_FIRESTORE',
      workspaceId,
      actorUid: actor.uid,
      role: actor.resolvedRole.role,
      syncing: true,
      offline: false,
      error: null,
    }));

    const custRes = await queryOrgCollection<Record<string, unknown>>(actor, 'customers');
    if (!custRes.ok) {
      const isOffline = custRes.code === 'OFFLINE_UNAVAILABLE';
      setCrmOrgSyncState((prev) => ({
        ...prev,
        mode: isOffline ? 'ORG_OFFLINE_FALLBACK' : 'RESTRICTED',
        syncing: false,
        offline: isOffline,
        error: custRes.message ?? 'Unable to load organization customers.',
      }));
      return;
    }

    const cloudCustomers = mapOrgDocsToCustomers(custRes.data ?? [], workspaceId);
    setCrm((prev) => {
      const applied = applyOrgCustomersToCrmState(prev, cloudCustomers);
      const isStaff = isOrgRoleStaff(actor.resolvedRole.role);
      setCrmOrgSyncState((syncPrev) => ({
        ...syncPrev,
        mode: 'ORG_FIRESTORE',
        syncing: false,
        offline: false,
        lastSyncedAt: new Date().toLocaleTimeString(),
        error: null,
        conflictIds: applied.conflictIds,
        localOnlyCustomerCount: applied.localOnlyCustomerCount,
      }));
      return isStaff
        ? applied.nextState
        : {
            ...applied.nextState,
            assignments: [],
            followUps: [],
            siteVisits: [],
            interactions: [],
            auditLogs: [],
          };
    });
  }, []);

  const refreshCrmOrgWorkspace = useCallback(async () => {
    if (!crmActorRef.current) return;
    await loadCrmOrgWorkspace(crmActorRef.current);
  }, [loadCrmOrgWorkspace]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        crmActorRef.current = null;
        setCrmOrgSyncState(INITIAL_CRM_ORG_SYNC_STATE);
        setCrm(loadInitialCrmState(store.leads, store.bookings));
        return;
      }
      try {
        const resolvedRole = await fetchTrustedUserRole(nextUser);
        const actor: OrgActorContext = {
          uid: nextUser.uid,
          emailVerified: nextUser.emailVerified,
          resolvedRole,
        };
        crmActorRef.current = actor;
        await loadCrmOrgWorkspace(actor);
      } catch (err) {
        crmActorRef.current = null;
        setCrmOrgSyncState({
          ...INITIAL_CRM_ORG_SYNC_STATE,
          mode: 'RESTRICTED',
          actorUid: nextUser.uid,
          error: err instanceof Error ? err.message : 'Unable to resolve organization CRM role.',
        });
      }
    });
    return unsub;
  }, [loadCrmOrgWorkspace, store.leads, store.bookings]);

  // Sync any newly created public/cloud leads from AjaStoreContext into CrmContext automatically
  useEffect(() => {
    const missingLeads = store.leads.filter((l) => !crm.leadMetaByLeadId[l.leadId]);
    if (missingLeads.length === 0) return;

    setCrm((prev) => {
      const nextCustomers = [...prev.customers];
      const nextMeta = { ...prev.leadMetaByLeadId };
      const nextInteractions = [...prev.interactions];

      for (const lead of missingLeads) {
        if (nextMeta[lead.leadId]) continue;
        const normPhone = normalizePhone(lead.mobile);
        const normEmail = normalizeEmail(lead.email);
        let customer = nextCustomers.find(
          (c) => (normPhone.length >= 10 && c.normalizedMobile === normPhone) || (normEmail && c.normalizedEmail === normEmail)
        );
        if (!customer) {
          const customerId = `CUST-${String(1001 + nextCustomers.length).padStart(4, '0')}`;
          customer = {
            id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            customerId,
            workspaceId: user ? `ws_${user.uid}` : 'ws_local',
            fullName: lead.customerName,
            mobile: lead.mobile,
            normalizedMobile: normPhone,
            email: lead.email,
            normalizedEmail: normEmail,
            preferredLanguage: 'Telugu / English',
            city: 'Amaravati',
            district: 'Guntur',
            communicationPreference: 'PHONE',
            requirements: {
              interestedVentureId: lead.ventureId,
              interestedPlotNumber: lead.plotNumber,
              propertyCategory: 'Residential Villa Plots',
              preferredLocation: 'Andhra Pradesh',
              budgetMin: 0,
              budgetMax: lead.budget,
              paymentPreference: 'FLEXIBLE',
              purchasePurpose: 'SELF_USE',
              purchaseTimeframe: 'EXPLORING',
            },
            classification: 'NEW',
            assignedAgentId: lead.assignedAgentId || null,
            assignedManagerId: 'AJA000006',
            linkedLeadIds: [lead.leadId],
            linkedBookingIds: [],
            documents: [],
            consent: {
              customerId,
              marketingOptIn: true,
              phoneAllowed: true,
              whatsappAllowed: true,
              smsAllowed: true,
              emailAllowed: Boolean(normEmail),
              preferredChannel: 'PHONE',
              consentCapturedAt: lead.createdAt,
              consentSource: lead.source,
              updatedBy: 'Enquiry Intake',
              updatedAt: lead.createdAt,
            },
            tags: [],
            version: 1,
            archived: false,
            createdAt: lead.createdAt,
            updatedAt: lead.createdAt,
          };
          nextCustomers.unshift(customer);
        } else if (!customer.linkedLeadIds.includes(lead.leadId)) {
          customer = { ...customer, linkedLeadIds: [...customer.linkedLeadIds, lead.leadId] };
          const idx = nextCustomers.findIndex((c) => c.customerId === customer!.customerId);
          if (idx >= 0) nextCustomers[idx] = customer;
        }

        const crmSource = mapFirestoreLeadSourceToCrmSource(lead.source);
        const crmStage = mapFirestoreLeadStatusToCrmStage(lead.status);
        nextMeta[lead.leadId] = {
          leadId: lead.leadId,
          customerId: customer.customerId,
          crmSource,
          crmStage,
          stageEnteredAt: lead.createdAt,
          stageHistory: [
            {
              fromStage: null,
              toStage: crmStage,
              changedByMemberId: lead.assignedAgentId || 'SYSTEM',
              changedByName: 'Enquiry Intake',
              changedByRole: 'CUSTOMER',
              changedAt: new Date().toISOString(),
              via: 'SYSTEM_INIT',
            },
          ],
          requirementSummary: lead.notes || 'Website / Public Enquiry',
          budgetMax: lead.budget,
          purchaseTimeframe: 'EXPLORING',
          referralAttribution: {
            sourceType: crmSource === 'CUSTOMER_REFERRAL' ? 'CUSTOMER_REFERRAL' : 'NONE',
            commissionEntitlementAssumed: false,
          },
          submissionState: user ? 'PENDING' : 'LOCAL_QUEUE_ONLY',
          idempotencyKey: buildLeadIdempotencyKey({
            mobile: lead.mobile,
            ventureId: lead.ventureId,
            plotNumber: lead.plotNumber,
            crmSource,
            dateKey: lead.createdAt,
          }),
          attachments: [],
          assignedManagerId: 'AJA000006',
          version: 1,
          updatedAt: new Date().toISOString(),
        };

        nextInteractions.unshift({
          id: `int-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          interactionId: `INT-${String(1001 + nextInteractions.length).padStart(4, '0')}`,
          customerId: customer.customerId,
          leadId: lead.leadId,
          relatedEntityType: 'LEAD',
          relatedEntityRef: lead.leadId,
          type: 'ENQUIRY_RECEIVED',
          actorMemberId: 'PUBLIC_PORTAL',
          actorName: lead.customerName,
          actorRole: 'CUSTOMER',
          summary: `Enquiry ${lead.leadId} captured via ${crmSource.replace(/_/g, ' ')}.`,
          timestamp: new Date().toISOString(),
          immutable: true,
        });
      }

      return {
        ...prev,
        customers: nextCustomers,
        leadMetaByLeadId: nextMeta,
        interactions: nextInteractions,
      };
    });
  }, [store.leads, crm.leadMetaByLeadId, user]);

  useEffect(() => {
    if (crmOrgSyncState.mode !== 'LOCAL_DEMO') return;
    try {
      localStorage.setItem(CRM_STORAGE_KEY, JSON.stringify(crm));
    } catch {
      // ignore storage quota errors
    }
  }, [crm, crmOrgSyncState.mode]);

  const currentActor = useMemo(() => {
    const m = store.members.find((mem) => mem.memberId === store.activeMemberId);
    return {
      memberId: store.activeMemberId,
      name: m?.name ?? store.activeRole,
      role: store.activeRole,
    };
  }, [store.members, store.activeMemberId, store.activeRole]);

  const enrichedLeads: EnrichedCrmLead[] = useMemo(() => {
    const custMap = new Map(crm.customers.map((c) => [c.customerId, c]));
    return store.leads.map((lead) => {
      const meta: CrmLeadMeta = crm.leadMetaByLeadId[lead.leadId] ?? {
        leadId: lead.leadId,
        customerId: crm.customers[0]?.customerId ?? 'CUST-1001',
        crmSource: mapFirestoreLeadSourceToCrmSource(lead.source),
        crmStage: mapFirestoreLeadStatusToCrmStage(lead.status),
        stageEnteredAt: lead.createdAt,
        stageHistory: [],
        requirementSummary: lead.notes,
        purchaseTimeframe: 'EXPLORING',
        referralAttribution: { sourceType: 'NONE', commissionEntitlementAssumed: false },
        submissionState: 'LOCAL_QUEUE_ONLY',
        idempotencyKey: `idem_${lead.leadId}`,
        attachments: [],
        assignedManagerId: null,
        version: 1,
        updatedAt: lead.createdAt,
      };
      return {
        ...lead,
        meta,
        customer: custMap.get(meta.customerId),
      };
    });
  }, [store.leads, crm.leadMetaByLeadId, crm.customers]);

  const customerSelfId = crm.customers[0]?.customerId ?? 'CUST-1001';

  const makeAudit = (
    action: string,
    targetType: CrmAuditRecord['targetType'],
    targetId: string,
    previousValue?: string,
    newValue?: string,
    reason?: string
  ): CrmAuditRecord => {
    const audit: CrmAuditRecord = {
      id: `crm-aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      auditId: `CRMAUD-${String(1001 + crm.auditLogs.length).padStart(4, '0')}`,
      actorMemberId: currentActor.memberId,
      actorName: currentActor.name,
      actorRole: currentActor.role,
      action,
      targetType,
      targetId,
      previousValue,
      newValue,
      reason,
      timestamp: new Date().toISOString(),
      immutable: true,
    };
    store.appendExternalAuditLog({
      action: `CRM_${action}`,
      entityRef: targetId,
      details: `${action} on ${targetType} ${targetId}${reason ? ` — Reason: ${reason}` : ''}`.slice(0, 480),
      actorName: currentActor.name,
    });
    return audit;
  };

  const makeNotif = (
    type: CrmNotificationType,
    recipientMemberId: string,
    title: string,
    message: string,
    relatedRef?: string
  ): CRMNotification => ({
    id: `crm-ntf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    notificationId: `NTF-${String(1001 + crm.crmNotifications.length).padStart(4, '0')}`,
    type,
    channel: 'IN_APP',
    externalDeliverySent: false,
    recipientMemberId,
    title,
    message,
    relatedRef,
    read: false,
    createdAt: new Date().toISOString(),
  });

  // ============================================================================
  // 6.2 Customer Profile Operations
  // ============================================================================

  const createCustomer: CrmContextValue['createCustomer'] = (input) => {
    if (store.activeRole === 'CUSTOMER') {
      return { ok: false, error: 'Customers cannot register other customer profiles.' };
    }
    const errors = validateCustomerInput({
      fullName: input.fullName,
      mobile: input.mobile,
      alternateMobile: input.alternateMobile,
      email: input.email,
      city: input.city,
      district: input.district,
      budgetMin: input.budgetMin,
      budgetMax: input.budgetMax,
    });
    const firstErr = Object.values(errors)[0];
    if (firstErr) return { ok: false, error: firstErr };

    if (
      crmOrgSyncState.mode !== 'LOCAL_DEMO' &&
      isDuplicateCustomerInCrm(crm.customers, { mobile: input.mobile, email: input.email })
    ) {
      return { ok: false, error: 'Duplicate customer detected (matching mobile or email already exists).' };
    }

    const nowIso = new Date().toISOString();
    const customerId = `CUST-${String(1001 + crm.customers.length).padStart(4, '0')}`;
    const customer: Customer = {
      id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      customerId,
      workspaceId: crmOrgSyncState.workspaceId ?? (user ? `ws_${user.uid}` : 'ws_local'),
      fullName: input.fullName.trim(),
      mobile: input.mobile.trim(),
      normalizedMobile: normalizePhone(input.mobile),
      alternateMobile: input.alternateMobile?.trim() || undefined,
      email: input.email.trim(),
      normalizedEmail: normalizeEmail(input.email),
      preferredLanguage: input.preferredLanguage.trim() || 'Telugu / English',
      city: input.city.trim(),
      district: input.district.trim(),
      communicationPreference: input.communicationPreference,
      requirements: {
        interestedVentureId: input.interestedVentureId,
        interestedPlotNumber: input.interestedPlotNumber?.trim() || undefined,
        propertyCategory: input.propertyCategory?.trim() || 'Residential Villa Plots',
        preferredLocation: input.preferredLocation?.trim() || input.city.trim(),
        plotSizeSqYdMin: input.plotSizeSqYdMin,
        plotSizeSqYdMax: input.plotSizeSqYdMax,
        budgetMin: Math.max(0, Number(input.budgetMin) || 0),
        budgetMax: Math.max(0, Number(input.budgetMax) || 0),
        paymentPreference: input.paymentPreference ?? 'FLEXIBLE',
        purchasePurpose: input.purchasePurpose ?? 'SELF_USE',
        purchaseTimeframe: input.purchaseTimeframe ?? 'MEDIUM_3_6_MONTHS',
      },
      classification: input.classification ?? 'NEW',
      assignedAgentId: input.assignedAgentId !== undefined ? input.assignedAgentId : store.activeRole === 'AGENT' ? store.activeMemberId : null,
      assignedManagerId: store.activeRole === 'MANAGER' ? store.activeMemberId : 'AJA000006',
      linkedLeadIds: [],
      linkedBookingIds: [],
      documents: [],
      consent: {
        customerId,
        marketingOptIn: input.marketingOptIn ?? true,
        phoneAllowed: true,
        whatsappAllowed: true,
        smsAllowed: true,
        emailAllowed: Boolean(input.email.trim()),
        preferredChannel: input.communicationPreference,
        consentCapturedAt: nowIso.slice(0, 10),
        consentSource: 'CRM_REGISTRATION',
        updatedBy: currentActor.name,
        updatedAt: nowIso.slice(0, 10),
      },
      tags: [],
      version: 1,
      archived: false,
      createdAt: nowIso.slice(0, 10),
      updatedAt: nowIso.slice(0, 10),
    };

    const interaction: CustomerInteractionRecord = {
      id: `int-${Date.now()}`,
      interactionId: `INT-${String(1001 + crm.interactions.length).padStart(4, '0')}`,
      customerId,
      relatedEntityType: 'CUSTOMER',
      relatedEntityRef: customerId,
      type: 'CUSTOMER_REGISTERED',
      actorMemberId: currentActor.memberId,
      actorName: currentActor.name,
      actorRole: currentActor.role,
      summary: `Registered customer profile ${customer.fullName} (${customerId}).`,
      timestamp: nowIso,
      immutable: true,
    };

    const audit = makeAudit('CUSTOMER_CREATED', 'CUSTOMER', customerId, undefined, customer.fullName);

    if (crmOrgSyncState.mode === 'ORG_FIRESTORE' && crmActorRef.current) {
      void createOrgCustomer(crmActorRef.current, {
        customerId: customer.customerId,
        fullName: customer.fullName,
        mobile: customer.mobile,
        email: customer.email || undefined,
      }).then((res) => {
        if (!res.ok) {
          setCrmOrgSyncState((prev) => ({
            ...prev,
            error: res.message ?? 'Could not save customer to organization Firestore.',
          }));
        }
      });
    }

    setCrm((prev) => ({
      ...prev,
      customers: [customer, ...prev.customers],
      interactions: [interaction, ...prev.interactions],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    return { ok: true, data: customer };
  };

  const updateCustomerProfile: CrmContextValue['updateCustomerProfile'] = (customerId, patch) => {
    const existing = crm.customers.find((c) => c.customerId === customerId);
    if (!existing) return { ok: false, error: 'Customer profile not found.' };
    if (store.activeRole === 'CUSTOMER' && customerId !== customerSelfId) {
      return { ok: false, error: 'Unauthorized customer profile edit.' };
    }
    if (
      crmOrgSyncState.mode === 'ORG_FIRESTORE' &&
      !canUpdateOrgCustomerInFirestore(crmOrgSyncState.mode, store.activeRole)
    ) {
      return {
        ok: false,
        error: `Role ${store.activeRole} is not permitted by Firestore rules to update organization customer profiles.`,
      };
    }

    if (crmOrgSyncState.mode === 'ORG_FIRESTORE' && crmActorRef.current) {
      void updateOrgCustomerProfile(crmActorRef.current, customerId, {
        fullName: patch.fullName,
        mobile: patch.mobile,
        email: patch.email,
      }).then((res) => {
        if (!res.ok) {
          setCrmOrgSyncState((prev) => ({
            ...prev,
            error: res.message ?? 'Could not update customer profile in organization Firestore.',
          }));
        }
      });
    }

    const updated: Customer = {
      ...existing,
      ...patch,
      normalizedMobile: patch.mobile ? normalizePhone(patch.mobile) : existing.normalizedMobile,
      normalizedEmail: patch.email !== undefined ? normalizeEmail(patch.email) : existing.normalizedEmail,
      requirements: patch.requirements ? { ...existing.requirements, ...patch.requirements } : existing.requirements,
      version: existing.version + 1,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    const audit = makeAudit(
      'CUSTOMER_UPDATED',
      'CUSTOMER',
      customerId,
      `v${existing.version} (${existing.classification})`,
      `v${updated.version} (${updated.classification})`
    );
    const interaction: CustomerInteractionRecord = {
      id: `int-${Date.now()}`,
      interactionId: `INT-${String(1001 + crm.interactions.length).padStart(4, '0')}`,
      customerId,
      relatedEntityType: 'CUSTOMER',
      relatedEntityRef: customerId,
      type: 'REQUIREMENT_UPDATED',
      actorMemberId: currentActor.memberId,
      actorName: currentActor.name,
      actorRole: currentActor.role,
      summary: `Updated customer profile & property preferences (v${updated.version}).`,
      timestamp: new Date().toISOString(),
      immutable: true,
    };

    setCrm((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.customerId === customerId ? updated : c)),
      interactions: [interaction, ...prev.interactions],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    return { ok: true, data: updated };
  };

  const updateCustomerConsent: CrmContextValue['updateCustomerConsent'] = (customerId, patch) => {
    const existing = crm.customers.find((c) => c.customerId === customerId);
    if (!existing) return { ok: false, error: 'Customer not found.' };
    const nowDay = new Date().toISOString().slice(0, 10);
    const nextConsent = {
      ...existing.consent,
      ...patch,
      updatedBy: currentActor.name,
      updatedAt: nowDay,
    };
    const audit = makeAudit(
      'CONSENT_UPDATED',
      'CONSENT',
      customerId,
      `channel=${existing.consent.preferredChannel}`,
      `channel=${nextConsent.preferredChannel}, marketing=${nextConsent.marketingOptIn}`
    );
    setCrm((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.customerId === customerId
          ? {
              ...c,
              communicationPreference: nextConsent.preferredChannel,
              consent: nextConsent,
              version: c.version + 1,
              updatedAt: nowDay,
            }
          : c
      ),
      auditLogs: [audit, ...prev.auditLogs],
    }));
    return { ok: true };
  };

  const addCustomerDocumentMeta: CrmContextValue['addCustomerDocumentMeta'] = (
    customerId,
    label,
    fileName,
    mimeType
  ) => {
    if (store.activeRole === 'CUSTOMER') {
      return { ok: false, error: 'Only authorized CRM staff can attach document records.' };
    }
    if (!label.trim() || !fileName.trim()) {
      return { ok: false, error: 'Document label and filename are required.' };
    }
    const docRef = {
      id: `cdoc-${Date.now()}`,
      label: label.trim().slice(0, 80),
      fileName: fileName.trim().slice(0, 120),
      mimeType: mimeType || 'application/pdf',
      accessScope: 'PRIVATE_CRM_STAFF' as const,
      uploadedByMemberId: currentActor.memberId,
      uploadedAt: new Date().toISOString().slice(0, 10),
      storageStatus: 'METADATA_ONLY_PENDING_STORAGE' as const,
    };
    const audit = makeAudit('DOCUMENT_ATTACHED', 'CUSTOMER', customerId, undefined, docRef.fileName);
    setCrm((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.customerId === customerId ? { ...c, documents: [docRef, ...c.documents], version: c.version + 1 } : c
      ),
      auditLogs: [audit, ...prev.auditLogs],
    }));
    return { ok: true };
  };

  const archiveCustomer: CrmContextValue['archiveCustomer'] = (customerId, reason) => {
    if (store.activeRole === 'CUSTOMER' || store.activeRole === 'AGENT') {
      return { ok: false, error: 'Only Managers, Senior Management, or Chairman may archive customers.' };
    }
    if (!reason.trim() || reason.trim().length < 4) {
      return { ok: false, error: 'Archiving a customer requires a documented reason.' };
    }
    const nowIso = new Date().toISOString();
    const audit = makeAudit('CUSTOMER_ARCHIVED', 'CUSTOMER', customerId, 'ACTIVE', 'ARCHIVED', reason.trim());
    const interaction: CustomerInteractionRecord = {
      id: `int-${Date.now()}`,
      interactionId: `INT-${String(1001 + crm.interactions.length).padStart(4, '0')}`,
      customerId,
      relatedEntityType: 'CUSTOMER',
      relatedEntityRef: customerId,
      type: 'PROFILE_ARCHIVED',
      actorMemberId: currentActor.memberId,
      actorName: currentActor.name,
      actorRole: currentActor.role,
      summary: `Archived customer profile. Reason: ${reason.trim()}`,
      reason: reason.trim(),
      timestamp: nowIso,
      immutable: true,
    };
    setCrm((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.customerId === customerId
          ? {
              ...c,
              archived: true,
              archivedAt: nowIso.slice(0, 10),
              archivedBy: currentActor.name,
              archiveReason: reason.trim(),
              version: c.version + 1,
            }
          : c
      ),
      interactions: [interaction, ...prev.interactions],
      auditLogs: [audit, ...prev.auditLogs],
    }));
    return { ok: true };
  };

  const restoreCustomer: CrmContextValue['restoreCustomer'] = (customerId, reason) => {
    if (store.activeRole === 'CUSTOMER' || store.activeRole === 'AGENT') {
      return { ok: false, error: 'Only Managers, Senior Management, or Chairman may restore archived customers.' };
    }
    const nowIso = new Date().toISOString();
    const audit = makeAudit('CUSTOMER_RESTORED', 'CUSTOMER', customerId, 'ARCHIVED', 'ACTIVE', reason.trim() || 'Restored');
    const interaction: CustomerInteractionRecord = {
      id: `int-${Date.now()}`,
      interactionId: `INT-${String(1001 + crm.interactions.length).padStart(4, '0')}`,
      customerId,
      relatedEntityType: 'CUSTOMER',
      relatedEntityRef: customerId,
      type: 'PROFILE_RESTORED',
      actorMemberId: currentActor.memberId,
      actorName: currentActor.name,
      actorRole: currentActor.role,
      summary: `Restored archived customer profile.`,
      reason: reason.trim() || 'Restored',
      timestamp: nowIso,
      immutable: true,
    };
    setCrm((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.customerId === customerId
          ? { ...c, archived: false, archivedAt: undefined, archivedBy: undefined, archiveReason: undefined, version: c.version + 1 }
          : c
      ),
      interactions: [interaction, ...prev.interactions],
      auditLogs: [audit, ...prev.auditLogs],
    }));
    return { ok: true };
  };

  // ============================================================================
  // 6.3 Lead Capture & Enquiry Management
  // ============================================================================

  const captureCrmLead: CrmContextValue['captureCrmLead'] = (input) => {
    const errors = validateLeadCaptureInput({
      customerName: input.customerName,
      mobile: input.mobile,
      email: input.email,
      ventureId: input.ventureId,
      budget: input.budget,
      crmSource: input.crmSource,
      notes: input.notes,
    });
    const firstErr = Object.values(errors)[0];
    if (firstErr) return { ok: false, error: firstErr };

    const idempotencyKey = buildLeadIdempotencyKey({
      mobile: input.mobile,
      ventureId: input.ventureId,
      plotNumber: input.plotNumber,
      crmSource: input.crmSource,
    });

    const duplicateKeyLead = Object.values(crm.leadMetaByLeadId).find(
      (m) => m.idempotencyKey === idempotencyKey
    );
    if (duplicateKeyLead) {
      return {
        ok: false,
        error: `Duplicate submission prevented by idempotency key (${duplicateKeyLead.leadId} already captured today for this channel).`,
      };
    }

    // Link existing customer by explicit customerId or create new customer profile (never auto-merge existing duplicates silently)
    let linkedCustomerId = input.customerId;
    let newlyCreatedCustomer: Customer | undefined;
    if (!linkedCustomerId) {
      const created = createCustomer({
        fullName: input.customerName,
        mobile: input.mobile,
        email: input.email,
        preferredLanguage: 'Telugu / English',
        city: 'Amaravati',
        district: 'Guntur',
        communicationPreference: 'PHONE',
        interestedVentureId: input.ventureId,
        interestedPlotNumber: input.plotNumber,
        budgetMax: input.budget,
        purchaseTimeframe: input.purchaseTimeframe ?? 'MEDIUM_3_6_MONTHS',
        assignedAgentId: input.assignedAgentId ?? null,
      });
      if (!created.ok || !created.data) {
        return { ok: false, error: created.error ?? 'Failed to create linked customer profile.' };
      }
      linkedCustomerId = created.data.customerId;
      newlyCreatedCustomer = created.data;
    }

    const baseLead = store.submitLead({
      customerName: input.customerName.trim(),
      mobile: input.mobile.trim(),
      email: input.email.trim(),
      ventureId: input.ventureId,
      plotNumber: input.plotNumber?.trim() || undefined,
      budget: Math.max(0, Number(input.budget) || 0),
      source: mapCrmSourceToFirestoreLeadSource(input.crmSource),
      notes: input.notes.trim().slice(0, 500),
      assignedAgentId: input.assignedAgentId ?? '',
    });

    const nowIso = new Date().toISOString();
    const meta: CrmLeadMeta = {
      leadId: baseLead.leadId,
      customerId: linkedCustomerId,
      crmSource: input.crmSource,
      crmStage: 'NEW',
      stageEnteredAt: nowIso.slice(0, 10),
      stageHistory: [
        {
          fromStage: null,
          toStage: 'NEW',
          changedByMemberId: currentActor.memberId,
          changedByName: currentActor.name,
          changedByRole: currentActor.role,
          changedAt: nowIso,
          via: 'SYSTEM_INIT',
        },
      ],
      requirementSummary: input.requirementSummary.trim() || input.notes.trim() || 'Property enquiry',
      budgetMax: baseLead.budget,
      purchaseTimeframe: input.purchaseTimeframe ?? 'MEDIUM_3_6_MONTHS',
      referralAttribution: {
        sourceType: input.referralSourceType ?? (input.crmSource === 'AGENT_REFERRAL' ? 'AGENT_REFERRAL' : input.crmSource === 'CUSTOMER_REFERRAL' ? 'CUSTOMER_REFERRAL' : 'NONE'),
        referrerId: input.referrerId?.trim() || undefined,
        referrerName: input.referrerName?.trim() || undefined,
        commissionEntitlementAssumed: false,
      },
      submissionState: input.submissionState ?? (user ? 'PENDING' : 'LOCAL_QUEUE_ONLY'),
      idempotencyKey,
      attachments: [],
      assignedManagerId: store.activeRole === 'MANAGER' ? store.activeMemberId : 'AJA000006',
      version: 1,
      updatedAt: nowIso,
    };

    const interaction: CustomerInteractionRecord = {
      id: `int-${Date.now()}-lead`,
      interactionId: `INT-${String(1001 + crm.interactions.length).padStart(4, '0')}`,
      customerId: linkedCustomerId,
      leadId: baseLead.leadId,
      relatedEntityType: 'LEAD',
      relatedEntityRef: baseLead.leadId,
      type: 'LEAD_CREATED',
      actorMemberId: currentActor.memberId,
      actorName: currentActor.name,
      actorRole: currentActor.role,
      summary: `Captured lead ${baseLead.leadId} from ${input.crmSource.replace(/_/g, ' ')}.`,
      timestamp: nowIso,
      immutable: true,
    };

    const audit = makeAudit('LEAD_CAPTURED', 'LEAD', baseLead.leadId, undefined, `${input.crmSource} (${meta.submissionState})`);

    setCrm((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.customerId === linkedCustomerId && !c.linkedLeadIds.includes(baseLead.leadId)
          ? { ...c, linkedLeadIds: [baseLead.leadId, ...c.linkedLeadIds] }
          : c
      ),
      leadMetaByLeadId: { ...prev.leadMetaByLeadId, [baseLead.leadId]: meta },
      interactions: [interaction, ...prev.interactions],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    return {
      ok: true,
      data: {
        ...baseLead,
        meta,
        customer: newlyCreatedCustomer ?? crm.customers.find((c) => c.customerId === linkedCustomerId),
      },
    };
  };

  const addLeadAttachmentMeta: CrmContextValue['addLeadAttachmentMeta'] = (leadId, label, fileName) => {
    const meta = crm.leadMetaByLeadId[leadId];
    if (!meta) return { ok: false, error: 'Lead not found.' };
    if (!label.trim() || !fileName.trim()) return { ok: false, error: 'Attachment label and filename required.' };
    const att = {
      id: `latt-${Date.now()}`,
      fileName: fileName.trim().slice(0, 120),
      label: label.trim().slice(0, 80),
      accessScope: 'PRIVATE_CRM_STAFF' as const,
      addedBy: currentActor.name,
      addedAt: new Date().toISOString().slice(0, 10),
    };
    const audit = makeAudit('LEAD_ATTACHMENT_ADDED', 'LEAD', leadId, undefined, att.fileName);
    setCrm((prev) => ({
      ...prev,
      leadMetaByLeadId: {
        ...prev.leadMetaByLeadId,
        [leadId]: { ...meta, attachments: [att, ...meta.attachments], version: meta.version + 1 },
      },
      auditLogs: [audit, ...prev.auditLogs],
    }));
    return { ok: true };
  };

  const setLeadPriorityOverride: CrmContextValue['setLeadPriorityOverride'] = (leadId, priority) => {
    const meta = crm.leadMetaByLeadId[leadId];
    if (!meta) return { ok: false, error: 'Lead not found.' };
    const audit = makeAudit('PRIORITY_UPDATED', 'LEAD', leadId, meta.priorityOverride ?? 'AUTO', priority ?? 'AUTO');
    setCrm((prev) => ({
      ...prev,
      leadMetaByLeadId: {
        ...prev.leadMetaByLeadId,
        [leadId]: { ...meta, priorityOverride: priority, updatedAt: new Date().toISOString() },
      },
      auditLogs: [audit, ...prev.auditLogs],
    }));
    return { ok: true };
  };

  // ============================================================================
  // 6.4 Lead Assignment & Agent Allocation
  // ============================================================================

  const assignLeadToAgent: CrmContextValue['assignLeadToAgent'] = (input) => {
    const lead = enrichedLeads.find((l) => l.leadId === input.leadId);
    if (!lead) return { ok: false, error: 'Lead not found.' };

    const result = executeLeadAssignment({
      lead,
      targetAgentId: input.targetAgentId,
      actorRole: store.activeRole,
      actorMemberId: currentActor.memberId,
      actorName: currentActor.name,
      members: store.members,
      availabilityMap: crm.availabilityByMemberId,
      leads: enrichedLeads,
      mode: input.mode,
      reason: input.reason,
      notes: input.notes,
      existingHistoryCount: crm.assignments.length,
    });

    if (!result.ok || !result.record) {
      return { ok: false, error: result.error };
    }

    const record = result.record;
    if (!record.requiresApproval) {
      store.updateLeadAssignment(lead.leadId, record.newAgentId);
    }

    const targetAgent = store.members.find((m) => m.memberId === record.newAgentId);
    const isReassign = Boolean(record.previousAgentId);
    const interaction: CustomerInteractionRecord = {
      id: `int-${Date.now()}-asgn`,
      interactionId: `INT-${String(1001 + crm.interactions.length).padStart(4, '0')}`,
      customerId: lead.meta.customerId,
      leadId: lead.leadId,
      relatedEntityType: 'LEAD',
      relatedEntityRef: record.assignmentId,
      type: isReassign ? 'LEAD_REASSIGNED' : 'LEAD_ASSIGNED',
      actorMemberId: currentActor.memberId,
      actorName: currentActor.name,
      actorRole: currentActor.role,
      summary: `${isReassign ? 'Reassigned' : 'Assigned'} ${lead.leadId} to ${targetAgent?.name ?? record.newAgentId} (${record.allocationMode}).`,
      previousValue: record.previousAgentId ?? 'Unassigned',
      newValue: record.newAgentId,
      reason: record.reason,
      timestamp: record.timestamp,
      immutable: true,
    };

    const audit = makeAudit(
      isReassign ? 'LEAD_REASSIGNED' : 'LEAD_ASSIGNED',
      'ASSIGNMENT',
      record.assignmentId,
      record.previousAgentId ?? 'UNASSIGNED',
      record.newAgentId,
      record.reason
    );

    const notif = makeNotif(
      isReassign ? 'LEAD_REASSIGNED' : 'LEAD_ASSIGNED',
      record.newAgentId,
      isReassign ? 'Lead Reassigned to You' : 'New Lead Assigned',
      `${lead.leadId} (${lead.customerName}) assigned via ${record.allocationMode}${record.requiresApproval ? ' (awaiting approval)' : ''}.`,
      lead.leadId
    );

    setCrm((prev) => ({
      ...prev,
      customers: !record.requiresApproval
        ? prev.customers.map((c) =>
            c.customerId === lead.meta.customerId ? { ...c, assignedAgentId: record.newAgentId } : c
          )
        : prev.customers,
      assignments: [record, ...prev.assignments],
      availabilityByMemberId: {
        ...prev.availabilityByMemberId,
        [record.newAgentId]: {
          memberId: record.newAgentId,
          availableForLeads: prev.availabilityByMemberId[record.newAgentId]?.availableForLeads ?? true,
          maxActiveLeads: prev.availabilityByMemberId[record.newAgentId]?.maxActiveLeads ?? 15,
          lastAssignedAt: record.timestamp,
        },
      },
      interactions: [interaction, ...prev.interactions],
      auditLogs: [audit, ...prev.auditLogs],
      crmNotifications: [notif, ...prev.crmNotifications],
    }));

    return { ok: true, data: record };
  };

  const approvePendingAssignment: CrmContextValue['approvePendingAssignment'] = (assignmentId, approve) => {
    if (store.activeRole !== 'CHAIRMAN' && store.activeRole !== 'SENIOR_MANAGEMENT') {
      return { ok: false, error: 'Only Chairman or Senior Management can approve late-stage reassignments.' };
    }
    const rec = crm.assignments.find((a) => a.assignmentId === assignmentId);
    if (!rec || rec.approvalStatus !== 'PENDING_APPROVAL') {
      return { ok: false, error: 'No pending assignment approval found.' };
    }
    if (approve) {
      store.updateLeadAssignment(rec.leadId, rec.newAgentId);
    }
    const audit = makeAudit(
      approve ? 'ASSIGNMENT_APPROVED' : 'ASSIGNMENT_REJECTED',
      'ASSIGNMENT',
      assignmentId,
      'PENDING_APPROVAL',
      approve ? 'APPROVED' : 'REJECTED'
    );
    setCrm((prev) => ({
      ...prev,
      assignments: prev.assignments.map((a) =>
        a.assignmentId === assignmentId
          ? { ...a, approvalStatus: approve ? 'APPROVED' : 'REJECTED', approvedByMemberId: currentActor.memberId }
          : a
      ),
      customers: approve
        ? prev.customers.map((c) => (c.customerId === rec.customerId ? { ...c, assignedAgentId: rec.newAgentId } : c))
        : prev.customers,
      auditLogs: [audit, ...prev.auditLogs],
    }));
    return { ok: true };
  };

  const updateAgentAvailability: CrmContextValue['updateAgentAvailability'] = (memberId, patch) => {
    const caps = getCrmCapabilities(store.activeRole);
    if (!caps.canAssignLeads && store.activeMemberId !== memberId) {
      return { ok: false, error: 'Not authorized to change another agent availability configuration.' };
    }
    const existing = crm.availabilityByMemberId[memberId] ?? {
      memberId,
      availableForLeads: true,
      maxActiveLeads: 15,
    };
    const next: AgentAvailabilityConfig = {
      ...existing,
      ...patch,
      maxActiveLeads: Math.max(1, Math.min(100, Number(patch.maxActiveLeads ?? existing.maxActiveLeads))),
    };
    setCrm((prev) => ({
      ...prev,
      availabilityByMemberId: { ...prev.availabilityByMemberId, [memberId]: next },
    }));
    return { ok: true };
  };

  // ============================================================================
  // 6.5 Sales Pipeline Transitions (Shared by Drag-and-Drop and Stage Selectors)
  // ============================================================================

  const transitionLeadStage: CrmContextValue['transitionLeadStage'] = (input) => {
    const lead = enrichedLeads.find((l) => l.leadId === input.leadId);
    if (!lead) return { ok: false, error: 'Lead not found.' };

    const check = validateStageTransition({
      currentStage: lead.meta.crmStage,
      targetStage: input.targetStage,
      actorRole: store.activeRole,
      lostReason: input.lostReason,
      hasVerifiedBookingRef: Boolean(input.convertedBookingId && store.bookings.some((b) => b.bookingId === input.convertedBookingId)),
      reopenReason: input.reopenReason,
    });

    if (!check.allowed) {
      return { ok: false, error: check.reason };
    }

    const nowIso = new Date().toISOString();
    const prevStage = lead.meta.crmStage;
    const nextMeta: CrmLeadMeta = {
      ...lead.meta,
      crmStage: input.targetStage,
      stageEnteredAt: nowIso.slice(0, 10),
      firstContactedAt:
        lead.meta.firstContactedAt ??
        (input.targetStage !== 'NEW' && input.targetStage !== 'CONTACT_PENDING' ? nowIso : undefined),
      lostReason: input.targetStage === 'LOST' ? input.lostReason?.trim() : lead.meta.lostReason,
      convertedBookingId: input.targetStage === 'CONVERTED' ? input.convertedBookingId : lead.meta.convertedBookingId,
      stageHistory: [
        ...lead.meta.stageHistory,
        {
          fromStage: prevStage,
          toStage: input.targetStage,
          changedByMemberId: currentActor.memberId,
          changedByName: currentActor.name,
          changedByRole: currentActor.role,
          changedAt: nowIso,
          reason: input.lostReason || input.reopenReason,
          via: input.via,
        },
      ],
      version: lead.meta.version + 1,
      updatedAt: nowIso,
    };

    // Sync mapped 5-status value to AjaStoreContext for Firestore rule compatibility
    store.updateLeadStatus(lead.leadId, mapCrmStageToFirestoreLeadStatus(input.targetStage));

    const interactionType: CustomerInteractionType =
      input.targetStage === 'LOST'
        ? 'LEAD_LOST'
        : input.targetStage === 'CONVERTED'
        ? 'BOOKING_VERIFIED'
        : input.targetStage === 'BOOKING_IN_PROGRESS'
        ? 'BOOKING_INITIATED'
        : input.targetStage === 'NEGOTIATION'
        ? 'NEGOTIATION_STARTED'
        : 'AGENT_CONTACT';

    const interaction: CustomerInteractionRecord = {
      id: `int-${Date.now()}-stg`,
      interactionId: `INT-${String(1001 + crm.interactions.length).padStart(4, '0')}`,
      customerId: lead.meta.customerId,
      leadId: lead.leadId,
      relatedEntityType: 'LEAD',
      relatedEntityRef: lead.leadId,
      type: interactionType,
      actorMemberId: currentActor.memberId,
      actorName: currentActor.name,
      actorRole: currentActor.role,
      summary: `Lead ${lead.leadId} moved from ${prevStage.replace(/_/g, ' ')} to ${input.targetStage.replace(/_/g, ' ')} (${input.via}).`,
      previousValue: prevStage,
      newValue: input.targetStage,
      reason: input.lostReason || input.reopenReason,
      timestamp: nowIso,
      immutable: true,
    };

    const audit = makeAudit(
      'PIPELINE_STAGE_CHANGED',
      'LEAD',
      lead.leadId,
      prevStage,
      input.targetStage,
      input.lostReason || input.reopenReason || input.via
    );

    const notif = makeNotif(
      'LEAD_STATUS_CHANGED',
      lead.assignedAgentId || currentActor.memberId,
      'Lead Pipeline Stage Updated',
      `${lead.leadId} (${lead.customerName}) moved to ${input.targetStage.replace(/_/g, ' ')}.`,
      lead.leadId
    );

    setCrm((prev) => ({
      ...prev,
      leadMetaByLeadId: { ...prev.leadMetaByLeadId, [lead.leadId]: nextMeta },
      customers: prev.customers.map((c) => {
        if (c.customerId !== lead.meta.customerId) return c;
        let nextClass = c.classification;
        if (input.targetStage === 'CONVERTED') nextClass = 'CONVERTED';
        else if (input.targetStage === 'QUALIFIED') nextClass = 'QUALIFIED';
        const nextBookings =
          input.convertedBookingId && !c.linkedBookingIds.includes(input.convertedBookingId)
            ? [...c.linkedBookingIds, input.convertedBookingId]
            : c.linkedBookingIds;
        return { ...c, classification: nextClass, linkedBookingIds: nextBookings };
      }),
      interactions: [interaction, ...prev.interactions],
      auditLogs: [audit, ...prev.auditLogs],
      crmNotifications: [notif, ...prev.crmNotifications],
    }));

    return { ok: true };
  };

  const updateSlaConfig: CrmContextValue['updateSlaConfig'] = (patch) => {
    if (!getCrmCapabilities(store.activeRole).canConfigureSla) {
      return { ok: false, error: 'Only Chairman or Senior Management can update workspace SLA targets.' };
    }
    const next: CrmSlaConfig = {
      ...crm.slaConfig,
      ...patch,
      firstContactHours: Math.max(1, Number(patch.firstContactHours ?? crm.slaConfig.firstContactHours)),
      unassignedHours: Math.max(1, Number(patch.unassignedHours ?? crm.slaConfig.unassignedHours)),
      stageStaleDays: Math.max(1, Number(patch.stageStaleDays ?? crm.slaConfig.stageStaleDays)),
      overdueFollowUpGraceHours: Math.max(0, Number(patch.overdueFollowUpGraceHours ?? crm.slaConfig.overdueFollowUpGraceHours)),
      configuredByLabel: `Configured by ${currentActor.name} (${currentActor.role})`,
      isOfficialBusinessSla: false,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    const audit = makeAudit('SLA_CONFIG_UPDATED', 'SLA', 'WORKSPACE_SLA', `${crm.slaConfig.firstContactHours}h`, `${next.firstContactHours}h`);
    setCrm((prev) => ({ ...prev, slaConfig: next, auditLogs: [audit, ...prev.auditLogs] }));
    return { ok: true };
  };

  // ============================================================================
  // 6.6 Follow-ups & Communications
  // ============================================================================

  const scheduleFollowUp: CrmContextValue['scheduleFollowUp'] = (input) => {
    if (store.activeRole === 'CUSTOMER') {
      return { ok: false, error: 'Customers cannot create internal follow-up tasks.' };
    }
    if (!input.scheduledDate || !input.scheduledTime) {
      return { ok: false, error: 'Scheduled date and time are required.' };
    }
    const nowIso = new Date().toISOString();
    const record: FollowUpRecord = {
      id: `fu-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      followUpId: `FU-${String(1001 + crm.followUps.length).padStart(4, '0')}`,
      customerId: input.customerId,
      leadId: input.leadId,
      ownerAgentId: input.ownerAgentId,
      category: input.category,
      scheduledDate: input.scheduledDate,
      scheduledTime: input.scheduledTime,
      priority: input.priority,
      status: 'SCHEDULED',
      notes: input.notes.trim().slice(0, 400),
      rescheduleCount: 0,
      createdByMemberId: currentActor.memberId,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const interaction: CustomerInteractionRecord = {
      id: `int-${Date.now()}-fu`,
      interactionId: `INT-${String(1001 + crm.interactions.length).padStart(4, '0')}`,
      customerId: input.customerId,
      leadId: input.leadId,
      relatedEntityType: 'FOLLOW_UP',
      relatedEntityRef: record.followUpId,
      type: 'FOLLOW_UP_SCHEDULED',
      actorMemberId: currentActor.memberId,
      actorName: currentActor.name,
      actorRole: currentActor.role,
      summary: `Scheduled ${input.category.replace(/_/g, ' ')} follow-up (${record.followUpId}) for ${input.scheduledDate} ${input.scheduledTime}.`,
      internalNotes: record.notes,
      timestamp: nowIso,
      immutable: true,
    };

    const notif = makeNotif(
      'FOLLOW_UP_DUE',
      input.ownerAgentId,
      'Follow-up Scheduled',
      `${record.followUpId} (${input.category.replace(/_/g, ' ')}) due on ${input.scheduledDate} at ${input.scheduledTime}.`,
      record.followUpId
    );

    const audit = makeAudit('FOLLOW_UP_SCHEDULED', 'FOLLOW_UP', record.followUpId, undefined, `${input.scheduledDate} ${input.scheduledTime}`);

    setCrm((prev) => ({
      ...prev,
      followUps: [record, ...prev.followUps],
      interactions: [interaction, ...prev.interactions],
      crmNotifications: [notif, ...prev.crmNotifications],
      auditLogs: [audit, ...prev.auditLogs],
    }));
    return { ok: true, data: record };
  };

  const rescheduleFollowUp: CrmContextValue['rescheduleFollowUp'] = (followUpId, nextDate, nextTime, reason) => {
    const existing = crm.followUps.find((f) => f.followUpId === followUpId);
    if (!existing) return { ok: false, error: 'Follow-up not found.' };
    const nowIso = new Date().toISOString();
    const audit = makeAudit(
      'FOLLOW_UP_RESCHEDULED',
      'FOLLOW_UP',
      followUpId,
      `${existing.scheduledDate} ${existing.scheduledTime}`,
      `${nextDate} ${nextTime}`,
      reason
    );
    setCrm((prev) => ({
      ...prev,
      followUps: prev.followUps.map((f) =>
        f.followUpId === followUpId
          ? {
              ...f,
              scheduledDate: nextDate,
              scheduledTime: nextTime,
              status: 'RESCHEDULED',
              rescheduleCount: f.rescheduleCount + 1,
              updatedAt: nowIso,
            }
          : f
      ),
      auditLogs: [audit, ...prev.auditLogs],
    }));
    return { ok: true };
  };

  const completeFollowUp: CrmContextValue['completeFollowUp'] = (followUpId, outcome, nextActionRecommendation) => {
    const existing = crm.followUps.find((f) => f.followUpId === followUpId);
    if (!existing) return { ok: false, error: 'Follow-up not found.' };
    if (!outcome.trim()) return { ok: false, error: 'Please record a communication outcome.' };
    const nowIso = new Date().toISOString();
    const interaction: CustomerInteractionRecord = {
      id: `int-${Date.now()}-fuc`,
      interactionId: `INT-${String(1001 + crm.interactions.length).padStart(4, '0')}`,
      customerId: existing.customerId,
      leadId: existing.leadId,
      relatedEntityType: 'FOLLOW_UP',
      relatedEntityRef: followUpId,
      type: 'FOLLOW_UP_COMPLETED',
      actorMemberId: currentActor.memberId,
      actorName: currentActor.name,
      actorRole: currentActor.role,
      summary: `Completed follow-up ${followUpId}: ${outcome.trim()}`,
      internalNotes: nextActionRecommendation?.trim(),
      timestamp: nowIso,
      immutable: true,
    };
    const audit = makeAudit('FOLLOW_UP_COMPLETED', 'FOLLOW_UP', followUpId, existing.status, 'COMPLETED', outcome.trim());
    setCrm((prev) => ({
      ...prev,
      followUps: prev.followUps.map((f) =>
        f.followUpId === followUpId
          ? {
              ...f,
              status: 'COMPLETED',
              outcome: outcome.trim(),
              nextActionRecommendation: nextActionRecommendation?.trim(),
              completedAt: nowIso,
              updatedAt: nowIso,
            }
          : f
      ),
      interactions: [interaction, ...prev.interactions],
      auditLogs: [audit, ...prev.auditLogs],
    }));
    return { ok: true };
  };

  const cancelFollowUp: CrmContextValue['cancelFollowUp'] = (followUpId, reason) => {
    if (!reason.trim()) return { ok: false, error: 'Cancellation reason is required.' };
    const audit = makeAudit('FOLLOW_UP_CANCELLED', 'FOLLOW_UP', followUpId, 'SCHEDULED', 'CANCELLED', reason.trim());
    setCrm((prev) => ({
      ...prev,
      followUps: prev.followUps.map((f) =>
        f.followUpId === followUpId
          ? { ...f, status: 'CANCELLED', cancellationReason: reason.trim(), updatedAt: new Date().toISOString() }
          : f
      ),
      auditLogs: [audit, ...prev.auditLogs],
    }));
    return { ok: true };
  };

  const attemptExternalTemplateDispatch: CrmContextValue['attemptExternalTemplateDispatch'] = ({
    customerId,
    templateId,
    variables,
  }) => {
    const customer = crm.customers.find((c) => c.customerId === customerId);
    const tpl = CRM_COMMUNICATION_TEMPLATES.find((t) => t.id === templateId) ?? CRM_COMMUNICATION_TEMPLATES[0];
    const adapter = getCommunicationAdapter(tpl.channel);
    const rendered = renderCommunicationTemplate(tpl, variables);
    const consent = customer?.consent ?? {
      customerId,
      marketingOptIn: false,
      phoneAllowed: false,
      whatsappAllowed: false,
      smsAllowed: false,
      emailAllowed: false,
      preferredChannel: 'PHONE',
      consentCapturedAt: '',
      consentSource: '',
      updatedBy: '',
      updatedAt: '',
    };
    return adapter.send({
      recipient: tpl.channel === 'EMAIL' ? customer?.email ?? '' : customer?.mobile ?? '',
      subject: rendered.subject,
      body: rendered.body,
      consent,
    });
  };

  // ============================================================================
  // 6.7 Site Visits (NEVER auto-creates bookings or financial transactions)
  // ============================================================================

  const scheduleSiteVisit: CrmContextValue['scheduleSiteVisit'] = (input) => {
    if (!input.visitDate || !input.visitTime || !input.ventureId) {
      return { ok: false, error: 'Venture, visit date, and visit time are required.' };
    }
    const conflicts = detectSiteVisitConflicts(
      {
        assignedAgentId: input.assignedAgentId,
        ventureId: input.ventureId,
        plotNumber: input.plotNumber,
        visitDate: input.visitDate,
        visitTime: input.visitTime,
      },
      crm.siteVisits
    );
    if (conflicts.length > 0) {
      return { ok: false, error: conflicts[0].message };
    }

    const nowIso = new Date().toISOString();
    const visit: SiteVisitRecord = {
      id: `sv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      visitId: `SV-${String(1001 + crm.siteVisits.length).padStart(4, '0')}`,
      customerId: input.customerId,
      leadId: input.leadId,
      ventureId: input.ventureId,
      plotNumber: input.plotNumber?.trim() || undefined,
      assignedAgentId: input.assignedAgentId,
      visitDate: input.visitDate,
      visitTime: input.visitTime,
      meetingPoint: input.meetingPoint.trim() || 'Venture Main Entrance Gatehouse',
      instructions: input.instructions.trim().slice(0, 300),
      customerConfirmed: false,
      reminderNoted: false,
      status: store.activeRole === 'CUSTOMER' ? 'REQUESTED' : 'CONFIRMED',
      rescheduleCount: 0,
      requestedByRole: store.activeRole,
      createdAt: nowIso,
      updatedAt: nowIso,
      autoCreatesBookingOrPayment: false,
    };

    const interaction: CustomerInteractionRecord = {
      id: `int-${Date.now()}-sv`,
      interactionId: `INT-${String(1001 + crm.interactions.length).padStart(4, '0')}`,
      customerId: input.customerId,
      leadId: input.leadId,
      relatedEntityType: 'SITE_VISIT',
      relatedEntityRef: visit.visitId,
      type: 'SITE_VISIT_SCHEDULED',
      actorMemberId: currentActor.memberId,
      actorName: currentActor.name,
      actorRole: currentActor.role,
      summary: `Site visit ${visit.visitId} (${visit.status}) set for ${visit.visitDate} at ${visit.visitTime}.`,
      timestamp: nowIso,
      immutable: true,
    };

    const notif = makeNotif(
      'SITE_VISIT_CONFIRMED',
      input.assignedAgentId,
      visit.status === 'REQUESTED' ? 'Customer Site Visit Request' : 'Site Visit Scheduled',
      `${visit.visitId} on ${visit.visitDate} at ${visit.visitTime} (${visit.meetingPoint}).`,
      visit.visitId
    );
    const audit = makeAudit('SITE_VISIT_SCHEDULED', 'SITE_VISIT', visit.visitId, undefined, `${visit.visitDate} ${visit.visitTime} (${visit.status})`);
    if (
      crmOrgSyncState.mode === 'ORG_FIRESTORE' &&
      crmActorRef.current &&
      isOrgRoleStaff(crmActorRef.current.resolvedRole.role)
    ) {
      void appendOrgClientAuditLog(crmActorRef.current, {
        id: `aud-${Date.now()}-sv`,
        action: 'SITE_VISIT_SCHEDULED',
        entityRef: visit.visitId,
        details: `Scheduled site visit ${visit.visitId} for ${visit.visitDate} ${visit.visitTime}.`,
        actorName: currentActor.name,
      });
    }

    setCrm((prev) => ({
      ...prev,
      siteVisits: [visit, ...prev.siteVisits],
      interactions: [interaction, ...prev.interactions],
      crmNotifications: [notif, ...prev.crmNotifications],
      auditLogs: [audit, ...prev.auditLogs],
    }));
    return { ok: true, data: visit };
  };

  const updateSiteVisitStatus: CrmContextValue['updateSiteVisitStatus'] = (input) => {
    if (store.activeRole === 'CUSTOMER') {
      return { ok: false, error: 'Customers can request visits; authorized staff manage visit status updates.' };
    }
    const existing = crm.siteVisits.find((v) => v.visitId === input.visitId);
    if (!existing) return { ok: false, error: 'Site visit not found.' };

    if (input.status === 'CANCELLED' && (!input.cancellationReason || input.cancellationReason.trim().length < 4)) {
      return { ok: false, error: 'Cancelling a site visit requires a documented reason.' };
    }

    if (input.status === 'RESCHEDULED' && input.visitDate && input.visitTime) {
      const conflicts = detectSiteVisitConflicts(
        {
          visitId: existing.visitId,
          assignedAgentId: existing.assignedAgentId,
          ventureId: existing.ventureId,
          plotNumber: existing.plotNumber,
          visitDate: input.visitDate,
          visitTime: input.visitTime,
        },
        crm.siteVisits
      );
      if (conflicts.length > 0) return { ok: false, error: conflicts[0].message };
    }

    const nowIso = new Date().toISOString();
    let generatedFollowUpId = existing.generatedFollowUpId;
    let newFollowUp: FollowUpRecord | undefined;

    if (input.status === 'COMPLETED' && input.autoCreateNextFollowUp && input.outcome && existing.leadId) {
      const offsetDays = recommendNextFollowUpDays(input.outcome);
      const nextDate = new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
      newFollowUp = {
        id: `fu-${Date.now()}-sv`,
        followUpId: `FU-${String(1001 + crm.followUps.length).padStart(4, '0')}`,
        customerId: existing.customerId,
        leadId: existing.leadId,
        ownerAgentId: existing.assignedAgentId,
        category: 'SITE_VISIT_FOLLOW_UP',
        scheduledDate: nextDate,
        scheduledTime: '11:00',
        priority: input.outcome === 'HIGHLY_INTERESTED' ? 'HIGH' : 'MEDIUM',
        status: 'SCHEDULED',
        notes: `Post-visit follow-up after ${existing.visitId} (Outcome: ${input.outcome.replace(/_/g, ' ')}).`,
        rescheduleCount: 0,
        createdByMemberId: currentActor.memberId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      generatedFollowUpId = newFollowUp.followUpId;
    }

    const updated: SiteVisitRecord = {
      ...existing,
      status: input.status,
      visitDate: input.visitDate ?? existing.visitDate,
      visitTime: input.visitTime ?? existing.visitTime,
      rescheduleCount: input.status === 'RESCHEDULED' ? existing.rescheduleCount + 1 : existing.rescheduleCount,
      cancellationReason: input.cancellationReason ?? existing.cancellationReason,
      customerConfirmed: input.customerConfirmed ?? existing.customerConfirmed,
      customerConfirmedAt:
        input.customerConfirmed && !existing.customerConfirmed ? nowIso : existing.customerConfirmedAt,
      reminderNoted: input.reminderNoted ?? existing.reminderNoted,
      feedback: input.feedback ?? existing.feedback,
      interestRating: input.interestRating ?? existing.interestRating,
      outcome: input.outcome ?? existing.outcome,
      generatedFollowUpId,
      updatedAt: nowIso,
      autoCreatesBookingOrPayment: false,
    };

    const interaction: CustomerInteractionRecord = {
      id: `int-${Date.now()}-svu`,
      interactionId: `INT-${String(1001 + crm.interactions.length).padStart(4, '0')}`,
      customerId: existing.customerId,
      leadId: existing.leadId,
      relatedEntityType: 'SITE_VISIT',
      relatedEntityRef: existing.visitId,
      type: input.status === 'COMPLETED' ? 'SITE_VISIT_COMPLETED' : 'SITE_VISIT_SCHEDULED',
      actorMemberId: currentActor.memberId,
      actorName: currentActor.name,
      actorRole: currentActor.role,
      summary: `Site visit ${existing.visitId} updated to ${input.status}${input.outcome ? ` (${input.outcome.replace(/_/g, ' ')})` : ''}.`,
      internalNotes: input.feedback,
      previousValue: existing.status,
      newValue: input.status,
      reason: input.cancellationReason,
      timestamp: nowIso,
      immutable: true,
    };

    const audit = makeAudit('SITE_VISIT_UPDATED', 'SITE_VISIT', existing.visitId, existing.status, input.status, input.cancellationReason);
    const notif = makeNotif(
      'SITE_VISIT_CHANGED',
      existing.assignedAgentId,
      'Site Visit Status Changed',
      `${existing.visitId} is now ${input.status}.`,
      existing.visitId
    );

    setCrm((prev) => ({
      ...prev,
      siteVisits: prev.siteVisits.map((v) => (v.visitId === existing.visitId ? updated : v)),
      followUps: newFollowUp ? [newFollowUp, ...prev.followUps] : prev.followUps,
      interactions: [interaction, ...prev.interactions],
      auditLogs: [audit, ...prev.auditLogs],
      crmNotifications: [notif, ...prev.crmNotifications],
    }));

    return { ok: true, data: updated };
  };

  // ============================================================================
  // 6.8 Interaction Logging
  // ============================================================================

  const logCustomerInteraction: CrmContextValue['logCustomerInteraction'] = (input) => {
    if (store.activeRole === 'CUSTOMER') {
      return { ok: false, error: 'Customers cannot author CRM interaction logs.' };
    }
    if (!input.summary.trim()) return { ok: false, error: 'Interaction summary is required.' };
    const nowIso = new Date().toISOString();
    const record: CustomerInteractionRecord = {
      id: `int-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      interactionId: `INT-${String(1001 + crm.interactions.length).padStart(4, '0')}`,
      customerId: input.customerId,
      leadId: input.leadId,
      relatedEntityType: input.leadId ? 'LEAD' : 'CUSTOMER',
      relatedEntityRef: input.leadId ?? input.customerId,
      type: input.type,
      actorMemberId: currentActor.memberId,
      actorName: currentActor.name,
      actorRole: currentActor.role,
      summary: input.summary.trim().slice(0, 300),
      internalNotes: input.internalNotes?.trim().slice(0, 500) || undefined,
      customerVisibleNote: input.customerVisibleAuthorized ? input.customerVisibleNote?.trim().slice(0, 500) : undefined,
      customerVisibleAuthorized: Boolean(input.customerVisibleAuthorized && input.customerVisibleNote?.trim()),
      attachmentRefs: input.attachmentRefs,
      timestamp: nowIso,
      immutable: true,
    };
    const audit = makeAudit('INTERACTION_LOGGED', 'CUSTOMER', input.customerId, undefined, input.type);
    setCrm((prev) => ({
      ...prev,
      interactions: [record, ...prev.interactions],
      auditLogs: [audit, ...prev.auditLogs],
    }));
    return { ok: true, data: record };
  };

  // ============================================================================
  // Notifications & Confirmed CSV Import
  // ============================================================================

  const markCrmNotificationRead = (id: string) => {
    setCrm((prev) => ({
      ...prev,
      crmNotifications: prev.crmNotifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const markAllCrmNotificationsRead = () => {
    setCrm((prev) => ({
      ...prev,
      crmNotifications: prev.crmNotifications.map((n) => ({ ...n, read: true })),
    }));
  };

  const executeConfirmedCsvImport: CrmContextValue['executeConfirmedCsvImport'] = (input) => {
    if (!getCrmCapabilities(store.activeRole).canImportExportCsv) {
      return { ok: false, error: 'Only Chairman, Senior Management, or Managers may execute CSV imports.' };
    }
    let importedCount = 0;
    if (input.entityType === 'CUSTOMER') {
      for (const row of input.rowsToImport) {
        const res = createCustomer({
          fullName: row.fullName,
          mobile: row.mobile,
          email: row.email ?? '',
          preferredLanguage: row.preferredLanguage || 'Telugu / English',
          city: row.city || 'Amaravati',
          district: row.district || 'Guntur',
          communicationPreference: (row.communicationPreference as CommunicationPreference) || 'PHONE',
        });
        if (res.ok) importedCount++;
      }
    } else {
      for (const row of input.rowsToImport) {
        const res = captureCrmLead({
          customerName: row.customerName,
          mobile: row.mobile,
          email: row.email ?? '',
          ventureId: row.ventureId || store.ventures[0]?.id || 'ven-1',
          budget: Number(row.budget) || 0,
          crmSource: (row.crmSource as CrmLeadSource) || 'CAMPAIGN',
          requirementSummary: row.notes || 'Imported via authorized CSV',
          notes: row.notes || 'Imported via authorized CSV',
        });
        if (res.ok) importedCount++;
      }
    }

    const job: CRMImportJob = {
      id: `imp-${Date.now()}`,
      importJobId: `IMP-${String(1001 + crm.importJobs.length).padStart(4, '0')}`,
      entityType: input.entityType,
      fileName: input.fileName,
      totalRows: input.totalRows,
      importedRows: importedCount,
      skippedDuplicateRows: input.skippedDuplicateRows,
      errorRows: input.errorRows,
      fieldMapping: input.fieldMapping,
      executedByMemberId: currentActor.memberId,
      executedByName: currentActor.name,
      executedAt: new Date().toISOString(),
      status: input.errorRows > 0 || input.skippedDuplicateRows > 0 ? 'COMPLETED_WITH_WARNINGS' : 'COMPLETED',
    };

    const audit = makeAudit(
      'CSV_IMPORT_EXECUTED',
      'IMPORT',
      job.importJobId,
      undefined,
      `${input.entityType}: ${importedCount}/${input.totalRows} imported, ${input.skippedDuplicateRows} duplicates skipped`
    );

    setCrm((prev) => ({
      ...prev,
      importJobs: [job, ...prev.importJobs],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    return { ok: true, data: job };
  };

  const resetCrmState = () => {
    localStorage.removeItem(CRM_STORAGE_KEY);
    setCrm(deriveInitialCrmState(store.leads, store.bookings));
  };

  return (
    <CrmContext.Provider
      value={{
        customers: crm.customers,
        enrichedLeads,
        assignments: crm.assignments,
        availabilityByMemberId: crm.availabilityByMemberId,
        followUps: crm.followUps,
        siteVisits: crm.siteVisits,
        interactions: crm.interactions,
        crmAuditLogs: crm.auditLogs,
        crmNotifications: crm.crmNotifications,
        importJobs: crm.importJobs,
        slaConfig: crm.slaConfig,
        customerSelfId,
        crmOrgSyncState,
        refreshCrmOrgWorkspace,
        createCustomer,
        updateCustomerProfile,
        updateCustomerConsent,
        addCustomerDocumentMeta,
        archiveCustomer,
        restoreCustomer,
        captureCrmLead,
        addLeadAttachmentMeta,
        setLeadPriorityOverride,
        assignLeadToAgent,
        approvePendingAssignment,
        updateAgentAvailability,
        transitionLeadStage,
        updateSlaConfig,
        scheduleFollowUp,
        rescheduleFollowUp,
        completeFollowUp,
        cancelFollowUp,
        attemptExternalTemplateDispatch,
        scheduleSiteVisit,
        updateSiteVisitStatus,
        logCustomerInteraction,
        markCrmNotificationRead,
        markAllCrmNotificationsRead,
        executeConfirmedCsvImport,
        resetCrmState,
      }}
    >
      {children}
    </CrmContext.Provider>
  );
}

export function useCrmStore(): CrmContextValue {
  const ctx = useContext(CrmContext);
  if (!ctx) throw new Error('useCrmStore must be used inside CrmProvider');
  return ctx;
}
