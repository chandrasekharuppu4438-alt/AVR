import { ApiError } from '../middleware/errorHandler.js';

export function paymentNotFoundError(paymentId: string): ApiError {
  return new ApiError(404, 'NOT_FOUND', `Payment "${paymentId}" was not found.`);
}

export function paymentForbiddenError(message: string): ApiError {
  return new ApiError(403, 'FORBIDDEN', message);
}

export function paymentConflictError(message: string): ApiError {
  return new ApiError(409, 'CONFLICT', message);
}

export function paymentValidationError(message: string): ApiError {
  return new ApiError(400, 'VALIDATION_ERROR', message);
}

export function paymentBusinessError(message: string): ApiError {
  return new ApiError(422, 'BUSINESS_VALIDATION_ERROR', message);
}
