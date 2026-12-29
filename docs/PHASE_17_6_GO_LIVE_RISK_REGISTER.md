# AJA Real Estate (`ajarealventures`) — Phase 17, Stage 17.6 Go-Live Risk Register

| # | Area | Risk Description | Current Controls | Severity | Status |
|---|---|---|---|---|---|
| **1** | **Security Readiness** | Unauthorized access, token replay, IDOR, self-approval | `firestore.rules`, `verifyIdToken(true)`, RBAC, rate limit, anti-self-approval verified (`16/16` rules + `24/24` backend + `6/6` Emulator suites) | **LOW** | Controlled |
| **2** | **Financial Integrity** | Floating-point drift, double settlement, fabricated payouts | Integer paise, `commissionEngine.ts` preserved, atomic locks, `/confirm` blocked `422` | **LOW** | Controlled |
| **3** | **Legal Compliance (`DEC-02`)** | Unapproved AP RERA / Direct-Selling / DPDP legal review | Payouts blocked in backend & UI; requires written counsel sign-off | **CRITICAL** | **OPEN** |
| **4** | **Tax Compliance (`DEC-03`)** | Unconfirmed TDS/GST rates & missing independent bank UTR verification | Manual UTR locked in `CONFIRMATION_PENDING`; `/confirm` blocked `422` | **CRITICAL** | **OPEN** |
| **5** | **Chairman Authorization (`GOV-04`)** | Production Chairman identity not yet verified or bootstrapped | `CHAIRMAN_PROVISIONING_RUNBOOK.md` ready; `/admins` locked | **HIGH** | **OPEN** |
| **6** | **Production Infrastructure (`GOV-05`)** | Rules, indexes, Hosting, and backend not yet deployed | Runbook (`PHASE_16_5_DEPLOYMENT_RUNBOOK.md`) ready | **HIGH** | **OPEN** |
| **7** | **Backup & Recovery** | Automated GCS Firestore exports require Blaze/GCS post-Spark | Append-only ledgers & derived wallet reconciliation implemented | **MEDIUM** | Mitigated |
| **8** | **Operational Support** | Manual monitoring & incident escalation procedures | `PHASE_16_7_OPERATIONAL_HANDOVER.md` documented | **LOW** | Controlled |
| **9** | **Monitoring & Incident Response** | Multi-instance rate limit & centralized alerting | Structured `correlationId` logging implemented; WAF/Redis recommended at scale | **MEDIUM** | Mitigated |
| **10** | **Deployment & Rollback Readiness** | Controlled rollout & rollback steps | Runbook & rollback commands documented in Stage 16.5 | **LOW** | Controlled |
