import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SEED_MEMBERS, SEED_PLOTS, SEED_VENTURES } from '../src/data/seedData';
import {
  CHAPTER_7_SUBMODULES,
  FIRESTORE_BOOKING_COLLECTIONS,
  FIRESTORE_BOOKING_INDEX_PLAN,
  mapExtendedBookingStatusToLegacy,
  mapExtendedPaymentStatusToLegacy,
} from '../src/lib/booking/bookingFirestoreConfig';
import {
  BOOKING_ROLE_MATRIX,
  checkApprovalAuthorization,
  checkPaymentVerificationAuthorization,
  filterBookingsForRole,
  filterDocumentsForRole,
} from '../src/lib/booking/bookingPermissions';
import {
  generateUniqueBookingRef,
  validateBookingTransition,
  validateNewBookingRequest,
} from '../src/lib/booking/bookingStateMachine';
import {
  buildPlotAvailabilityViews,
  createValidatedPlotReservation,
  isReservationExpired,
  releasePlotReservation,
} from '../src/lib/booking/propertyReservationService';
import {
  buildPaymentIdempotencyKey,
  calculateBookingPaymentAllocation,
  createPaymentReceiptRecord,
  getPaymentGatewayAdapterStatus,
  markReceiptsReversedForPayment,
  reissuePaymentReceipt,
  validateNewBookingPayment,
  validatePaymentVerificationAction,
} from '../src/lib/booking/bookingPaymentService';
import {
  createCancellationRequest,
  reviewCancellationRequest,
  updateRefundStatus,
} from '../src/lib/booking/bookingCancellationService';
import {
  BOOKING_DOCUMENT_CATEGORIES,
  createBookingDocumentMetadata,
  generatePrintableBookingTemplate,
  getESignatureAdapterStatus,
  NON_EXECUTED_TEMPLATE_DISCLAIMER,
  reviewBookingDocument,
} from '../src/lib/booking/bookingDocumentService';
import {
  buildBookingAnalyticsCsv,
  computeBookingAnalytics,
} from '../src/lib/booking/bookingAnalyticsService';
import type { EnrichedBooking, EnrichedBookingPayment } from '../src/types/booking';

function makeSampleBooking(overrides: Partial<EnrichedBooking> = {}): EnrichedBooking {
  const plot = SEED_PLOTS.find((p) => p.status === 'AVAILABLE') ?? SEED_PLOTS[0];
  const venture = SEED_VENTURES.find((v) => v.id === plot.ventureId) ?? SEED_VENTURES[0];
  const agent = SEED_MEMBERS.find((m) => m.role === 'AGENT') ?? SEED_MEMBERS[0];

  return {
    id: 'bk-test-1',
    bookingId: 'BK-2026-0901',
    ventureId: venture.id,
    plotId: plot.id,
    plotNumber: plot.plotNumber,
    customerName: 'Ramesh Rao',
    customerMobile: '9876543210',
    agentMemberId: agent.id,
    sponsorChainIds: [agent.id],
    areaSqYd: plot.areaSqYd,
    rateColumn: plot.commissionRateColumn,
    agreementAmount: plot.totalPrice,
    advanceAmount: 100000,
    collectedAmount: 0,
    status: 'PENDING_APPROVAL',
    bookedAt: '2026-12-20',
    ventureName: venture.name,
    agentName: agent.name,
    verifiedPaidAmount: 0,
    pendingPaymentAmount: 0,
    outstandingBalance: plot.totalPrice,
    meta: {
      bookingId: 'BK-2026-0901',
      workspaceId: 'ws-test',
      customerId: 'cust-001',
      leadId: 'LD-1001',
      publishedPrice: plot.totalPrice,
      agreedPrice: plot.totalPrice,
      pricingApprovalStatus: 'PUBLISHED_PRICE',
      extendedStatus: 'PENDING_VERIFICATION',
      preferredPaymentMethod: 'NEFT',
      customerRemarks: 'Standard plan',
      termsAcknowledged: true,
      termsAcknowledgedAt: '2026-12-20T10:00:00Z',
      bookingItems: [],
      statusHistory: [],
      createdByActorId: agent.id,
      createdByRole: 'AGENT',
      commissionAutoAwarded: false,
      requiresCommissionGovernanceApproval: true,
      version: 1,
      createdAt: '2026-12-20T10:00:00Z',
      updatedAt: '2026-12-20T10:00:00Z',
    },
    ...overrides,
  };
}

