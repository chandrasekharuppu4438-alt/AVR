import type { Plot, UserRole, Venture } from '../../types/aja';
import type {
  EnrichedBooking,
  InventoryAvailabilityState,
  PlotAvailabilityView,
  PropertyReservation,
} from '../../types/booking';
import { isBookingActiveForInventory, isBookingConfirmedStage } from './bookingStateMachine';

export const DEFAULT_RESERVATION_HOLD_HOURS = 48;
export const MAX_RESERVATION_HOLD_HOURS = 168; // 7 days max policy hold

/**
 * Checks if a reservation's hold window has elapsed relative to `nowIso`.
 * IMPORTANT: Expiry evaluation NEVER mutates state silently. An explicit
 * authoritative `releaseExpiredReservation` action must run and log actor/timestamp.
 */
export function isReservationExpired(
  reservation: PropertyReservation,
  nowIso: string = new Date().toISOString()
): boolean {
  if (reservation.status !== 'ACTIVE') return false;
  return new Date(reservation.expiresAt).getTime() <= new Date(nowIso).getTime();
}

export function derivePlotAvailabilityState(params: {
  plot: Plot;
  reservations: PropertyReservation[];
  bookings: EnrichedBooking[];
  nowIso?: string;
}): {
  state: InventoryAvailabilityState;
  activeReservation?: PropertyReservation;
  activeBooking?: EnrichedBooking;
  expired: boolean;
} {
  const { plot, reservations, bookings, nowIso = new Date().toISOString() } = params;

  if (plot.status === 'BLOCKED') {
    return { state: 'BLOCKED', expired: false };
  }

  const activeBooking = bookings.find(
    (b) => b.plotId === plot.id && isBookingActiveForInventory(b.meta.extendedStatus)
  );

  if (activeBooking) {
    if (isBookingConfirmedStage(activeBooking.meta.extendedStatus) || plot.status === 'SOLD') {
      return { state: 'BOOKED', activeBooking, expired: false };
    }
    return { state: 'PENDING_VERIFICATION', activeBooking, expired: false };
  }

  if (plot.status === 'SOLD') {
    return { state: 'BOOKED', expired: false };
  }

  const activeReservation = reservations.find(
    (r) => r.plotId === plot.id && r.status === 'ACTIVE'
  );

  if (activeReservation) {
    const expired = isReservationExpired(activeReservation, nowIso);
    return {
      state: 'RESERVED',
      activeReservation,
      expired,
    };
  }

  if (plot.status === 'RESERVED') {
    return { state: 'RESERVED', expired: false };
  }

  return { state: 'AVAILABLE', expired: false };
}

export function buildPlotAvailabilityViews(params: {
  plots: Plot[];
  ventures: Venture[];
  reservations: PropertyReservation[];
  bookings: EnrichedBooking[];
  plotVersions: Record<string, number>;
  nowIso?: string;
}): PlotAvailabilityView[] {
  const ventureMap = new Map(params.ventures.map((v) => [v.id, v.name]));
  return params.plots.map((plot) => {
    const derived = derivePlotAvailabilityState({
      plot,
      reservations: params.reservations,
      bookings: params.bookings,
      nowIso: params.nowIso,
    });
    return {
      plotId: plot.id,
      plotNumber: plot.plotNumber,
      ventureId: plot.ventureId,
      ventureName: ventureMap.get(plot.ventureId) ?? plot.ventureId,
      areaSqYd: plot.areaSqYd,
      facing: plot.facing,
      publishedPrice: plot.totalPrice,
      legacyPlotStatus: plot.status,
      availabilityState: derived.state,
      activeReservation: derived.activeReservation,
      activeBookingId: derived.activeBooking?.bookingId,
      activeBookingStatus: derived.activeBooking?.meta.extendedStatus,
      isReservationExpired: derived.expired,
      version: params.plotVersions[plot.id] ?? 1,
    };
  });
}

export interface CreateReservationInput {
  workspaceId: string;
  plot: Plot;
  expectedPlotVersion: number;
  currentPlotVersion: number;
  existingReservations: PropertyReservation[];
  existingBookings: EnrichedBooking[];
  customerId?: string;
  customerName: string;
  customerMobile: string;
  leadId?: string;
  reservedByActorId: string;
  reservedByActorName: string;
  reservedByRole: UserRole;
  assignedAgentId: string;
  holdDurationHours?: number;
  notes?: string;
  nowIso?: string;
}

export interface CreateReservationResult {
  success: boolean;
  error?: string;
  reservation?: PropertyReservation;
  nextPlotVersion?: number;
}

/**
 * Atomic-style reservation validator with optimistic concurrency check.
 * Prevents double booking and simultaneous active reservations on the same plot.
 */
