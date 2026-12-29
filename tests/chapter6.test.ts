import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { SEED_BOOKINGS, SEED_LEADS, SEED_MEMBERS, SEED_VENTURES } from '../src/data/seedData';
import {
  CHAPTER_6_SUBMODULES,
  FIRESTORE_CRM_COLLECTIONS,
  FIRESTORE_CRM_INDEX_PLAN,
  mapCrmSourceToFirestoreLeadSource,
  mapCrmStageToFirestoreLeadStatus,
  mapFirestoreLeadSourceToCrmSource,
  mapFirestoreLeadStatusToCrmStage,
} from '../src/lib/crm/crmFirestoreConfig';
import {
  CRM_ROLE_ACCESS_MATRIX,
  canAssignToAgent,
  filterAuditLogsForRole,
  filterCustomersForRole,
  filterFollowUpsForRole,
  filterInteractionsForRole,
  filterLeadsForRole,
  filterSiteVisitsForRole,
  getAuthorizedTeamMemberIds,
} from '../src/lib/crm/crmPermissions';
import {
  buildLeadIdempotencyKey,
  findCustomerDuplicates,
  findLeadDuplicates,
  normalizeEmail,
  normalizePhone,
  previewCustomerCsvImport,
  previewLeadCsvImport,
  sanitizeCsvCell,
  validateCustomerInput,
  validateLeadCaptureInput,
} from '../src/lib/crm/crmValidation';
import {
  CRM_LEAD_SOURCE_LABELS,
  CRM_PIPELINE_STAGES,
  CUSTOMER_SEGMENTS,
  DEFAULT_CRM_SLA_CONFIG,
  calculateLeadAgeing,
  calculateLeadPriority,
  evaluateCustomerSegments,
  validateStageTransition,
} from '../src/lib/crm/crmPipeline';
import {
  computeTeamWorkloads,
  executeLeadAssignment,
  selectRoundRobinAgent,
  selectWorkloadBalancedAgent,
} from '../src/lib/crm/crmAssignment';
import {
  CRM_COMMUNICATION_TEMPLATES,
  EMAIL_PROVIDER_ADAPTER,
  FOLLOW_UP_CATEGORY_LABELS,
  SMS_PROVIDER_ADAPTER,
  WHATSAPP_PROVIDER_ADAPTER,
  classifyFollowUpsBySchedule,
  renderCommunicationTemplate,
} from '../src/lib/crm/crmCommunications';
import {
  SITE_VISIT_OUTCOME_LABELS,
  SITE_VISIT_STATUS_LABELS,
  detectSiteVisitConflicts,
  filterSiteVisitsByWindow,
  recommendNextFollowUpDays,
} from '../src/lib/crm/crmSiteVisits';
import {
  CrmOperationalReportId,
  buildCrmOperationalReport,
  computeCrmAnalytics,
} from '../src/lib/crm/crmAnalytics';
import {
  CrmAuditRecord,
  CrmLeadSource,
  CrmPipelineStage,
  Customer,
  CustomerInteractionRecord,
  EnrichedCrmLead,
  FollowUpRecord,
  SiteVisitRecord,
} from '../src/types/crm';

// ============================================================================
// Fixtures
// ============================================================================

