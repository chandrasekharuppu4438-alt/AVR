# AJA Real Estate — Cloud Infrastructure & External Services (Submodule 2.7)

## Environment Separation Strategy
| Environment | Purpose | Firebase / Cloud Setup | Runtime URL |
|---|---|---|---|
| **Development** | Feature builds, rule linting, local tests | Dedicated dev Firebase project / AI Studio Starter Tier (`ajarealventures`) | `https://ais-dev-befgz7uvggkwv7jeglwhvi-499886375805.asia-east1.run.app` |
| **Staging** | Pre-release QA, UAT, RERA doc verification | Isolated staging Firebase project + test gateway keys | Dedicated staging Cloud Run / Hosting preview |
| **Production** | Live customer, agent & financial operations | User-owned GCP/Firebase project (Cloud Billing enabled, IAM, PITR backups) | Custom production domain (HTTPS / HSTS) |

> **Never mix Staging/Dev demo records or keys with Production.**

## Core Cloud Stack (Firebase-First — DEC-04)
- **Hosting / Web Delivery**: Vite static production build (`dist/`) served via Cloud Run / Firebase Hosting with CDN caching for immutable hashed bundles.
- **Database**: Cloud Firestore (Enterprise Edition) — single authoritative store.
- **Authentication**: Firebase Authentication (Google Sign-In live).
- **Document Storage (Planned Ch. 3+)**: Firebase Cloud Storage for KYC uploads, signed Allotment Letters, Payment Receipts, and Commission Statements (delivered via short-lived signed URLs).
- **Trusted Compute (Planned post-Starter Tier)**: Cloud Run / Cloud Functions running Node.js + Firebase Admin SDK (Application Default Credentials — zero JSON service account keys).

## External Service Adapter Interfaces (Planned Ch. 3+)
All third-party integrations remain behind replaceable adapter modules with secrets injected strictly server-side:
- **Payment Gateway**: Razorpay / UPI webhook verifier (`PAYMENT_GATEWAY_KEY_ID`, `PAYMENT_GATEWAY_WEBHOOK_SECRET`).
- **Email Service**: Transactional receipts & allotment letters (`EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM_ADDRESS`).
- **SMS / WhatsApp**: OTP & site-visit reminders with explicit user consent (`SMS_PROVIDER_API_KEY`, `WHATSAPP_BUSINESS_TOKEN`).
- **Maps / Geolocation**: Venture pin & commute links (`GOOGLE_MAPS_API_KEY`).
- **AI Gateway**: Server-side Gemini proxy (`GEMINI_API_KEY`) — isolated from finance.

## Secret Hygiene & Configuration Validation
- `.env.example` contains **placeholders ONLY** (zero real API keys, tokens, or credentials).
- Production secrets must live in **AI Studio Secrets** or **Google Cloud Secret Manager**.
- Client-side `VITE_*` variables are restricted exclusively to intentionally public configuration values.
- **`src/lib/configValidation.ts`**: Non-blocking configuration validator that detects `CONFIGURED`, `PLACEHOLDER`, and `MISSING` variables across `CLIENT_PUBLIC`, `SERVER_ONLY`, and `EXTERNAL_ADAPTER` scopes, emits clear actionable remediation messages (`REQUIRED FOR PRODUCTION` vs `DEFERRED / OPTIONAL`), validates `.env.local / src/lib/firebaseConfig.ts` fields, and **never prints or leaks secret values**.
- Surfaced read-only in **Member Portal → Ch.2 Architecture → Configuration Validation & Missing-Variable Readiness** (no API key input fields in the browser UI).
