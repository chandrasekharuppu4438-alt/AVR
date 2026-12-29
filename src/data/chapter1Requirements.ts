export interface Chapter1Submodule {
  code: string;
  title: string;
  summary: string;
  keyPoints: string[];
  status: 'COMPLETE';
}

export interface RequirementItem {
  id: string;
  category: 'FUNCTIONAL' | 'NON_FUNCTIONAL';
  submodule: string;
  title: string;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  acceptanceCriteria: string;
  verificationMethod: string;
  status: 'IMPLEMENTED' | 'PARTIAL_PENDING_DECISION';
}

export const CHAPTER_1_META = {
  chapter: 1,
  title: 'Project Introduction and Business Requirements',
  phase: 'Phase I — Business Analysis & Foundation',
  version: '1.0.0',
  approvedScopeNote:
    'Deterministic rules enforced in client & Firestore security rules. Live payouts and public direct-selling rollout remain gated on Indian legal/RERA counsel sign-off.',
};

export const CHAPTER_1_SUBMODULES: Chapter1Submodule[] = [
  {
    code: '1.1',
    title: 'Introduction to AJA Real Estate',
    summary:
      'AJA Real Estate is a luxury plotted-development and venture marketing platform focused on RERA-registered gated layouts across Andhra Pradesh.',
    keyPoints: [
      'Unified public showcase, interactive 3D architectural masterplan, and executive operations portal.',
      'Structured organizational sales network from Marketing Manager (MM) up to Chairman Club (CC).',
      'Deterministic differential commission engine with strict auditability and CC 0% exclusion.',
    ],
    status: 'COMPLETE',
  },
  {
    code: '1.2',
    title: 'Real Estate Business Overview',
    summary:
      'End-to-end lifecycle covering land venture registration, layout plotting in square yards, buyer discovery, plot reservation, payment verification, and settlement accounting.',
    keyPoints: [
      'Four primary AP growth corridors seeded as illustrative ventures (Amaravati, Godavari, Vizag, Tirupati).',
      'Standardized plot dimensions in feet converted deterministically to square yards (sq yd).',
      'Strict plot lifecycle states: AVAILABLE → RESERVED → SOLD, with administrative BLOCKED controls.',
    ],
    status: 'COMPLETE',
  },
  {
    code: '1.3',
    title: 'Business Objectives and Goals',
    summary:
      'Eliminate manual booking conflicts, spreadsheet commission errors, and opaque reporting while accelerating verified buyer conversions.',
    keyPoints: [
      '100% deterministic commission reconciliation — total allocated never exceeds 100% of applicable pool.',
      'Single source of truth for plot availability synced between the 3D masterplan and inventory register.',
      'Cross-device persistence for signed-in users via secured Firebase Firestore workspace sync.',
    ],
    status: 'COMPLETE',
  },
  {
    code: '1.4',
    title: 'Problem Statement & Existing Analysis',
    summary:
      'Conventional plotted-venture operations suffer from double bookings, missed upline differential calculations, unverified cash receipts, and missing audit trails.',
    keyPoints: [
      'Manual spreadsheets fail when intermediate cadres are absent (missed gap roll-up) or duplicated.',
      'Verbal plot holds lead to double allocation of prime corner plots.',
      'Lack of immutable hierarchy snapshots causes retroactive commission disputes after member transfers.',
    ],
    status: 'COMPLETE',
  },
  {
    code: '1.5',
    title: 'Proposed Software Solution',
    summary:
      'A modular React + TypeScript + Vite web platform backed by Three.js 3D visualization, Recharts analytics, deterministic finance logic, and Firebase Firestore cloud sync.',
    keyPoints: [
      'Preserves all 12 existing implemented modules including 2-way Firestore sync, Executive Reports, and EMI Planner.',
      'Role-based views separating Chairman, Senior Management, Manager, Agent, and Customer workflows.',
      'Printable Allotment Letters, Payment Receipts, Commission Statements, and CSV/JSON exports.',
    ],
    status: 'COMPLETE',
  },
  {
    code: '1.6',
    title: 'Business Model & Revenue Structure',
    summary:
      'Revenue derives exclusively from verified plot sales across five standardized commission pool rate columns per square yard: ₹2,000, ₹1,800, ₹1,500, ₹1,200, and ₹1,000.',
    keyPoints: [
      'Pool formula: eligiblePool = areaSqYd × ratePerSqYd × verifiedCollectedRatio.',
      'Unallocated differential % remains retained by the company; total payouts never exceed 100%.',
      'Partial customer payments trigger proportionate commission calculations with final reconciliation.',
    ],
    status: 'COMPLETE',
  },
  {
    code: '1.7',
    title: 'Agent Network & Management Hierarchy',
    summary:
      'Strict four-tier organizational command: Chairman → Senior Management → Managers → Agents, with nine designated cadres (MM through Sr ED plus honorary CC).',
    keyPoints: [
      'Cumulative entitlements: MM 50%, SMM 60%, DGM 70%, GM 80%, CGM 85%, DED 90%, ED 95%, Sr ED 100%.',
      'Chairman Club (CC) is strictly an honorary/management designation receiving 0% commission.',
      'Same-rank upline overrides are disabled by default pending explicit business-owner policy approval.',
    ],
    status: 'COMPLETE',
  },
  {
    code: '1.8',
    title: 'Project Scope and Limitations',
    summary:
      'Clearly delineates active browser + Firestore capabilities from deferred live payment gateways, legal filings, and dedicated MongoDB/FastAPI services.',
    keyPoints: [
      'In scope: public showcase, 3D masterplan, CRM, bookings, payments ledger, differential engine, Firestore sync, reports, EMI planner.',
      'Out of scope in current phase: live bank/UPI webhooks, automated TDS e-filing, AI payout approvals (strictly forbidden).',
      'Production deployment requires AP RERA, GST/TDS, and direct-selling compliance sign-off.',
    ],
    status: 'COMPLETE',
  },
  {
    code: '1.9',
    title: 'Functional & Non-Functional Requirements',
    summary:
      'Verifiable catalog of functional business capabilities (FR-01 to FR-10) and non-functional quality, security, and audit guarantees (NFR-01 to NFR-07).',
    keyPoints: [
      'All financial calculations are deterministic TypeScript functions verified by automated unit tests.',
      'Zero client-side secrets exposed; Firestore rules enforce ownership, CC exclusion, and immutable audits.',
      'Accessible dark luxury design system with tabular numerals, print CSS, and responsive layouts.',
    ],
    status: 'COMPLETE',
  },
];

