import express, { Express, Request, Response, Router } from 'express';
import { BackendEnvConfig } from './config/env.js';
import {
  AuthenticatedRequest,
  TokenVerifier,
  createAuthMiddleware,
} from './middleware/authMiddleware.js';
import { correlationIdMiddleware } from './middleware/correlationId.js';
import { ApiError, errorHandler } from './middleware/errorHandler.js';
import {
  MembershipResolver,
  OrgAuthorizedRequest,
  createOrgMembershipMiddleware,
  requireRoles,
} from './middleware/orgRoleMiddleware.js';
import { createRateLimitMiddleware } from './middleware/rateLimitMiddleware.js';
import { requestLogger } from './middleware/requestLogger.js';
import {
  createCorsMiddleware,
  securityHeadersMiddleware,
} from './middleware/securityMiddleware.js';
import { IdempotencyStore } from './idempotency/idempotencyTypes.js';
import { createIdempotencyMiddleware } from './idempotency/idempotencyMiddleware.js';
import { AuditStore } from './audit/auditTypes.js';
import { BookingService, createBookingRouter } from './booking/bookingController.js';
import {
  CommissionLedgerService,
  CommissionReversalService,
  createCommissionRouter,
} from './commission/commissionController.js';
import { PaymentService, createPaymentRouter } from './payment/paymentController.js';
import { PayoutService, createPayoutRouter } from './payout/payoutController.js';
import { SettlementService, createSettlementRouter } from './settlement/settlementController.js';
import { WalletService, createWalletRouter } from './wallet/walletController.js';
import { WebhookReplayStore } from './payment/webhookReplayProtection.js';
import { validateWebhookPayload, validateWebhookProvider } from './payment/webhookSchemas.js';
import { verifyWebhookSignatureAndTimestamp } from './payment/webhookVerification.js';

