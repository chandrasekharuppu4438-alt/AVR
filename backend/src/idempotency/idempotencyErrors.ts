import { ApiError } from '../middleware/errorHandler.js';

export function idempotencyKeyMissingError(): ApiError {
  return new ApiError(
    400,
    'VALIDATION_ERROR',
    'Idempotency-Key header is required for state-changing financial operations.'
  );
}

export function idempotencyKeyInvalidError(reason: string): ApiError {
  return new ApiError(400, 'VALIDATION_ERROR', `Invalid Idempotency-Key: ${reason}`);
}

export function idempotencyFingerprintConflictError(): ApiError {
  return new ApiError(
    409,
    'CONFLICT',
    'Idempotency-Key was already used with a different request payload or operation.'
  );
}

export function idempotencyInProgressError(): ApiError {
  return new ApiError(
    409,
    'CONFLICT',
    'A request with this Idempotency-Key is currently in progress. Retry shortly.'
  );
}
