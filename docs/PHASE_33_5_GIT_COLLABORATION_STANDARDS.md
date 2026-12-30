# PHASE 33.5 — GIT COLLABORATION STANDARDS

**Project:** AJA Real Estate (`ajarealventures`)  
**Repository:** `AVR`  
**Phase:** Phase 33 — Team GitHub Synchronization & Collaborative Development

---

## 1. Branch Naming Conventions

All new branches (once authorized under `PHASE_33_2_BRANCH_STRATEGY.md`) must follow lowercase, kebab-case naming:

| Pattern | Use Case | Examples |
| :--- | :--- | :--- |
| `main` | Protected stable baseline | `main` |
| `develop` | Optional shared integration branch | `develop` |
| `feature/<stream>` | Approved team stream branch | `feature/frontend`, `feature/backend`, `feature/testing`, `feature/documentation` |
| `feature/<stream>/<topic>` | Scoped short-lived task branch (preferred for PRs) | `feature/frontend/crm-scope-banner`, `feature/backend/redis-rate-limit` |
| `fix/<scope>/<topic>` | Bug fix branch | `fix/ci/backend-test-matrix`, `fix/frontend/booking-validation` |
| `hotfix/<topic>` | Urgent regression fix from `main` | `hotfix/rules-expression-budget` |
| `backup/<topic>` | Local-only safety checkpoint (never pushed to `origin` unless agreed) | `backup/local-main-before-sync` |

Rules:
- Never use spaces, uppercase letters, or special characters other than `/` and `-`.
- Never commit secrets, customer names, or credentials in branch names.

---

## 2. Commit Message Conventions (Conventional Commits)

Format:
```text
<type>(<scope>): <concise imperative summary (<= 72 chars)>

[optional body explaining WHY, impact on security/finance, and test evidence]
```

Allowed `<type>` values:
- `feat`: New user-facing or backend capability
- `fix`: Bug fix or CI/build fix
- `security`: Security rules, RBAC, audit log, or secret-hygiene hardening
- `test`: New or expanded unit, emulator, or E2E tests
- `docs`: Governance, runbooks, architecture, or developer setup documentation
- `ci`: GitHub Actions workflow or tooling adjustments
- `refactor`: Structural code change with zero behavior or financial formula change
- `chore`: Maintenance, lockfile sync, or non-functional housekeeping

Recommended `<scope>` values: `frontend`, `backend`, `rules`, `auth`, `crm`, `booking`, `finance`, `governance`, `ci`, `docs`, `config`.

Examples matching repository history (`6841542`, `cdc7bdc`, `2ea046d`):
- `fix(ci): avoid false-positive secret hygiene match on DevOpsContext regex`
- `fix(ci): exclude backend workspace from root tsconfig.json`
- `security(rules): tighten manager conjunctive scope predicate`
- `docs(phase-33): add team synchronization and collaboration standards`

---

## 3. Pull Request (PR) Requirements

Every change targeting `develop` or `main` must go through a GitHub Pull Request containing:
1. **Clear Scope & Motivation:** What changed and which Phase / Task / Issue it fulfills.
2. **Affected Workspaces:** Explicitly check `[x] Frontend (root)`, `[x] Backend (backend/)`, `[x] Firestore Rules / Indexes`, `[x] Docs Only`.
3. **Financial Integrity Declaration:** Confirm `src/lib/commissionEngine.ts` and `src/lib/finance/moneyMath.ts` are untouched (or attach signed `DEC-01` approval if ever modified in a future governance-approved phase).
4. **Security & Spark Declaration:** Confirm zero public Firestore/RTDB rules, zero Firebase Storage initialization, Spark Free compatibility, and zero leaked secrets.
5. **Actual Test Evidence:** Paste the **exact commands executed** and their **actual pass/fail counts** (never write "tests pass" without running them).
6. **Small, Focused Diffs:** Prefer focused PRs under ~400 changed code lines (excluding lockfiles and governance markdown) so reviewers can audit thoroughly.

---

## 4. Code Review Rules

| Change Category | Minimum Approvals | Required Reviewer Role(s) |
| :--- | :---: | :--- |
| Documentation only (`docs/**`) | `1` | Peer developer or Project Lead |
| Standard frontend or backend feature | `1` | Peer developer from relevant stream |
| Cross-cutting API / Firestore sync contract | `1–2` | Frontend + Backend reviewers |
| `firestore.rules`, `database.rules.json`, `src/lib/roleAuthorization.ts`, `backend/src/middleware/*` | `2` | Security Reviewer + Lead |
| `src/lib/commissionEngine.ts`, `src/lib/finance/moneyMath.ts`, `backend/src/commission/*`, `backend/src/finance/*` | `2` + Governance Gate | Financial Integrity Reviewer + Lead (+ signed `DEC-01` if business rules change) |
| `.github/workflows/*`, `firebase.json` | `1–2` | DevOps / Repo Maintainer |

