/**
 * AJA Real Estate — Chapter 2.5 API Architecture Contract Specification
 *
 * Defines versioned `/api/v1/*` endpoint contracts, standard response/error envelopes,
 * idempotency requirements, and the strict security boundary separating operations safe
 * for direct Firebase client SDK + firestore.rules vs. operations that require a trusted
 * server-side backend (once upgraded off Starter Tier / deployed on user-owned GCP).
 *
 * NOTE: No placeholder Express routes are mounted in this Vite client container.
 * Deterministic financial math remains inside src/lib/commissionEngine.ts and must
 * never be delegated to AI models.
 */

export type ExecutionBoundary = 'DIRECT_FIRESTORE_SAFE' | 'BACKEND_REQUIRED' | 'HYBRID_READ_SERVER_WRITE';

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface ApiResponseEnvelope<T> {
  success: true;
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    nextCursor?: string | null;
    requestId: string;
    timestamp: string;
  };
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code:
      | 'UNAUTHENTICATED'
      | 'FORBIDDEN'
      | 'VALIDATION_ERROR'
      | 'NOT_FOUND'
      | 'CONFLICT'
      | 'IDEMPOTENCY_REPLAY'
      | 'RATE_LIMITED'
      | 'POLICY_LOCKED'
      | 'INTERNAL_ERROR';
    message: string;
    details?: Record<string, string>;
    requestId: string;
    timestamp: string;
  };
}

export interface ApiEndpointSpec {
  id: string;
  domain: string;
  basePath: string;
  method: HttpMethod;
  path: string;
  summary: string;
  boundary: ExecutionBoundary;
  allowedRoles: string[];
  idempotent: boolean;
  requiresAuditLog: boolean;
  paginationSupported: boolean;
  firestoreMapping: string;
  notes: string;
}

export const API_DESIGN_CONVENTIONS = {
  basePrefix: '/api/v1',
  versioningStrategy: 'URI path versioning (/api/v1/*); breaking changes introduce /api/v2/* with deprecation header.',
  authHeader: 'Authorization: Bearer <Firebase_ID_Token>',
  idempotencyHeader: 'Idempotency-Key: <UUIDv4> (mandatory for booking creation, payment recording, commission approval, payout disbursement)',
  paginationDefaults: { defaultLimit: 25, maxLimit: 100, style: 'Cursor-based (nextCursor) for Firestore subcollections' },
  rateLimitDefaults: { publicRpm: 30, authenticatedRpm: 120, financialMutationRpm: 20, aiGatewayRpm: 15 },
  aiFinancialRule: 'AI endpoints MUST NEVER write to payments, commissions, wallets, payouts, or promotion approvals.',
} as const;

