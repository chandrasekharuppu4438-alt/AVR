import { bookingValidationError } from './bookingErrors.js';

const BOOKING_ID_REGEX = /^[a-zA-Z0-9_-]{2,64}$/;

export function validateBookingId(rawId: unknown): string {
  if (typeof rawId !== 'string' || !BOOKING_ID_REGEX.test(rawId.trim())) {
    throw bookingValidationError('Invalid bookingId parameter.');
  }
  return rawId.trim();
}

export function validateSubmitApprovalPayload(body: unknown): { notes?: string } {
  if (body === undefined || body === null) return {};
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw bookingValidationError('Request body must be a JSON object.');
  }
  const obj = body as Record<string, unknown>;
  if (obj.notes !== undefined) {
    if (typeof obj.notes !== 'string' || obj.notes.trim().length > 500) {
      throw bookingValidationError('notes must be a string up to 500 characters.');
    }
    return { notes: obj.notes.trim() };
  }
  return {};
}

export function validateApproveBookingPayload(body: unknown): {
  sponsorChainIds?: string[];
  notes?: string;
} {
  if (body === undefined || body === null) return {};
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw bookingValidationError('Request body must be a JSON object.');
  }
  const obj = body as Record<string, unknown>;
  const result: { sponsorChainIds?: string[]; notes?: string } = {};

  if (obj.sponsorChainIds !== undefined) {
    if (
      !Array.isArray(obj.sponsorChainIds) ||
      obj.sponsorChainIds.length > 20 ||
      obj.sponsorChainIds.some((id) => typeof id !== 'string' || !BOOKING_ID_REGEX.test(id))
    ) {
      throw bookingValidationError('sponsorChainIds must be an array of valid member IDs.');
    }
    result.sponsorChainIds = obj.sponsorChainIds;
  }

  if (obj.notes !== undefined) {
    if (typeof obj.notes !== 'string' || obj.notes.trim().length > 500) {
      throw bookingValidationError('notes must be a string up to 500 characters.');
    }
    result.notes = obj.notes.trim();
  }

  return result;
}

export function validateRejectBookingPayload(body: unknown): { reason: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw bookingValidationError('Request body with a non-empty rejection reason is required.');
  }
  const obj = body as Record<string, unknown>;
  if (typeof obj.reason !== 'string' || obj.reason.trim().length < 3 || obj.reason.trim().length > 500) {
    throw bookingValidationError('reason must be between 3 and 500 characters.');
  }
  return { reason: obj.reason.trim() };
}

export function validateConfirmBookingPayload(body: unknown): { notes?: string } {
  if (body === undefined || body === null) return {};
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw bookingValidationError('Request body must be a JSON object.');
  }
  const obj = body as Record<string, unknown>;
  if (obj.notes !== undefined) {
    if (typeof obj.notes !== 'string' || obj.notes.trim().length > 500) {
      throw bookingValidationError('notes must be a string up to 500 characters.');
    }
    return { notes: obj.notes.trim() };
  }
  return {};
}
