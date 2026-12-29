import { commissionValidationError } from './commissionErrors.js';

const ID_REGEX = /^[a-zA-Z0-9_-]{2,80}$/;

export function validateLedgerEntryId(rawId: unknown): string {
  if (typeof rawId !== 'string' || !ID_REGEX.test(rawId.trim())) {
    throw commissionValidationError('Invalid ledgerEntryId parameter.');
  }
  return rawId.trim();
}

export function validateBeneficiaryUid(rawUid: unknown): string {
  if (typeof rawUid !== 'string' || !ID_REGEX.test(rawUid.trim())) {
    throw commissionValidationError('Invalid beneficiary uid parameter.');
  }
  return rawUid.trim();
}

export function validateProcessPaymentPayload(body: unknown): { paymentId: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw commissionValidationError('Request body must be a JSON object with paymentId.');
  }
  const obj = body as Record<string, unknown>;
  if (typeof obj.paymentId !== 'string' || !ID_REGEX.test(obj.paymentId.trim())) {
    throw commissionValidationError('Valid paymentId is required.');
  }
  return { paymentId: obj.paymentId.trim() };
}

export function validateReverseLedgerPayload(body: unknown): { reason: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw commissionValidationError('Request body with a non-empty reversal reason is required.');
  }
  const obj = body as Record<string, unknown>;
  if (typeof obj.reason !== 'string' || obj.reason.trim().length < 3 || obj.reason.trim().length > 500) {
    throw commissionValidationError('reason must be between 3 and 500 characters.');
  }
  return { reason: obj.reason.trim() };
}
