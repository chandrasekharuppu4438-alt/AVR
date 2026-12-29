import { settlementValidationError } from './settlementErrors.js';

const ID_REGEX = /^[a-zA-Z0-9_-]{2,80}$/;

export function validateBatchId(rawId: unknown): string {
  if (typeof rawId !== 'string' || !ID_REGEX.test(rawId.trim())) {
    throw settlementValidationError('Invalid batchId parameter.');
  }
  return rawId.trim();
}

export function validateCreateBatchPayload(body: unknown): {
  batchId?: string;
  ledgerEntryIds: string[];
  notes?: string;
} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw settlementValidationError('Request body must be a JSON object.');
  }
  const obj = body as Record<string, unknown>;

  let batchId: string | undefined;
  if (obj.batchId !== undefined) {
    if (typeof obj.batchId !== 'string' || !ID_REGEX.test(obj.batchId.trim())) {
      throw settlementValidationError('Invalid batchId.');
    }
    batchId = obj.batchId.trim();
  }

  if (
    !Array.isArray(obj.ledgerEntryIds) ||
    obj.ledgerEntryIds.length === 0 ||
    obj.ledgerEntryIds.length > 50
  ) {
    throw settlementValidationError('ledgerEntryIds must be an array of 1 to 50 ledger entry IDs.');
  }

  const ledgerEntryIds: string[] = [];
  for (const id of obj.ledgerEntryIds) {
    if (typeof id !== 'string' || !ID_REGEX.test(id.trim())) {
      throw settlementValidationError('Every ledgerEntryId must be a valid identifier.');
    }
    ledgerEntryIds.push(id.trim());
  }

  let notes: string | undefined;
  if (obj.notes !== undefined) {
    if (typeof obj.notes !== 'string' || obj.notes.trim().length > 500) {
      throw settlementValidationError('notes must be a string up to 500 characters.');
    }
    notes = obj.notes.trim();
  }

  return { batchId, ledgerEntryIds, notes };
}

export function validateBatchReasonPayload(body: unknown): { reason: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw settlementValidationError('Request body with a non-empty reason is required.');
  }
  const obj = body as Record<string, unknown>;
  if (typeof obj.reason !== 'string' || obj.reason.trim().length < 3 || obj.reason.trim().length > 500) {
    throw settlementValidationError('reason must be between 3 and 500 characters.');
  }
  return { reason: obj.reason.trim() };
}

export function validateBatchPagination(query: Record<string, unknown>): { limit: number } {
  let limit = 25;
  if (query.limit !== undefined) {
    const parsed = Number(query.limit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
      throw settlementValidationError('limit must be an integer between 1 and 100.');
    }
    limit = parsed;
  }
  return { limit };
}
