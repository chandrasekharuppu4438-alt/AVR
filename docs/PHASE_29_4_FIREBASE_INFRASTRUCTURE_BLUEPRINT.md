# AJA Real Estate (`ajarealventures`) — Phase 29, Stage 29.4 Firebase & Infrastructure Blueprint

- **Frontend Hosting:** Firebase Hosting (`ajarealventures.web.app`) on **Spark Free** (`dist/`, SPA rewrite, security headers).
- **Database & Auth:** Cloud Firestore `(default)` + Firebase Auth on **Spark Free**; Firebase Storage disabled; RTDB deny-all (`database.rules.json`).
- **Backend Hosting:** Standalone Node.js 22 container on **Google Cloud Run (`asia-south1`)** (recommended for production via Workload Identity / ADC & Secret Manager) or **Render** (for staging), avoiding any Firebase Blaze upgrade on `ajarealventures`.
- **Backup & Rate Limiting:** Append-only ledgers implemented; automated GCS Firestore exports and multi-instance Redis/WAF rate limiting are post-Spark/production scale items.
