# PHASE 33.4 — DEVELOPER ENVIRONMENT SETUP & STANDARDIZATION

**Project:** AJA Real Estate (`ajarealventures` — Firebase Spark Free)  
**Repository:** `AVR`  
**Phase:** Phase 33 — Team GitHub Synchronization & Collaborative Development  
**Credential Policy:** Placeholders only. **Zero real API keys, service-account keys, or production secrets** appear in this document.

---

## 1. Standardized Toolchain Versions

Every developer workstation should align with the repository and CI toolchain requirements:

| Tool | CI / Project Target | Audited Workstation (Verified) | Notes & Compatibility |
| :--- | :--- | :--- | :--- |
| **Node.js** | **Node.js 22 LTS** (`>=22.0.0`) | `v26.13.1` | `backend/package.json` enforces `"node": ">=22.0.0"`; `.github/workflows/ci-cd.yml` pins `node-version: 22`. Standardize team machines on **Node 22 LTS** (via `nvm` / `nvm-windows`) to eliminate runtime drift. |
| **npm** | **npm 10.x – 11.x** (bundled with Node) | `11.20.0` | On Windows PowerShell with restricted ExecutionPolicy, invoke `npm.cmd` / `npx.cmd` or `.\node_modules\.bin\*.cmd`. |
| **Git** | **Git 2.45+** | `2.56.1.windows.2` | Use Git Credential Manager for HTTPS auth; never embed PATs in remote URLs. |
| **Java (JDK)** | **Java 21 LTS (Temurin / Oracle)** | `21.0.5 LTS` | Required by Firebase Firestore Emulator. Root `package.json` intentionally pins `firebase-tools@13.35.1` because `firebase-tools@15+` requires Java 25. **Do not blindly upgrade `firebase-tools` without coordinating JDK upgrades.** |
| **Firebase CLI** | `13.35.1` (local devDependency) | Installed in `./node_modules` | Prefer `npx firebase` (or `.\node_modules\.bin\firebase.cmd`) over global installs for version consistency. |

Verify versions on any workstation:
```powershell
node -v
npm.cmd -v
git --version
java -version
```

---

## 2. Workspace Installation Procedures

The `AVR` repository contains **two separate `package.json` workspaces** (root frontend + `backend/`). Both must be installed independently.

### 2.1 Frontend (Repository Root)
> [!NOTE]
> Root installation currently requires `--legacy-peer-deps` because `esbuild@^0.25.0` conflicts with `vite@8.4.x`'s optional peer range. This matches `.github/workflows/ci-cd.yml`.

```powershell
# Clean reproducible install (preferred when package-lock.json is unchanged)
npm.cmd ci --legacy-peer-deps

# Or standard install when updating dependencies
npm.cmd install --legacy-peer-deps
```

### 2.2 Trusted Financial Backend (`./backend`)
```powershell
Set-Location .\backend
npm.cmd ci
# Or: npm.cmd install
Set-Location ..
```

> [!IMPORTANT]
> On the audited workstation, root `node_modules/` is installed, while `backend/node_modules/` is **not yet installed** (newly introduced in commit `5f42657`). Any developer syncing past `5f42657` must run the backend install step before executing backend lint, tests, or builds.

---

## 3. Environment Variable Templates (Placeholders Only)

Never commit `.env`, `.env.local`, `backend/.env`, or any Firebase service-account JSON file.

### 3.1 Frontend Environment (`.env.local` copied from `.env.example`)

Copy `.env.example` to `.env.local` (git-ignored) and obtain the non-secret `ajarealventures` Web App values from the Firebase Console or team lead via a secure channel:

| Variable | Template Value / Requirement | Notes |
| :--- | :--- | :--- |
| `VITE_FIREBASE_API_KEY` | `<FROM_FIREBASE_CONSOLE>` | Restrict API key in Google Cloud Console to required APIs & authorized origins |
| `VITE_FIREBASE_AUTH_DOMAIN` | `ajarealventures.firebaseapp.com` | Verified project auth domain (no spaces) |
| `VITE_FIREBASE_PROJECT_ID` | `ajarealventures` | Spark Free project ID |
| `VITE_FIREBASE_DATABASE_ID` | `(default)` | Authoritative Firestore database |
| `VITE_FIREBASE_DATABASE_URL` | *(leave blank)* | Realtime Database is unused & locked (`deny-all`) |
| `VITE_FIREBASE_STORAGE_BUCKET` | *(leave blank)* | Firebase Storage is **disabled on Spark** — do not initialize |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `<FROM_FIREBASE_CONSOLE>` | Web app sender ID |
| `VITE_FIREBASE_APP_ID` | `<FROM_FIREBASE_CONSOLE>` | Web app ID |
| `VITE_FIREBASE_MEASUREMENT_ID` | `<OPTIONAL_ANALYTICS_ID>` | Optional Google Analytics ID |
| `VITE_FIREBASE_APP_CHECK_SITE_KEY` | `MY_RECAPTCHA_ENTERPRISE_SITE_KEY` | Deferred for production hardening |
| `APP_URL` / `NODE_ENV` | `http://localhost:3000` / `development` | Local runtime settings |
| `GEMINI_API_KEY` | *(server-side only — never expose in client bundle)* | Do not prefix with `VITE_` |

