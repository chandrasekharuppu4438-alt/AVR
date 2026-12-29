export interface Chapter2Submodule {
  code: string;
  title: string;
  summary: string;
  keyPoints: string[];
  deliverable: string;
  status: 'COMPLETE';
}

export interface DbComparisonRow {
  criterion: string;
  firebaseFirestore: string;
  mongoDbAtlas: string;
  hybridDualDb: string;
  winner: 'FIRESTORE' | 'MONGODB' | 'TIE';
}

export interface RbacPermissionRow {
  capability: string;
  CHAIRMAN: string;
  SENIOR_MANAGEMENT: string;
  MANAGER: string;
  AGENT: string;
  CUSTOMER: string;
  forbiddenNote: string;
}

export interface OwnershipEntity {
  entity: string;
  parentOwner: string;
  firestorePath: string;
  idStrategy: string;
  deletionPolicy: string;
  isolationRule: string;
}

export interface SecurityControlItem {
  id: string;
  layer: 'AUTH' | 'RULES' | 'DATA' | 'APP' | 'AI_BOUNDARY' | 'OPS';
  control: string;
  implementationState: 'ACTIVE' | 'PLANNED_CH3_PLUS';
  verificationNote: string;
}

export interface PerformanceStrategyItem {
  area: string;
  strategy: string;
  safeCachingPolicy: string;
  target: string;
}

export const CHAPTER_2_META = {
  chapter: 2,
  phase: 'Architecture & Technical Foundation',
  title: 'System Architecture & Technology Selection',
  dec04Decision: 'FIREBASE_FIRST' as const,
  authoritativeDatabase: 'Firebase Firestore (Enterprise Edition)',
  firestoreDatabaseId: 'ai-studio-ajarealestate-c985159f-cf25-4c3f-8ac0-b0099a3d8111',
  firebaseProjectId: 'protean-cairn-24flp',
  summaryNote:
    'Standardizes AJA Real Estate on a Firebase-first architecture preserving live Firestore sync, rules, and React/Vite frontend. Eliminates duplicate databases (no MongoDB Atlas) while isolating sensitive financial writes behind documented trusted-backend boundaries.',
};

