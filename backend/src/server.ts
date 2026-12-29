import 'dotenv/config';
import { createAuditService, createFirestoreAuditStore } from './audit/auditService.js';
import { createApp } from './app.js';
import { createBookingService } from './booking/bookingService.js';
import { createCommissionLedgerService } from './commission/commissionLedgerService.js';
import { createCommissionReversalService } from './commission/commissionReversalService.js';
import { parseBackendEnv } from './config/env.js';
import { initFirebaseAdmin } from './config/firebaseAdmin.js';
import { createFirestoreIdempotencyStore } from './idempotency/idempotencyService.js';
import { createFirestoreMembershipResolver } from './middleware/orgRoleMiddleware.js';
import { createPaymentService } from './payment/paymentService.js';
import { createFirestoreWebhookReplayStore } from './payment/webhookReplayProtection.js';
import { createPayoutService } from './payout/payoutService.js';
import { createSettlementService } from './settlement/settlementService.js';
import { createWalletService } from './wallet/walletService.js';

const config = parseBackendEnv(process.env);
const adminCtx = initFirebaseAdmin(config);
const idempotencyStore = createFirestoreIdempotencyStore(adminCtx.db, config.orgWorkspaceId);
const auditStore = createFirestoreAuditStore(adminCtx.db);
createAuditService(auditStore);
const bookingService = createBookingService(adminCtx.db);
const paymentService = createPaymentService(adminCtx.db);
const commissionLedgerService = createCommissionLedgerService(adminCtx.db);
const commissionReversalService = createCommissionReversalService(adminCtx.db);
const walletService = createWalletService(adminCtx.db);
const settlementService = createSettlementService(adminCtx.db);
const payoutService = createPayoutService(adminCtx.db);
const webhookReplayStore = createFirestoreWebhookReplayStore(adminCtx.db);

const app = createApp({
  config,
  verifyIdToken: (token, checkRevoked) => adminCtx.auth.verifyIdToken(token, checkRevoked),
  resolveMembership: createFirestoreMembershipResolver(adminCtx.db),
  idempotencyStore,
  auditStore,
  bookingService,
  paymentService,
  commissionLedgerService,
  commissionReversalService,
  walletService,
  settlementService,
  payoutService,
  webhookReplayStore,
});

const server = app.listen(config.port, () => {
  console.info(
    JSON.stringify({
      level: 'info',
      message: 'AJA Real Estate Trusted Backend listening',
      port: config.port,
      environment: config.nodeEnv,
      projectId: config.firebaseProjectId,
      workspaceId: config.orgWorkspaceId,
    })
  );
});

function shutdown(signal: string) {
  console.info(JSON.stringify({ level: 'info', message: `Received ${signal}, shutting down...` }));
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
