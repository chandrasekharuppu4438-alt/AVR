import { NextFunction, Request, Response } from 'express';

export type ApiErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'BUSINESS_VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'IDEMPOTENCY_REPLAY'
  | 'RATE_LIMITED'
  | 'POLICY_LOCKED'
  | 'NOT_CONFIGURED'
  | 'INTERNAL_ERROR';

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code: ApiErrorCode;
  public readonly details?: Record<string, string>;

  constructor(
    statusCode: number,
    code: ApiErrorCode,
    message: string,
    details?: Record<string, string>
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const correlationId =
    (res.locals.correlationId as string | undefined) ??
    (res.locals.requestId as string | undefined) ??
    'corr_unknown';
  const requestId = correlationId;
  const timestamp = new Date().toISOString();

  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
        requestId,
        timestamp,
      },
    });
    return;
  }

  // Handle Express JSON body-parser size/syntax errors cleanly
  if (typeof err === 'object' && err !== null && 'type' in err) {
    const type = String((err as { type: unknown }).type);
    if (type === 'entity.too.large') {
      res.status(413).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request payload exceeds maximum allowed size.',
          requestId,
          timestamp,
        },
      });
      return;
    }
    if (type === 'entity.parse.failed') {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Malformed JSON request body.',
          requestId,
          timestamp,
        },
      });
      return;
    }
  }

  const safeMessage =
    process.env.NODE_ENV === 'production'
      ? 'An unexpected internal error occurred.'
      : err instanceof Error
      ? err.message
      : 'An unexpected internal error occurred.';

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: safeMessage,
      requestId,
      timestamp,
    },
  });
}