### 3.2 Backend Environment (`backend/.env` copied from `backend/.env.example`)

Copy `backend/.env.example` to `backend/.env` (git-ignored):

| Variable | Template Default | Notes |
| :--- | :--- | :--- |
| `NODE_ENV` | `development` | Runtime environment |
| `PORT` | `8080` *(use `8081` when running alongside Firestore Emulator)* | **See Section 4 port collision warning** |
| `FIREBASE_PROJECT_ID` | `ajarealventures` | Target Firebase project (or demo project ID in emulator tests) |
| `FIRESTORE_DATABASE_ID` | `(default)` | Firestore database ID |
| `ORG_WORKSPACE_ID` | `ws_aja_org` | Organization workspace document ID |
| `GOOGLE_APPLICATION_CREDENTIALS` | `""` *(empty for Emulator)* | For non-emulator admin use, prefer `gcloud auth application-default login` or an **out-of-repo** path. **Never place service-account JSON files inside `AVR/`.** |
| `ALLOWED_CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Explicit origin allowlist |
| `RATE_LIMIT_WINDOW_MS` | `60000` | API rate-limit window (ms) |
| `RATE_LIMIT_MAX_REQUESTS` | `120` | Max requests per window |
| `FIRESTORE_EMULATOR_HOST` | `127.0.0.1:8080` *(local emulator only)* | Directs Admin SDK to local Firestore Emulator |
| `FIREBASE_AUTH_EMULATOR_HOST` | `127.0.0.1:9099` *(local emulator only)* | Optional Auth Emulator host |

---

## 4. Firebase Emulator Configuration & Known Local Caveats

Current Firebase configuration files in the repository root:
- `firebase.json` — Configures Firestore rules (`firestore.rules`), Realtime Database rules (`database.rules.json`), and Hosting (`public: "dist"`, SPA rewrite, security headers).
- `firestore.rules` — Default-deny org-hierarchy RBAC rules (backend-only financial mutations).
- `firestore.indexes.json` — `23` composite indexes for `orgUnitId`/`seniorManagementUid` and `teamId`/`managerUid` queries.
- `database.rules.json` — Strict deny-all (`".read": false, ".write": false`).

> [!WARNING]
> **Two Configuration Caveats for Local Development (Flagged for Future Authorized Fix):**
> 1. **Port `8080` Collision:** `firebase.json` does not currently define an `"emulators"` block, so the Firestore Emulator defaults to port **`8080`**, while `backend/.env.example` also defaults `PORT=8080`. When running both simultaneously on the same machine, set `PORT=8081` in your local `backend/.env` (or pass `--port` / configure an explicit emulator port in a future authorized PR).
> 2. **Firestore Indexes Link:** `firebase.json` currently references `"rules": "firestore.rules"` without `"indexes": "firestore.indexes.json"`. Before any staging/production index deployment (in a future authorized phase), link `"indexes": "firestore.indexes.json"` under `"firestore"`.

---

## 5. Local Startup Commands

### Start Frontend Dev Server (Port `3000`)
```powershell
npm.cmd run dev
# Runs: vite --port=3000 --host=0.0.0.0
```

### Start Trusted Backend Dev Server (Watch Mode)
```powershell
Set-Location .\backend
# Ensure PORT does not collide with Firestore Emulator (e.g., PORT=8081 in backend/.env)
npm.cmd run dev
# Runs: tsx watch src/server.ts
```

### Start Firestore Rules Emulator (Ad-Hoc Verification)
```powershell
.\node_modules\.bin\firebase.cmd emulators:start --only firestore --project ajarealventures
```

---

## 6. Build & Verification Command Reference

| Purpose | Working Directory | Command (PowerShell / Windows) | Command (macOS / Linux) |
| :--- | :--- | :--- | :--- |
| Frontend TypeScript check | Root | `npm.cmd run lint` | `npm run lint` |
| Firestore rules syntax/lint | Root | `npm.cmd run lint:rules` | `npm run lint:rules` |
| Frontend production build | Root | `npm.cmd run build` | `npm run build` |
| Frontend preview build | Root | `npm.cmd run preview` | `npm run preview` |
| Firestore rules Emulator suite | Root | `npm.cmd run test:rules` | `npm run test:rules` |
| Backend TypeScript check | `backend/` | `npm.cmd run lint` | `npm run lint` |
| Backend unit/integration tests | `backend/` | `npm.cmd test` | `npm test` |
| Backend production build | `backend/` | `npm.cmd run build` | `npm run build` |
| Backend Emulator suite (Stages 15.3–15.5) | `backend/` | `npm.cmd run test:emulator` | `npm run test:emulator` |

*(For the full 10-step integration test sequence including Phase 14–30 tests and E2E verification, see `PHASE_33_6_INTEGRATION_TEST_READINESS.md`.)*

---

## 7. Platform Guardrails (Mandatory on Every Machine)

- **Firebase Plan:** Remain strictly on **Spark Free**. Never upgrade billing or enable Blaze.
- **Firebase Storage:** Remain **disabled**. Do not add storage buckets or claim metadata-only uploads are stored files.
- **Realtime Database:** Remain **deny-all** and uninitialized.
- **No Production Deployments:** Never run `firebase deploy` from a developer machine without signed `GOV-05` authorization.
