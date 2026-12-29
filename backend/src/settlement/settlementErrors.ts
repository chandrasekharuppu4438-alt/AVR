import { ApiError } from '../middleware/errorHandler.js';

export function settlementNotFoundError(batchId: string): ApiError {
  return new ApiError(404, 'NOT_FOUND', `Settlement batch "${batchId}" was not found.`);
}

export function settlementForbiddenError(message: string): ApiError {
  return new ApiError(403, 'FORBIDDEN', message);
}

export function settlementConflictError(message: string): ApiError {
  return new ApiError(409, 'CONFLICT', message);
}

export function settlementValidationError(message: string): ApiError {
  return new ApiError(400, 'VALIDATION_ERROR', message);
}

export function settlementBusinessError(message: string): ApiError {
  return new ApiError(422, 'BUSINESS_VALIDATION_ERROR', message);
}
