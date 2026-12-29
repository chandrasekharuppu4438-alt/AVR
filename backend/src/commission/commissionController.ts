import { NextFunction, Request, Response, Router } from 'express';
import { IdempotencyContext } from '../idempotency/idempotencyMiddleware.js';
import { OrgAuthorizedRequest } from '../middleware/orgRoleMiddleware.js';
import { createCommissionLedgerService } from './commissionLedgerService.js';
import { createCommissionReversalService } from './commissionReversalService.js';
import {
  validateBeneficiaryUid,
  validateLedgerEntryId,
  validateProcessPaymentPayload,
  validateReverseLedgerPayload,
} from './commissionSchemas.js';

export type CommissionLedgerService = ReturnType<typeof createCommissionLedgerService>;
export type CommissionReversalService = ReturnType<typeof createCommissionReversalService>;

function getOpContext(res: Response) {
  const idem = res.locals.idempotencyContext as IdempotencyContext | undefined;
  return {
    correlationId: String(res.locals.correlationId ?? 'corr_unknown'),
    idempotencyRecordId: idem?.recordId,
    requestFingerprint: idem?.requestFingerprint,
  };
}

export function createCommissionRouter(
  ledgerService: CommissionLedgerService,
  reversalService: CommissionReversalService,
  idempotencyMiddleware: (req: Request, res: Response, next: NextFunction) => Promise<void>
): Router {
  const router = Router();

  router.post(
    '/process-verified-payment',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const payload = validateProcessPaymentPayload(req.body);
        const result = await ledgerService.processVerifiedPayment(
          actor,
          payload,
          getOpContext(res)
        );
        res.locals.idempotencyCompletedInTransaction = true;
        res.status(201).json({
          success: true,
          data: {
            processingEvent: result.processingEvent,
            entriesCount: result.createdEntries.length,
            ledgerEntryIds: result.processingEvent.ledgerEntryIds,
          },
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/beneficiaries/:uid/summary', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = (req as OrgAuthorizedRequest).orgMember!;
      const uid = validateBeneficiaryUid(req.params.uid);
      const data = await ledgerService.getBeneficiarySummary(actor, uid);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:ledgerEntryId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = (req as OrgAuthorizedRequest).orgMember!;
      const ledgerEntryId = validateLedgerEntryId(req.params.ledgerEntryId);
      const data = await ledgerService.getLedgerEntry(actor, ledgerEntryId);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/:ledgerEntryId/reverse',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const ledgerEntryId = validateLedgerEntryId(req.params.ledgerEntryId);
        const payload = validateReverseLedgerPayload(req.body);
        const data = await reversalService.reverseLedgerEntry(
          actor,
          ledgerEntryId,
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
