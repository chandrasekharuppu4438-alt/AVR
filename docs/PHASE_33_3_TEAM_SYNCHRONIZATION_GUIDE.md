# PHASE 33.3 — TEAM SYNCHRONIZATION GUIDE

**Project:** AJA Real Estate (`ajarealventures`)  
**Repository:** `AVR` (`https://github.com/chandrasekharuppu4438-alt/AVR.git`)  
**Phase:** Phase 33 — Team GitHub Synchronization & Collaborative Development  
**Safety Guarantee:** Strictly non-destructive procedures only. Zero force-pushes, zero `git reset --hard`, zero `git clean`, zero history rewrites.

---

## 1. Verified Synchronization State (Current Workstation)

Inspected via read-only Git commands (`git status -sb`, `git rev-parse HEAD`, `git ls-remote --heads origin`):

| Check | Result |
| :--- | :--- |
| **Local `main` HEAD** | `684154202b9d47c91e42f31c44eae67606acfec5` (`6841542`) |
| **Remote `origin/main` HEAD** | `684154202b9d47c91e42f31c44eae67606acfec5` (`6841542`) |
| **Ahead / Behind Count** | `0 ahead, 0 behind` |
| **Synchronization Verdict** | **UP TO DATE** (no pull, merge, or reconciliation required right now) |
| **Local Tracked Modifications** | `0` |
| **Local Untracked Files (pre-Phase 33)** | `1` (`docs/Untitled-1.txt` — preserved untouched) |

---

## 2. Mandatory Pre-Synchronization Safety Checklist (Every Developer Machine)

Before running `git pull` or `git merge` on **any** workstation, execute these read-only checks first:

```powershell
# 1. Confirm you are inside the AVR repository root
git rev-parse --show-toplevel

# 2. Check current branch, tracking status, and uncommitted changes
git status

# 3. Inspect remote URL (verify no credentials are embedded)
git remote -v

# 4. Fetch latest remote metadata WITHOUT changing local files or branches
git fetch origin

# 5. Compare local HEAD against origin/main (left = local-only commits, right = remote-only commits)
git rev-list --left-right --count HEAD...origin/main
```

### Interpreting `git rev-list --left-right --count HEAD...origin/main`

| Output (`LOCAL  REMOTE`) | Meaning | Allowed Action |
| :--- | :--- | :--- |
| `0  0` | **Up to date** | No sync needed. |
| `0  N` (e.g., `0  3`) | **Behind remote** (fast-forward safe) | Protect any local uncommitted changes, then run fast-forward merge (Section 4). |
| `M  0` (e.g., `2  0`) | **Ahead of remote** | Do **not** pull-overwrite; verify tests and push to your feature branch (or PR to `main`). |
| `M  N` (both `> 0`) | **Diverged** | **STOP.** Follow the non-destructive reconciliation plan in Section 5. |

---

## 3. Protecting Uncommitted Local Work Before Sync

If `git status` shows modified, staged, or untracked files:

### Option A — Save on a Dedicated Feature Branch (Preferred for multi-file work)
```powershell
git checkout -b feature/<stream>/<short-description>
git status
# Review every file before staging; NEVER stage .env*, keys, or credentials
git add <specific-files>
git commit -m "wip(<scope>): checkpoint local changes before sync"
```

### Option B — Temporarily Stash Work Including Untracked Files (Preferred for quick sync)
```powershell
git stash push -u -m "pre-sync-backup-$(Get-Date -Format yyyyMMdd-HHmm)"
git stash list
```
After synchronization completes cleanly, restore stashed work safely with:
```powershell
git stash pop
```
*(If a conflict occurs during `git stash pop`, Git retains the stash entry so nothing is lost; resolve conflicts calmly using `PHASE_33_7_CONFLICT_RESOLUTION_GUIDE.md`.)*

---

## 4. Exact Safe Fast-Forward Synchronization Command (When Behind Remote `0  N`)

When `git status` is clean (or work is safely stashed/branched) and `git rev-list --left-right --count HEAD...origin/main` shows `0  N`:

```powershell
# Step 1: Fetch remote updates (read-only to working tree)
git fetch origin

# Step 2: Advance local main ONLY if a clean fast-forward is possible
git merge --ff-only origin/main
```

Equivalent single-step alternative (safe because `--ff-only` aborts if history has diverged):
```powershell
git pull --ff-only origin main
```

### Expected Effect
- Moves local `main` pointer directly forward to `origin/main` without creating a merge commit and without rewriting history.
- If local `main` has diverged, Git **refuses** the update (`fatal: Not possible to fast-forward, aborting`), protecting all local commits.
- Verify afterwards:
  ```powershell
  git status
  git log -5 --oneline
  ```

---

## 5. Non-Destructive Reconciliation Plan (When History Has Diverged `M  N`)

If a developer committed directly to local `main` while another teammate pushed commits to `origin/main` (`M > 0` and `N > 0`):

**STOP.** Never run `git push --force`, `git reset --hard`, or `git rebase` on commits already shared with others. Follow this exact non-destructive recovery sequence:

```powershell
# Step 1: Create a permanent local safety backup branch at your current HEAD
git branch backup/local-main-before-sync

# Step 2: Inspect the exact divergence before touching anything
git log --oneline --graph --decorate --all -20

# Step 3: Move your local-only commits onto a clean feature branch
git checkout -b feature/<stream>/<your-topic>

# Step 4: Inspect differences against origin/main
git diff --stat origin/main...HEAD

# Step 5: Merge origin/main INTO your feature branch (non-destructive; preserves full history)
git fetch origin
git merge origin/main
```

If conflicts appear during Step 5:
1. Do **not** guess resolutions on another teammate's files or financial/security files.
2. Follow `PHASE_33_7_CONFLICT_RESOLUTION_GUIDE.md`.
3. Run the required Phase 33.6 verification checks before pushing your feature branch and opening a Pull Request on GitHub.

Once your feature branch is safely created and verified (and your backup branch `backup/local-main-before-sync` still exists), align local `main` with `origin/main` via a clean checkout/fast-forward only after confirming all local-only commits exist on your feature branch.

---

## 6. Post-Synchronization Verification Checklist (Every Team Machine)

After any team member pulls new commits from `origin/main`:

1. Confirm `git status` and `git log -1 --oneline` match the expected team commit SHA.
2. Check if `package.json` or `package-lock.json` changed → if so, re-run `npm ci --legacy-peer-deps` (or `npm install --legacy-peer-deps`).
3. Check if `backend/package.json` or `backend/package-lock.json` changed (or if `backend/node_modules` is missing) → run `cd backend; npm ci` (or `npm install`).
4. Check if `.env.example` or `backend/.env.example` gained new keys → update your local git-ignored `.env.local` / `backend/.env` without committing them.
5. Verify financial integrity files remain untouched (`git diff -- src/lib/commissionEngine.ts src/lib/finance/moneyMath.ts`).

---

## 7. Strictly Prohibited Synchronization Commands

| Command | Why Prohibited |
| :--- | :--- |
| `git push --force` / `git push -f` | Can permanently erase teammates' commits on GitHub. |
| `git reset --hard` | Permanently discards uncommitted local edits without recovery. |
| `git clean -fd` / `git clean -fdx` | Permanently deletes untracked local files (including `.env.local`, drafts, or docs). |
| `git checkout -- .` / `git restore .` (blindly) | Silently destroys local working-tree modifications. |
| `git rebase` on pushed/shared branches | Rewrites shared commit SHAs and causes team-wide divergence. |
