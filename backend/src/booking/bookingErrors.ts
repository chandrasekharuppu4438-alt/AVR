import { ApiError } from '../middleware/errorHandler.js';

export function bookingNotFoundError(bookingId: string): ApiError {
  return new ApiError(404, 'NOT_FOUND', `Booking "${bookingId}" was not found.`);
}

export function bookingForbiddenError(message: string): ApiError {
  return new ApiError(403, 'FORBIDDEN', message);
}

export function bookingConflictError(message: string): ApiError {
  return new ApiError(409, 'CONFLICT', message);
}

export function bookingValidationError(message: string): ApiError {
  return new ApiError(400, 'VALIDATION_ERROR', message);
}

export function bookingBusinessError(message: string): ApiError {
  return new ApiError(422, 'BUSINESS_VALIDATION_ERROR', message);
}
