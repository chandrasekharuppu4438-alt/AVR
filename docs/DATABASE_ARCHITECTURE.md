# AJA Real Estate — Database Architecture & DEC-04 Resolution (Submodule 2.4)

## DEC-04 Decision: Firebase-First (RESOLVED)
- **Selected Authoritative Database**: **Firebase Firestore (Enterprise Edition)**
- **Project ID**: `protean-cairn-24flp`
- **Database ID**: `ai-studio-ajarealestate-c985159f-cf25-4c3f-8ac0-b0099a3d8111`
- **MongoDB Atlas Status**: **NOT adopted.** Introducing MongoDB Atlas alongside live Firestore would create dual-database drift, split security models, double backup costs, and require external secrets incompatible with Starter Tier.

### 3-Way Trade-Off Matrix
| Criterion | Firebase Firestore (Chosen) | MongoDB Atlas | Hybrid Dual-DB |
|---|---|---|---|
| Existing Integration | Live & deployed with 2-way sync | Not provisioned | High drift risk |
| Security Rules | Native declarative `firestore.rules` | Custom middleware required | Dual security audits |
| ACID Financial Txns | Strong (up to 500 ops) | Strong on replica sets | No distributed ACID |
| Operational Cost | Serverless, zero idle cost | Cluster + server + VPC cost | Highest (2× infra & ETL) |
| Analytical Queries | Pre-aggregate / BigQuery export | Native aggregation pipelines | Complex ETL sync |
| Real-Time Sync | Built-in listeners & offline cache | Requires Socket.IO / polling | Inconsistent sync |
| Starter Tier Fit | Works immediately (client SDK) | External host & secrets needed | Not viable |

## Data Ownership Graph
```text
/users/{userId}
/admins/{userId}
/workspaces/ws_{userId}
  ├── /ventures/{ventureId}
  │     └── /plots/{plotId}              (planned Ch. 3 subcollection)
  ├── /leads/{leadId}
  ├── /bookings/{bookingId}
  ├── /payments/{paymentId}
  ├── /commissions/{commissionId}
  ├── /walletTransactions/{txId}         (planned Ch. 3 double-entry ledger)
  ├── /payoutRequests/{payoutId}         (planned Ch. 3)
  ├── /promotions/{promotionId}          (planned Ch. 3)
  ├── /salesTargets/{targetId}           (planned Ch. 3)
  ├── /notifications/{notifId}           (planned Ch. 3)
  ├── /auditLogs/{auditId}               (append-only immutable)
  └── /aiConversations/{convId}          (planned, isolated from finance)
```

## Schema Conventions & ID Strategy
- **Tenant Isolation Key**: Every workspace subcollection document MUST carry `ownerId` matching the parent workspace owner UID.
- **Deterministic Workspace ID**: `ws_{uid}` enables safe non-existent document reads in `firestore.rules`.
- **Timestamps**: Strict ISO-8601 UTC strings (`createdAt`, `updatedAt`); server timestamps preferred once trusted backend is active.
- **Human-Readable Refs**: `leadId`, `bookingId`, `paymentId`, `commissionId`, `ventureCode` follow stable prefixed patterns (`BKG-*`, `PAY-*`, `COM-*`, `AUD-*`).

## Immutability & Soft-Delete Policy
- **Never Hard-Delete Ledgers**: `payments`, `commissions`, `walletTransactions`, and `auditLogs` are never deleted.
- **Terminal State Locks**:
  - `payments.status` locked once `VERIFIED` or `REJECTED`.
  - `commissions.status` locked once `APPROVED` or `REVERSED`.
  - `auditLogs`: `allow update: if false; allow delete: if false;`.
- **Non-Financial Entities**: Ventures (`COMPLETED`), plots (`BLOCKED`), leads (`LOST`), bookings (`CANCELLED`) use status flags instead of destructive deletes.

## Indexing Strategy
Recommended composite indexes for Ch. 3+ scale:
- `leads`: `(ownerId ASC, status ASC, createdAt DESC)`
- `bookings`: `(ownerId ASC, ventureId ASC, createdAt DESC)`
- `payments`: `(ownerId ASC, bookingId ASC, status ASC)`
- `commissions`: `(ownerId ASC, recipientMemberId ASC, status ASC, createdAt DESC)`
- `auditLogs`: `(ownerId ASC, createdAt DESC)`

## Backup & Recovery Strategy
- **Client-Side Backup (Active)**: JSON snapshot export/restore inside `SettingsAuditTab`.
- **Managed Cloud Backup (Planned Production)**: Enable Firestore scheduled exports to Cloud Storage + Point-in-Time Recovery (PITR) once upgraded to user-owned GCP project.
