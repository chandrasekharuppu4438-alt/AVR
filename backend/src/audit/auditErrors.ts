import { ApiError } from '../middleware/errorHandler.js';

export function auditValidationError(message: string): ApiError {
  return new ApiError(400, 'VALIDATION_ERROR', `Audit event validation failed: ${message}`);
}

export function auditDuplicateError(eventId: string): ApiError {
  return new ApiError(409, 'CONFLICT', `Audit event "${eventId}" already exists and is immutable.`);
}
