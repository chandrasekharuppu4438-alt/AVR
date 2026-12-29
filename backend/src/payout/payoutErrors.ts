import { ApiError } from '../middleware/errorHandler.js';

export function payoutNotFoundError(payoutId: string): ApiError {
  return new ApiError(404, 'NOT_FOUND', `Payout request "${payoutId}" was not found.`);
}

export function payoutForbiddenError(message: string): ApiError {
  return new ApiError(403, 'FORBIDDEN', message);
}

export function payoutConflictError(message: string): ApiError {
  return new ApiError(409, 'CONFLICT', message);
}

export function payoutValidationError(message: string): ApiError {
  return new ApiError(400, 'VALIDATION_ERROR', message);
}

export function payoutBusinessError(message: string): ApiError {
  return new ApiError(422, 'BUSINESS_VALIDATION_ERROR', message);
}
