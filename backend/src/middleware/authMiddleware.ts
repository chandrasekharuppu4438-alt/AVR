import { NextFunction, Request, Response } from 'express';
import { ApiError } from './errorHandler.js';

export interface VerifiedTokenClaims {
  uid: string;
  email?: string;
  email_verified?: boolean;
}

export type TokenVerifier = (idToken: string, checkRevoked: boolean) => Promise<VerifiedTokenClaims>;

export interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
    emailVerified: boolean;
  };
}

/**
 * Verifies the `Authorization: Bearer <Firebase_ID_Token>` header with
 * `checkRevoked = true` and enforces `email_verified === true`.
 */
export function createAuthMiddleware(verifyIdToken: TokenVerifier) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new ApiError(401, 'UNAUTHENTICATED', 'Missing or malformed Authorization Bearer token.'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      next(new ApiError(401, 'UNAUTHENTICATED', 'Empty Firebase ID token.'));
      return;
    }

    try {
      // checkRevoked = true strictly rejects revoked sessions
      const decoded = await verifyIdToken(token, true);
      if (!decoded.uid) {
        next(new ApiError(401, 'UNAUTHENTICATED', 'Invalid token subject.'));
        return;
      }
      if (decoded.email_verified !== true) {
        next(
          new ApiError(
            403,
            'FORBIDDEN',
            'Email address must be verified before accessing trusted backend APIs.'
          )
        );
        return;
      }

      (req as AuthenticatedRequest).authUser = {
        uid: decoded.uid,
        email: decoded.email ?? '',
        emailVerified: true,
      };
      next();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/id-token-revoked') {
        next(
          new ApiError(
            401,
            'UNAUTHENTICATED',
            'Firebase ID token has been revoked. Please sign in again.'
          )
        );
        return;
      }
      next(new ApiError(401, 'UNAUTHENTICATED', 'Invalid or expired Firebase ID token.'));
    }
  };
}
