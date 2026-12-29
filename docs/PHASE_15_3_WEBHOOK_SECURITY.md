# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.3 Webhook Security

## 1. Webhook Verification Infrastructure

Implemented in `AVR/backend/src/payment/`:
- `webhookSchemas.ts` — `validateWebhookProvider`, `validateWebhookPayload`.
- `webhookVerification.ts` — `computeWebhookHmacSignature`, `verifyWebhookSignatureAndTimestamp`.
- `webhookReplayProtection.ts` — `createFirestoreWebhookReplayStore`, `buildWebhookReplayDocId`.

### Security Controls
1. **Disabled by Default (`501 NOT_CONFIGURED`):** When no provider secret is configured in server-side configuration, `POST /api/v1/webhooks/payments/:provider` fails closed with HTTP `501 NOT_CONFIGURED`.
2. **Raw Body HMAC-SHA256:** `app.ts` captures `req.rawBody` via `express.json({ verify })` and verifies `HMAC-SHA256(secret, "${timestamp}.${rawBody}")` using `crypto.timingSafeEqual`.
3. **Timestamp Tolerance Window:** Rejects timestamps outside `±300` seconds (`DEFAULT_WEBHOOK_TOLERANCE_SECONDS`).
4. **Atomic Replay Protection:** `claimAndProcessWebhook` atomically creates `workspaces/{wsId}/webhookEvents/{sha256(provider|eventId)}` inside `db.runTransaction(...)`; duplicate `eventId` returns `409 CONFLICT`.
5. **Authoritative Binding:** Verifies `paymentId`, `bookingId`, `amount` (paise), and `currency` (`INR`) against Firestore before recording `PAYMENT_VERIFICATION_REQUESTED` in `financialAuditLogs`.
6. **Zero Secret Exposure:** Webhook secrets are never placed in frontend bundles, Git, logs, or audit metadata.