export function createValidatedPlotReservation(
  input: CreateReservationInput
): CreateReservationResult {
  const nowIso = input.nowIso ?? new Date().toISOString();

  if (input.reservedByRole === 'CUSTOMER') {
    return {
      success: false,
      error: 'Customers cannot directly lock plot inventory; an authorized sales member must create the reservation.',
    };
  }

  if (input.expectedPlotVersion !== input.currentPlotVersion) {
    return {
      success: false,
      error: `Concurrency conflict on plot ${input.plot.plotNumber}: inventory changed (expected v${input.expectedPlotVersion}, actual v${input.currentPlotVersion}). Refresh and retry.`,
    };
  }

  if (input.plot.status === 'SOLD' || input.plot.status === 'BLOCKED') {
    return {
      success: false,
      error: `Plot ${input.plot.plotNumber} is ${input.plot.status} and cannot be reserved.`,
    };
  }

  const activeBooking = input.existingBookings.find(
    (b) => b.plotId === input.plot.id && isBookingActiveForInventory(b.meta.extendedStatus)
  );
  if (activeBooking) {
    return {
      success: false,
      error: `Plot ${input.plot.plotNumber} already has active booking ${activeBooking.bookingId} (${activeBooking.meta.extendedStatus}).`,
    };
  }

  const activeReservation = input.existingReservations.find(
    (r) => r.plotId === input.plot.id && r.status === 'ACTIVE'
  );
  if (activeReservation) {
    const expiredNote = isReservationExpired(activeReservation, nowIso)
      ? ' (hold expired — an authorized user must explicitly release it first)'
      : '';
    return {
      success: false,
      error: `Plot ${input.plot.plotNumber} already has active reservation ${activeReservation.reservationRef}${expiredNote}.`,
    };
  }

  if (!input.customerName.trim() || input.customerMobile.replace(/\D/g, '').length < 10) {
    return {
      success: false,
      error: 'Valid customer name and 10-digit mobile number are required to hold a reservation.',
    };
  }

  const holdHours = Math.min(
    MAX_RESERVATION_HOLD_HOURS,
    Math.max(1, Math.round(input.holdDurationHours ?? DEFAULT_RESERVATION_HOLD_HOURS))
  );
  const expiresAt = new Date(new Date(nowIso).getTime() + holdHours * 3600 * 1000).toISOString();
  const seq = input.existingReservations.length + 1;
  const reservationRef = `RES-${new Date(nowIso).getFullYear()}-${String(seq).padStart(4, '0')}`;

  const reservation: PropertyReservation = {
    id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    reservationRef,
    workspaceId: input.workspaceId,
    ventureId: input.plot.ventureId,
    plotId: input.plot.id,
    plotNumber: input.plot.plotNumber,
    customerId: input.customerId,
    customerName: input.customerName.trim(),
    customerMobile: input.customerMobile.trim(),
    leadId: input.leadId,
    reservedByActorId: input.reservedByActorId,
    reservedByActorName: input.reservedByActorName,
    reservedByRole: input.reservedByRole,
    assignedAgentId: input.assignedAgentId,
    status: 'ACTIVE',
    holdDurationHours: holdHours,
    reservedAt: nowIso,
    expiresAt,
    plotVersionAtLock: input.currentPlotVersion,
    notes: input.notes?.trim() || undefined,
    updatedAt: nowIso,
  };

  return {
    success: true,
    reservation,
    nextPlotVersion: input.currentPlotVersion + 1,
  };
}

export function releasePlotReservation(params: {
  reservation: PropertyReservation;
  actorId: string;
  actorRole: UserRole;
  reason: string;
  mode: 'RELEASE' | 'EXPIRE';
  nowIso?: string;
}): { success: boolean; error?: string; updated?: PropertyReservation } {
  const { reservation, actorId, actorRole, reason, mode, nowIso = new Date().toISOString() } = params;

  if (reservation.status !== 'ACTIVE') {
    return {
      success: false,
      error: `Reservation ${reservation.reservationRef} is already ${reservation.status}.`,
    };
  }

  const isOwner = reservation.reservedByActorId === actorId;
  const isPrivileged = actorRole === 'CHAIRMAN' || actorRole === 'SENIOR_MANAGEMENT' || actorRole === 'MANAGER';
  if (!isOwner && !isPrivileged) {
    return {
      success: false,
      error: 'Only the reserving member or Management may release this reservation.',
    };
  }

  if (mode === 'EXPIRE' && !isReservationExpired(reservation, nowIso)) {
    return {
      success: false,
      error: `Reservation ${reservation.reservationRef} has not reached its expiry timestamp (${reservation.expiresAt}).`,
    };
  }

  if (!reason || reason.trim().length < 4) {
    return {
      success: false,
      error: 'A clear release/expiry reason (at least 4 characters) is required.',
    };
  }

  return {
    success: true,
    updated: {
      ...reservation,
      status: mode === 'EXPIRE' ? 'EXPIRED' : 'RELEASED',
      releasedAt: nowIso,
      releasedByActorId: actorId,
      releaseReason: reason.trim(),
      updatedAt: nowIso,
    },
  };
}

export interface InventoryAvailabilitySummary {
  totalPlots: number;
  available: number;
  reserved: number;
  pendingVerification: number;
  booked: number;
  blocked: number;
  expiredActiveReservations: number;
}

export function summarizePlotAvailability(views: PlotAvailabilityView[]): InventoryAvailabilitySummary {
  return views.reduce<InventoryAvailabilitySummary>(
    (acc, view) => {
      acc.totalPlots += 1;
      if (view.availabilityState === 'AVAILABLE') acc.available += 1;
      else if (view.availabilityState === 'RESERVED') acc.reserved += 1;
      else if (view.availabilityState === 'PENDING_VERIFICATION') acc.pendingVerification += 1;
      else if (view.availabilityState === 'BOOKED') acc.booked += 1;
      else if (view.availabilityState === 'BLOCKED' || view.availabilityState === 'UNAVAILABLE') {
        acc.blocked += 1;
      }
      if (view.isReservationExpired) acc.expiredActiveReservations += 1;
      return acc;
    },
    {
      totalPlots: 0,
      available: 0,
      reserved: 0,
      pendingVerification: 0,
      booked: 0,
      blocked: 0,
      expiredActiveReservations: 0,
    }
  );
}
