import { NextFunction, Request, Response, Router } from 'express';
import { IdempotencyContext } from '../idempotency/idempotencyMiddleware.js';
import { OrgAuthorizedRequest } from '../middleware/orgRoleMiddleware.js';
import {
  validateCreatePaymentClaimPayload,
  validatePaymentId,
  validateRejectPaymentPayload,
  validateVerifyPaymentPayload,
} from './paymentSchemas.js';
import { createPaymentService } from './paymentService.js';

export type PaymentService = ReturnType<typeof createPaymentService>;

function getOpContext(res: Response) {
  const idem = res.locals.idempotencyContext as IdempotencyContext | undefined;
  return {
    correlationId: String(res.locals.correlationId ?? 'corr_unknown'),
    idempotencyRecordId: idem?.recordId,
    requestFingerprint: idem?.requestFingerprint,
  };
}

export function createPaymentRouter(
  paymentService: PaymentService,
  idempotencyMiddleware: (req: Request, res: Response, next: NextFunction) => Promise<void>
): Router {
  const router = Router();

  router.get('/:paymentId/status', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = (req as OrgAuthorizedRequest).orgMember!;
      const paymentId = validatePaymentId(req.params.paymentId);
      const data = await paymentService.getPaymentStatus(actor, paymentId);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/claims',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const payload = validateCreatePaymentClaimPayload(req.body);
        const data = await paymentService.submitPaymentClaim(
          actor,
          payload,
          getOpContext(res)
        );
        res.locals.idempotencyCompletedInTransaction = true;
        res.status(201).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/:paymentId/verify',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const paymentId = validatePaymentId(req.params.paymentId);
        const payload = validateVerifyPaymentPayload(req.body);
        const data = await paymentService.verifyPayment(
          actor,
          paymentId,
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
    '/:paymentId/reject',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const paymentId = validatePaymentId(req.params.paymentId);
        const payload = validateRejectPaymentPayload(req.body);
        const data = await paymentService.rejectPayment(
          actor,
          paymentId,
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

  return router;
}
