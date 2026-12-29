import crypto from 'node:crypto';
import { NextFunction, Request, Response } from 'express';

const CORRELATION_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

export interface CorrelatedRequest extends Request {
  correlationId?: string;
}

/**
 * Generates or validates an upstream X-Correlation-Id without blindly trusting
 * arbitrary header values (rejects CRLF, whitespace, or oversized strings).
 */
export function resolveCorrelationId(rawHeader: unknown): string {
  if (typeof rawHeader === 'string') {
    const trimmed = rawHeader.trim();
    if (CORRELATION_ID_REGEX.test(trimmed)) {
      return trimmed;
    }
  }
  return `corr_${crypto.randomUUID()}`;
}

export function correlationIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const correlationId = resolveCorrelationId(req.headers['x-correlation-id']);
  (req as CorrelatedRequest).correlationId = correlationId;
  res.locals.correlationId = correlationId;
  res.locals.requestId = correlationId;
  res.setHeader('X-Correlation-Id', correlationId);
  next();
}