export const CHAPTER_2_SUBMODULES: Chapter2Submodule[] = [
  {
    code: '2.1',
    title: 'System Architecture Overview',
    summary:
      'Defines the layered platform topology from React SPA through Auth/AuthZ, deterministic business services, Firestore, storage/external services, and a strictly isolated AI Gateway.',
    keyPoints: [
      'Core flow: React Frontend → Application/API Layer → Auth & AuthZ → Business Services → Firebase Firestore → Cloud Storage & External Services.',
      'AI flow isolated: Application/API Layer → AI Gateway → AI Orchestration (read-only advisory context; zero financial ledger mutation).',
      'Preserves all 16 existing working features with zero duplicate modules or speculative microservice sprawl.',
    ],
    deliverable: 'docs/ARCHITECTURE_OVERVIEW.md & docs/ARCHITECTURE_DIAGRAM.md',
    status: 'COMPLETE',
  },
  {
    code: '2.2',
    title: 'Frontend Architecture',
    summary:
      'Component-driven React 19 + TypeScript + Vite SPA combining the luxury public estate website, Three.js 3D masterplan, and role-scoped operational portal.',
    keyPoints: [
      'Feature-grouped folders: components/public, components/portal/tabs, components/three, components/shared, context, data, lib, types.',
      'State management: AjaStoreContext (domain ledger + localStorage cache) paired with FirebaseAuthContext (Google Sign-In & cloud sync).',
      'Responsive obsidian/gold design system using Tailwind CSS v4, tabular-nums for financial precision, Recharts visualizations, and @media print statements.',
    ],
    deliverable: 'docs/FRONTEND_ARCHITECTURE.md',
    status: 'COMPLETE',
  },
  {
    code: '2.3',
    title: 'Backend & Business Services Architecture',
    summary:
      'Modular deterministic service design separating pure domain calculation engines from trusted server-side financial transaction orchestration.',
    keyPoints: [
      'Honest platform boundary: active runtime is Vite client + Firebase SDK; privileged Firebase Admin SDK ops require upgrading off Starter Tier or deploying on a user-owned GCP project.',
      'Deterministic financial engine (src/lib/commissionEngine.ts) calculates differential payouts, missing-cadre roll-ups, partial collections, and CC 0% exclusion without AI.',
      'Planned trusted backend layers: Auth middleware, Zod/schema validation, transaction orchestration, rate limiting, structured error envelopes, and append-only audit logging.',
    ],
    deliverable: 'docs/BACKEND_ARCHITECTURE.md',
    status: 'COMPLETE',
  },
  {
    code: '2.4',
    title: 'Database Architecture & DEC-04 Resolution',
    summary:
      'Resolves DEC-04 by selecting Firebase Firestore (Firebase-first) as the single authoritative cloud database after evaluating Firestore vs. MongoDB Atlas vs. Hybrid.',
    keyPoints: [
      'DEC-04 RESOLVED → FIREBASE_FIRST: eliminates dual-DB sync drift, double backup overhead, and redundant auth plumbing.',
      'Consistent conventions: ownerId on every record, ws_{uid} deterministic workspace ID, ISO-8601 UTC timestamps, soft-delete/terminal-status flags (never hard-delete ledgers).',
      'Complete ownership graph: Users → Workspaces → Ventures → Plots → Leads → Bookings → Payments → Commissions → Wallets/Payouts → Promotions → Targets → Notifications → AuditLogs → AI Conversations.',
    ],
    deliverable: 'docs/DATABASE_ARCHITECTURE.md & docs/DECISION_REGISTER.md',
    status: 'COMPLETE',
  },
  {
    code: '2.5',
    title: 'API Architecture & Versioning',
    summary:
      'Defines versioned /api/v1/* contracts across all 13 business domains with explicit DIRECT_FIRESTORE_SAFE vs. BACKEND_REQUIRED security boundaries.',
    keyPoints: [
      'Standardized success/error JSON envelopes with requestId, timestamp, cursor pagination, filtering, and Idempotency-Key support.',
      'Sensitive mutations (payment verification, commission approval, payout disbursement, hierarchy reassignment, role claims) are strictly marked BACKEND_REQUIRED.',
      'AI Gateway routes (/api/v1/ai/*) are completely segregated from transactional financial endpoints.',
    ],
    deliverable: 'docs/API_ARCHITECTURE.md & src/lib/apiContract.ts',
    status: 'COMPLETE',
  },
  {
    code: '2.6',
    title: 'Authentication & Authorization Architecture',
    summary:
      'Enforces Firebase Auth identity, trusted admin marker registry (/admins/{uid}), 5-role RBAC matrix, and owner-scoped Firestore security rules.',
    keyPoints: [
      'Google Sign-In live today; email/password + optional MFA planned for Ch. 3+ enterprise rollout.',
      'Strict record-level isolation: ownerId == request.auth.uid || isAdmin(), enforced at the database layer via audited firestore.rules.',
      'Hard prohibitions: zero self-payout approval, zero cross-member lead/commission edits, zero self-hierarchy reassignment, zero mutation of append-only auditLogs.',
    ],
    deliverable: 'docs/AUTHENTICATION_AUTHORIZATION.md',
    status: 'COMPLETE',
  },
  {
    code: '2.7',
    title: 'Cloud Infrastructure & External Services',
    summary:
      'Documents Development, Staging, and Production topology on Google Cloud / Firebase with clean secret hygiene and isolated third-party adapter contracts.',
    keyPoints: [
      'Zero hardcoded secrets: .env.example defines placeholder-only configuration for Firebase public client keys, server runtime, AI, email, SMS, WhatsApp, and Maps.',
      'External service adapters planned behind interfaces: Payment Gateway (Razorpay/UPI), Email (SES/SendGrid), SMS/WhatsApp (MSG91/Gupshup), Cloud Storage (KYC/PDF receipts).',
      'Environment separation: separate Firebase projects/databases recommended for dev, staging, and live production.',
    ],
    deliverable: 'docs/CLOUD_INFRASTRUCTURE.md & .env.example',
    status: 'COMPLETE',
  },
  {
    code: '2.8',
    title: 'Security, Performance & Scalability Architecture',
    summary:
      'Establishes defense-in-depth security controls, quota-conscious Firestore reads, safe caching rules, and bundle/rendering performance targets.',
    keyPoints: [
      'Security: ESLint-validated firestore.rules, terminal ledger locks, XSS-safe React escaping, server-side secret isolation, rate limiting, and App Check roadmap.',
      'Performance: bounded queries (limit(50)), idempotent write batches, indexed lookups, lazy-loading roadmap for heavy 3D/chart views, and memoized commission engine.',
      'Safe caching: never serve stale cached balances, payment verification states, or payout approval flags as authoritative.',
    ],
    deliverable: 'docs/SECURITY_SCALABILITY.md',
    status: 'COMPLETE',
  },
  {
    code: '2.9',
    title: 'Architecture Governance & Verification',
    summary:
      'Locks decision traceability (DEC-01 to DEC-04), produces core + AI architecture diagrams, and verifies every Chapter 2 invariant with automated tests.',
    keyPoints: [
      'DEC-04 resolved (Firebase-first); DEC-01 (same-rank upline), DEC-02 (Indian legal/RERA/direct-selling review), and DEC-03 (TDS/GST) remain visibly gated.',
      'Automated tests verify all 9 submodules, 13 API domains, RBAC prohibitions, DEC-04 invariants, .env.example secret hygiene, and all 10 docs/*.md files.',
      'Regression check keeps Chapter 1 tests (10/10), ESLint security rules audit, tsc --noEmit, and vite build green.',
    ],
    deliverable: 'tests/chapter2.test.ts & ArchitectureTab.tsx',
    status: 'COMPLETE',
  },
];