function makeSamplePayment(
  booking: EnrichedBooking,
  overrides: Partial<EnrichedBookingPayment> = {}
): EnrichedBookingPayment {
  const ref = overrides.reference ?? 'UTR20260901001';
  const amount = overrides.amount ?? 150000;
  return {
    id: 'pay-test-1',
    paymentId: 'PAY-2026-0901',
    bookingId: booking.bookingId,
    customerName: booking.customerName,
    amount,
    method: 'BANK_TRANSFER',
    reference: ref,
    status: 'PENDING',
    paidAt: '2026-12-21',
    bookingRef: booking.bookingId,
    plotNumber: booking.plotNumber,
    ventureId: booking.ventureId,
    ventureName: booking.ventureName,
    meta: {
      paymentId: 'PAY-2026-0901',
      workspaceId: 'ws-test',
      bookingId: booking.bookingId,
      customerId: booking.meta.customerId,
      category: 'BOOKING_AMOUNT',
      extendedMethod: 'NEFT',
      extendedStatus: 'SUBMITTED',
      idempotencyKey: buildPaymentIdempotencyKey({
        bookingId: booking.bookingId,
        amount,
        method: 'NEFT',
        transactionReference: ref,
      }),
      transactionReference: ref,
      recordedByActorId: booking.agentMemberId,
      recordedByActorName: booking.agentName,
      recordedByRole: 'AGENT',
      evidenceSummary: 'NEFT credit slip',
      evidenceVerified: false,
      commissionAutoTriggered: false,
      createdAt: '2026-12-21T10:00:00Z',
      updatedAt: '2026-12-21T10:00:00Z',
    },
    ...overrides,
  };
}

test('7.1 Architecture: 9 submodules, 7 Firestore collections, index plan, and lossless legacy mappers', () => {
  assert.equal(CHAPTER_7_SUBMODULES.length, 9);
  assert.equal(FIRESTORE_BOOKING_COLLECTIONS.length, 7);
  assert.ok(FIRESTORE_BOOKING_INDEX_PLAN.length >= 8);
  assert.equal(mapExtendedBookingStatusToLegacy('DRAFT'), 'PENDING_APPROVAL');
  assert.equal(mapExtendedBookingStatusToLegacy('FULLY_PAID'), 'CONFIRMED');
  assert.equal(mapExtendedBookingStatusToLegacy('REFUNDED'), 'CANCELLED');
  assert.equal(mapExtendedPaymentStatusToLegacy('SUBMITTED'), 'PENDING');
  assert.equal(mapExtendedPaymentStatusToLegacy('VERIFIED'), 'VERIFIED');
  assert.equal(mapExtendedPaymentStatusToLegacy('REVERSED'), 'REJECTED');

  const uniqueRef = generateUniqueBookingRef(['BK-2026-0001', 'BK-2026-0002'], 2026);
  assert.equal(uniqueRef, 'BK-2026-0003');
});

