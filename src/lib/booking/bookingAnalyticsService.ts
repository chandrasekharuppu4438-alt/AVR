import type { Member, Venture } from '../../types/aja';
import type {
  CancellationRecord,
  EnrichedBooking,
  EnrichedBookingPayment,
  ExtendedBookingStatus,
  ExtendedPaymentMethod,
  ExtendedPaymentStatus,
  PlotAvailabilityView,
  RefundRequestRecord,
} from '../../types/booking';
import { isBookingConfirmedStage } from './bookingStateMachine';

export interface BookingAnalyticsFilter {
  ventureId?: string;
  agentMemberId?: string;
  bookingStatus?: ExtendedBookingStatus | 'ALL';
  paymentStatus?: ExtendedPaymentStatus | 'ALL';
  dateFrom?: string;
  dateTo?: string;
}

export interface BookingAnalyticsSnapshot {
  isEmpty: boolean;
  emptyStateMessage: string | null;
  bookingMetrics: {
    totalBookings: number;
    draftCount: number;
    pendingVerificationCount: number;
    pendingApprovalCount: number;
    approvedCount: number;
    confirmedCount: number;
    partiallyPaidCount: number;
    fullyPaidCount: number;
    cancelledCount: number;
    rejectedCount: number;
    refundedCount: number;
  };
  inventoryMetrics: {
    totalPlots: number;
    availablePlots: number;
    reservedPlots: number;
    pendingVerificationPlots: number;
    bookedPlots: number;
    blockedPlots: number;
    releasedFromCancellationCount: number;
    ventureDistribution: {
      ventureId: string;
      ventureName: string;
      total: number;
      available: number;
      reserved: number;
      booked: number;
    }[];
  };
  paymentMetrics: {
    totalVerifiedPaymentAmount: number;
    totalPendingPaymentAmount: number;
    totalOutstandingVerifiedBalance: number;
    verificationBacklogCount: number;
    refundPendingTotal: number;
    refundCompletedTotal: number;
    methodDistribution: {
      method: ExtendedPaymentMethod;
      verifiedAmount: number;
      count: number;
    }[];
  };
  salesMetrics: {
    crmLinkedBookingsCount: number;
    confirmedBookingValueTotal: number;
    averageConfirmedBookingValue: number | null;
    cancellationRatePercent: number | null;
    ventureBreakdown: {
      ventureId: string;
      ventureName: string;
      totalBookings: number;
      confirmedBookings: number;
      confirmedValue: number;
      verifiedCollected: number;
    }[];
    agentBreakdown: {
      agentMemberId: string;
      agentName: string;
      totalBookings: number;
      confirmedBookings: number;
      confirmedValue: number;
    }[];
    monthlyTrends: {
      monthKey: string;
      totalBookings: number;
      confirmedBookings: number;
      verifiedCollected: number;
    }[];
  };
}

export function filterAnalyticsBookings(
  bookings: EnrichedBooking[],
  filter: BookingAnalyticsFilter
): EnrichedBooking[] {
  return bookings.filter((b) => {
    if (filter.ventureId && filter.ventureId !== 'ALL' && b.ventureId !== filter.ventureId) {
      return false;
    }
    if (
      filter.agentMemberId &&
      filter.agentMemberId !== 'ALL' &&
      b.agentMemberId !== filter.agentMemberId
    ) {
      return false;
    }
    if (
      filter.bookingStatus &&
      filter.bookingStatus !== 'ALL' &&
      b.meta.extendedStatus !== filter.bookingStatus
    ) {
      return false;
    }
    if (filter.dateFrom && b.bookedAt.slice(0, 10) < filter.dateFrom) {
      return false;
    }
    if (filter.dateTo && b.bookedAt.slice(0, 10) > filter.dateTo) {
      return false;
    }
    return true;
  });
}

/**
 * Computes Chapter 7 Booking & Sales Analytics strictly from actual stored records.
 * - Never fabricates trends or extrapolations.
 * - Strictly separates confirmed bookings from pending/draft requests.
 * - Strictly separates verified payments from pending payments.
 * - Keeps booking sales analytics independent of commission/TDS reports.
 */