export const DEC04_COMPARISON_MATRIX: DbComparisonRow[] = [
  {
    criterion: 'Existing Live Integration',
    firebaseFirestore: 'Live & deployed (rules audited, Google Sign-In, 2-way sync working)',
    mongoDbAtlas: 'Not provisioned (requires new cluster, IAM, schemas, migration)',
    hybridDualDb: 'High drift risk synchronizing two authoritative ledgers',
    winner: 'FIRESTORE',
  },
  {
    criterion: 'Security Rules & Tenant Isolation',
    firebaseFirestore: 'Native declarative firestore.rules enforced per UID/ownerId/admin',
    mongoDbAtlas: 'Requires building and securing custom API middleware for every query',
    hybridDualDb: 'Two separate security models to audit continuously',
    winner: 'FIRESTORE',
  },
  {
    criterion: 'Financial Ledger Transactions',
    firebaseFirestore: 'Strong ACID multi-document transactions (up to 500 ops)',
    mongoDbAtlas: 'Strong ACID transactions on replica sets',
    hybridDualDb: 'No distributed ACID guarantee across Firestore + MongoDB',
    winner: 'TIE',
  },
  {
    criterion: 'Operational Complexity & Cost',
    firebaseFirestore: 'Serverless, zero idle cluster cost, single backup & IAM surface',
    mongoDbAtlas: 'Managed cluster cost + Express host + VPC peering overhead',
    hybridDualDb: 'Highest cost (two databases, ETL sync jobs, double backups)',
    winner: 'FIRESTORE',
  },
  {
    criterion: 'Complex Analytical Reporting',
    firebaseFirestore: 'Pre-aggregated counters / BigQuery export recommended at scale',
    mongoDbAtlas: 'Rich ad-hoc aggregation pipelines natively',
    hybridDualDb: 'Strong only if secondary store is strictly read-only replica',
    winner: 'MONGODB',
  },
  {
    criterion: 'Real-Time Portal Sync',
    firebaseFirestore: 'Built-in onSnapshot real-time listeners & offline cache',
    mongoDbAtlas: 'Requires WebSocket/Socket.IO layer or polling',
    hybridDualDb: 'Inconsistent real-time state across stores',
    winner: 'FIRESTORE',
  },
  {
    criterion: 'AI Studio / Starter Tier Compatibility',
    firebaseFirestore: 'Client SDK works immediately; Admin SDK needs GCP upgrade later',
    mongoDbAtlas: 'Requires external server secrets & hosting outside Starter Tier',
    hybridDualDb: 'Not viable on Starter Tier without dual external credentials',
    winner: 'FIRESTORE',
  },
];