Reviewers must verify:
- No hardcoded admin emails, no browser-side role escalation, no browser-side financial approvals.
- No untracked/accidental files, `.env*` files, or service-account JSON keys included.
- No silent weakening of TypeScript types, ESLint rules, or Firestore security rules.

---

## 5. Mandatory Pre-Merge Test Requirements

No PR may be merged into `develop` or `main` unless every applicable gate from `PHASE_33_6_INTEGRATION_TEST_READINESS.md` passes:
- **Docs-only PR:** Verify markdown links, zero secrets/PII, zero unintended code edits (`git diff --stat`).
- **Frontend PR:** `npm.cmd run lint`, `npm.cmd run build`, all 24 root non-emulator tests (`tsx --test ...`).
- **Backend PR:** `cd backend; npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`, plus `npm.cmd run test:emulator` when touching Firestore/financial handlers.
- **Rules / Security PR:** `npm.cmd run lint:rules`, `npm.cmd run test:rules` (Firestore Emulator), plus backend emulator tests if schema/paths changed.
- **Integration (`develop` → `main`) PR:** Full 10-step integration sequence documented in `PHASE_33_6_INTEGRATION_TEST_READINESS.md`.

---

## 6. Secret Protection & Hygiene Policy

1. **Never commit secrets or credential files**, including:
   - `.env`, `.env.local`, `.env.production`, `backend/.env`
   - Firebase Admin SDK service-account JSON files (`*firebase-adminsdk*.json`, `*service-account*.json`)
   - Private keys (`*.pem`, `*.key`, `*.p12`), API tokens, or GitHub PATs
   - Production customer PII, KYC scans, or identity numbers
2. **Pre-staging verification (mandatory before every `git commit`):**
   ```powershell
   git status
   git diff --cached --stat
   ```
   Never run blind `git add .` or `git add -A` when local config or scratch files exist; stage explicit paths (`git add <file>`).
3. **Recommended `.gitignore` Hardening (deferred for next authorized PR):**
   Current `.gitignore` already ignores `.env*` (preserving `.env.example`), `node_modules/`, `build/`, `dist/`, `coverage/`, and `*.log`. In a future authorized housekeeping PR, append explicit deny patterns for `*.pem`, `*.key`, `*firebase-adminsdk*.json`, and `*service-account*.json`, plus add a `.gitattributes` file to normalize line endings (`* text=auto eol=lf`).
4. **Incident Response if a Secret Is Ever Committed:**
   - **STOP** immediately and notify the repository maintainer.
   - **Rotate / revoke** the exposed key or credential first in Google Cloud / Firebase / GitHub Console (do not assume removing a commit hides a pushed secret).
   - Coordinate repository remediation with the maintainer before any further pushes.

---

## 7. Conflict Resolution Standards

- Resolve conflicts strictly inside your local feature branch (never directly on `main`).
- Always create a local backup branch (`git branch backup/<name>`) before resolving non-trivial conflicts.
- Never unilaterally discard a teammate's commit or silently edit protected financial/security logic to make a merge compile.
- Follow the full file-by-file runbook in `PHASE_33_7_CONFLICT_RESOLUTION_GUIDE.md`.

---

## 8. Safe, Non-Destructive Rollback Procedure

On shared branches (`main`, `develop`), **NEVER** roll back using `git reset --hard` or `git push --force`.

Always roll back using **`git revert`**, which creates a new forward commit preserving full auditability:

```powershell
# 1. Start from a clean, synchronized target branch
git fetch origin
git checkout -b fix/revert-<short-sha> origin/main

# 2. Create a clean revert commit (for a regular commit)
git revert <bad-commit-sha>

# For reverting a merge commit (keep mainline parent 1):
git revert -m 1 <bad-merge-sha>

# 3. Run verification checks (lint, tests, build)
# 4. Push revert branch and open an expedited PR to main
git push -u origin fix/revert-<short-sha>
```

> [!IMPORTANT]
> Preserving linear, non-rewritten Git history is essential for AJA Real Estate's compliance and financial audit trail.