test('7.2 Inventory Reservation: collision prevention, optimistic concurrency guard, and explicit expiry release', () => {
  const availablePlot = SEED_PLOTS.find((p) => p.status === 'AVAILABLE')!;
  const agent = SEED_MEMBERS.find((m) => m.role === 'AGENT')!;
  const manager = SEED_MEMBERS.find((m) => m.role === 'MANAGER')!;

  // Stale version conflict rejected
  const conflictRes = createValidatedPlotReservation({
    workspaceId: 'ws-test',
    plot: availablePlot,
    expectedPlotVersion: 1,
    currentPlotVersion: 2,
    existingReservations: [],
    existingBookings: [],
    customerName: 'Sita Devi',
    customerMobile: '9123456789',
    reservedByActorId: agent.id,
    reservedByActorName: agent.name,
    reservedByRole: 'AGENT',
    assignedAgentId: agent.id,
    holdDurationHours: 24,
    nowIso: '2026-12-20T00:00:00Z',
  });
  assert.equal(conflictRes.success, false);
  assert.match(conflictRes.error ?? '', /Concurrency conflict/i);

  // Valid reservation succeeds
  const created = createValidatedPlotReservation({
    workspaceId: 'ws-test',
    plot: availablePlot,
    expectedPlotVersion: 1,
    currentPlotVersion: 1,
    existingReservations: [],
    existingBookings: [],
    customerName: 'Sita Devi',
    customerMobile: '9123456789',
    reservedByActorId: agent.id,
    reservedByActorName: agent.name,
    reservedByRole: 'AGENT',
    assignedAgentId: agent.id,
    holdDurationHours: 24,
    nowIso: '2026-12-20T00:00:00Z',
  });
  assert.equal(created.success, true);
  assert.ok(created.reservation);

  // Duplicate concurrent reservation on same plot blocked
  const duplicateRes = createValidatedPlotReservation({
    workspaceId: 'ws-test',
    plot: availablePlot,
    expectedPlotVersion: 2,
    currentPlotVersion: 2,
    existingReservations: [created.reservation!],
    existingBookings: [],
    customerName: 'Another Buyer',
    customerMobile: '9988776655',
    reservedByActorId: manager.id,
    reservedByActorName: manager.name,
    reservedByRole: 'MANAGER',
    assignedAgentId: manager.id,
    nowIso: '2026-12-20T02:00:00Z',
  });
  assert.equal(duplicateRes.success, false);
  assert.match(duplicateRes.error ?? '', /already has active reservation/i);

  // Expiry check does NOT auto-release; explicit release works after expiry timestamp
  assert.equal(isReservationExpired(created.reservation!, '2026-12-20T12:00:00Z'), false);
  assert.equal(isReservationExpired(created.reservation!, '2026-12-22T00:00:00Z'), true);

  const prematureExpire = releasePlotReservation({
    reservation: created.reservation!,
    actorId: manager.id,
    actorRole: 'MANAGER',
    reason: 'Checking premature expiry',
    mode: 'EXPIRE',
    nowIso: '2026-12-20T12:00:00Z',
  });
  assert.equal(prematureExpire.success, false);

  const validExpire = releasePlotReservation({
    reservation: created.reservation!,
    actorId: manager.id,
    actorRole: 'MANAGER',
    reason: 'Hold window elapsed without booking conversion',
    mode: 'EXPIRE',
    nowIso: '2026-12-22T00:00:00Z',
  });
  assert.equal(validExpire.success, true);
  assert.equal(validExpire.updated?.status, 'EXPIRED');
});

test('7.3 & 7.4 Booking Workflow & Approval Governance: pricing protection, anti-self-approval, and transition enforcement', () => {
  const plot = SEED_PLOTS.find((p) => p.status === 'AVAILABLE')!;
  const venture = SEED_VENTURES.find((v) => v.id === plot.ventureId)!;
  const agent = SEED_MEMBERS.find((m) => m.role === 'AGENT')!;
  const chairman = SEED_MEMBERS.find((m) => m.role === 'CHAIRMAN')!;

  // Negotiated price does not silently overwrite published price; flags NEGOTIATION_PENDING
  const negotiatedCheck = validateNewBookingRequest({
    plot,
    venture,
    customerName: 'Kiran Kumar',
    customerMobile: '9848012345',
    agentMemberId: agent.id,
    proposedPrice: plot.totalPrice - 50000,
    advanceAmount: 100000,
    preferredPaymentMethod: 'NEFT',
    termsAcknowledged: true,
    hasActiveBookingOnPlot: false,
    requestingActorId: agent.id,
  });
  assert.equal(negotiatedCheck.valid, true);
  assert.equal(negotiatedCheck.publishedPrice, plot.totalPrice);
  assert.equal(negotiatedCheck.agreedPrice, plot.totalPrice - 50000);
  assert.equal(negotiatedCheck.pricingApprovalStatus, 'NEGOTIATION_PENDING');

  // Cannot skip verification directly to CONFIRMED
  const skipCheck = validateBookingTransition({
    fromStatus: 'PENDING_VERIFICATION',
    toStatus: 'CONFIRMED',
    actorId: chairman.id,
    actorRole: 'CHAIRMAN',
    bookingCreatorId: agent.id,
    bookingAgentId: agent.id,
    pricingApprovalStatus: 'PUBLISHED_PRICE',
    verifiedPaidAmount: 0,
    agreedPrice: plot.totalPrice,
  });
  assert.equal(skipCheck.valid, false);

  // Anti-self-approval: creator cannot approve their own booking even with high role
  const selfApprove = checkApprovalAuthorization({
    actorId: chairman.id,
    actorRole: 'CHAIRMAN',
    bookingCreatorId: chairman.id,
    bookingAgentId: chairman.id,
    stage: 'MANAGEMENT_APPROVAL',
  });
  assert.equal(selfApprove.allowed, false);
  assert.match(selfApprove.reason ?? '', /Self-approval is prohibited/i);

  // Pending negotiated price blocks approval until pricing is explicitly approved
  const blockedByPrice = validateBookingTransition({
    fromStatus: 'PENDING_APPROVAL',
    toStatus: 'APPROVED',
    actorId: chairman.id,
    actorRole: 'CHAIRMAN',
    bookingCreatorId: agent.id,
    bookingAgentId: agent.id,
    pricingApprovalStatus: 'NEGOTIATION_PENDING',
    verifiedPaidAmount: 0,
    agreedPrice: plot.totalPrice - 50000,
  });
  assert.equal(blockedByPrice.valid, false);
  assert.match(blockedByPrice.error ?? '', /Negotiated price requires explicit/i);
});

