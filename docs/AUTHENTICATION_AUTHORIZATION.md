# AJA Real Estate — Authentication & Authorization (Submodule 2.6)

## Authentication Architecture
- **Identity Provider**: Firebase Authentication
- **Live Sign-In Method**: Google Sign-In popup (`FirebaseAuthContext.tsx`) — works seamlessly inside HTTPS AI Studio iframe constraints.
- **Session Handling**: Short-lived Firebase ID Tokens verified automatically on every Firestore request (`request.auth.uid`). For future backend routes, Bearer header `Authorization: Bearer <ID_Token>` verified via `verifyIdToken()`.
- **Planned Enterprise Enhancements (Ch. 3+)**: Email/password sign-in, optional MFA/2FA for Chairman & Senior Management, and Firebase App Check.

## Authorization & Role Model
Five platform roles defined in `src/types/aja.ts`:
- `CHAIRMAN` (CC — 0% commission executive governance)
- `SENIOR_MANAGEMENT` (Sr ED / ED / DED / CGM operations)
- `MANAGER` (GM / DGM / SMM team supervision)
- `AGENT` (MM field sales advisor)
- `CUSTOMER` (Plot buyer & receipt viewer)

### Trusted Admin Marker Registry
- Admin privileges are backed by `/admins/{uid}` documents in Firestore (`isAdmin()` helper in `firestore.rules`).
- Client-side **Role View switcher** in `DashboardPortal.tsx` is strictly a **UI preview control** — it NEVER escalates actual Firebase Auth or Firestore rule permissions.

## RBAC Matrix
| Capability | Chairman | Sr. Mgmt | Manager | Agent | Customer |
|---|---|---|---|---|---|
| Public Ventures & EMI Planner | Read/Write | Read/Write | Read | Read | Read |
| Plot Inventory & Status Lock | Full | Full | Reserve Only | Request Booking | View Available |
| CRM Leads | All Leads | All Leads | Team Leads | Own Leads | Submit Enquiry |
| Payment Verification | Approve/Reject | Approve/Reject | View Only | View Own Sales | View Own Receipts |
| Commission Approval | Approve/Reverse | Approve (Non-Self) | View Team | View Own | No Access |
| Hierarchy & Sponsorship | Reassign (Audited) | View All | View Downline | View Downline | No Access |
| Promotions (`MM → CC`) | Final Approve | Recommend | View Team | View Own | No Access |
| Audit Logs Ledger | Read Only | Read Only | No Access | No Access | No Access |

## Record-Level Isolation
- Every Firestore `list` and `get` rule verifies `resource.data.ownerId == request.auth.uid || isAdmin()`.
- Cross-tenant workspace access (`ws_{otherUid}`) is denied by default.
- `/users/{userId}` PII documents are readable/writable strictly by the owning UID (and readable by admins).

## Hard Forbidden Actions (Zero Exceptions)
1. **No Self-Payout / Self-Commission Approval** (approver UID must differ from recipient).
2. **No Cross-Member Lead or Commission Editing**.
3. **No Self-Hierarchy Reassignment** and no cyclic parent links.
4. **No Mutation or Deletion of Audit Logs** (`update: false, delete: false` for ALL roles).
5. **No AI Approval of Financial Transactions**.
6. **No CC Commission Above 0%** (enforced at engine, schema, and `firestore.rules` layers).

---

