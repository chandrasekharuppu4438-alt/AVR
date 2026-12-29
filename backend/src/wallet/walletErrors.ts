import { ApiError } from '../middleware/errorHandler.js';

export function walletForbiddenError(message: string): ApiError {
  return new ApiError(403, 'FORBIDDEN', message);
}

export function walletValidationError(message: string): ApiError {
  return new ApiError(400, 'VALIDATION_ERROR', message);
}

export function walletNotFoundError(uid: string): ApiError {
  return new ApiError(404, 'NOT_FOUND', `Wallet records for "${uid}" were not found.`);
}
