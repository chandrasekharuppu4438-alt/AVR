# AJA Real Estate — System Architecture Overview (Submodule 2.1)

## Executive Summary
AJA Real Estate is engineered on a **Firebase-first, layered architecture** resolved under **DEC-04**. It preserves all live working capabilities — two-way Firestore synchronization, interactive Three.js 3D masterplans, deterministic differential commission calculations, executive reconciliation charts, CSV/print exports, and EMI planning — without introducing duplicate databases or speculative microservice complexity.

## Layered Application Architecture
1. **Presentation Layer (React 19 + TypeScript + Vite)**
   - Public estate website (`PublicWebsite.tsx`) with 3D masterplan, commission simulator, EMI planner, and lead intake.
   - Unified role-scoped Portal (`DashboardPortal.tsx`) supporting Chairman, Senior Management, Manager, Agent, and Customer views.
2. **Application & API Contract Layer (`src/lib/apiContract.ts`)**
   - Standardized versioned contracts (`/api/v1/*`) across 13 domains.
   - Separates `DIRECT_FIRESTORE_SAFE` operations (guarded by `firestore.rules`) from `BACKEND_REQUIRED` privileged mutations.
3. **Authentication & Authorization Layer**
   - Firebase Authentication (Google Sign-In live today).
   - Trusted `/admins/{uid}` marker registry + owner-scoped `ownerId` checks enforced inside deployed `firestore.rules`.
4. **Deterministic Business Services**
   - Pure TypeScript domain engines (`src/lib/commissionEngine.ts`, `src/lib/businessRules.ts`).
   - Enforces the 5-column rate pool (`₹2,000 | ₹1,800 | ₹1,500 | ₹1,200 | ₹1,000`), cadre entitlements (`MM: 50%` → `Sr ED: 100%`, `CC: 0%`), missing-cadre roll-up, same-rank zero payout (`DEC-01`), proportional partial collections, and mandatory human approval for promotions.
   - **Zero AI participation** in calculating, verifying, or approving financial transactions.
5. **Authoritative Database Layer (Firebase Firestore — Enterprise Edition)**
   - Project ID: `protean-cairn-24flp`
   - Database ID: `ai-studio-ajarealestate-c985159f-cf25-4c3f-8ac0-b0099a3d8111`
   - Strong ACID transactions, immutable append-only `auditLogs`, and terminal locks on verified payments and approved commissions.
6. **Cloud Storage & External Service Adapters**
   - Planned adapters behind strict interfaces: Cloud Storage (KYC & signed PDFs), Payment Gateway (Razorpay/UPI), Email, SMS/WhatsApp, and Google Maps.
7. **Isolated AI Integration Architecture**
   - Strictly separate path: `Application/API Layer → AI Gateway → AI Orchestration`.
   - Read-only advisory context with server-side `GEMINI_API_KEY`, PII redaction, and rate limiting. Zero write access to financial ledgers.

## Core Data Flow
- User action in React triggers either a pure local deterministic simulation (`commissionEngine.ts`, `EmiCalculator`) or an authenticated Firestore sync action (`firestoreSync.ts`).
- Repeat cloud pushes pre-read existing IDs to guarantee idempotency against append-only `auditLogs` and terminal `payments`/`commissions`.
- Pulling cloud data merges saved leads and audit logs across signed-in devices via `AjaStoreContext.mergeCloudData`.

## Platform Constraint Note (Honesty Guarantee)
In the current Google AI Studio preview container (Starter Tier Google-hosted Firebase project), the **Firebase Admin SDK** cannot perform privileged IAM operations (server-side Firestore writes, Auth user management, token revocation checks). Upgrading `protean-cairn-24flp` to a user-owned GCP project with Cloud Billing enables deploying the trusted backend tier for all `BACKEND_REQUIRED` endpoints without changing the Firestore schema.

## Preserved Existing Features
All 16 existing capabilities (two-way sync, push/pull leads & audit logs, executive reports, stacked inventory chart, 5-column rate exposure, TDS/cash reconciliation, CSV/print exports, public & portal EMI planners, Chapter 1 SRS, business rules, promotion rules, and commission engine) remain intact.
