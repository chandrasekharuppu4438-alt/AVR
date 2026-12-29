# AJA Real Estate — Architecture Diagrams (Submodule 2.1)

## 1. Core Transactional Platform Architecture

```text
+-----------------------------------------------------------------------+
|                       React Frontend (Vite + TS)                      |
|  Public Website  |  3D Masterplan (Three.js)  |  Role-Scoped Portal   |
|  EMI Planner     |  Executive Reports (Recharts) | Print & CSV Export |
+-----------------------------------+-----------------------------------+
                                    |
                                    v
+-----------------------------------------------------------------------+
|                 Application / API Layer (/api/v1/*)                   |
|   Typed DTOs  |  Standard Envelopes  |  Idempotency-Key  |  Sync SDK  |
+-----------------------------------+-----------------------------------+
                                    |
                                    v
+-----------------------------------------------------------------------+
|                   Authentication & Authorization                      |
|   Firebase Auth (Google)  |  /admins/{uid}  |  5-Role RBAC Matrix     |
|   Record-Level ownerId Isolation  |  Hard Non-Self Approval Policy    |
+-----------------------------------+-----------------------------------+
                                    |
                                    v
+-----------------------------------------------------------------------+
|                  Deterministic Business Services                      |
|   Differential Commission Engine (5 Rates, CC = 0%, Gap Roll-up)      |
|   Promotion Eligibility Gate  |  Partial Collection Scaling  |  EMI   |
|   * ZERO AI participation in financial calculation or approval *      |
+-----------------------------------+-----------------------------------+
                                    |
                                    v
+-----------------------------------------------------------------------+
|         Firebase Firestore (Single Authoritative DB — DEC-04)         |
|   users | admins | workspaces/ws_{uid} -> ventures | leads | bookings |
|   payments (terminal lock) | commissions (no CC) | auditLogs (append) |
+-----------------------------------+-----------------------------------+
                                    |
                                    v
+-----------------------------------------------------------------------+
|              Cloud Storage & External Service Adapters                |
|   KYC / PDF Storage  |  Payment Gateway (Razorpay/UPI)  |  Email/SMS  |
|   WhatsApp (Opt-in)  |  Google Maps  |  BigQuery Export (at scale)    |
+-----------------------------------------------------------------------+
```

## 2. Isolated AI Service Integration Architecture

```text
+-----------------------------------------------------------------------+
|                 Application / API Layer (/api/v1/ai/*)                |
|       Read-Only Advisory Request (Authenticated, Rate-Limited)        |
+-----------------------------------+-----------------------------------+
                                    |
                                    v
+-----------------------------------------------------------------------+
|                   AI Gateway (Server-Side Proxy)                      |
|   GEMINI_API_KEY (server env only)  |  PII Redaction  |  Audit Log    |
|   Firewall: BLOCKS writes to payments / commissions / wallets / roles |
+-----------------------------------+-----------------------------------+
                                    |
                                    v
+-----------------------------------------------------------------------+
|                   AI Orchestration (Advisory Only)                    |
|   Summaries  |  Lead Drafts  |  Venture Q&A  |  Compliance Checklists |
|   * Strictly NO financial calculation or payout approval authority *  |
+-----------------------------------------------------------------------+
```

## Mermaid Reference (Core + Isolated AI)

```mermaid
flowchart TD
  FE["React Frontend\n(Public Site, 3D Masterplan, Portal)"]
  API["Application / API Layer\n(/api/v1/* Contracts & Sync Adapter)"]
  AUTH["Authentication & Authorization\n(Firebase Auth, RBAC, firestore.rules)"]
  BIZ["Deterministic Business Services\n(Commission Engine, Promotions, EMI)"]
  DB["Firebase Firestore\n(Single Authoritative DB — DEC-04)"]
  EXT["Cloud Storage & External Services\n(KYC/PDFs, Razorpay/UPI, Email/SMS)"]

  AIGW["AI Gateway\n(Server Proxy, Rate Limit, PII Filter)"]
  AIORCH["AI Orchestration\n(Read-Only Advisory — No Financial Writes)"]

  FE --> API
  API --> AUTH
  AUTH --> BIZ
  BIZ --> DB
  DB --> EXT

  API -. "Segregated Path" .-> AIGW
  AIGW --> AIORCH
```
