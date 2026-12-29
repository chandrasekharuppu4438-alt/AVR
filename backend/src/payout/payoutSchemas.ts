import { payoutValidationError } from './payoutErrors.js';

const ID_REGEX = /^[a-zA-Z0-9_-]{2,80}$/;
const UTR_REGEX = /^[a-zA-Z0-9_.:/-]{4,64}$/;

export function validatePayoutId(rawId: unknown): string {
  if (typeof rawId !== 'string' || !ID_REGEX.test(rawId.trim())) {
    throw payoutValidationError('Invalid payoutId parameter.');
  }
  return rawId.trim();
}

export function validateCreatePayoutPayload(body: unknown): {
  payoutId?: string;
  beneficiaryUid?: string;
  amountPaise: number;
  notes?: string;
} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw payoutValidationError('Request body must be a JSON object.');
  }
  const obj = body as Record<string, unknown>;

  let payoutId: string | undefined;
  if (obj.payoutId !== undefined) {
    if (typeof obj.payoutId !== 'string' || !ID_REGEX.test(obj.payoutId.trim())) {
      throw payoutValidationError('Invalid payoutId.');
    }
    payoutId = obj.payoutId.trim();
  }

  let beneficiaryUid: string | undefined;
  if (obj.beneficiaryUid !== undefined) {
    if (typeof obj.beneficiaryUid !== 'string' || !ID_REGEX.test(obj.beneficiaryUid.trim())) {
      throw payoutValidationError('Invalid beneficiaryUid.');
    }
    beneficiaryUid = obj.beneficiaryUid.trim();
  }

  if (
    typeof obj.amountPaise !== 'number' ||
    !Number.isSafeInteger(obj.amountPaise) ||
    obj.amountPaise <= 0
  ) {
    throw payoutValidationError('amountPaise must be a positive safe integer.');
  }

  let notes: string | undefined;
  if (obj.notes !== undefined) {
    if (typeof obj.notes !== 'string' || obj.notes.trim().length > 500) {
      throw payoutValidationError('notes must be a string up to 500 characters.');
    }
    notes = obj.notes.trim();
  }

  return { payoutId, beneficiaryUid, amountPaise: obj.amountPaise, notes };
}

export function validatePayoutReasonPayload(body: unknown): { reason: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw payoutValidationError('Request body with a non-empty reason is required.');
  }
  const obj = body as Record<string, unknown>;
  if (typeof obj.reason !== 'string' || obj.reason.trim().length < 3 || obj.reason.trim().length > 500) {
    throw payoutValidationError('reason must be between 3 and 500 characters.');
  }
  return { reason: obj.reason.trim() };
}

export function validateRecordReferencePayload(body: unknown): { utrReference: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw payoutValidationError('Request body with utrReference is required.');
  }
  const obj = body as Record<string, unknown>;
  if (typeof obj.utrReference !== 'string' || !UTR_REGEX.test(obj.utrReference.trim())) {
    throw payoutValidationError('utrReference must be 4–64 valid characters.');
  }
  return { utrReference: obj.utrReference.trim() };
}

export function validatePayoutPagination(query: Record<string, unknown>): { limit: number } {
  let limit = 25;
  if (query.limit !== undefined) {
    const parsed = Number(query.limit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
      throw payoutValidationError('limit must be an integer between 1 and 100.');
    }
    limit = parsed;
  }
  return { limit };
}