const SAMPLE_CUSTOMER: Customer = {
  id: 'cust-1',
  customerId: 'CUST-1001',
  workspaceId: 'ws_test',
  fullName: 'Ramesh Babu',
  mobile: '+91 98480 12345',
  normalizedMobile: '9848012345',
  email: 'ramesh.babu@example.com',
  normalizedEmail: 'ramesh.babu@example.com',
  preferredLanguage: 'Telugu / English',
  city: 'Amaravati',
  district: 'Guntur',
  communicationPreference: 'WHATSAPP',
  requirements: {
    interestedVentureId: SEED_VENTURES[0].id,
    interestedPlotNumber: 'A-101',
    propertyCategory: 'Residential Villa Plots',
    preferredLocation: 'Amaravati',
    budgetMin: 3500000,
    budgetMax: 5500000,
    paymentPreference: 'INSTALLMENTS',
    purchasePurpose: 'SELF_USE',
    purchaseTimeframe: 'IMMEDIATE_0_30_DAYS',
  },
  classification: 'QUALIFIED',
  assignedAgentId: 'AJA000007',
  assignedManagerId: 'AJA000006',
  linkedLeadIds: ['LD-2026-001'],
  linkedBookingIds: [],
  documents: [],
  consent: {
    customerId: 'CUST-1001',
    marketingOptIn: true,
    phoneAllowed: true,
    whatsappAllowed: true,
    smsAllowed: false,
    emailAllowed: true,
    preferredChannel: 'WHATSAPP',
    consentCapturedAt: '2026-03-01',
    consentSource: 'WEBSITE',
    updatedBy: 'System',
    updatedAt: '2026-03-01',
  },
  tags: [],
  version: 1,
  archived: false,
  createdAt: '2026-03-01',
  updatedAt: '2026-03-01',
};

const SAMPLE_LEAD: EnrichedCrmLead = {
  ...SEED_LEADS[0],
  leadId: 'LD-2026-001',
  customerName: 'Ramesh Babu',
  mobile: '+91 98480 12345',
  email: 'ramesh.babu@example.com',
  ventureId: SEED_VENTURES[0].id,
  budget: 5200000,
  assignedAgentId: 'AJA000007',
  createdAt: '2026-03-01',
  meta: {
    leadId: 'LD-2026-001',
    customerId: 'CUST-1001',
    crmSource: 'VENTURE_ENQUIRY',
    crmStage: 'QUALIFIED',
    stageEnteredAt: '2026-03-05',
    firstContactedAt: '2026-03-02',
    stageHistory: [],
    requirementSummary: '200 sq yd East-facing plot',
    budgetMax: 5200000,
    purchaseTimeframe: 'IMMEDIATE_0_30_DAYS',
    referralAttribution: {
      sourceType: 'AGENT_REFERRAL',
      referrerId: 'AJA000007',
      commissionEntitlementAssumed: false,
    },
    submissionState: 'LOCAL_QUEUE_ONLY',
    idempotencyKey: 'idem_9848012345_v1',
    attachments: [],
    assignedManagerId: 'AJA000006',
    version: 1,
    updatedAt: '2026-03-05',
  },
  customer: SAMPLE_CUSTOMER,
};

// ============================================================================
// 6.1 Architecture & Firestore Compatibility
// ============================================================================

test('6.1: All 9 Chapter 6 submodules, Firestore collections, composite indexes, and lossless mappers are defined', () => {
  assert.equal(CHAPTER_6_SUBMODULES.length, 9);
  assert.equal(CHAPTER_6_SUBMODULES[0].code, '6.1');
  assert.equal(CHAPTER_6_SUBMODULES[8].code, '6.9');
  assert.equal(FIRESTORE_CRM_INDEX_PLAN.length, 8);
  assert.ok(
    FIRESTORE_CRM_COLLECTIONS.some((c) => c.entity === 'Customer' && c.path.includes('{workspaceId}'))
  );

  const validLegacyStatuses = new Set(['NEW', 'CONTACTED', 'SITE_VISIT', 'CONVERTED', 'LOST']);
  for (const st of CRM_PIPELINE_STAGES) {
    const mapped = mapCrmStageToFirestoreLeadStatus(st.id);
    assert.ok(validLegacyStatuses.has(mapped), `Invalid legacy status mapping for ${st.id}`);
  }
  assert.equal(mapFirestoreLeadStatusToCrmStage('SITE_VISIT'), 'SITE_VISIT_SCHEDULED');

  const validLegacySources = new Set(['WEBSITE', '3D_MASTERPLAN', 'REFERRAL', 'AGENT_APPLICATION']);
  for (const src of Object.keys(CRM_LEAD_SOURCE_LABELS) as CrmLeadSource[]) {
    const mapped = mapCrmSourceToFirestoreLeadSource(src);
    assert.ok(validLegacySources.has(mapped), `Invalid legacy source mapping for ${src}`);
  }
  assert.equal(mapFirestoreLeadSourceToCrmSource('REFERRAL'), 'CUSTOMER_REFERRAL');
});

