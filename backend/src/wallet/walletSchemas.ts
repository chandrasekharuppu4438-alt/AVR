import { walletValidationError } from './walletErrors.js';

const UID_REGEX = /^[a-zA-Z0-9_-]{2,80}$/;

export function validateWalletTargetUid(rawUid: unknown): string {
  if (typeof rawUid !== 'string' || !UID_REGEX.test(rawUid.trim())) {
    throw walletValidationError('Invalid wallet target uid parameter.');
  }
  return rawUid.trim();
}

export function validateWalletPagination(query: Record<string, unknown>): {
  limit: number;
} {
  let limit = 50;
  if (query.limit !== undefined) {
    const parsed = Number(query.limit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
      throw walletValidationError('limit must be an integer between 1 and 100.');
    }
    limit = parsed;
  }
  return { limit };
}
