/**
 * Phase 30 — Stage 30.6 Trusted Frontend-to-Backend Financial API Client
 *
 * Connects the React SPA to the standalone Node.js + Express `/api/v1/*` backend:
 * - Attaches `Authorization: Bearer <Firebase_ID_Token>`
 * - Generates and attaches `Idempotency-Key` on all mutating requests
 * - Deduplicates concurrent in-flight mutations for the same operation key
 * - Validates standard `ApiResponseEnvelope<T>` / `ApiErrorEnvelope` responses
 * - Handles HTTP 401, 403, 409, 422, 429, 500, and 501 deterministically
 * - Never calculates or trusts frontend-computed financial payouts
 */

export type FinancialApiStatusCode = 200 | 201 | 400 | 401 | 403 | 404 | 409 | 422 | 429 | 500 | 501 | number;

export type FinancialApiResult<T> =
  | {
      ok: true;
      statusCode: number;
      data: T;
      replayed: boolean;
      correlationId: string | null;
    }
  | {
      ok: false;
      statusCode: FinancialApiStatusCode;
      code: string;
      message: string;
      correlationId: string | null;
    };

export interface FinancialBackendClientOptions {
  baseUrl?: string;
  getIdToken: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
}

export function resolveFinancialBackendBaseUrl(
  envOverride?: Record<string, string | undefined>
): string {
  const source =
    envOverride ??
    ((import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {});
  const raw = String(source.VITE_FINANCIAL_BACKEND_URL ?? '').trim();
  return raw.replace(/\/+$/, '');
}

export function createFinancialBackendClient(options: FinancialBackendClientOptions) {
  const baseUrl = (options.baseUrl ?? resolveFinancialBackendBaseUrl()).replace(/\/+$/, '');
  const fetchFn = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const inFlightOps = new Set<string>();

  async function request<T>(params: {
    method: 'GET' | 'POST';
    path: string;
    body?: unknown;
    idempotencyKey?: string;
    dedupeKey?: string;
  }): Promise<FinancialApiResult<T>> {
    if (!baseUrl) {
      return {
        ok: false,
        statusCode: 501,
        code: 'BACKEND_URL_NOT_CONFIGURED',
        message: 'Financial backend URL (VITE_FINANCIAL_BACKEND_URL) is not configured.',
        correlationId: null,
      };
    }

    const token = await options.getIdToken();
    if (!token) {
      return {
        ok: false,
        statusCode: 401,
        code: 'UNAUTHENTICATED',
        message: 'Authenticated Firebase ID token is required.',
        correlationId: null,
      };
    }

    const dedupeKey = params.dedupeKey ?? `${params.method}:${params.path}`;
    if (params.method === 'POST' && inFlightOps.has(dedupeKey)) {
      return {
        ok: false,
        statusCode: 409,
        code: 'DUPLICATE_IN_FLIGHT',
        message: 'A financial request for this operation is already in progress.',
        correlationId: null,
      };
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };
    if (params.method === 'POST') {
      headers['Content-Type'] = 'application/json';
      headers['Idempotency-Key'] =
        params.idempotencyKey ??
        (typeof globalThis.crypto?.randomUUID === 'function'
          ? globalThis.crypto.randomUUID()
          : `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
      inFlightOps.add(dedupeKey);
    }

    try {
      const response = await fetchFn(`${baseUrl}${params.path}`, {
        method: params.method,
        headers,
        body: params.method === 'POST' ? JSON.stringify(params.body ?? {}) : undefined,
      });

      const correlationId = response.headers.get('x-correlation-id');
      const replayed = response.headers.get('x-idempotency-replayed') === 'true';

      let parsed: unknown = null;
      try {
        parsed = await response.json();
      } catch {
        return {
          ok: false,
          statusCode: response.status,
          code: 'INVALID_RESPONSE',
          message: 'Backend returned a non-JSON response.',
          correlationId,
        };
      }

      if (!parsed || typeof parsed !== 'object') {
        return {
          ok: false,
          statusCode: response.status,
          code: 'INVALID_RESPONSE',
          message: 'Malformed API response envelope.',
          correlationId,
        };
      }

      const envelope = parsed as {
        success?: boolean;
        data?: T;
        error?: { code?: string; message?: string; requestId?: string };
      };

      if (response.ok && envelope.success === true && 'data' in envelope) {
        return {
          ok: true,
          statusCode: response.status,
          data: envelope.data as T,
          replayed,
          correlationId: correlationId ?? null,
        };
      }

      return {
        ok: false,
        statusCode: response.status,
        code: envelope.error?.code ?? `HTTP_${response.status}`,
        message: envelope.error?.message ?? `Request failed with HTTP ${response.status}.`,
        correlationId: correlationId ?? envelope.error?.requestId ?? null,
      };
    } catch (err) {
      return {
        ok: false,
        statusCode: 500,
        code: 'NETWORK_ERROR',
        message: err instanceof Error ? err.message : 'Network error calling financial backend.',
        correlationId: null,
      };
    } finally {
      if (params.method === 'POST') {
        inFlightOps.delete(dedupeKey);
      }
    }
  }

  return {
    // Booking endpoints
    getBookingStatus: (bookingId: string) =>
      request<Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/bookings/${encodeURIComponent(bookingId)}/status`,
      }),
    submitBookingForApproval: (bookingId: string, notes?: string, idempotencyKey?: string) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/bookings/${encodeURIComponent(bookingId)}/submit-approval`,
        body: notes ? { notes } : {},
        idempotencyKey,
      }),
    approveBooking: (
      bookingId: string,
      payload?: { sponsorChainIds?: string[]; notes?: string },
      idempotencyKey?: string
    ) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/bookings/${encodeURIComponent(bookingId)}/approve`,
        body: payload ?? {},
        idempotencyKey,
      }),
    rejectBooking: (bookingId: string, reason: string, idempotencyKey?: string) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/bookings/${encodeURIComponent(bookingId)}/reject`,
        body: { reason },
        idempotencyKey,
      }),
    confirmBooking: (bookingId: string, notes?: string, idempotencyKey?: string) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/bookings/${encodeURIComponent(bookingId)}/confirm`,
        body: notes ? { notes } : {},
        idempotencyKey,
      }),

    // Payment endpoints
    getPaymentStatus: (paymentId: string) =>
      request<Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/payments/${encodeURIComponent(paymentId)}/status`,
      }),
    submitPaymentClaim: (
      payload: {
        paymentId?: string;
        bookingId: string;
        amount: number;
        currency: 'INR';
        method: 'BANK_TRANSFER' | 'UPI' | 'CHEQUE' | 'CASH';
        reference: string;
      },
      idempotencyKey?: string
    ) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: '/api/v1/payments/claims',
        body: payload,
        idempotencyKey,
      }),
    verifyPayment: (paymentId: string, notes?: string, idempotencyKey?: string) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/payments/${encodeURIComponent(paymentId)}/verify`,
        body: notes ? { notes } : {},
        idempotencyKey,
      }),
    rejectPayment: (paymentId: string, reason: string, idempotencyKey?: string) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/payments/${encodeURIComponent(paymentId)}/reject`,
        body: { reason },
        idempotencyKey,
      }),

    // Commission & Wallet endpoints
    processVerifiedPayment: (paymentId: string, idempotencyKey?: string) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: '/api/v1/commissions/process-verified-payment',
        body: { paymentId },
        idempotencyKey,
      }),
    reverseCommissionEntry: (ledgerEntryId: string, reason: string, idempotencyKey?: string) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/commissions/${encodeURIComponent(ledgerEntryId)}/reverse`,
        body: { reason },
        idempotencyKey,
      }),
    getMyWalletSummary: () =>
      request<Record<string, unknown>>({
        method: 'GET',
        path: '/api/v1/wallets/me/summary',
      }),
    getMemberWalletSummary: (uid: string) =>
      request<Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/wallets/${encodeURIComponent(uid)}/summary`,
      }),

    // Settlement & Payout endpoints
    createSettlementBatch: (
      payload: { batchId?: string; ledgerEntryIds: string[]; notes?: string },
      idempotencyKey?: string
    ) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: '/api/v1/settlements/batches',
        body: payload,
        idempotencyKey,
      }),
    reconcileSettlementBatch: (batchId: string, idempotencyKey?: string) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/settlements/batches/${encodeURIComponent(batchId)}/reconcile`,
        body: {},
        idempotencyKey,
      }),
    submitSettlementBatch: (batchId: string, idempotencyKey?: string) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/settlements/batches/${encodeURIComponent(batchId)}/submit`,
        body: {},
        idempotencyKey,
      }),
    approveSettlementBatch: (batchId: string, idempotencyKey?: string) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/settlements/batches/${encodeURIComponent(batchId)}/approve`,
        body: {},
        idempotencyKey,
      }),
    createPayoutRequest: (
      payload: { payoutId?: string; beneficiaryUid?: string; amountPaise: number; notes?: string },
      idempotencyKey?: string
    ) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: '/api/v1/payouts/requests',
        body: payload,
        idempotencyKey,
      }),
    approvePayout: (payoutId: string, idempotencyKey?: string) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/payouts/${encodeURIComponent(payoutId)}/approve`,
        body: {},
        idempotencyKey,
      }),
    recordPayoutReference: (payoutId: string, utrReference: string, idempotencyKey?: string) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/payouts/${encodeURIComponent(payoutId)}/reference`,
        body: { utrReference },
        idempotencyKey,
      }),
    confirmPayout: (payoutId: string, idempotencyKey?: string) =>
      request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/payouts/${encodeURIComponent(payoutId)}/confirm`,
        body: {},
        idempotencyKey,
      }),
  };
}