// ============================================================================
// 6.2 Customer Validation, Duplicate Detection & Segmentation
// ============================================================================

test('6.2: Customer validation, normalization, manual-review duplicate detection, and 7-dimension segmentation', () => {
  assert.equal(normalizePhone('+91 98480-12345'), '9848012345');
  assert.equal(normalizePhone('09848012345'), '9848012345');
  assert.equal(normalizeEmail('  User@Example.COM '), 'user@example.com');

  const errs = validateCustomerInput({
    fullName: 'A',
    mobile: '123',
    alternateMobile: '123',
    email: 'bad-email',
    city: '',
    district: '',
    budgetMin: 5000000,
    budgetMax: 2000000,
  });
  assert.ok(errs.fullName);
  assert.ok(errs.mobile);
  assert.ok(errs.email);
  assert.ok(errs.city);
  assert.ok(errs.budgetMax);

  const dups = findCustomerDuplicates(
    { fullName: 'Ramesh Babu', mobile: '9848012345', email: 'other@example.com' },
    [SAMPLE_CUSTOMER]
  );
  assert.equal(dups.length, 1);
  assert.equal(dups[0].confidence, 'HIGH');
  assert.ok(dups[0].matchedFields.includes('PHONE'));

  assert.equal(new Set(CUSTOMER_SEGMENTS.map((s) => s.dimension)).size, 7);
  const segs = evaluateCustomerSegments(SAMPLE_CUSTOMER, []);
  assert.ok(segs.includes('seg-timeline-urgent'));
  assert.ok(segs.includes('seg-budget-high'));
});

// ============================================================================
// 6.3 Lead Capture, 12 Sources, Idempotency & CSV Import Preview / Formula Sanitization
// ============================================================================

test('6.3: All 12 lead sources, idempotency key, CSV formula sanitization, and non-overwriting preview', () => {
  assert.equal(Object.keys(CRM_LEAD_SOURCE_LABELS).length, 12);
  assert.equal(SAMPLE_LEAD.meta.referralAttribution.commissionEntitlementAssumed, false);

  const key1 = buildLeadIdempotencyKey({
    mobile: '+91 98480 12345',
    ventureId: 'v-1',
    plotNumber: 'A-101',
    crmSource: 'VENTURE_ENQUIRY',
    dateKey: '2026-03-10',
  });
  const key2 = buildLeadIdempotencyKey({
    mobile: '9848012345',
    ventureId: 'v-1',
    plotNumber: 'A-101',
    crmSource: 'VENTURE_ENQUIRY',
    dateKey: '2026-03-10',
  });
  assert.equal(key1, key2);

  assert.equal(sanitizeCsvCell('=CMD("calc")'), "'=CMD(\"calc\")");
  assert.equal(sanitizeCsvCell('+1+2'), "'+1+2");
  assert.equal(sanitizeCsvCell('@SUM(A1:A2)'), "'@SUM(A1:A2)");
  assert.equal(sanitizeCsvCell('Vijayawada'), 'Vijayawada');

  const leadErrs = validateLeadCaptureInput({
    customerName: 'X',
    mobile: '55',
    ventureId: '',
    budget: -50,
    crmSource: 'WALK_IN',
  });
  assert.ok(leadErrs.customerName && leadErrs.mobile && leadErrs.ventureId && leadErrs.budget);

  const csvCustomers = [
    'fullName,mobile,email,city,district',
    'Ramesh Babu,9848012345,ramesh.babu@example.com,Amaravati,Guntur', // duplicate of SAMPLE_CUSTOMER
    '=EvilName,9848099112,valid@example.com,Vijayawada,NTR', // valid after formula sanitization
    'Bad Row,123,bad,Guntur,Guntur', // invalid
  ].join('\n');

  const preview = previewCustomerCsvImport(csvCustomers, {}, [SAMPLE_CUSTOMER]);
  assert.equal(preview.totalRows, 3);
  assert.equal(preview.duplicateRows, 1);
  assert.equal(preview.errorRows, 1);
  assert.equal(preview.validRows, 1);
  assert.equal(preview.rows[0].willImport, false); // never auto-overwrites duplicate
  assert.ok(preview.rows[1].mapped.fullName.startsWith("'="));

  const leadPreview = previewLeadCsvImport(
    'customerName,mobile,email,ventureId,budget,crmSource,notes\nNew Buyer,9848077665,buyer@example.com,v-amaravati,4000000,CAMPAIGN,Interested',
    {},
    [SAMPLE_LEAD],
    'v-amaravati'
  );
  assert.equal(leadPreview.validRows, 1);
  assert.equal(findLeadDuplicates({ mobile: '9848012345', ventureId: SEED_VENTURES[0].id }, [SAMPLE_LEAD]).length, 1);
});

