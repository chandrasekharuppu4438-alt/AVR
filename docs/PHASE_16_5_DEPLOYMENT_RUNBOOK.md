# AJA Real Estate (`ajarealventures`) — Phase 16, Stage 16.5 Controlled Deployment Runbook

**Stage Status:** `CONDITIONALLY COMPLETE` (Runbook documented; **NO deployment commands executed**)

---

## 1. Pre-Deployment Gates
- Explicit user authorization (`GOV-05`) obtained.
- All regression checks green (`npm run lint`, `npm run lint:rules`, `npm run build`, backend `npm run build`).
- Firebase remains on Spark Free (`ajarealventures`).

## 2. Step-by-Step Deployment Sequence (Do Not Execute Without Approval)

| Step | Target | Exact Command | Expected Result | Validation | Rollback | Risk |
|---|---|---|---|---|---|---|
| **1** | **Firestore Rules** | `firebase deploy --only firestore:rules --project ajarealventures` | Hardened `firestore.rules` active | Re-verify unauthenticated read denied (`PERMISSION_DENIED`) | `firebase firestore:rules:release` to prior ruleset | Medium |
| **2** | **Database Rules (RTDB)** | `firebase deploy --only database --project ajarealventures` | Deny-all `database.rules.json` active | RTDB read/write denied | Re-deploy prior `database.rules.json` | Low |
| **3** | **Firestore Indexes** | `firebase deploy --only firestore:indexes --project ajarealventures` | Composite indexes building/enabled | Check Firebase Console → Firestore → Indexes `Enabled` | Delete unused index in Console | Low |
| **4** | **First Chairman Bootstrap** | Manual Firebase Console (`docs/CHAIRMAN_PROVISIONING_RUNBOOK.md`) | `/admins`, `/roles`, `/workspaces/ws_aja_org/members` created | Chairman login resolves `CHAIRMAN` | Revoke `/roles` & `/members` `status: "REVOKED"` | High |
| **5** | **Backend Hosting (Cloud Run)** | `gcloud run deploy aja-backend --source ./backend --region asia-south1 --no-allow-unauthenticated` *(or Render)* | `GET /health` returns `200 OK` | `curl <BACKEND_URL>/health` | Route traffic to previous Cloud Run revision | Medium |
| **6** | **Frontend Hosting** | `npm run build && firebase deploy --only hosting --project ajarealventures` | SPA live at `https://ajarealventures.web.app` | Load HTTPS site; inspect `X-Frame-Options: DENY` | `firebase hosting:rollback` | Low |
| **7** | **Auth & Domain/HTTPS** | Firebase Console → Auth → Authorized Domains | `ajarealventures.web.app` + custom domain verified over HTTPS | Google/Email sign-in succeeds | Remove unauthorized domain | Low |