test('7.5 & 7.6 Payments & Receipts: duplicate protection, verified-only receipts, no auto-commission, honest gateway adapter', () => {
  const booking = makeSampleBooking();
  booking.meta.extendedStatus = 'CONFIRMED';
  const chairman = SEED_MEMBERS.find((m) => m.role === 'CHAIRMAN')!;
  const agent = SEED_MEMBERS.find((m) => m.role === 'AGENT')!;

  // Honest payment gateway adapter never simulates success
  const gw = getPaymentGatewayAdapterStatus();
  assert.equal(gw.status, 'PROVIDER_NOT_CONFIGURED');
  assert.equal(gw.configured, false);

  const gatewayAttempt = validateNewBookingPayment({
    booking,
    amount: 100000,
    category: 'BOOKING_AMOUNT',
    method: 'ONLINE_GATEWAY',
    transactionReference: 'GW-FAKE-001',
    actorId: agent.id,
    actorName: agent.name,
    actorRole: 'AGENT',
    existingPayments: [],
  });
  assert.equal(gatewayAttempt.valid, false);
  assert.match(gatewayAttempt.error ?? '', /PROVIDER_NOT_CONFIGURED/);

  // Customer cannot directly record verified payments
  const customerAttempt = validateNewBookingPayment({
    booking,
    amount: 100000,
    category: 'BOOKING_AMOUNT',
    method: 'UPI',
    transactionReference: 'UPI999888777',
    actorId: 'cust-001',
    actorName: 'Ramesh Rao',
    actorRole: 'CUSTOMER',
    existingPayments: [],
  });
  assert.equal(customerAttempt.valid, false);

  const p1 = makeSamplePayment(booking, { amount: 200000, reference: 'UTR-UNIQUE-77' });

  // Duplicate transaction reference blocked
  const dupAttempt = validateNewBookingPayment({
    booking,
    amount: 200000,
    category: 'BOOKING_AMOUNT',
    method: 'NEFT',
    transactionReference: 'UTR-UNIQUE-77',
    actorId: agent.id,
    actorName: agent.name,
    actorRole: 'AGENT',
    existingPayments: [p1],
  });
  assert.equal(dupAttempt.valid, false);
  assert.match(dupAttempt.error ?? '', /Duplicate payment detected/i);

  // Unverified payment does NOT reduce verified balance and CANNOT issue official receipt
  const allocPending = calculateBookingPaymentAllocation(booking, [p1]);
  assert.equal(allocPending.verifiedPaidTotal, 0);
  assert.equal(allocPending.pendingSubmittedTotal, 200000);
  assert.equal(allocPending.outstandingVerifiedBalance, booking.meta.agreedPrice);

  const blockedOfficialReceipt = createPaymentReceiptRecord({
    workspaceId: 'ws-test',
    booking,
    payment: p1,
    receiptType: 'VERIFIED_RECEIPT',
    existingReceipts: [],
    actorId: chairman.id,
    actorName: chairman.name,
  });
  assert.equal(blockedOfficialReceipt.success, false);

  // Agent cannot verify payment
  const agentVerify = checkPaymentVerificationAuthorization({
    actorId: agent.id,
    actorRole: 'AGENT',
    recordedByActorId: agent.id,
  });
  assert.equal(agentVerify.allowed, false);

  // Finance verification requires evidence check
  const noEvidenceVerify = validatePaymentVerificationAction({
    payment: p1,
    decision: 'VERIFIED',
    actorId: chairman.id,
    actorRole: 'CHAIRMAN',
    evidenceChecked: false,
  });
  assert.equal(noEvidenceVerify.valid, false);

  // Mark verified -> issue official receipt -> tracked reissue -> reversal marks receipts reversed
  const p1Verified: EnrichedBookingPayment = {
    ...p1,
    status: 'VERIFIED',
    meta: { ...p1.meta, extendedStatus: 'VERIFIED', evidenceVerified: true, commissionAutoTriggered: false },
  };
  assert.equal(p1Verified.meta.commissionAutoTriggered, false);

  const officialReceipt = createPaymentReceiptRecord({
    workspaceId: 'ws-test',
    booking,
    payment: p1Verified,
    receiptType: 'VERIFIED_RECEIPT',
    existingReceipts: [],
    actorId: chairman.id,
    actorName: chairman.name,
  });
  assert.equal(officialReceipt.success, true);
  assert.equal(officialReceipt.receipt?.gstClaimed, false);
  assert.match(officialReceipt.receipt?.receiptNumber ?? '', /^RCPT-/);

  const reissue = reissuePaymentReceipt({
    originalReceipt: officialReceipt.receipt!,
    existingReceipts: [officialReceipt.receipt!],
    actorId: chairman.id,
    actorName: chairman.name,
    reason: 'Customer requested hard copy',
  });
  assert.equal(reissue.success, true);
  assert.equal(reissue.reissued?.reissueNumber, 1);

  const afterReversal = markReceiptsReversedForPayment(
    [officialReceipt.receipt!, reissue.reissued!],
    p1Verified.paymentId,
    'Bank cheque return reversal'
  );
  assert.ok(afterReversal.every((r) => r.isReversed));
});

