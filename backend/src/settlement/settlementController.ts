import { NextFunction, Request, Response, Router } from 'express';
import { IdempotencyContext } from '../idempotency/idempotencyMiddleware.js';
import { OrgAuthorizedRequest } from '../middleware/orgRoleMiddleware.js';
import {
  validateBatchId,
  validateBatchPagination,
  validateBatchReasonPayload,
  validateCreateBatchPayload,
} from './settlementSchemas.js';
import { createSettlementService } from './settlementService.js';

export type SettlementService = ReturnType<typeof createSettlementService>;

function getOpContext(res: Response) {
  const idem = res.locals.idempotencyContext as IdempotencyContext | undefined;
  return {
    correlationId: String(res.locals.correlationId ?? 'corr_unknown'),
    idempotencyRecordId: idem?.recordId,
    requestFingerprint: idem?.requestFingerprint,
  };
}

export function createSettlementRouter(
  settlementService: SettlementService,
  idempotencyMiddleware: (req: Request, res: Response, next: NextFunction) => Promise<void>
): Router {
  const router = Router();

  router.get('/batches', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = (req as OrgAuthorizedRequest).orgMember!;
      const { limit } = validateBatchPagination(req.query as Record<string, unknown>);
      const data = await settlementService.listBatches(actor, { limit });
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  });

  router.get('/batches/:batchId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = (req as OrgAuthorizedRequest).orgMember!;
      const batchId = validateBatchId(req.params.batchId);
      const data = await settlementService.getBatch(actor, batchId);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/batches',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const payload = validateCreateBatchPayload(req.body);
        const data = await settlementService.createBatch(actor, payload, getOpContext(res));
        res.locals.idempotencyCompletedInTransaction = true;
        res.status(201).json({ success: true, data: data.batch });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/batches/:batchId/reconcile',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const batchId = validateBatchId(req.params.batchId);
        const data = await settlementService.reconcileBatch(actor, batchId, getOpContext(res));
        res.locals.idempotencyCompletedInTransaction = true;
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/batches/:batchId/submit',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const batchId = validateBatchId(req.params.batchId);
        const data = await settlementService.submitBatch(actor, batchId, getOpContext(res));
        res.locals.idempotencyCompletedInTransaction = true;
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/batches/:batchId/approve',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const batchId = validateBatchId(req.params.batchId);
        const data = await settlementService.approveBatch(actor, batchId, getOpContext(res));
        res.locals.idempotencyCompletedInTransaction = true;
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/batches/:batchId/reject',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const batchId = validateBatchId(req.params.batchId);
        const payload = validateBatchReasonPayload(req.body);
        const data = await settlementService.rejectBatch(actor, batchId, payload, getOpContext(res));
        res.locals.idempotencyCompletedInTransaction = true;
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