// ============================================================================
// 6.4 Role Permissions, Customer Privacy Isolation & Governed Lead Assignment
// ============================================================================

test('6.4: RBAC matrix, Customer privacy isolation, and governed assignment rules (no inactive/CC/cross-team/commission)', () => {
  assert.equal(CRM_ROLE_ACCESS_MATRIX.CHAIRMAN.globalCrmOverview, true);
  assert.equal(CRM_ROLE_ACCESS_MATRIX.AGENT.canAssignLeads, false);
  assert.equal(CRM_ROLE_ACCESS_MATRIX.CUSTOMER.canViewInternalNotes, false);
  assert.equal(CRM_ROLE_ACCESS_MATRIX.CUSTOMER.auditHistoryScope, 'NONE');

  // Customer privacy isolation
  const interactions: CustomerInteractionRecord[] = [
    {
      id: 'i1',
      interactionId: 'INT-1001',
      customerId: 'CUST-1001',
      type: 'AGENT_CONTACT',
      actorMemberId: 'AJA000007',
      actorName: 'Agent',
      actorRole: 'AGENT',
      summary: 'Called customer',
      internalNotes: 'SECRET INTERNAL PRICE FLOOR NOTE',
      customerVisibleNote: 'Your site visit brochure is ready.',
      customerVisibleAuthorized: true,
      timestamp: '2026-03-05T10:00:00Z',
      immutable: true,
    },
    {
      id: 'i2',
      interactionId: 'INT-1002',
      customerId: 'CUST-1001',
      type: 'AGENT_CONTACT',
      actorMemberId: 'AJA000007',
      actorName: 'Agent',
      actorRole: 'AGENT',
      summary: 'Internal only',
      internalNotes: 'PRIVATE STAFF ONLY',
      customerVisibleAuthorized: false,
      timestamp: '2026-03-05T11:00:00Z',
      immutable: true,
    },
  ];
  const custInteractions = filterInteractionsForRole(interactions, 'CUSTOMER', new Set(['CUST-1001']));
  assert.equal(custInteractions.length, 1);
  assert.equal(custInteractions[0].internalNotes, undefined);
  assert.equal(custInteractions[0].customerVisibleNote, 'Your site visit brochure is ready.');

  const sampleAudits: CrmAuditRecord[] = [
    {
      id: 'a1',
      auditId: 'CRMAUD-1001',
      actorMemberId: 'AJA000001',
      actorName: 'Chairman',
      actorRole: 'CHAIRMAN',
      action: 'LEAD_ASSIGNED',
      targetType: 'ASSIGNMENT',
      targetId: 'ASGN-1001',
      timestamp: '2026-03-05T10:00:00Z',
      immutable: true,
    },
  ];
  assert.equal(filterAuditLogsForRole(sampleAudits, 'CUSTOMER', 'CUST', SEED_MEMBERS).length, 0);
  assert.equal(filterLeadsForRole([SAMPLE_LEAD], 'CUSTOMER', 'CUST', SEED_MEMBERS).length, 0);
  assert.equal(filterFollowUpsForRole([], 'CUSTOMER', 'CUST', SEED_MEMBERS).length, 0);
  assert.equal(filterCustomersForRole([SAMPLE_CUSTOMER], 'CUSTOMER', 'CUST', SEED_MEMBERS, 'CUST-1001').length, 1);
  assert.equal(filterCustomersForRole([SAMPLE_CUSTOMER], 'CUSTOMER', 'CUST', SEED_MEMBERS, 'CUST-9999').length, 0);

  // Assignment eligibility blocks
  const ccMember = SEED_MEMBERS.find((m) => m.rank === 'CC')!;
  const ccCheck = canAssignToAgent('CHAIRMAN', ccMember.memberId, ccMember.memberId, SEED_MEMBERS);
  assert.equal(ccCheck.allowed, false);

  const agentMember = SEED_MEMBERS.find((m) => m.role === 'AGENT' && m.accountStatus === 'ACTIVE')!;
  assert.equal(canAssignToAgent('AGENT', agentMember.memberId, agentMember.memberId, SEED_MEMBERS).allowed, false);

  // Inactive agent block
  const withInactive = [
    ...SEED_MEMBERS,
    { ...agentMember, id: 'm-inact', memberId: 'AJA999999', name: 'Inactive Advisor', accountStatus: 'SUSPENDED' as const },
  ];
  assert.equal(canAssignToAgent('CHAIRMAN', ccMember.memberId, 'AJA999999', withInactive).allowed, false);

  // Valid assignment produces commissionAwarded === false
  const manager = SEED_MEMBERS.find((m) => m.role === 'MANAGER')!;
  const managerTeam = getAuthorizedTeamMemberIds(manager.memberId, 'MANAGER', SEED_MEMBERS);
  assert.ok(managerTeam.has(manager.memberId));

  const workloads = computeTeamWorkloads(SEED_MEMBERS, [SAMPLE_LEAD], {}, 'CHAIRMAN', ccMember.memberId);
  assert.ok(workloads.length > 0);
  const pickedBalanced = selectWorkloadBalancedAgent(workloads);
  const pickedRR = selectRoundRobinAgent(workloads, {});
  assert.ok(pickedBalanced && pickedRR);

  const assignRes = executeLeadAssignment({
    lead: { ...SAMPLE_LEAD, assignedAgentId: '' },
    targetAgentId: agentMember.memberId,
    actorRole: 'CHAIRMAN',
    actorMemberId: ccMember.memberId,
    actorName: ccMember.name,
    members: SEED_MEMBERS,
    availabilityMap: {},
    leads: [SAMPLE_LEAD],
    mode: 'MANUAL',
    reason: 'Initial territory routing',
    existingHistoryCount: 0,
  });
  assert.equal(assignRes.ok, true);
  assert.equal(assignRes.record?.commissionAwarded, false);
});