export interface AppDependencies {
  config: BackendEnvConfig;
  verifyIdToken: TokenVerifier;
  resolveMembership: MembershipResolver;
  idempotencyStore?: IdempotencyStore;
  auditStore?: AuditStore;
  bookingService?: BookingService;
  paymentService?: PaymentService;
  commissionLedgerService?: CommissionLedgerService;
  commissionReversalService?: CommissionReversalService;
  walletService?: WalletService;
  settlementService?: SettlementService;
  payoutService?: PayoutService;
  webhookReplayStore?: WebhookReplayStore;
  webhookSecrets?: Record<string, string>;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(correlationIdMiddleware);
  app.use(requestLogger);
  app.use(securityHeadersMiddleware);
  app.use(createCorsMiddleware(deps.config.allowedCorsOrigins));
  app.use(
    createRateLimitMiddleware({
      windowMs: deps.config.rateLimitWindowMs,
      maxRequests: deps.config.rateLimitMaxRequests,
    })
  );
  app.use(
    express.json({
      limit: '64kb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  const healthPayload = () => ({
    success: true,
    data: {
      service: 'aja-real-estate-backend',
      status: 'OK',
      stage: '15.3-booking-payment-verification',
      environment: deps.config.nodeEnv,
      firebaseProjectId: deps.config.firebaseProjectId,
      firestoreDatabaseId: deps.config.firestoreDatabaseId,
      bookingAndPaymentVerificationEnabled: Boolean(deps.bookingService && deps.paymentService),
      financialMutationsEnabled: false,
      commissionAndPayoutMutationsEnabled: false,
      idempotencyFoundationReady: true,
      auditFoundationReady: true,
      storageEnabled: false,
      realtimeDatabaseEnabled: false,
      timestamp: new Date().toISOString(),
    },
  });

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json(healthPayload());
  });

  const v1 = Router();
  const authenticate = createAuthMiddleware(deps.verifyIdToken);
  const requireOrgMember = createOrgMembershipMiddleware(
    deps.config.orgWorkspaceId,
    deps.resolveMembership
  );

  v1.get('/health', (_req: Request, res: Response) => {
    res.status(200).json(healthPayload());
  });

  v1.get(
    '/auth/session',
    authenticate,
    requireOrgMember,
    (req: Request, res: Response) => {
      const authUser = (req as AuthenticatedRequest).authUser!;
      const orgMember = (req as OrgAuthorizedRequest).orgMember!;
      res.status(200).json({
        success: true,
        data: {
          uid: authUser.uid,
          emailVerified: authUser.emailVerified,
          workspaceId: orgMember.workspaceId,
          role: orgMember.role,
          status: orgMember.status,
          cadreRank: orgMember.cadreRank ?? null,
          memberId: orgMember.memberId ?? null,
          orgUnitId: orgMember.orgUnitId ?? null,
          teamId: orgMember.teamId ?? null,
          isAdmin: orgMember.isAdmin,
        },
        meta: {
          requestId: String(res.locals.requestId ?? ''),
          timestamp: new Date().toISOString(),
        },
      });
    }
  );

  // Executive-only route check (Stage 15.1 RBAC verification; financial ops locked)
  v1.get(
    '/admin/status',
    authenticate,
    requireOrgMember,
    requireRoles('CHAIRMAN', 'SENIOR_MANAGEMENT'),
    (req: Request, res: Response) => {
      const orgMember = (req as OrgAuthorizedRequest).orgMember!;
      res.status(200).json({
        success: true,
        data: {
          role: orgMember.role,
          workspaceId: orgMember.workspaceId,
          financialOperationsEnabled: false,
        },
      });
    }
  );

  // Stage 15.3 Booking & Payment Verification routes (when wired with IdempotencyStore)
  if (deps.bookingService && deps.idempotencyStore) {
    const requireIdempotency = createIdempotencyMiddleware(deps.idempotencyStore);
    v1.use(
      '/bookings',
      authenticate,
      requireOrgMember,
      createBookingRouter(deps.bookingService, requireIdempotency)
    );
  } else {
    v1.use('/bookings', () => {
      throw new ApiError(
        501,
        'POLICY_LOCKED',
        'Booking operations require Stage 15.3 service and idempotency wiring.'
      );
    });
  }

  if (deps.paymentService && deps.idempotencyStore) {
    const requireIdempotency = createIdempotencyMiddleware(deps.idempotencyStore);
    v1.use(
      '/payments',
      authenticate,
      requireOrgMember,
      createPaymentRouter(deps.paymentService, requireIdempotency)
    );
  } else {
    v1.use('/payments', () => {
      throw new ApiError(
        501,
        'POLICY_LOCKED',
        'Payment verification operations require Stage 15.3 service and idempotency wiring.'
      );
    });
  }

  v1.post('/webhooks/payments/:provider', async (req: Request, res: Response, next) => {
    try {
      const provider = validateWebhookProvider(req.params.provider);
      const secret = deps.webhookSecrets?.[provider];
      const rawBody = (req as Request & { rawBody?: Buffer }).rawBody ?? JSON.stringify(req.body ?? {});
      verifyWebhookSignatureAndTimestamp({
        rawBody,
        signatureHeader: req.header('x-webhook-signature'),
        timestampHeader: req.header('x-webhook-timestamp'),
        secret,
      });

      if (!deps.webhookReplayStore) {
        throw new ApiError(
          501,
          'NOT_CONFIGURED',
          'Payment webhook replay store is not configured.'
        );
      }

      const payload = validateWebhookPayload(req.body);
      const result = await deps.webhookReplayStore.claimAndProcessWebhook({
        workspaceId: deps.config.orgWorkspaceId,
        provider,
        payload,
        correlationId: String(res.locals.correlationId ?? 'corr_unknown'),
      });
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  });

  // Stage 15.4 Commission Ledger & Wallet Services (when wired with IdempotencyStore)
  if (deps.commissionLedgerService && deps.commissionReversalService && deps.idempotencyStore) {
    const requireIdempotency = createIdempotencyMiddleware(deps.idempotencyStore);
    v1.use(
      '/commissions',
      authenticate,
      requireOrgMember,
      createCommissionRouter(
        deps.commissionLedgerService,
        deps.commissionReversalService,
        requireIdempotency
      )
    );
  } else {
    v1.use('/commissions', () => {
      throw new ApiError(
        501,
        'POLICY_LOCKED',
        'Commission ledger operations require Stage 15.4 service and idempotency wiring.'
      );
    });
  }

  if (deps.walletService) {
    v1.use('/wallets', authenticate, requireOrgMember, createWalletRouter(deps.walletService));
  } else {
    v1.use('/wallets', () => {
      throw new ApiError(
        501,
        'POLICY_LOCKED',
        'Wallet operations require Stage 15.4 service wiring.'
      );
    });
  }

  // Stage 15.5 Settlement & Payout Management (when wired with IdempotencyStore; live execution remains disabled)
  if (deps.settlementService && deps.idempotencyStore) {
    const requireIdempotency = createIdempotencyMiddleware(deps.idempotencyStore);
    v1.use(
      '/settlements',
      authenticate,
      requireOrgMember,
      createSettlementRouter(deps.settlementService, requireIdempotency)
    );
  } else {
    v1.use('/settlements', () => {
      throw new ApiError(
        501,
        'POLICY_LOCKED',
        'Settlement operations require Stage 15.5 service and idempotency wiring.'
      );
    });
  }

  if (deps.payoutService && deps.idempotencyStore) {
    const requireIdempotency = createIdempotencyMiddleware(deps.idempotencyStore);
    v1.use(
      '/payouts',
      authenticate,
      requireOrgMember,
      createPayoutRouter(deps.payoutService, requireIdempotency)
    );
  } else {
    v1.use('/payouts', () => {
      throw new ApiError(
        501,
        'POLICY_LOCKED',
        'Payout operations require Stage 15.5 service and idempotency wiring.'
      );
    });
  }

  app.use('/api/v1', v1);

  app.use((_req: Request) => {
    throw new ApiError(404, 'NOT_FOUND', 'Requested endpoint does not exist.');
  });

  app.use(errorHandler);
  return app;
}