test('7.7 Cancellations & Refunds: controlled inventory release and strict contractual rule guard for deductions', () => {
  const booking = makeSampleBooking({ verifiedPaidAmount: 250000 });
  booking.meta.extendedStatus = 'PARTIALLY_PAID';
  const chairman = SEED_MEMBERS.find((m) => m.role === 'CHAIRMAN')!;
  const agent = SEED_MEMBERS.find((m) => m.role === 'AGENT')!;

  const req = createCancellationRequest({
    workspaceId: 'ws-test',
    booking,
    reason: 'CUSTOMER_REQUEST',
    reasonDetails: 'Customer relocating out of state',
    actorId: agent.id,
    actorName: agent.name,
    actorRole: 'AGENT',
    existingCancellations: [],
  });
  assert.equal(req.success, true);
  assert.equal(req.record?.inventoryReleased, false);

  // Deduction without confirmed contractual rule reference MUST fail
  const unbackedDeduction = reviewCancellationRequest({
    cancellation: req.record!,
    decision: 'APPROVED',
    actorId: chairman.id,
    actorName: chairman.name,
    actorRole: 'CHAIRMAN',
    decisionNotes: 'Approved cancellation',
    releaseInventoryOnApproval: true,
    verifiedPaidAmount: 250000,
    existingRefunds: [],
    confirmedDeductionAmount: 25000,
  });
  assert.equal(unbackedDeduction.success, false);
  assert.match(unbackedDeduction.error ?? '', /contractual deductions cannot be applied/i);

  // Approved with zero deduction -> full eligible refund PENDING_REVIEW + explicit inventory release
  const approved = reviewCancellationRequest({
    cancellation: req.record!,
    decision: 'APPROVED',
    actorId: chairman.id,
    actorName: chairman.name,
    actorRole: 'CHAIRMAN',
    decisionNotes: 'Approved full refund per management resolution',
    releaseInventoryOnApproval: true,
    verifiedPaidAmount: 250000,
    existingRefunds: [],
    confirmedDeductionAmount: 0,
  });
  assert.equal(approved.success, true);
  assert.equal(approved.updatedCancellation?.inventoryReleased, true);
  assert.equal(approved.createdRefund?.eligibleRefundAmount, 250000);
  assert.equal(approved.createdRefund?.status, 'PENDING_REVIEW');

  // Refund completion requires valid payout reference
  const stepApproved = updateRefundStatus({
    refund: approved.createdRefund!,
    nextStatus: 'APPROVED',
    actorId: chairman.id,
    actorName: chairman.name,
    actorRole: 'CHAIRMAN',
    notes: 'Approved for NEFT refund',
  });
  assert.equal(stepApproved.success, true);

  const missingUtr = updateRefundStatus({
    refund: stepApproved.updated!,
    nextStatus: 'COMPLETED',
    actorId: chairman.id,
    actorName: chairman.name,
    actorRole: 'CHAIRMAN',
  });
  assert.equal(missingUtr.success, false);

  const completed = updateRefundStatus({
    refund: stepApproved.updated!,
    nextStatus: 'COMPLETED',
    actorId: chairman.id,
    actorName: chairman.name,
    actorRole: 'CHAIRMAN',
    payoutMode: 'NEFT',
    payoutReference: 'NEFT-RFD-990122',
  });
  assert.equal(completed.success, true);
  assert.equal(completed.updated?.status, 'COMPLETED');
});

