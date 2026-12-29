import { NextFunction, Request, Response, Router } from 'express';
import { OrgAuthorizedRequest } from '../middleware/orgRoleMiddleware.js';
import { validateWalletPagination, validateWalletTargetUid } from './walletSchemas.js';
import { createWalletService } from './walletService.js';

export type WalletService = ReturnType<typeof createWalletService>;

export function createWalletRouter(walletService: WalletService): Router {
  const router = Router();

  router.get('/me/summary', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = (req as OrgAuthorizedRequest).orgMember!;
      const data = await walletService.getWalletSummary(actor, actor.uid);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me/transactions', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = (req as OrgAuthorizedRequest).orgMember!;
      const { limit } = validateWalletPagination(req.query as Record<string, unknown>);
      const data = await walletService.getWalletTransactions(actor, actor.uid, { limit });
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:uid/summary', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = (req as OrgAuthorizedRequest).orgMember!;
      const targetUid = validateWalletTargetUid(req.params.uid);
      const data = await walletService.getWalletSummary(actor, targetUid);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
