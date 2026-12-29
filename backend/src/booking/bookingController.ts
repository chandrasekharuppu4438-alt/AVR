import { NextFunction, Request, Response, Router } from 'express';
import { IdempotencyContext } from '../idempotency/idempotencyMiddleware.js';
import { OrgAuthorizedRequest } from '../middleware/orgRoleMiddleware.js';
import {
  validateApproveBookingPayload,
  validateBookingId,
  validateConfirmBookingPayload,
  validateRejectBookingPayload,
  validateSubmitApprovalPayload,
} from './bookingSchemas.js';
import { createBookingService } from './bookingService.js';

export type BookingService = ReturnType<typeof createBookingService>;

function getOpContext(res: Response) {
  const idem = res.locals.idempotencyContext as IdempotencyContext | undefined;
  return {
    correlationId: String(res.locals.correlationId ?? 'corr_unknown'),
    idempotencyRecordId: idem?.recordId,
    requestFingerprint: idem?.requestFingerprint,
  };
}

export function createBookingRouter(
  bookingService: BookingService,
  idempotencyMiddleware: (req: Request, res: Response, next: NextFunction) => Promise<void>
): Router {
  const router = Router();

  router.get('/:bookingId/status', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = (req as OrgAuthorizedRequest).orgMember!;
      const bookingId = validateBookingId(req.params.bookingId);
      const data = await bookingService.getBookingStatus(actor, bookingId);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/:bookingId/submit-approval',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const bookingId = validateBookingId(req.params.bookingId);
        const payload = validateSubmitApprovalPayload(req.body);
        const data = await bookingService.submitForApproval(
          actor,
          bookingId,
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
    '/:bookingId/approve',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const bookingId = validateBookingId(req.params.bookingId);
        const payload = validateApproveBookingPayload(req.body);
        const data = await bookingService.approveBooking(
          actor,
          bookingId,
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
    '/:bookingId/reject',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const bookingId = validateBookingId(req.params.bookingId);
        const payload = validateRejectBookingPayload(req.body);
        const data = await bookingService.rejectBooking(
          actor,
          bookingId,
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
    '/:bookingId/confirm',
    idempotencyMiddleware,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = (req as OrgAuthorizedRequest).orgMember!;
        const bookingId = validateBookingId(req.params.bookingId);
        const payload = validateConfirmBookingPayload(req.body);
        const data = await bookingService.confirmBooking(
          actor,
          bookingId,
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