test('7.8 Booking Documents: 10 categories, private path scoping, versioning, non-executed templates, and honest e-sign adapter', () => {
  assert.equal(BOOKING_DOCUMENT_CATEGORIES.length, 10);
  const esign = getESignatureAdapterStatus();
  assert.equal(esign.status, 'PROVIDER_NOT_CONFIGURED');
  assert.equal(esign.configured, false);

  const booking = makeSampleBooking();
  const agent = SEED_MEMBERS.find((m) => m.role === 'AGENT')!;
  const manager = SEED_MEMBERS.find((m) => m.role === 'MANAGER')!;

  const v1 = createBookingDocumentMetadata({
    workspaceId: 'ws-test',
    bookingId: booking.bookingId,
    category: 'BOOKING_APPLICATION_FORM',
    title: 'Signed Booking Form',
    fileName: 'booking form v1.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 120000,
    accessScope: 'AUTHORIZED_CUSTOMER_OWNER',
    actorId: agent.id,
    actorName: agent.name,
    actorRole: 'AGENT',
    existingDocuments: [],
  });
  assert.equal(v1.success, true);
  assert.equal(v1.document?.version, 1);
  assert.match(v1.document?.storageObjectPath ?? '', /^private\/workspaces\//);

  const v2 = createBookingDocumentMetadata({
    workspaceId: 'ws-test',
    bookingId: booking.bookingId,
    category: 'BOOKING_APPLICATION_FORM',
    title: 'Signed Booking Form Revised',
    fileName: 'booking_form_v2.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 135000,
    accessScope: 'PRIVATE_STAFF',
    actorId: agent.id,
    actorName: agent.name,
    actorRole: 'AGENT',
    existingDocuments: [v1.document!],
  });
  assert.equal(v2.success, true);
  assert.equal(v2.document?.version, 2);

  // Customer isolation filters out PRIVATE_STAFF documents
  const customerVisibleDocs = filterDocumentsForRole({
    documents: [v1.document!, v2.document!],
    role: 'CUSTOMER',
    authorizedBookingIds: new Set([booking.bookingId]),
  });
  assert.equal(customerVisibleDocs.length, 1);
  assert.equal(customerVisibleDocs[0].id, v1.document!.id);

  // Manager can review document
  const reviewed = reviewBookingDocument({
    document: v1.document!,
    decision: 'APPROVED',
    actorId: manager.id,
    actorName: manager.name,
    actorRole: 'MANAGER',
    reviewNotes: 'Verified wet signature',
  });
  assert.equal(reviewed.success, true);

  // Printable template explicitly carries non-executed disclaimer
  const template = generatePrintableBookingTemplate({
    templateType: 'ALLOTMENT_LETTER',
    booking,
    venture: SEED_VENTURES[0],
  });
  assert.equal(template.legalNotice, NON_EXECUTED_TEMPLATE_DISCLAIMER);
  assert.match(template.plainTextBody, /NOT LEGALLY EXECUTED/);
});

test('7.9 Booking Analytics & RBAC Isolation: accurate verified vs pending metrics, empty states, CSV sanitization', () => {
  const b1 = makeSampleBooking({ bookingId: 'BK-2026-0910', verifiedPaidAmount: 300000 });
  b1.meta.extendedStatus = 'PARTIALLY_PAID';
  b1.outstandingBalance = b1.meta.agreedPrice - 300000;

  const b2 = makeSampleBooking({
    id: 'bk-test-2',
    bookingId: 'BK-2026-0911',
    customerName: '=HYPERLINK("http://bad","Click")',
    customerMobile: '9000000001',
    verifiedPaidAmount: 0,
  });
  b2.meta.extendedStatus = 'PENDING_APPROVAL';

  const pVerified = makeSamplePayment(b1, { amount: 300000, status: 'VERIFIED' });
  pVerified.meta.extendedStatus = 'VERIFIED';

  const pPending = makeSamplePayment(b1, {
    id: 'pay-test-2',
    paymentId: 'PAY-2026-0902',
    amount: 100000,
    reference: 'UTR-PEND-02',
  });

  const views = buildPlotAvailabilityViews({
    plots: SEED_PLOTS,
    ventures: SEED_VENTURES,
    reservations: [],
    bookings: [b1, b2],
    plotVersions: {},
  });

  const snap = computeBookingAnalytics({
    bookings: [b1, b2],
    payments: [pVerified, pPending],
    availabilityViews: views,
    cancellations: [],
    refunds: [],
    ventures: SEED_VENTURES,
    members: SEED_MEMBERS,
  });

  assert.equal(snap.isEmpty, false);
  assert.equal(snap.bookingMetrics.totalBookings, 2);
  assert.equal(snap.bookingMetrics.partiallyPaidCount, 1);
  assert.equal(snap.bookingMetrics.pendingApprovalCount, 1);
  assert.equal(snap.paymentMetrics.totalVerifiedPaymentAmount, 300000);
  assert.equal(snap.paymentMetrics.totalPendingPaymentAmount, 100000);
  assert.equal(snap.salesMetrics.confirmedBookingValueTotal, b1.meta.agreedPrice);

  // Honest empty state
  const emptySnap = computeBookingAnalytics({
    bookings: [],
    payments: [],
    availabilityViews: views,
    cancellations: [],
    refunds: [],
    ventures: SEED_VENTURES,
    members: SEED_MEMBERS,
  });
  assert.equal(emptySnap.isEmpty, true);
  assert.ok(emptySnap.emptyStateMessage);

  // Customer RBAC scoping isolates strictly own records
  const customerScoped = filterBookingsForRole({
    bookings: [b1, b2],
    role: 'CUSTOMER',
    actorMemberId: 'cust-001',
    members: SEED_MEMBERS,
    customerIdentity: { customerMobile: '9876543210' },
  });
  assert.equal(customerScoped.length, 1);
  assert.equal(customerScoped[0].bookingId, 'BK-2026-0910');
  assert.equal(BOOKING_ROLE_MATRIX.CUSTOMER.canVerifyPayment, false);
  assert.equal(BOOKING_ROLE_MATRIX.CUSTOMER.canApproveBooking, false);

  // CSV formula neutralization
  const csv = buildBookingAnalyticsCsv([b2]);
  assert.match(csv, /"'=HYPERLINK/);
});

test('Chapter 7 documentation files all exist and are non-empty', () => {
  const requiredDocs = [
    'docs/BOOKING_MANAGEMENT_ARCHITECTURE.md',
    'docs/PROPERTY_AVAILABILITY_AND_RESERVATION.md',
    'docs/CUSTOMER_BOOKING_AND_PLOT_SELECTION.md',
    'docs/BOOKING_APPROVAL_AND_VERIFICATION.md',
    'docs/BOOKING_PAYMENT_MANAGEMENT.md',
    'docs/PAYMENT_RECEIPTS_AND_TRANSACTIONS.md',
    'docs/BOOKING_CANCELLATION_AND_REFUNDS.md',
    'docs/BOOKING_DOCUMENT_MANAGEMENT.md',
    'docs/BOOKING_ANALYTICS.md',
  ];
  for (const rel of requiredDocs) {
    const abs = path.resolve(process.cwd(), rel);
    assert.ok(fs.existsSync(abs), `Missing required documentation file: ${rel}`);
    const content = fs.readFileSync(abs, 'utf8');
    assert.ok(content.trim().length > 200, `Documentation file too short: ${rel}`);
  }
});