export const RBAC_MATRIX: RbacPermissionRow[] = [
  {
    capability: 'Public Ventures & EMI Planner',
    CHAIRMAN: 'Read / Write',
    SENIOR_MANAGEMENT: 'Read / Write',
    MANAGER: 'Read',
    AGENT: 'Read',
    CUSTOMER: 'Read',
    forbiddenNote: 'Customers/Agents cannot alter venture pricing or RERA fields.',
  },
  {
    capability: 'Plot Inventory & Status Lock',
    CHAIRMAN: 'Full',
    SENIOR_MANAGEMENT: 'Full',
    MANAGER: 'Reserve Only',
    AGENT: 'Request Booking',
    CUSTOMER: 'View Available',
    forbiddenNote: 'No direct client overwrite of SOLD plots.',
  },
  {
    capability: 'CRM Leads Management',
    CHAIRMAN: 'All Leads',
    SENIOR_MANAGEMENT: 'All Leads',
    MANAGER: 'Team Leads',
    AGENT: 'Own Leads',
    CUSTOMER: 'Submit Own Enquiry',
    forbiddenNote: 'Cross-member lead viewing/editing strictly forbidden.',
  },
  {
    capability: 'Payment Verification',
    CHAIRMAN: 'Approve / Reject',
    SENIOR_MANAGEMENT: 'Approve / Reject',
    MANAGER: 'View Only',
    AGENT: 'View Own Sales',
    CUSTOMER: 'View Own Receipts',
    forbiddenNote: 'Self-verification and post-VERIFIED mutation strictly forbidden.',
  },
  {
    capability: 'Differential Commission Approval',
    CHAIRMAN: 'Approve / Reverse',
    SENIOR_MANAGEMENT: 'Approve (Non-Self)',
    MANAGER: 'View Team Summary',
    AGENT: 'View Own Statement',
    CUSTOMER: 'No Access',
    forbiddenNote: 'Self-payout approval, AI approval, and CC commission (>0%) forbidden.',
  },
  {
    capability: 'Hierarchy & Sponsorship Tree',
    CHAIRMAN: 'Reassign (Audited)',
    SENIOR_MANAGEMENT: 'View All',
    MANAGER: 'View Downline',
    AGENT: 'View Own Downline',
    CUSTOMER: 'No Access',
    forbiddenNote: 'Self-hierarchy reassignment and cyclic parent links forbidden.',
  },
  {
    capability: 'Promotions Approval (MM → CC)',
    CHAIRMAN: 'Final Approve',
    SENIOR_MANAGEMENT: 'Recommend',
    MANAGER: 'View Team Eligibility',
    AGENT: 'View Own Progress',
    CUSTOMER: 'No Access',
    forbiddenNote: 'Recruitment alone never triggers reward or auto-promotion.',
  },
  {
    capability: 'Audit Logs Ledger',
    CHAIRMAN: 'Read Only',
    SENIOR_MANAGEMENT: 'Read Only',
    MANAGER: 'No Access',
    AGENT: 'No Access',
    CUSTOMER: 'No Access',
    forbiddenNote: 'Append-only: update and delete denied for ALL roles including Chairman.',
  },
];

