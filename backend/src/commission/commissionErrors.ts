import { ApiError } from '../middleware/errorHandler.js';

export function commissionNotFoundError(id: string): ApiError {
  return new ApiError(404, 'NOT_FOUND', `Commission record "${id}" was not found.`);
}

export function commissionForbiddenError(message: string): ApiError {
  return new ApiError(403, 'FORBIDDEN', message);
}

export function commissionConflictError(message: string): ApiError {
  return new ApiError(409, 'CONFLICT', message);
}

export function commissionValidationError(message: string): ApiError {
  return new ApiError(400, 'VALIDATION_ERROR', message);
}

export function commissionBusinessError(message: string): ApiError {
  return new ApiError(422, 'BUSINESS_VALIDATION_ERROR', message);
}
