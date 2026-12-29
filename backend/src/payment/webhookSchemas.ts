import { paymentValidationError } from './paymentErrors.js';

const PROVIDER_REGEX = /^[a-z0-9_-]{2,32}$/;
const ID_REGEX = /^[a-zA-Z0-9_.:-]{2,128}$/;

export interface VerifiedWebhookPayload {
  eventId: string;
  paymentId: string;
  bookingId: string;
  amount: number;
  currency: 'INR';
  externalReference: string;
  status: 'CAPTURED' | 'FAILED';
}

export function validateWebhookProvider(rawProvider: unknown): string {
  if (typeof rawProvider !== 'string' || !PROVIDER_REGEX.test(rawProvider.trim().toLowerCase())) {
    throw paymentValidationError('Invalid payment webhook provider identifier.');
  }
  return rawProvider.trim().toLowerCase();
}

export function validateWebhookPayload(body: unknown): VerifiedWebhookPayload {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw paymentValidationError('Webhook payload must be a JSON object.');
  }
  const obj = body as Record<string, unknown>;

  if (typeof obj.eventId !== 'string' || !ID_REGEX.test(obj.eventId.trim())) {
    throw paymentValidationError('Webhook eventId is required.');
  }
  if (typeof obj.paymentId !== 'string' || !ID_REGEX.test(obj.paymentId.trim())) {
    throw paymentValidationError('Webhook paymentId is required.');
  }
  if (typeof obj.bookingId !== 'string' || !ID_REGEX.test(obj.bookingId.trim())) {
    throw paymentValidationError('Webhook bookingId is required.');
  }
  if (typeof obj.amount !== 'number' || !Number.isFinite(obj.amount) || obj.amount <= 0) {
    throw paymentValidationError('Webhook amount must be a positive number.');
  }
  const currency = typeof obj.currency === 'string' ? obj.currency.trim().toUpperCase() : '';
  if (currency !== 'INR') {
    throw paymentValidationError('Webhook currency must be INR.');
  }
  if (typeof obj.externalReference !== 'string' || !ID_REGEX.test(obj.externalReference.trim())) {
    throw paymentValidationError('Webhook externalReference is required.');
  }
  if (obj.status !== 'CAPTURED' && obj.status !== 'FAILED') {
    throw paymentValidationError('Webhook status must be CAPTURED or FAILED.');
  }

  return {
    eventId: obj.eventId.trim(),
    paymentId: obj.paymentId.trim(),
    bookingId: obj.bookingId.trim(),
    amount: obj.amount,
    currency: 'INR',
    externalReference: obj.externalReference.trim(),
    status: obj.status,
  };
}
