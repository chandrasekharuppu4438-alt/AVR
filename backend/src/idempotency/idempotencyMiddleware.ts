import { NextFunction, Request, Response } from 'express';
import { OrgAuthorizedRequest } from '../middleware/orgRoleMiddleware.js';
import {
  idempotencyFingerprintConflictError,
  idempotencyInProgressError,
  idempotencyKeyInvalidError,
  idempotencyKeyMissingError,
} from './idempotencyErrors.js';
import {
  completeIdempotencyKey,
  computeRequestFingerprint,
  failIdempotencyKeyRetryable,
  normalizeOperationRoute,
  reserveIdempotencyKey,
  validateIdempotencyKey,
} from './idempotencyService.js';
import { IdempotencyStore } from './idempotencyTypes.js';

export interface IdempotencyContext {
  recordId: string;
  requestFingerprint: string;
}

export function createIdempotencyMiddleware(store: IdempotencyStore) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const orgMember = (req as OrgAuthorizedRequest).orgMember;
    if (!orgMember) {
      next(idempotencyKeyInvalidError('Authenticated organization membership is required.'));
      return;
    }

    const rawKey = req.headers['idempotency-key'];
    if (rawKey === undefined) {
      next(idempotencyKeyMissingError());
      return;
    }

    const keyValidation = validateIdempotencyKey(rawKey);
    if (!keyValidation.valid || !keyValidation.key) {
      next(idempotencyKeyInvalidError(keyValidation.reason ?? 'Invalid key.'));
      return;
    }

    const operationScope = normalizeOperationRoute(req.method, `${req.baseUrl}${req.path}`);
    const requestFingerprint = computeRequestFingerprint({
      method: req.method,
      route: `${req.baseUrl}${req.path}`,
      actorUid: orgMember.uid,
      payload: req.body,
    });

    try {
      const outcome = await reserveIdempotencyKey(store, {
        actorUid: orgMember.uid,
        workspaceId: orgMember.workspaceId,
        operationScope,
        idempotencyKey: keyValidation.key,
        requestFingerprint,
      });

      if (outcome.kind === 'FINGERPRINT_MISMATCH') {
        next(idempotencyFingerprintConflictError());
        return;
      }

      if (outcome.kind === 'IN_PROGRESS_CONFLICT') {
        next(idempotencyInProgressError());
        return;
      }

      if (outcome.kind === 'REPLAY_COMPLETED') {
        res.setHeader('X-Idempotency-Replayed', 'true');
        res.status(outcome.record.statusCode ?? 200).json(outcome.record.responseBody);
        return;
      }

      const context: IdempotencyContext = {
        recordId: outcome.record.recordId,
        requestFingerprint,
      };
      res.locals.idempotencyContext = context;

      // Capture final JSON response to transition IN_PROGRESS -> COMPLETED or FAILED_RETRYABLE
      const originalJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        if (res.locals.idempotencyCompletedInTransaction === true) {
          return originalJson(body);
        }
        const status = res.statusCode;
        if (status >= 200 && status < 300) {
          void completeIdempotencyKey(store, {
            recordId: context.recordId,
            statusCode: status,
            responseBody: body,
          });
        } else {
          void failIdempotencyKeyRetryable(store, {
            recordId: context.recordId,
            failureCode: `HTTP_${status}`,
          });
        }
        return originalJson(body);
      }) as Response['json'];

      next();
    } catch {
      next(idempotencyInProgressError());
    }
  };
}
