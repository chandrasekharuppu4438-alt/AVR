import crypto from 'node:crypto';
import { ApiError } from '../middleware/errorHandler.js';

export const DEFAULT_WEBHOOK_TOLERANCE_SECONDS = 300; // 5 minutes

export interface WebhookSignatureCheckInput {
  rawBody: Buffer | string;
  signatureHeader: string | undefined;
  timestampHeader: string | undefined;
  secret: string | undefined;
  nowMs?: number;
  toleranceSeconds?: number;
}

export function computeWebhookHmacSignature(
  rawBody: Buffer | string,
  timestampSeconds: string,
  secret: string
): string {
  const payload = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestampSeconds}.${payload}`)
    .digest('hex');
}

export function verifyWebhookSignatureAndTimestamp(input: WebhookSignatureCheckInput): {
  timestampSeconds: number;
} {
  if (!input.secret || input.secret.trim().length < 16) {
    throw new ApiError(
      501,
      'NOT_CONFIGURED',
      'Payment webhook provider is disabled or not configured.'
    );
  }

  if (!input.signatureHeader || !input.timestampHeader) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Missing webhook signature or timestamp headers.');
  }

  const tsNum = Number(input.timestampHeader.trim());
  if (!Number.isInteger(tsNum) || tsNum <= 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid webhook timestamp header.');
  }

  const nowSeconds = Math.floor((input.nowMs ?? Date.now()) / 1000);
  const tolerance = input.toleranceSeconds ?? DEFAULT_WEBHOOK_TOLERANCE_SECONDS;
  if (Math.abs(nowSeconds - tsNum) > tolerance) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Webhook timestamp outside allowed tolerance window.');
  }

  const expectedHex = computeWebhookHmacSignature(
    input.rawBody,
    input.timestampHeader.trim(),
    input.secret
  );
  const providedHex = input.signatureHeader.trim().replace(/^sha256=/i, '');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(providedHex, 'hex');

  if (
    expectedBuf.length === 0 ||
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Invalid webhook HMAC signature.');
  }

  return { timestampSeconds: tsNum };
}
