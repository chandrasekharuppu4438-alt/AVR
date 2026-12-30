# PHASE 33.2 — TEAM BRANCH STRATEGY

**Project:** AJA Real Estate (`ajarealventures`)  
**Repository:** `AVR`  
**Phase:** Phase 33 — Team GitHub Synchronization & Collaborative Development  
**Execution Notice:** This document defines the **recommended** branch strategy. **No branches have been created or pushed** during Phase 33.

---

## 1. Current Branch State Evaluation

As verified in `PHASE_33_1_REPOSITORY_TEAM_AUDIT.md`:
- **Active branches:** Only `main` exists locally and on `origin` (`6841542`).
- **Observed risk:** With multiple developers working on separate machines (frontend, backend, testing, governance documentation), working directly on `main` creates high risk of:
  - Rejected pushes (`[rejected] main -> main (fetch first)`).
  - Unintentional merge commits or divergent histories.
  - Broken builds or security regressions landing on the shared baseline before peer review.

---

## 2. Recommended Branch Topology

Adopt a clean, predictable **Protected `main` + Optional `develop` + Stream Feature Branches** topology tailored to the AJA Real Estate team structure:

```text
main (protected stable baseline — release-ready, PR-only)
  └── develop (optional integration branch — recommended when 2+ streams integrate weekly)
        ├── feature/frontend        (or scoped: feature/frontend/<short-topic>)
        ├── feature/backend         (or scoped: feature/backend/<short-topic>)
        ├── feature/testing         (or scoped: feature/testing/<short-topic>)
        └── feature/documentation   (or scoped: feature/documentation/<short-topic>)
```

### Branch Role Matrix

| Branch | Purpose | Lifetime | Merges From | Merges Into | Direct Push Allowed? |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **`main`** | Single authoritative, always-green shared baseline for the entire team | Permanent | `develop` (or approved `feature/*` / `hotfix/*` PRs if `develop` is omitted) | Never pushed directly; tagged for releases | **NO** (PR + checks required) |
| **`develop`** | Shared integration branch where frontend, backend, testing, and docs converge before promoting to `main` | Permanent (optional for small teams; **recommended** once parallel backend + frontend work starts) | `feature/*`, `fix/*`, `docs/*` via PR | `main` via Release/Integration PR after full Phase 33.6 test matrix passes | **NO** (PR required) |
| **`feature/frontend`** | React/Vite UI, routing, state stores, Firestore client sync | Active stream (or short-lived `feature/frontend/<slug>`) | Synced from `develop` (or `main`) | `develop` (or `main`) via PR | Stream owner(s) only |
| **`feature/backend`** | `backend/` Express API, Firebase Admin SDK services, idempotency, audit middleware | Active stream (or short-lived `feature/backend/<slug>`) | Synced from `develop` (or `main`) | `develop` (or `main`) via PR | Stream owner(s) only |
| **`feature/testing`** | QA automation, Firestore Emulator security tests, E2E integration tests, CI workflow updates | Active stream (or short-lived `feature/testing/<slug>`) | Synced from `develop` (or `main`) | `develop` (or `main`) via PR | QA/Testing owner(s) only |
| **`feature/documentation`** | Governance packages, runbooks, architecture docs, SOPs (`docs/`) | Active stream (or short-lived `feature/documentation/<slug>`) | Synced from `develop` (or `main`) | `develop` (or `main`) via PR | Doc owner(s) only |

---

## 3. When to Use `develop` vs. Trunk-Based `main`

| Team Mode | Recommended Target Branch for Feature PRs | Rationale |
| :--- | :--- | :--- |
| **Option A — With `develop` (Recommended for 3+ concurrent workstations)** | Feature branches → `develop` → `main` | Keeps `main` strictly stable while frontend (`src/`), backend (`backend/`), and QA (`tests/`) integrate and verify cross-cutting changes together on `develop`. |
| **Option B — Direct to `main` via Short-Lived PRs (2 developers or sequential phases)** | Short-lived `feature/<stream>/<slug>` → `main` | Lower branch overhead while every change still passes CI + peer review before touching `main`. |

> [!TIP]
> **Avoid long-lived diverging stream branches.** Even when using `feature/frontend`, `feature/backend`, `feature/testing`, and `feature/documentation`, merge small vertical slices frequently (every 1–3 days) or branch per task (`feature/frontend/crm-filters`, `feature/backend/rate-limit-store`) so conflicts stay small and reviewable.

---

## 4. Sensitive-Path Ownership & Guardrails

Regardless of which feature branch a change starts on, changes touching high-risk paths require explicit cross-team review before merge:

| Protected Path(s) | Sensitivity Level | Mandatory Review Rule |
| :--- | :---: | :--- |
| `src/lib/commissionEngine.ts`, `src/lib/finance/moneyMath.ts` | **CRITICAL (Frozen)** | **DO NOT MODIFY** without signed `DEC-01` business approval + independent financial regression verification. |
| `backend/src/commission/*`, `backend/src/finance/*` | **CRITICAL** | Requires Backend Lead + Financial Integrity Reviewer + full Stage 15.3–15.5 Emulator suite pass. |
| `firestore.rules`, `database.rules.json`, `firestore.indexes.json` | **CRITICAL** | Requires Security Reviewer + `npm run lint:rules` + `npm run test:rules` (all Emulator cases green). |
| `firebase.json`, `.github/workflows/ci-cd.yml` | **HIGH** | Requires DevOps/Lead approval; must preserve Spark Free compliance and zero automatic production deploys. |
| `package.json`, `package-lock.json`, `backend/package.json`, `backend/package-lock.json` | **MEDIUM** | Requires install verification (`npm ci --legacy-peer-deps` / `cd backend; npm ci`) and lockfile consistency check. |

---

## 5. Recommended GitHub Branch Protection Settings (Manual Admin Setup)

Once the team approves the branch strategy, configure GitHub **Settings → Branches → Branch protection rules** for `main` (and `develop` if created):

1. **Require a pull request before merging** (minimum `1` approving review; `2` recommended for security/financial paths).
2. **Dismiss stale pull request approvals when new commits are pushed.**
3. **Require status checks to pass before merging** (GitHub Actions CI checks from `.github/workflows/ci-cd.yml`).
4. **Require branches to be up to date before merging.**
5. **Do not allow bypassing the above settings** (recommended once team workflow stabilizes).
6. **Disallow force pushes** (`allow_force_pushes: false`).
7. **Disallow branch deletions** (`allow_deletions: false`).

---

## 6. Deferred Branch Creation Commands (DO NOT RUN WITHOUT AUTHORIZATION)

After explicit team authorization, the repository maintainer may initialize the approved branches from a verified, clean `main` (`6841542` or newer):

```powershell
# Ensure local main is clean and up to date first
git status
git fetch origin
git merge --ff-only origin/main

# Optional: create develop and stream branches ONLY after explicit approval
git checkout -b develop main
git push -u origin develop

# Example feature branches created from develop (or main if develop is omitted)
git checkout -b feature/frontend develop
git checkout -b feature/backend develop
git checkout -b feature/testing develop
git checkout -b feature/documentation develop
```

> [!IMPORTANT]
> **Status:** None of the commands above have been executed in Phase 33. Creating or pushing any branch requires explicit user authorization.