export const CHAPTER_1_REQUIREMENTS: RequirementItem[] = [
  {
    id: 'FR-01',
    category: 'FUNCTIONAL',
    submodule: '1.5',
    title: 'Public Showcase & 3D Masterplan Discovery',
    priority: 'CRITICAL',
    acceptanceCriteria: 'Visitors inspect ventures and click color-coded 3D plots to view exact sq yd, facing, and price.',
    verificationMethod: 'Production build + interactive masterplan component review',
    status: 'IMPLEMENTED',
  },
  {
    id: 'FR-02',
    category: 'FUNCTIONAL',
    submodule: '1.6',
    title: 'Five-Column Differential Commission Engine',
    priority: 'CRITICAL',
    acceptanceCriteria: 'Calculates exact MM–Sr ED gaps across ₹2,000/₹1,800/₹1,500/₹1,200/₹1,000 columns with CC strictly 0%.',
    verificationMethod: 'Automated unit test suite (tests/chapter1.test.ts)',
    status: 'IMPLEMENTED',
  },
  {
    id: 'FR-03',
    category: 'FUNCTIONAL',
    submodule: '1.6',
    title: 'Missing-Cadre Gap Roll-Up & Cap Guarantee',
    priority: 'CRITICAL',
    acceptanceCriteria: 'Skipped intermediate ranks roll gap upward; allocated + company retained strictly equals eligiblePool.',
    verificationMethod: 'Automated unit test suite (tests/chapter1.test.ts)',
    status: 'IMPLEMENTED',
  },
  {
    id: 'FR-04',
    category: 'FUNCTIONAL',
    submodule: '1.7',
    title: 'Same-Rank Upline Disabled Policy',
    priority: 'CRITICAL',
    acceptanceCriteria: 'Duplicate/same-rank uplines receive 0% by default until business owner explicitly confirms policy.',
    verificationMethod: 'AJA_POLICY_FLAGS.sameRankUplineCommissionEnabled === false + test assertion',
    status: 'PARTIAL_PENDING_DECISION',
  },
  {
    id: 'FR-05',
    category: 'FUNCTIONAL',
    submodule: '1.6',
    title: 'Partial Collection Proportionate Payouts',
    priority: 'CRITICAL',
    acceptanceCriteria: 'Verified partial payments scale eligiblePool proportionately between 0% and 100%.',
    verificationMethod: 'Automated unit test suite (40% collection test)',
    status: 'IMPLEMENTED',
  },
  {
    id: 'FR-06',
    category: 'FUNCTIONAL',
    submodule: '1.7',
    title: 'Verified Promotion Threshold Matrix',
    priority: 'HIGH',
    acceptanceCriteria: 'Encodes exact MM→CC thresholds; recruitment alone triggers zero financial reward.',
    verificationMethod: 'PROMOTION_RULES inspection + unit test assertions',
    status: 'IMPLEMENTED',
  },
  {
    id: 'FR-07',
    category: 'FUNCTIONAL',
    submodule: '1.5',
    title: 'Two-Way Firestore Cloud Synchronization',
    priority: 'CRITICAL',
    acceptanceCriteria: 'Signed-in users push new records and pull saved leads/audit logs across devices.',
    verificationMethod: 'Deployed firestore.rules + CloudSyncCard + firestoreSync.ts',
    status: 'IMPLEMENTED',
  },
  {
    id: 'FR-08',
    category: 'FUNCTIONAL',
    submodule: '1.5',
    title: 'Executive Reports, TDS & Cash Reconciliation',
    priority: 'HIGH',
    acceptanceCriteria: 'Stacked venture inventory chart, 5-column rate pool exposure, TDS summary, CSV/print export.',
    verificationMethod: 'ReportsTab component + TypeScript build',
    status: 'IMPLEMENTED',
  },
  {
    id: 'FR-09',
    category: 'FUNCTIONAL',
    submodule: '1.5',
    title: 'Public & Portal Plot Financing EMI Planner',
    priority: 'MEDIUM',
    acceptanceCriteria: 'Interactive down payment, interest rate, tenure sliders, donut breakdown, and annual schedule.',
    verificationMethod: 'EmiCalculator mounted in PublicWebsite & DashboardPortal',
    status: 'IMPLEMENTED',
  },
  {
    id: 'FR-10',
    category: 'FUNCTIONAL',
    submodule: '1.8',
    title: 'MongoDB Atlas + Express / FastAPI Backend Decision',
    priority: 'HIGH',
    acceptanceCriteria: 'Document architecture trade-offs and await owner decision before adding duplicate DB.',
    verificationMethod: 'DATABASE_SCHEMA.md & Pending Business Decisions log',
    status: 'PARTIAL_PENDING_DECISION',
  },
  {
    id: 'NFR-01',
    category: 'NON_FUNCTIONAL',
    submodule: '1.9',
    title: 'Deterministic Financial Execution (No AI Approvals)',
    priority: 'CRITICAL',
    acceptanceCriteria: 'Zero LLM/AI calls participate in calculating, modifying, or approving financial ledgers.',
    verificationMethod: 'Policy flag + codebase check (no @google/genai calls in finance)',
    status: 'IMPLEMENTED',
  },
  {
    id: 'NFR-02',
    category: 'NON_FUNCTIONAL',
    submodule: '1.9',
    title: 'Zero-Trust Firestore Security Rules',
    priority: 'CRITICAL',
    acceptanceCriteria: 'Strict owner isolation, CC enum exclusion, terminal payment/commission locks, immutable audits.',
    verificationMethod: 'ESLint security-rules check (0 errors) + fax.DeployRules',
    status: 'IMPLEMENTED',
  },
  {
    id: 'NFR-03',
    category: 'NON_FUNCTIONAL',
    submodule: '1.9',
    title: 'Type Safety & Build Integrity',
    priority: 'HIGH',
    acceptanceCriteria: 'Zero TypeScript errors under tsc --noEmit and clean Vite production bundle.',
    verificationMethod: 'npm run lint + npm run build',
    status: 'IMPLEMENTED',
  },
  {
    id: 'NFR-04',
    category: 'NON_FUNCTIONAL',
    submodule: '1.9',
    title: 'Quota-Safe Cloud Operations',
    priority: 'HIGH',
    acceptanceCriteria: 'Bounded list queries (limit(50)), idempotent writes, no auto-seeding on mount.',
    verificationMethod: 'Code review of src/lib/firestoreSync.ts',
    status: 'IMPLEMENTED',
  },
  {
    id: 'NFR-05',
    category: 'NON_FUNCTIONAL',
    submodule: '1.8',
    title: 'Indian Legal, RERA & Direct-Selling Compliance Gate',
    priority: 'CRITICAL',
    acceptanceCriteria: 'Prominent compliance notice; live payouts blocked pending written counsel review.',
    verificationMethod: 'UI disclosures + PENDING_BUSINESS_DECISIONS[DEC-02]',
    status: 'PARTIAL_PENDING_DECISION',
  },
  {
    id: 'NFR-06',
    category: 'NON_FUNCTIONAL',
    submodule: '1.9',
    title: 'Print & Export Readiness',
    priority: 'MEDIUM',
    acceptanceCriteria: 'Clean @media print stylesheet for official sheets plus RFC-compliant CSV escaping.',
    verificationMethod: 'src/index.css + src/lib/exportUtils.ts',
    status: 'IMPLEMENTED',
  },
  {
    id: 'NFR-07',
    category: 'NON_FUNCTIONAL',
    submodule: '1.9',
    title: 'No Exposed Secrets in Client Repository',
    priority: 'CRITICAL',
    acceptanceCriteria: 'Only .env.example template placeholders and standard Firebase public client config exist.',
    verificationMethod: 'Repository audit of /.env.example and /src',
    status: 'IMPLEMENTED',
  },
];
