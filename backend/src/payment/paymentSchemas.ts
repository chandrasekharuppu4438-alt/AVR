import { paymentValidationError } from './paymentErrors.js';
import { PaymentMethod } from './paymentTypes.js';

const ID_REGEX = /^[a-zA-Z0-9_-]{2,64}$/;
const REF_REGEX = /^[a-zA-Z0-9_.:/-]{2,64}$/;
const VALID_METHODS: readonly PaymentMethod[] = ['BANK_TRANSFER', 'UPI', 'CHEQUE', 'CASH'];

export function validatePaymentId(rawId: unknown): string {
  if (typeof rawId !== 'string' || !ID_REGEX.test(rawId.trim())) {
    throw paymentValidationError('Invalid paymentId parameter.');
  }
  return rawId.trim();
}

export function validateCreatePaymentClaimPayload(body: unknown): {
  paymentId?: string;
  bookingId: string;
  amount: number;
  currency: 'INR';
  method: PaymentMethod;
  reference: string;
} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw paymentValidationError('Request body must be a JSON object.');
  }
  const obj = body as Record<string, unknown>;

  let paymentId: string | undefined;
  if (obj.paymentId !== undefined) {
    if (typeof obj.paymentId !== 'string' || !ID_REGEX.test(obj.paymentId.trim())) {
      throw paymentValidationError('Invalid paymentId.');
    }
    paymentId = obj.paymentId.trim();
  }

  if (typeof obj.bookingId !== 'string' || !ID_REGEX.test(obj.bookingId.trim())) {
    throw paymentValidationError('Valid bookingId is required.');
  }

  if (typeof obj.amount !== 'number' || !Number.isFinite(obj.amount) || obj.amount <= 0 || obj.amount > 500_000_000) {
    throw paymentValidationError('amount must be a positive finite number within allowed limits.');
  }

  const currency = typeof obj.currency === 'string' ? obj.currency.trim().toUpperCase() : 'INR';
  if (currency !== 'INR') {
    throw paymentValidationError('Only INR currency is supported.');
  }

  if (typeof obj.method !== 'string' || !VALID_METHODS.includes(obj.method as PaymentMethod)) {
    throw paymentValidationError(`method must be one of: ${VALID_METHODS.join(', ')}.`);
  }

  if (typeof obj.reference !== 'string' || !REF_REGEX.test(obj.reference.trim())) {
    throw paymentValidationError('reference must be 2–64 valid characters.');
  }

  return {
    paymentId,
    bookingId: obj.bookingId.trim(),
    amount: obj.amount,
    currency: 'INR',
    method: obj.method as PaymentMethod,
    reference: obj.reference.trim(),
  };
}

export function validateVerifyPaymentPayload(body: unknown): {
  notes?: string;
} {
  if (body === undefined || body === null) return {};
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw paymentValidationError('Request body must be a JSON object.');
  }
  const obj = body as Record<string, unknown>;
  if (obj.notes !== undefined) {
    if (typeof obj.notes !== 'string' || obj.notes.trim().length > 500) {
      throw paymentValidationError('notes must be a string up to 500 characters.');
    }
    return { notes: obj.notes.trim() };
  }
  return {};
}

export function validateRejectPaymentPayload(body: unknown): { reason: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw paymentValidationError('Request body with a non-empty rejection reason is required.');
  }
  const obj = body as Record<string, unknown>;
  if (typeof obj.reason !== 'string' || obj.reason.trim().length < 3 || obj.reason.trim().length > 500) {
    throw paymentValidationError('reason must be between 3 and 500 characters.');
  }
  return { reason: obj.reason.trim() };
}
