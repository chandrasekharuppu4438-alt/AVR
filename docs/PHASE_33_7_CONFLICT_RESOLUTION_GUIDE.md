# PHASE 33.7 — CONFLICT RESOLUTION GUIDE

**Project:** AJA Real Estate (`ajarealventures`)  
**Repository:** `AVR`  
**Phase:** Phase 33 — Team GitHub Synchronization & Collaborative Development  
**Core Rule:** Never lose work, never guess on security/financial logic, never force-push or rewrite shared history.

---

## 1. Golden Rules Before Touching Any Merge Conflict

1. **Never panic and never run `git reset --hard` or `git clean`.**
2. **Create a safety backup branch first** so you can always inspect or return to your exact pre-merge state:
   ```powershell
   git branch backup/pre-merge-$(Get-Date -Format yyyyMMdd-HHmm)
   ```
3. **Never resolve conflicts directly on `main`.** Always merge `origin/main` (or `origin/develop`) **into your feature branch**, resolve, test, and open a PR.
4. **If a conflict involves business logic, security rules, or another developer's active module, STOP and coordinate with the file owner** before completing the merge.
5. **Abort safely at any point** if the conflict is unexpectedly complex:
   ```powershell
   git merge --abort
   ```
   *(Restores your working tree cleanly to the state immediately before `git merge`.)*

---

## 2. Step-by-Step Non-Destructive Conflict Resolution Workflow

```powershell
# Step 1: Ensure working tree is clean on your feature branch
git status

# Step 2: Create a local backup pointer before merging
git branch backup/pre-merge-checkpoint

# Step 3: Fetch latest remote state and merge target branch into your feature branch
git fetch origin
git merge origin/main

# Step 4: If conflicts occur, list all conflicted files first
git status --short
git diff --name-only --diff-filter=U
```

For each conflicted file:
1. Open the file and inspect all conflict markers (`<<<<<<< HEAD`, `=======`, `>>>>>>> origin/main`).
2. Inspect both sides' commit context before editing:
   ```powershell
   git log -p -n 3 HEAD -- <conflicted-file>
   git log -p -n 3 origin/main -- <conflicted-file>
   ```
3. Combine changes faithfully (preserving both features/fixes where applicable) and remove **all** conflict markers (`<<<<<<<`, `=======`, `>>>>>>>`).
4. Verify no stray markers remain across the repository:
   ```powershell
   git diff --check
   ```
5. Stage the resolved file:
   ```powershell
   git add <conflicted-file>
   ```
6. **Before finalizing the merge commit, run all required verification commands** (TypeScript, ESLint, unit tests, emulator tests, build — see `PHASE_33_6_INTEGRATION_TEST_READINESS.md`).
7. Complete the merge commit:
   ```powershell
   git commit
   ```
8. Push your feature branch normally (never `--force`) and request peer review on the PR.

---

## 3. High-Risk Shared File Resolution Playbook

### 3.1 Frozen Financial Engine Files (STOP & ESCALATE)
- **Paths:** `src/lib/commissionEngine.ts`, `src/lib/finance/moneyMath.ts`, `backend/src/commission/*`, `backend/src/finance/*`
- **Policy:** These files are **frozen** unless governed by a signed `DEC-01` approval.
- **Action:** **STOP immediately.** Do not manually edit to clear markers. Run `git merge --abort`, notify the Lead & Financial Integrity Reviewer, and resolve only with explicit authorization + full financial regression proof (CC = `0%`, 5 rate tiers, differential formula, proportional partial collections, zero recruitment-only payouts).

### 3.2 Firestore Security Rules & Indexes (HIGH SECURITY RISK)
- **Paths:** `firestore.rules`, `database.rules.json`, `firestore.indexes.json`
- **Rules:**
  - Never weaken a rule, add permissive fallbacks (`if true`), or bypass conjunctive scope checks (`orgUnitId` + `seniorManagementUid`, `teamId` + `managerUid`) just to resolve a conflict.
  - Keep `database.rules.json` strictly `".read": false, ".write": false`.
  - Keep Firestore rules within the AST expression budget (`EXPR_LIMIT_HITS = 0`).
- **Mandatory Post-Resolution Gate:**
  ```powershell
  npm.cmd run lint:rules
  npm.cmd run test:rules
  ```

### 3.3 Package Manifests & Lockfiles
- **Paths:** `package.json`, `package-lock.json`, `backend/package.json`, `backend/package-lock.json`
- **Action:**
  1. Resolve `package.json` (or `backend/package.json`) carefully by hand, preserving pinned versions (especially `firebase-tools@13.35.1` for Java 21 LTS compatibility and React/Vite dependencies).
  2. **Never hand-edit `package-lock.json` conflict markers.** Instead, regenerate cleanly from the resolved `package.json`:
     - Root: `npm.cmd install --legacy-peer-deps`
     - Backend: `Set-Location .\backend; npm.cmd install; Set-Location ..`
  3. Verify clean install and tests pass.

### 3.4 Shared Frontend Entry & Context Files
- **Paths:** `src/App.tsx`, `src/context/AjaContext.tsx`, `src/context/FirebaseAuthContext.tsx`, `src/lib/roleAuthorization.ts`, `src/lib/orgFirestoreSync.ts`
- **Action:**
  - Preserve **Option A** RBAC separation (authenticated users use trusted Firestore roles + verified active workspace membership; Chairman read-only preview only; no browser-side self-promotion).
  - Preserve **Path A** public isolation flag behavior (`tests/phase30Integration.test.ts`).
  - Run `npm.cmd run lint`, all 24 root tests, and `npm.cmd run build`.

### 3.5 Environment Templates (`.env.example`, `backend/.env.example`)
- **Action:** Keep the union of all documented placeholder keys from both branches.
- **Verify:** Zero real API keys, tokens, passwords, or service-account paths were pasted into either template. Keep `VITE_FIREBASE_DATABASE_URL=` and `VITE_FIREBASE_STORAGE_BUCKET=` empty (Spark Free compliance).

### 3.6 Line-Ending-Only Conflicts (CRLF vs. LF)
- **Cause:** Windows (`core.autocrlf=true`) vs. macOS/Linux without `.gitattributes`.
- **Action:** Inspect with `git diff -w` (ignore whitespace) to verify whether real content differs or only line endings changed. Preserve real code changes from both sides cleanly. In a future authorized housekeeping PR, add `.gitattributes` to eliminate recurring line-ending noise.

---

## 4. Mandatory Stop Conditions During Conflict Resolution

Stop immediately and escalate to the repository maintainer if any of the following occurs:
- Conflict touches `commissionEngine.ts`, `moneyMath.ts`, or financial calculation logic.
- Conflict touches `firestore.rules` authorization predicates or `roleAuthorization.ts` and intent is unclear.
- Resolving the conflict would discard another teammate's verified commit.
- A secret, `.env*` file, or service-account JSON file appears in a conflict or diff.
- Anyone suggests running `git push --force`, `git reset --hard`, or rewriting `main` history.

---

## 5. Post-Resolution Verification Checklist

Before pushing the resolved feature branch:
- [ ] `git diff --check` outputs zero conflict markers or whitespace errors.
- [ ] `git status` shows zero unintended or secret files staged.
- [ ] `git diff -- src/lib/commissionEngine.ts src/lib/finance/moneyMath.ts` is empty.
- [ ] All applicable tests from `PHASE_33_6_INTEGRATION_TEST_READINESS.md` executed and passed.
- [ ] Safety backup branch (`backup/pre-merge-*`) may be kept locally until the PR is merged and verified, then deleted locally only after confirmation (`git branch -d backup/...`).