## Chapter 6 CRM Role-Based Access & Data Privacy Enforcement (`src/lib/crm/crmPermissions.ts`)
- **CHAIRMAN & SENIOR_MANAGEMENT**: Global workspace CRM overview, assignment/reassignment approval, SLA configuration, CSV import/export, and global read-only CRM audit history.
- **MANAGER**: Authorized BFS reporting-team scope only (`getAuthorizedTeamMemberIds`). Cross-team lead assignment is blocked; late-stage reassignments (`NEGOTIATION`, `BOOKING_IN_PROGRESS`) require Chairman/Senior Management approval.
- **AGENT**: Own assigned leads, customers, follow-ups, and site visits only. Cannot assign/reassign leads, cannot configure SLA, and cannot run bulk CSV imports/exports.
- **CUSTOMER**: Strict self-service isolation (`My Requests & Visits`). Can view only own profile/consent preferences, submit own site visit requests, and view explicitly authorized `customerVisibleNote` entries. `internalNotes` are stripped (`undefined`), other customers/leads are inaccessible, and `filterAuditLogsForRole` returns `[]`.
- **CSV & Provider Hygiene**: CSV imports/exports neutralize formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`); external WhatsApp/SMS/Email adapters enforce customer channel consent and never simulate delivery without configured backend providers.

---

## Chapter 7 Property Booking & Sales Security Controls (`src/lib/booking/bookingPermissions.ts`)
- **CHAIRMAN & SENIOR_MANAGEMENT**: Full workspace booking visibility, final booking approval/confirmation (non-self only), negotiated price authorization, finance payment verification/reversal (non-self for Senior Mgmt), cancellation & refund approval, controlled inventory release, document approval, and full audit trail access.
- **MANAGER**: Downline BFS team-scoped bookings only. Authorized for booking verification, Manager review (non-self), reservation holds, payment submission, and document review; blocked from final booking approval/confirmation, payment verification, cancellation approval, and refund approval.
- **AGENT**: Own assigned bookings only. Authorized to hold reservations, create/submit bookings, record pending payments, request cancellations, and upload documents; blocked from verifying/approving bookings, verifying payments, releasing other members' reservations, and viewing workspace audit logs.
- **CUSTOMER**: Strict self-only isolation (`filterBookingsForRole` & `filterDocumentsForRole`). Can view only own bookings, own verified receipts/provisional acknowledgements, own `AUTHORIZED_CUSTOMER_OWNER` documents, and submit cancellation requests on own bookings. Blocked from creating bookings, locking inventory, recording/verifying payments, viewing `PRIVATE_STAFF` or `MANAGEMENT_ONLY` documents, or viewing audit trails.
- **Financial & Commission Protection**: Chapter 7 booking and payment verification actions never auto-award commission or mutate wallet balances; official `RCPT-*` receipts require `VERIFIED` payment state (`gstClaimed: false`); cancellation deductions require an explicitly confirmed contractual clause reference; payment gateway and e-signature adapters honestly return `PROVIDER_NOT_CONFIGURED`.

---

## Chapter 8 Financial Management & Commission Security Controls (`src/lib/finance/financePermissions.ts`)
- **CHAIRMAN & SENIOR_MANAGEMENT**: Authorized for verified commission calculations/recalculations, immutable ledger reversals, final commission approval (non-self only), individual & batch settlement creation (excluding own entries), versioned TDS/GST configuration, treasury payout UTR confirmation (non-self only), authorized wallet adjustments (non-self only), and cross-ledger reconciliation.
- **MANAGER**: Strictly scoped to downline team members via BFS traversal (`getFinanceDownlineMemberIds`). Authorized for `MANAGER_REVIEWED` / `RETURNED_FOR_CORRECTION` review on downline entries and own payout requests; strictly blocked from approving own commissions, running settlements, configuring tax rules, confirming payouts, or running enterprise reconciliations.
- **AGENT**: Strictly own commission ledger, own ledger-derived wallet, own tax records, and own payout requests. Zero visibility into other agents' earnings or company financial reconciliation.
- **CUSTOMER**: Zero access to `FinancialHubTab` (`canAccessFinanceHub: false`), returning empty arrays across all financial filters.
- **Hard Governance Enforcement**: `CC = 0%` (excluded from ledger & payouts), zero AI financial authority (`aiInvolved: false`), integer-paise conservation with rounding remainder credited to company margin, authoritative ledger-derived wallet balances (no mutable client balance source of truth), and honest `PROVIDER_NOT_CONFIGURED` bank disbursement adapter requiring real bank UTR confirmation to mark `PAID`.

---

## Chapter 9 Agent Network, Hierarchy & Promotion Governance (`src/lib/hierarchy/hierarchyPermissions.ts`)
- **CHAIRMAN & SENIOR_MANAGEMENT**: Full enterprise visibility (`ALL`), validated member onboarding, KYC approval/rejection (anti-self-review), member account status toggles (anti-self-lockout & root `CC` protected), sponsor transfer approvals (maker-checker & anti-self-approval), promotion approvals (anti-self-promotion & `SRED → CC` 0% lock confirmation), KYC-gated reward progression (anti-self-approval), and 5-check direct-selling compliance audits.
- **MANAGER**: Strictly scoped to own BFS downline team (`TEAM`). Authorized to onboard members under own downline sponsors, submit sponsor transfer requests for own team, nominate own downline members for promotion, manage team sales targets, and export scoped CSVs. Blocked from approving KYC, sponsor transfers, promotions, or rewards.
- **AGENT**: Scoped to own profile and direct downlines (`SELF`). Authorized to submit own promotion upgrade request when deterministically eligible; blocked from onboarding, KYC reviews, sponsor transfers, reward approvals, and bulk exports.
- **CUSTOMER**: Zero access to `AgentNetworkHubTab` (`canViewAgentNetwork: false`), returning an empty visible member set (`0` records) and defensive access restriction screen.
- **Hierarchy & Compliance Invariants**: Strictly acyclic sponsor graph (blocks self-sponsorship and descendant-as-sponsor loops), immutable historical booking `sponsorChainIds` across transfers, `rewardOnRecruitmentAlone: false`, `CC = 0%`, zero AI promotion/transfer authority, and formula-safe CSV sanitization.

---

## Chapter 10 Property Operations & Project Lifecycle Governance (`src/lib/operations/operationsPermissions.ts`)
- **CHAIRMAN & SENIOR_MANAGEMENT**: Full portfolio governance across all 9 submodules (`10.1`–`10.9`), executive stage approvals (`APPROVED`, `COMPLETED`, `CANCELLED`), restricted ownership & title document access (`canViewRestrictedOwnershipDocs: true`), due-diligence completion authorization, layout approval, evidence-gated milestone verification, vendor approval/suspension, procurement approval/rejection, QA/snag closure, and handover readiness sign-off (with anti-self-approval enforced across executive sign-offs).
- **MANAGER**: Authorized for operational execution (project initiation, non-executive stage transitions, site onboarding, non-restricted due-diligence updates, draft layout & plot master registration, milestone progress & evidence submission, vendor registration, work package assignment, procurement drafting/ordering/receipts, QA inspection logging, snag remediation, and handover checklist preparation). Blocked from viewing restricted ownership deeds (`[RESTRICTED_OWNERSHIP_DOC]`) and all executive approvals/sign-offs.
- **AGENT**: Read-only access to project operations visibility (`Site Operations`) plus authorized to log facility maintenance tickets (`canLogMaintenance: true`). Blocked from mutating projects, land files, layouts, milestones, vendors, procurement, QA sign-offs, and CSV exports.
- **CUSTOMER**: Strictly zero access to `PropertyOperationsHubTab` (`canAccessOperationsHub: false`) and excluded from `project-operations` navigation; `buildOperationsAnalyticsSnapshot` returns access denied for `CUSTOMER`.
- **Module Isolation & Legal Honesty Invariants**: Project completion never alters plot or booking state; due-diligence approval carries `internalChecklistNotLegalCertification: true`; unapproved layouts stay `publishableToDiscovery: false`; GPS coordinates are never fabricated (`verifiedCoordinates: null`); vendors (`createsFinancialLedgerEntry: false`), procurement (`triggersFinancialPayout: false`), QA (`internalQaNotStatutoryCertification: true`), and handovers (`mutatesBookingOrFinancialState: false`) never mutate Chapter 7/8 financial or booking records.




## Chapter 11 & Chapter 12 Authorization Matrix
- **`compliance-bi` (Chapter 11 Hub)**: Allowed for `CHAIRMAN`, `SENIOR_MANAGEMENT`, and `MANAGER` (Manager has read-only BI and legal register view; only `CHAIRMAN` and `SENIOR_MANAGEMENT` may sign off legal compliance, resolve DPDP requests with anti-self-resolution enforcement, or inspect the enterprise audit explorer). Strictly denied for `AGENT` and `CUSTOMER`.
- **`security-launch` (Chapter 12 Hub)**: Strictly restricted to `CHAIRMAN` and `SENIOR_MANAGEMENT` for runtime security verification, 5-column QA execution, checksummed JSON backup exports, and release sign-off notes. Strictly denied for `MANAGER`, `AGENT`, and `CUSTOMER`.