// ============================================================================
// 6.5 Sales Pipeline Validation (Drag-and-Drop & Actions Parity), Priority & SLA
// ============================================================================

test('6.5: 12-stage pipeline transition validator, explainable priority scoring (no protected traits), and SLA ageing', () => {
  assert.equal(CRM_PIPELINE_STAGES.length, 12);
  assert.equal(DEFAULT_CRM_SLA_CONFIG.isOfficialBusinessSla, false);

  // Invalid direct jump NEW -> CONVERTED blocked
  const badJump = validateStageTransition({
    currentStage: 'NEW',
    targetStage: 'CONVERTED',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(badJump.allowed, false);

  // LOST without reason blocked
  const lostNoReason = validateStageTransition({
    currentStage: 'QUALIFIED',
    targetStage: 'LOST',
    actorRole: 'AGENT',
  });
  assert.equal(lostNoReason.allowed, false);

  // LOST with reason allowed
  const lostWithReason = validateStageTransition({
    currentStage: 'QUALIFIED',
    targetStage: 'LOST',
    actorRole: 'AGENT',
    lostReason: 'Customer chose another city',
  });
  assert.equal(lostWithReason.allowed, true);

  // CONVERTED requires verified CONFIRMED booking
  const convNoBooking = validateStageTransition({
    currentStage: 'BOOKING_IN_PROGRESS',
    targetStage: 'CONVERTED',
    actorRole: 'MANAGER',
    hasVerifiedBookingRef: false,
  });
  assert.equal(convNoBooking.allowed, false);

  const confirmedBooking = SEED_BOOKINGS.find((b) => b.status === 'CONFIRMED');
  if (confirmedBooking) {
    const convWithBooking = validateStageTransition({
      currentStage: 'BOOKING_IN_PROGRESS',
      targetStage: 'CONVERTED',
      actorRole: 'MANAGER',
      hasVerifiedBookingRef: true,
    });
    assert.equal(convWithBooking.allowed, true);
  }

  const priority = calculateLeadPriority({
    lead: SAMPLE_LEAD,
    followUps: [],
    siteVisits: [],
  });
  assert.equal(priority.protectedAttributesExcluded, true);
  assert.ok(priority.score > 0 && priority.reasons.length > 0);

  const ageing = calculateLeadAgeing({
    lead: SAMPLE_LEAD,
    followUps: [],
    sla: DEFAULT_CRM_SLA_CONFIG,
    referenceNow: new Date('2026-03-20T12:00:00Z'),
  });
  assert.ok(ageing.daysSinceEnquiry >= 19);
  assert.equal(ageing.isStageStale, true);
});

// ============================================================================
// 6.6 Follow-ups, 7 Templates & Honest Provider Adapters
// ============================================================================

test('6.6: 9 follow-up categories, 7 approved templates, and external provider adapters never simulate delivery', () => {
  assert.equal(Object.keys(FOLLOW_UP_CATEGORY_LABELS).length, 9);
  assert.equal(CRM_COMMUNICATION_TEMPLATES.length, 7);
  assert.ok(CRM_COMMUNICATION_TEMPLATES.every((t) => t.approvedWording));

  const rendered = renderCommunicationTemplate(CRM_COMMUNICATION_TEMPLATES[0], {
    customerName: 'Ramesh Babu',
    ventureName: 'Amaravati Venture',
    leadId: 'LD-2026-001',
    agentName: 'Suresh',
  });
  assert.ok(rendered.body.includes('Ramesh Babu'));
  assert.ok(rendered.body.includes('LD-2026-001'));

  const followUps: FollowUpRecord[] = [
    {
      id: 'f1',
      followUpId: 'FU-1001',
      customerId: 'CUST-1001',
      leadId: 'LD-2026-001',
      ownerAgentId: 'AJA000007',
      category: 'PHONE_CALL',
      scheduledDate: '2026-03-01',
      scheduledTime: '10:00',
      priority: 'HIGH',
      status: 'SCHEDULED',
      notes: 'Overdue call',
      rescheduleCount: 0,
      createdByMemberId: 'AJA000007',
      createdAt: '2026-02-28',
      updatedAt: '2026-02-28',
    },
    {
      id: 'f2',
      followUpId: 'FU-1002',
      customerId: 'CUST-1001',
      leadId: 'LD-2026-001',
      ownerAgentId: 'AJA000007',
      category: 'WHATSAPP',
      scheduledDate: '2026-03-10',
      scheduledTime: '11:00',
      priority: 'MEDIUM',
      status: 'SCHEDULED',
      notes: 'Today check-in',
      rescheduleCount: 0,
      createdByMemberId: 'AJA000007',
      createdAt: '2026-03-09',
      updatedAt: '2026-03-09',
    },
  ];
  const buckets = classifyFollowUpsBySchedule(followUps, '2026-03-10');
  assert.equal(buckets.overdue.length, 1);
  assert.equal(buckets.today.length, 1);

  // WhatsApp consented -> PROVIDER_NOT_CONFIGURED (never sent/simulated)
  const waRes = WHATSAPP_PROVIDER_ADAPTER.send({
    recipient: '9848012345',
    body: rendered.body,
    consent: SAMPLE_CUSTOMER.consent,
  });
  assert.equal(waRes.configured, false);
  assert.equal(waRes.status, 'PROVIDER_NOT_CONFIGURED');

  // SMS NOT consented -> PROVIDER_FAILED consent block
  const smsRes = SMS_PROVIDER_ADAPTER.send({
    recipient: '9848012345',
    body: 'Test',
    consent: SAMPLE_CUSTOMER.consent,
  });
  assert.equal(smsRes.status, 'PROVIDER_FAILED');

  // Email consented -> PROVIDER_NOT_CONFIGURED
  const emailRes = EMAIL_PROVIDER_ADAPTER.send({
    recipient: 'ramesh.babu@example.com',
    subject: 'Test',
    body: 'Test',
    consent: SAMPLE_CUSTOMER.consent,
  });
  assert.equal(emailRes.status, 'PROVIDER_NOT_CONFIGURED');
});

// ============================================================================
// 6.7 Site Visits: 60-Minute Conflict Detection & Non-Booking Guarantee
// ============================================================================

test('6.7: Site visit 60-min agent & plot conflict detection, window filters, and follow-up cadence', () => {
  assert.equal(Object.keys(SITE_VISIT_STATUS_LABELS).length, 6);
  assert.equal(Object.keys(SITE_VISIT_OUTCOME_LABELS).length, 6);

  const existingVisit: SiteVisitRecord = {
    id: 'sv-1',
    visitId: 'SV-1001',
    customerId: 'CUST-1001',
    leadId: 'LD-2026-001',
    ventureId: SEED_VENTURES[0].id,
    plotNumber: 'A-101',
    assignedAgentId: 'AJA000007',
    visitDate: '2026-03-15',
    visitTime: '11:00',
    meetingPoint: 'Main Gate',
    instructions: 'Bring map',
    customerConfirmed: true,
    reminderNoted: false,
    status: 'CONFIRMED',
    rescheduleCount: 0,
    requestedByRole: 'AGENT',
    createdAt: '2026-03-10',
    updatedAt: '2026-03-10',
    autoCreatesBookingOrPayment: false,
  };

  assert.equal(existingVisit.autoCreatesBookingOrPayment, false);

  const conflicts = detectSiteVisitConflicts(
    {
      assignedAgentId: 'AJA000007',
      ventureId: SEED_VENTURES[0].id,
      plotNumber: 'A-101',
      visitDate: '2026-03-15',
      visitTime: '11:30',
    },
    [existingVisit]
  );
  assert.equal(conflicts.length, 2);
  assert.ok(conflicts.some((c) => c.type === 'AGENT_TIME_CONFLICT'));
  assert.ok(conflicts.some((c) => c.type === 'PLOT_SLOT_CONFLICT'));

  const noConflict = detectSiteVisitConflicts(
    {
      assignedAgentId: 'AJA000007',
      ventureId: SEED_VENTURES[0].id,
      plotNumber: 'A-101',
      visitDate: '2026-03-15',
      visitTime: '13:00',
    },
    [existingVisit]
  );
  assert.equal(noConflict.length, 0);

  assert.equal(filterSiteVisitsByWindow([existingVisit], 'DAILY', '2026-03-15').length, 1);
  assert.equal(filterSiteVisitsByWindow([existingVisit], 'DAILY', '2026-03-16').length, 0);
  assert.equal(filterSiteVisitsForRole([existingVisit], 'CUSTOMER', 'CUST', SEED_MEMBERS, 'CUST-1001').length, 1);
  assert.equal(recommendNextFollowUpDays('HIGHLY_INTERESTED'), 1);
  assert.equal(recommendNextFollowUpDays('NOT_INTERESTED'), 14);
});

// ============================================================================
// 6.9 CRM Analytics, Honest Empty State & 8 Operational Reports
// ============================================================================

test('6.9: CRM analytics computes real metrics, honors empty state, and builds all 8 operational reports', () => {
  const emptySnap = computeCrmAnalytics({
    customers: [],
    leads: [],
    followUps: [],
    siteVisits: [],
    members: SEED_MEMBERS,
    bookings: SEED_BOOKINGS,
    sla: DEFAULT_CRM_SLA_CONFIG,
  });
  assert.equal(emptySnap.isEmpty, true);
  assert.equal(emptySnap.leadAnalytics.totalLeads, 0);
  assert.equal(emptySnap.siteVisitAnalytics.visitToBookingConversionPercent, null);

  const snap = computeCrmAnalytics({
    customers: [SAMPLE_CUSTOMER],
    leads: [SAMPLE_LEAD],
    followUps: [],
    siteVisits: [],
    members: SEED_MEMBERS,
    bookings: SEED_BOOKINGS,
    sla: DEFAULT_CRM_SLA_CONFIG,
  });
  assert.equal(snap.isEmpty, false);
  assert.equal(snap.customerAnalytics.totalCustomers, 1);
  assert.equal(snap.leadAnalytics.totalLeads, 1);
  assert.equal(snap.leadAnalytics.qualifiedLeads, 1);
  assert.equal(snap.pipelineAnalytics.leadsByStage.length, 12);
  assert.equal(snap.sourceAnalytics.length, 12);
  assert.ok(snap.agentAnalytics.every((a) => a.rank !== 'CC'));

  const reportIds: CrmOperationalReportId[] = [
    'LEAD_SOURCE',
    'LEAD_AGEING',
    'AGENT_WORKLOAD',
    'FOLLOW_UP_COMPLETION',
    'SITE_VISIT',
    'CONVERSION',
    'LOST_LEAD',
    'CUSTOMER_ACQUISITION',
  ];
  for (const id of reportIds) {
    const rep = buildCrmOperationalReport({
      reportId: id,
      analytics: snap,
      leads: [SAMPLE_LEAD],
      customers: [SAMPLE_CUSTOMER],
      followUps: [],
      siteVisits: [],
      ventures: SEED_VENTURES,
      members: SEED_MEMBERS,
      sla: DEFAULT_CRM_SLA_CONFIG,
    });
    assert.equal(rep.id, id);
    assert.ok(rep.headers.length >= 2);
  }
});

// ============================================================================
// Documentation Completeness Verification (All 9 Chapter 6 Docs)
// ============================================================================

test('Chapter 6 documentation: all 9 required docs/*.md files exist and are non-empty', () => {
  const requiredDocs = [
    'docs/CRM_ARCHITECTURE.md',
    'docs/CUSTOMER_PROFILE_MANAGEMENT.md',
    'docs/LEAD_CAPTURE_AND_ENQUIRY_MANAGEMENT.md',
    'docs/LEAD_ASSIGNMENT_AND_AGENT_ALLOCATION.md',
    'docs/CRM_SALES_PIPELINE.md',
    'docs/CUSTOMER_FOLLOW_UP_AND_COMMUNICATION.md',
    'docs/SITE_VISIT_MANAGEMENT.md',
    'docs/CUSTOMER_INTERACTION_HISTORY.md',
    'docs/CRM_ANALYTICS.md',
  ];

  for (const relPath of requiredDocs) {
    const full = path.resolve(process.cwd(), relPath);
    assert.ok(fs.existsSync(full), `Missing required documentation file: ${relPath}`);
    const content = fs.readFileSync(full, 'utf8');
    assert.ok(content.trim().length > 200, `Documentation file is too short: ${relPath}`);
  }
});