export const DATA_OWNERSHIP_MAP: OwnershipEntity[] = [
  {
    entity: 'UserProfile',
    parentOwner: 'Firebase Auth UID',
    firestorePath: '/users/{userId}',
    idStrategy: 'Firebase Auth UID',
    deletionPolicy: 'Soft deactivate (retain legal refs)',
    isolationRule: 'Owner read/write; Admin read',
  },
  {
    entity: 'AdminMarker',
    parentOwner: 'Trusted Platform Admin',
    firestorePath: '/admins/{userId}',
    idStrategy: 'Firebase Auth UID',
    deletionPolicy: 'Revocation flag / Admin SDK only',
    isolationRule: 'Read own marker or Admin; client write denied',
  },
  {
    entity: 'Workspace',
    parentOwner: 'UserProfile (ownerId)',
    firestorePath: '/workspaces/ws_{userId}',
    idStrategy: 'Deterministic ws_{uid}',
    deletionPolicy: 'Archive flag (never hard-delete)',
    isolationRule: 'ownerId == uid || isAdmin(); ccCommissionPercent == 0',
  },
  {
    entity: 'VentureRecord',
    parentOwner: 'Workspace',
    firestorePath: '/workspaces/{wsId}/ventures/{ventureId}',
    idStrategy: 'Stable code / UUID',
    deletionPolicy: 'Status = COMPLETED / ARCHIVED',
    isolationRule: 'ownerId == uid || isAdmin()',
  },
  {
    entity: 'Plot (Inventory)',
    parentOwner: 'VentureRecord (planned subcollection)',
    firestorePath: '/workspaces/{wsId}/ventures/{vId}/plots/{plotId}',
    idStrategy: 'VENTURE-PLOTNUM slug',
    deletionPolicy: 'Status = BLOCKED (never delete sold)',
    isolationRule: 'Owner/Admin write; transactional booking lock',
  },
  {
    entity: 'LeadRecord',
    parentOwner: 'Workspace / Assigned Agent',
    firestorePath: '/workspaces/{wsId}/leads/{leadId}',
    idStrategy: 'LEAD-{timestamp/seq}',
    deletionPolicy: 'Status = LOST (soft archive)',
    isolationRule: 'ownerId == uid || isAdmin() (agent scope in Ch. 3)',
  },
  {
    entity: 'BookingRecord',
    parentOwner: 'Workspace / Venture / Plot',
    firestorePath: '/workspaces/{wsId}/bookings/{bookingId}',
    idStrategy: 'BKG-{seq}',
    deletionPolicy: 'Status = CANCELLED (retain snapshot)',
    isolationRule: 'ownerId == uid || isAdmin(); immutable sponsorChainIds',
  },
  {
    entity: 'PaymentRecord',
    parentOwner: 'BookingRecord',
    firestorePath: '/workspaces/{wsId}/payments/{paymentId}',
    idStrategy: 'PAY-{seq}',
    deletionPolicy: 'NEVER DELETE — terminal lock',
    isolationRule: 'Locked once VERIFIED or REJECTED',
  },
  {
    entity: 'CommissionRecord',
    parentOwner: 'PaymentRecord / Recipient',
    firestorePath: '/workspaces/{wsId}/commissions/{commissionId}',
    idStrategy: 'COM-{seq}',
    deletionPolicy: 'NEVER DELETE — reverse via new entry',
    isolationRule: 'rank enum excludes CC; locked once APPROVED/REVERSED',
  },
  {
    entity: 'WalletLedger & Payouts',
    parentOwner: 'Member (planned Ch. 3+)',
    firestorePath: '/workspaces/{wsId}/walletTransactions/{txId}',
    idStrategy: 'Double-entry TX-{uuid}',
    deletionPolicy: 'NEVER DELETE — append-only',
    isolationRule: 'BACKEND_REQUIRED writes; owner read own only',
  },
  {
    entity: 'AuditLogRecord',
    parentOwner: 'Workspace',
    firestorePath: '/workspaces/{wsId}/auditLogs/{auditId}',
    idStrategy: 'AUD-{timestamp/uuid}',
    deletionPolicy: 'NEVER DELETE / NEVER UPDATE',
    isolationRule: 'Append-only (update: false, delete: false)',
  },
  {
    entity: 'AIConversation (Planned)',
    parentOwner: 'UserProfile / Workspace',
    firestorePath: '/workspaces/{wsId}/aiConversations/{convId}',
    idStrategy: 'AIC-{uuid}',
    deletionPolicy: 'User-requested purge allowed (non-financial)',
    isolationRule: 'Isolated from ledger; read-only business context',
  },
];