export function computeBookingAnalytics(params: {
  bookings: EnrichedBooking[];
  payments: EnrichedBookingPayment[];
  availabilityViews: PlotAvailabilityView[];
  cancellations: CancellationRecord[];
  refunds: RefundRequestRecord[];
  ventures: Venture[];
  members: Member[];
  filter?: BookingAnalyticsFilter;
}): BookingAnalyticsSnapshot {
  const filter = params.filter ?? {};
  const filteredBookings = filterAnalyticsBookings(params.bookings, filter);
  const bookingIdSet = new Set(filteredBookings.map((b) => b.bookingId));

  const filteredPayments = params.payments.filter((p) => {
    if (!bookingIdSet.has(p.bookingId)) return false;
    if (
      filter.paymentStatus &&
      filter.paymentStatus !== 'ALL' &&
      p.meta.extendedStatus !== filter.paymentStatus
    ) {
      return false;
    }
    return true;
  });

  const filteredAvailability =
    filter.ventureId && filter.ventureId !== 'ALL'
      ? params.availabilityViews.filter((v) => v.ventureId === filter.ventureId)
      : params.availabilityViews;

  const filteredCancellations = params.cancellations.filter((c) => bookingIdSet.has(c.bookingId));
  const filteredRefunds = params.refunds.filter((r) => bookingIdSet.has(r.bookingId));

  const bookingMetrics = {
    totalBookings: filteredBookings.length,
    draftCount: 0,
    pendingVerificationCount: 0,
    pendingApprovalCount: 0,
    approvedCount: 0,
    confirmedCount: 0,
    partiallyPaidCount: 0,
    fullyPaidCount: 0,
    cancelledCount: 0,
    rejectedCount: 0,
    refundedCount: 0,
  };

  let confirmedBookingValueTotal = 0;
  let confirmedBookingsForAverage = 0;
  let totalOutstandingVerifiedBalance = 0;
  let crmLinkedBookingsCount = 0;

  for (const b of filteredBookings) {
    const st = b.meta.extendedStatus;
    if (st === 'DRAFT') bookingMetrics.draftCount += 1;
    else if (st === 'PENDING_VERIFICATION') bookingMetrics.pendingVerificationCount += 1;
    else if (st === 'PENDING_APPROVAL') bookingMetrics.pendingApprovalCount += 1;
    else if (st === 'APPROVED') bookingMetrics.approvedCount += 1;
    else if (st === 'CONFIRMED' || st === 'PAYMENT_PENDING') bookingMetrics.confirmedCount += 1;
    else if (st === 'PARTIALLY_PAID') bookingMetrics.partiallyPaidCount += 1;
    else if (st === 'FULLY_PAID') bookingMetrics.fullyPaidCount += 1;
    else if (st === 'CANCELLED' || st === 'CANCEL_REQUESTED' || st === 'REFUND_PENDING') {
      bookingMetrics.cancelledCount += 1;
    } else if (st === 'REJECTED') bookingMetrics.rejectedCount += 1;
    else if (st === 'REFUNDED') bookingMetrics.refundedCount += 1;

    if (b.meta.leadId || b.meta.customerId) {
      crmLinkedBookingsCount += 1;
    }

    if (isBookingConfirmedStage(st)) {
      confirmedBookingValueTotal += b.meta.agreedPrice;
      confirmedBookingsForAverage += 1;
      totalOutstandingVerifiedBalance += b.outstandingBalance;
    }
  }

  // Inventory metrics
  const ventureDistMap = new Map<
    string,
    { ventureId: string; ventureName: string; total: number; available: number; reserved: number; booked: number }
  >();
  let availablePlots = 0;
  let reservedPlots = 0;
  let pendingVerificationPlots = 0;
  let bookedPlots = 0;
  let blockedPlots = 0;

  for (const view of filteredAvailability) {
    const entry = ventureDistMap.get(view.ventureId) ?? {
      ventureId: view.ventureId,
      ventureName: view.ventureName,
      total: 0,
      available: 0,
      reserved: 0,
      booked: 0,
    };
    entry.total += 1;
    if (view.availabilityState === 'AVAILABLE') {
      availablePlots += 1;
      entry.available += 1;
    } else if (view.availabilityState === 'RESERVED') {
      reservedPlots += 1;
      entry.reserved += 1;
    } else if (view.availabilityState === 'PENDING_VERIFICATION') {
      pendingVerificationPlots += 1;
    } else if (view.availabilityState === 'BOOKED') {
      bookedPlots += 1;
      entry.booked += 1;
    } else {
      blockedPlots += 1;
    }
    ventureDistMap.set(view.ventureId, entry);
  }

  const releasedFromCancellationCount = filteredCancellations.filter(
    (c) => c.workflowStatus === 'APPROVED' && c.inventoryReleased
  ).length;

  // Payment metrics (strictly separating verified vs pending)
  let totalVerifiedPaymentAmount = 0;
  let totalPendingPaymentAmount = 0;
  let verificationBacklogCount = 0;
  const methodMap = new Map<ExtendedPaymentMethod, { verifiedAmount: number; count: number }>();

  for (const p of filteredPayments) {
    const st = p.meta.extendedStatus;
    if (st === 'VERIFIED') {
      totalVerifiedPaymentAmount += p.amount;
      const cur = methodMap.get(p.meta.extendedMethod) ?? { verifiedAmount: 0, count: 0 };
      cur.verifiedAmount += p.amount;
      cur.count += 1;
      methodMap.set(p.meta.extendedMethod, cur);
    } else if (st === 'INITIATED' || st === 'PENDING' || st === 'SUBMITTED') {
      totalPendingPaymentAmount += p.amount;
      verificationBacklogCount += 1;
    }
  }

  const refundPendingTotal = filteredRefunds
    .filter((r) => r.status === 'PENDING_REVIEW' || r.status === 'APPROVED' || r.status === 'PROCESSING')
    .reduce((sum, r) => sum + r.eligibleRefundAmount, 0);

  const refundCompletedTotal = filteredRefunds
    .filter((r) => r.status === 'COMPLETED')
    .reduce((sum, r) => sum + r.eligibleRefundAmount, 0);

  // Venture breakdown
  const ventureNameMap = new Map(params.ventures.map((v) => [v.id, v.name]));
  const ventureSalesMap = new Map<
    string,
    {
      ventureId: string;
      ventureName: string;
      totalBookings: number;
      confirmedBookings: number;
      confirmedValue: number;
      verifiedCollected: number;
    }
  >();

  // Agent breakdown
  const memberNameMap = new Map(params.members.map((m) => [m.id, m.name]));
  const agentSalesMap = new Map<
    string,
    {
      agentMemberId: string;
      agentName: string;
      totalBookings: number;
      confirmedBookings: number;
      confirmedValue: number;
    }
  >();

  // Monthly trend strictly from actual bookedAt timestamps
  const monthMap = new Map<
    string,
    { monthKey: string; totalBookings: number; confirmedBookings: number; verifiedCollected: number }
  >();

  for (const b of filteredBookings) {
    const confirmed = isBookingConfirmedStage(b.meta.extendedStatus);

    const vRow = ventureSalesMap.get(b.ventureId) ?? {
      ventureId: b.ventureId,
      ventureName: ventureNameMap.get(b.ventureId) ?? b.ventureName,
      totalBookings: 0,
      confirmedBookings: 0,
      confirmedValue: 0,
      verifiedCollected: 0,
    };
    vRow.totalBookings += 1;
    if (confirmed) {
      vRow.confirmedBookings += 1;
      vRow.confirmedValue += b.meta.agreedPrice;
    }
    vRow.verifiedCollected += b.verifiedPaidAmount;
    ventureSalesMap.set(b.ventureId, vRow);

    const aRow = agentSalesMap.get(b.agentMemberId) ?? {
      agentMemberId: b.agentMemberId,
      agentName: memberNameMap.get(b.agentMemberId) ?? b.agentName,
      totalBookings: 0,
      confirmedBookings: 0,
      confirmedValue: 0,
    };
    aRow.totalBookings += 1;
    if (confirmed) {
      aRow.confirmedBookings += 1;
      aRow.confirmedValue += b.meta.agreedPrice;
    }
    agentSalesMap.set(b.agentMemberId, aRow);

    const monthKey = b.bookedAt.slice(0, 7) || 'UNKNOWN';
    const mRow = monthMap.get(monthKey) ?? {
      monthKey,
      totalBookings: 0,
      confirmedBookings: 0,
      verifiedCollected: 0,
    };
    mRow.totalBookings += 1;
    if (confirmed) mRow.confirmedBookings += 1;
    mRow.verifiedCollected += b.verifiedPaidAmount;
    monthMap.set(monthKey, mRow);
  }

  const totalCancelledAndRefunded = bookingMetrics.cancelledCount + bookingMetrics.refundedCount;
  const cancellationRatePercent =
    filteredBookings.length > 0
      ? Number(((totalCancelledAndRefunded / filteredBookings.length) * 100).toFixed(1))
      : null;

  const averageConfirmedBookingValue =
    confirmedBookingsForAverage > 0
      ? Math.round(confirmedBookingValueTotal / confirmedBookingsForAverage)
      : null;

  const isEmpty = filteredBookings.length === 0;

  return {
    isEmpty,
    emptyStateMessage: isEmpty
      ? 'No booking records match the selected role scope and filters.'
      : null,
    bookingMetrics,
    inventoryMetrics: {
      totalPlots: filteredAvailability.length,
      availablePlots,
      reservedPlots,
      pendingVerificationPlots,
      bookedPlots,
      blockedPlots,
      releasedFromCancellationCount,
      ventureDistribution: Array.from(ventureDistMap.values()),
    },
    paymentMetrics: {
      totalVerifiedPaymentAmount,
      totalPendingPaymentAmount,
      totalOutstandingVerifiedBalance,
      verificationBacklogCount,
      refundPendingTotal,
      refundCompletedTotal,
      methodDistribution: Array.from(methodMap.entries()).map(([method, stats]) => ({
        method,
        verifiedAmount: stats.verifiedAmount,
        count: stats.count,
      })),
    },
    salesMetrics: {
      crmLinkedBookingsCount,
      confirmedBookingValueTotal,
      averageConfirmedBookingValue,
      cancellationRatePercent,
      ventureBreakdown: Array.from(ventureSalesMap.values()),
      agentBreakdown: Array.from(agentSalesMap.values()),
      monthlyTrends: Array.from(monthMap.values()).sort((a, b) =>
        a.monthKey.localeCompare(b.monthKey)
      ),
    },
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value == null ? '' : String(value);
  // Formula-injection neutralization for spreadsheet exports
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildBookingAnalyticsCsv(bookings: EnrichedBooking[]): string {
  const header = [
    'Booking Ref',
    'Booked Date',
    'Venture',
    'Plot Number',
    'Customer Name',
    'Assigned Member',
    'Extended Status',
    'Published Price (INR)',
    'Agreed Price (INR)',
    'Pricing Approval',
    'Verified Paid (INR)',
    'Pending Verification (INR)',
    'Verified Balance (INR)',
    'CRM Lead Linked',
  ];

  const rows = bookings.map((b) => [
    escapeCsvCell(b.bookingId),
    escapeCsvCell(b.bookedAt),
    escapeCsvCell(b.ventureName),
    escapeCsvCell(b.plotNumber),
    escapeCsvCell(b.customerName),
    escapeCsvCell(b.agentName),
    escapeCsvCell(b.meta.extendedStatus),
    escapeCsvCell(b.meta.publishedPrice),
    escapeCsvCell(b.meta.agreedPrice),
    escapeCsvCell(b.meta.pricingApprovalStatus),
    escapeCsvCell(b.verifiedPaidAmount),
    escapeCsvCell(b.pendingPaymentAmount),
    escapeCsvCell(b.outstandingBalance),
    escapeCsvCell(b.meta.leadId ?? 'DIRECT'),
  ]);

  return [header.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
}