export const API_V1_ENDPOINTS: ApiEndpointSpec[] = [
  // 1. Auth
  {
    id: 'AUTH-01',
    domain: 'Auth',
    basePath: '/api/v1/auth',
    method: 'GET',
    path: '/api/v1/auth/session',
    summary: 'Return verified user profile, role claims, and workspace binding',
    boundary: 'DIRECT_FIRESTORE_SAFE',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'],
    idempotent: true,
    requiresAuditLog: false,
    paginationSupported: false,
    firestoreMapping: '/users/{uid}, /admins/{uid}, /workspaces/ws_{uid}',
    notes: 'Currently served via Firebase Auth SDK + ensureUserAndWorkspace().',
  },
  {
    id: 'AUTH-02',
    domain: 'Auth',
    basePath: '/api/v1/auth',
    method: 'POST',
    path: '/api/v1/auth/claims',
    summary: 'Assign or revoke trusted custom role claims and admin markers',
    boundary: 'BACKEND_REQUIRED',
    allowedRoles: ['CHAIRMAN'],
    idempotent: true,
    requiresAuditLog: true,
    paginationSupported: false,
    firestoreMapping: '/admins/{uid} (Admin SDK required)',
    notes: 'Client cannot self-grant admin role; blocked by firestore.rules.',
  },
  // 2. Users
  {
    id: 'USR-01',
    domain: 'Users',
    basePath: '/api/v1/users',
    method: 'GET',
    path: '/api/v1/users/me',
    summary: 'Fetch authenticated user private profile (PII isolated)',
    boundary: 'DIRECT_FIRESTORE_SAFE',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'],
    idempotent: true,
    requiresAuditLog: false,
    paginationSupported: false,
    firestoreMapping: '/users/{uid}',
    notes: 'Strict ownerId/uid check prevents cross-user PII exposure.',
  },
  // 3. Ventures
  {
    id: 'VEN-01',
    domain: 'Ventures',
    basePath: '/api/v1/ventures',
    method: 'GET',
    path: '/api/v1/ventures',
    summary: 'List registered real estate ventures with RERA metadata',
    boundary: 'DIRECT_FIRESTORE_SAFE',
    allowedRoles: ['PUBLIC', 'CUSTOMER', 'AGENT', 'MANAGER', 'SENIOR_MANAGEMENT', 'CHAIRMAN'],
    idempotent: true,
    requiresAuditLog: false,
    paginationSupported: true,
    firestoreMapping: '/workspaces/{workspaceId}/ventures',
    notes: 'Filterable by status, district, defaultRateColumn.',
  },
  {
    id: 'VEN-02',
    domain: 'Ventures',
    basePath: '/api/v1/ventures',
    method: 'POST',
    path: '/api/v1/ventures',
    summary: 'Register new RERA venture and initialize plot inventory',
    boundary: 'HYBRID_READ_SERVER_WRITE',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT'],
    idempotent: true,
    requiresAuditLog: true,
    paginationSupported: false,
    firestoreMapping: '/workspaces/{workspaceId}/ventures/{ventureId}',
    notes: 'Validates defaultRateColumn in [2000, 1800, 1500, 1200, 1000].',
  },
  // 4. Plots
  {
    id: 'PLT-01',
    domain: 'Plots',
    basePath: '/api/v1/plots',
    method: 'GET',
    path: '/api/v1/plots',
    summary: 'Query plots by venture, status, facing, corner flag, and area range',
    boundary: 'DIRECT_FIRESTORE_SAFE',
    allowedRoles: ['PUBLIC', 'CUSTOMER', 'AGENT', 'MANAGER', 'SENIOR_MANAGEMENT', 'CHAIRMAN'],
    idempotent: true,
    requiresAuditLog: false,
    paginationSupported: true,
    firestoreMapping: 'Venture-scoped plot inventory (planned subcollection in Ch. 3)',
    notes: 'Supports 3D masterplan rendering and inventory filters.',
  },
  {
    id: 'PLT-02',
    domain: 'Plots',
    basePath: '/api/v1/plots',
    method: 'PATCH',
    path: '/api/v1/plots/:plotId/status',
    summary: 'Atomically transition plot status (AVAILABLE / RESERVED / SOLD / BLOCKED)',
    boundary: 'BACKEND_REQUIRED',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER'],
    idempotent: true,
    requiresAuditLog: true,
    paginationSupported: false,
    firestoreMapping: 'Transactional plot lock inside Firestore transaction',
    notes: 'Prevents double-booking race conditions across concurrent agents.',
  },
  // 5. Bookings
  {
    id: 'BKG-01',
    domain: 'Bookings',
    basePath: '/api/v1/bookings',
    method: 'GET',
    path: '/api/v1/bookings',
    summary: 'List owner-scoped or team-scoped bookings with filter/pagination',
    boundary: 'DIRECT_FIRESTORE_SAFE',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'],
    idempotent: true,
    requiresAuditLog: false,
    paginationSupported: true,
    firestoreMapping: '/workspaces/{workspaceId}/bookings',
    notes: 'Customers see own bookings; agents see attributed bookings.',
  },
  {
    id: 'BKG-02',
    domain: 'Bookings',
    basePath: '/api/v1/bookings',
    method: 'POST',
    path: '/api/v1/bookings',
    summary: 'Create atomic plot booking with immutable sponsor hierarchy snapshot',
    boundary: 'BACKEND_REQUIRED',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT'],
    idempotent: true,
    requiresAuditLog: true,
    paginationSupported: false,
    firestoreMapping: '/workspaces/{workspaceId}/bookings/{bookingId}',
    notes: 'Locks plot + freezes sponsorChainIds snapshot inside one transaction.',
  },
  // 6. Payments
  {
    id: 'PAY-01',
    domain: 'Payments',
    basePath: '/api/v1/payments',
    method: 'GET',
    path: '/api/v1/payments',
    summary: 'List customer payments with verification status and method filters',
    boundary: 'DIRECT_FIRESTORE_SAFE',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'],
    idempotent: true,
    requiresAuditLog: false,
    paginationSupported: true,
    firestoreMapping: '/workspaces/{workspaceId}/payments',
    notes: 'Terminal states VERIFIED and REJECTED are immutable in firestore.rules.',
  },
  {
    id: 'PAY-02',
    domain: 'Payments',
    basePath: '/api/v1/payments',
    method: 'POST',
    path: '/api/v1/payments/:paymentId/verify',
    summary: 'Verify customer remittance and trigger deterministic commission calculation',
    boundary: 'BACKEND_REQUIRED',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT'],
    idempotent: true,
    requiresAuditLog: true,
    paginationSupported: false,
    firestoreMapping: '/workspaces/{workspaceId}/payments/{paymentId} + /commissions',
    notes: 'CRITICAL: Never client-authoritative in production. Uses deterministic engine only.',
  },
  // 7. Leads
  {
    id: 'LED-01',
    domain: 'Leads',
    basePath: '/api/v1/leads',
    method: 'GET',
    path: '/api/v1/leads',
    summary: 'List CRM leads and advisor applications across devices',
    boundary: 'DIRECT_FIRESTORE_SAFE',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT'],
    idempotent: true,
    requiresAuditLog: false,
    paginationSupported: true,
    firestoreMapping: '/workspaces/{workspaceId}/leads',
    notes: 'Live bidirectional sync implemented in pullCloudWorkspaceData().',
  },
  {
    id: 'LED-02',
    domain: 'Leads',
    basePath: '/api/v1/leads',
    method: 'POST',
    path: '/api/v1/leads',
    summary: 'Submit new customer enquiry or agent onboarding intake',
    boundary: 'DIRECT_FIRESTORE_SAFE',
    allowedRoles: ['PUBLIC', 'CUSTOMER', 'AGENT', 'MANAGER', 'SENIOR_MANAGEMENT', 'CHAIRMAN'],
    idempotent: false,
    requiresAuditLog: true,
    paginationSupported: false,
    firestoreMapping: '/workspaces/{workspaceId}/leads/{leadId}',
    notes: 'Public intake should add App Check / rate limiting before high-volume launch.',
  },
  // 8. Agents
  {
    id: 'AGT-01',
    domain: 'Agents',
    basePath: '/api/v1/agents',
    method: 'GET',
    path: '/api/v1/agents',
    summary: 'List member directory, KYC status, cadre rank, and sales KPIs',
    boundary: 'HYBRID_READ_SERVER_WRITE',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT'],
    idempotent: true,
    requiresAuditLog: false,
    paginationSupported: true,
    firestoreMapping: 'Workspace member records (planned dedicated subcollection in Ch. 3)',
    notes: 'Cross-member editing forbidden; KYC approvals require admin role.',
  },
  // 9. Hierarchy
  {
    id: 'HRC-01',
    domain: 'Hierarchy',
    basePath: '/api/v1/hierarchy',
    method: 'GET',
    path: '/api/v1/hierarchy/tree',
    summary: 'Retrieve upline/downline sponsorship tree for authorized scope',
    boundary: 'DIRECT_FIRESTORE_SAFE',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT'],
    idempotent: true,
    requiresAuditLog: false,
    paginationSupported: false,
    firestoreMapping: 'Derived from parentMemberId / sponsorId adjacency map',
    notes: 'Agents view own downline only; Chair/Sr Mgmt view full organization.',
  },
  {
    id: 'HRC-02',
    domain: 'Hierarchy',
    basePath: '/api/v1/hierarchy',
    method: 'PATCH',
    path: '/api/v1/hierarchy/reassign',
    summary: 'Administrative sponsorship tree adjustment with cycle detection',
    boundary: 'BACKEND_REQUIRED',
    allowedRoles: ['CHAIRMAN'],
    idempotent: true,
    requiresAuditLog: true,
    paginationSupported: false,
    firestoreMapping: 'Transactional hierarchy update + immutable auditLog',
    notes: 'Self-hierarchy change strictly forbidden; cycle check required.',
  },
  // 10. Commissions
  {
    id: 'COM-01',
    domain: 'Commissions',
    basePath: '/api/v1/commissions',
    method: 'POST',
    path: '/api/v1/commissions/calculate',
    summary: 'Run deterministic differential commission calculation preview',
    boundary: 'HYBRID_READ_SERVER_WRITE',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT'],
    idempotent: true,
    requiresAuditLog: false,
    paginationSupported: false,
    firestoreMapping: 'Uses calculateDifferentialCommission() — pure deterministic math',
    notes: 'CC strictly 0%; missing cadres roll up; same-rank disabled (DEC-01).',
  },
  {
    id: 'COM-02',
    domain: 'Commissions',
    basePath: '/api/v1/commissions',
    method: 'POST',
    path: '/api/v1/commissions/:commissionId/approve',
    summary: 'Approve or reverse commission entry and credit member wallet ledger',
    boundary: 'BACKEND_REQUIRED',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT'],
    idempotent: true,
    requiresAuditLog: true,
    paginationSupported: false,
    firestoreMapping: '/workspaces/{workspaceId}/commissions/{commissionId}',
    notes: 'Self-approval forbidden. Immutable once APPROVED/REVERSED. No AI approvals.',
  },
  // 11. Payouts
  {
    id: 'PYO-01',
    domain: 'Payouts',
    basePath: '/api/v1/payouts',
    method: 'POST',
    path: '/api/v1/payouts/:payoutId/disburse',
    summary: 'Approve TDS deduction, verify bank KYC, and record UTR disbursement',
    boundary: 'BACKEND_REQUIRED',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT'],
    idempotent: true,
    requiresAuditLog: true,
    paginationSupported: false,
    firestoreMapping: 'Planned payouts & double-entry wallet ledger subcollection',
    notes: 'Gated by DEC-02 (legal/RERA) & DEC-03 (TDS/GST) before live payouts.',
  },
  // 12. Reports
  {
    id: 'RPT-01',
    domain: 'Reports',
    basePath: '/api/v1/reports',
    method: 'GET',
    path: '/api/v1/reports/executive',
    summary: 'Aggregate venture inventory mix, 5-column rate exposure, TDS & cash reconciliation',
    boundary: 'DIRECT_FIRESTORE_SAFE',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER'],
    idempotent: true,
    requiresAuditLog: false,
    paginationSupported: false,
    firestoreMapping: 'Aggregated from owner-scoped workspace collections',
    notes: 'Powers existing ReportsTab charts, CSV exports, and print statements.',
  },
  // 13. AI Gateway
  {
    id: 'AI-01',
    domain: 'AI',
    basePath: '/api/v1/ai',
    method: 'POST',
    path: '/api/v1/ai/query',
    summary: 'Non-financial advisory proxy via server-side AI Gateway (read-only context)',
    boundary: 'BACKEND_REQUIRED',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'],
    idempotent: false,
    requiresAuditLog: true,
    paginationSupported: false,
    firestoreMapping: 'Planned /workspaces/{workspaceId}/aiConversations/{id}',
    notes: 'Isolated from financial ledger; API keys stay server-side in process.env.',
  },
];

export const API_DOMAINS = [
  'Auth',
  'Users',
  'Ventures',
  'Plots',
  'Bookings',
  'Payments',
  'Leads',
  'Agents',
  'Hierarchy',
  'Commissions',
  'Payouts',
  'Reports',
  'AI',
] as const;