export const SECURITY_CONTROLS: SecurityControlItem[] = [
  {
    id: 'SEC-01',
    layer: 'AUTH',
    control: 'Google Sign-In via Firebase Auth with UID-keyed private profiles',
    implementationState: 'ACTIVE',
    verificationNote: 'Active in FirebaseAuthContext.tsx',
  },
  {
    id: 'SEC-02',
    layer: 'RULES',
    control: 'ESLint-audited firestore.rules with ownerId checks on all list queries',
    implementationState: 'ACTIVE',
    verificationNote: 'npx eslint firestore.rules passes (exit code 0)',
  },
  {
    id: 'SEC-03',
    layer: 'DATA',
    control: 'Append-only auditLogs & terminal locks on VERIFIED payments / APPROVED commissions',
    implementationState: 'ACTIVE',
    verificationNote: 'Enforced by deployed rules and idempotent sync pre-check',
  },
  {
    id: 'SEC-04',
    layer: 'DATA',
    control: 'CC commission locked to 0% at schema, rules, and calculation engine layers',
    implementationState: 'ACTIVE',
    verificationNote: 'Verified by tests/chapter1.test.ts and firestore.rules enum',
  },
  {
    id: 'SEC-05',
    layer: 'AI_BOUNDARY',
    control: 'Zero AI/LLM access to calculate, verify, or approve financial transactions',
    implementationState: 'ACTIVE',
    verificationNote: 'AJA_POLICY_FLAGS.aiFinancialApprovalAllowed === false',
  },
  {
    id: 'SEC-06',
    layer: 'APP',
    control: 'Secret hygiene (.env.example placeholders only; no private keys in client bundle)',
    implementationState: 'ACTIVE',
    verificationNote: 'Verified by tests/chapter2.test.ts',
  },
  {
    id: 'SEC-07',
    layer: 'OPS',
    control: 'Firebase App Check, rate limiting, and trusted Admin SDK backend for financial writes',
    implementationState: 'PLANNED_CH3_PLUS',
    verificationNote: 'Requires upgrading Firebase project from Starter Tier to user-owned GCP',
  },
  {
    id: 'SEC-08',
    layer: 'OPS',
    control: 'Automated daily Firestore backups (PITR), WAF, and centralized error telemetry',
    implementationState: 'PLANNED_CH3_PLUS',
    verificationNote: 'Scheduled during Production Deployment chapter',
  },
];

export const PERFORMANCE_STRATEGIES: PerformanceStrategyItem[] = [
  {
    area: 'Firestore Query Discipline',
    strategy: 'Bounded queries (limit(50)), deterministic ws_{uid} root lookup, composite indexes for (ownerId, status, createdAt).',
    safeCachingPolicy: 'Cache catalogue metadata; never cache payment verification or payout approvals without re-read.',
    target: '< 250 ms p95 indexed read',
  },
  {
    area: 'Sync Write Efficiency',
    strategy: 'Pre-read existing document IDs and batch only new records via writeBatch (quota-capped <= 8 docs/subcollection per click).',
    safeCachingPolicy: 'LocalStorage holds offline demo/UI state with explicit timestamped cloud pull merge.',
    target: 'Zero duplicate write errors',
  },
  {
    area: 'Frontend Bundle & 3D Rendering',
    strategy: 'React memoization, reduced-motion CSS support, future React.lazy() route/tab splitting for Three.js & Recharts.',
    safeCachingPolicy: 'Immutable Vite hashed JS/CSS assets cached via CDN headers.',
    target: 'Fast TTI & smooth 60 FPS 3D orbit',
  },
  {
    area: 'Commission Calculation Engine',
    strategy: 'Pure O(chain depth) deterministic function with zero network round-trips for live simulations.',
    safeCachingPolicy: 'Always recompute from verified booking/payment amounts before final settlement.',
    target: '< 1 ms per booking chain',
  },
];
