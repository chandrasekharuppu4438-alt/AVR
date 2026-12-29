import { NextFunction, Request, Response, Router } from 'express';
import { IdempotencyContext } from '../idempotency/idempotencyMiddleware.js';
import { OrgAuthorizedRequest } from '../middleware/orgRoleMiddleware.js';
import {
  validateCreatePayoutPayload,
  validatePayoutId,
  validatePayoutPagination,
  validatePayoutReasonPayload,
  validateRecordReferencePayload,
} from './payoutSchemas.js';
import { createPayoutService } from './payoutService.js';

export type PayoutService = ReturnType<typeof createPayoutService>;

function getOpContext(res: Response) {
  const idem = res.locals.idempotencyContext as IdempotencyContext | undefined;
  return {
    correlationId: String(res.locals.correlationId ?? 'corr_unknown'),
    idempotencyRecordId: idem?.recordId,
    requestFingerprint: idem?.requestFingerprint,
  };
}

export function createPayoutRouter(
  payoutService: PayoutService,
  idempotencyMiddleware: (req: Request, res: Response, next: NextFunction) => Promise<void>
): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = (req as OrgAuthorizedRequest).orgMember!;
      const { limit } = validatePayoutPagination(req.query as Record<string, unknown>);
      const data = await payoutService.listPayouts(actor, { limit });
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:payoutId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = (req as OrgAuthorizedRequest).orgMember!;
      const payoutId = validatePayoutId(req.params.payoutId);
      const data = await payoutService.getPayout(actor, payoutId);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/requests',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const payload = validateCreatePayoutPayload(req.body);
        const data = await payoutService.createPayoutRequest(actor, payload, getOpContext(res));
        res.locals.idempotencyCompletedInTransaction = true;
        res.status(201).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/:payoutId/approve',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const payoutId = validatePayoutId(req.params.payoutId);
        const data = await payoutService.approvePayout(actor, payoutId, getOpContext(res));
        res.locals.idempotencyCompletedInTransaction = true;
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/:payoutId/reject',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const payoutId = validatePayoutId(req.params.payoutId);
        const payload = validatePayoutReasonPayload(req.body);
        const data = await payoutService.rejectPayout(actor, payoutId, payload, getOpContext(res));
        res.locals.idempotencyCompletedInTransaction = true;
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/:payoutId/cancel',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const payoutId = validatePayoutId(req.params.payoutId);
        const payload = validatePayoutReasonPayload(req.body);
        const data = await payoutService.cancelPayout(actor, payoutId, payload, getOpContext(res));
        res.locals.idempotencyCompletedInTransaction = true;
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/:payoutId/reference',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const payoutId = validatePayoutId(req.params.payoutId);
        const payload = validateRecordReferencePayload(req.body);
        const data = await payoutService.recordPayoutReference(
          actor,
          payoutId,
          payload,
          getOpContext(res)
        );
        res.locals.idempotencyCompletedInTransaction = true;
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/:payoutId/confirm',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const payoutId = validatePayoutId(req.params.payoutId);
        await payoutService.confirmPayout(actor, payoutId);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
