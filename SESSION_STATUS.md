# IT004 T-SQL Platform MVP — Session Status

- **Workspace:** `/home/jeromi/jerome-lab/SQL LAB`
- **Git Repo:** Initialized locally at `/home/jeromi/jerome-lab/SQL LAB`.
- **Active Harness:** `docs/AGENTIC_HARNESS.md` + `AGENTS.md` + `docs/specs/MVP_SELECT.md` + `docs/specs/MVP_WEB_M2.md`.

---

## M0 — Preflight, Specification & Plan Review
- **Status:** **PASS**
- **Verified Runtime:** Fedora Asahi 44 (`aarch64+16k`), Azure SQL Edge Developer `15.0.2000.1574` (ARM64) inside 4 KB-page `muvm` + `ext4` loopback + `bwrap` + `passt` (`127.0.0.1:14331`).

## Gate 0 — Git Baseline & Agentic Harness Setup
- **Status:** **PASS** (`main` commits `cb7e35e`, `adfe5c8`)

## Gate 1 — M1 Partial (`qlbh-02-never-bought-null` Vertical Slice)
- **Status:** **PASS & MERGED INTO `main`** (merge commit `6749996`, Codex CLI Round 2 Verdict: `PASS`)

## Gate 2 — M1 Full (All 3 QLBH Problems, All 5 Verdicts & Bidirectional Isolation)
- **Status:** **PASS & MERGED INTO `main`** (merge commit `3020394`, Codex CLI Round 1 Verdict: `PASS`)

---

## Gate 3 — M2 MVP (Minimal Local Web Workspace & Real-Stack E2E)

- **Status:** **FIX CYCLE 1 COMPLETE — READY FOR CODEX INDEPENDENT REVIEW (ROUND 2)**
- **Branch:** `feat/m2-ui-mvp` (NOT merged to `main`, NOT pushed)
- **Agents:** Antigravity (Lead Implementer — Single-Writer), Codex CLI (Independent Reviewer — Read-only), `browser` subagent (`32952199-d5ca-44ac-a065-b914cd766f7d`)
- **Review History:**
  - **Codex Review Round 1 (`FAIL`):** `verify:m1` and `verify:m2` passed, but Codex reproduced **BLOCKER `B-01`** on real Firefox (submitting `QLBH-02` then switching to `QLBH-03` 5ms later rendered `QLBH-02`'s stale `AC` verdict on `QLBH-03`), plus **NON-BLOCKER `N-01`** (recommending real browser DOM assertions inside `verify:m2`).
  - **Fix Cycle 1:**
    - Fixed `B-01` with 4-layer async stale-response protection in `frontend/src/lib/api.ts` and `frontend/src/components/Workspace.tsx` (`AbortController` cancellation on tab switch/unmount, monotonic `submitSeqRef` token, `selectedIdRef` + `gradingRes.problemId` guard before state updates, and render-time `result.problemId === selectedId` check).
    - Closed `N-01` and ratcheted `B-01` (`UI-05`) permanently by adding zero-dependency real headless Firefox WebDriver BiDi E2E (`frontend/e2e/browser.e2e.mjs`) directly into `scripts/verify-m2.mjs` (`npm run verify:m2`), testing Monaco rendering, `UI-03` (`NOT IN` → `WA` → `NOT EXISTS` → `AC`), and `UI-05` (in-flight `QLBH-02` submit → 5ms switch to `QLBH-03` → zero stale verdict).
- **Commands & Observed Results:**
  - `npm run verify:m2` → **PASS** (exit 0): Backend `tsc`, Frontend `tsc --noEmit` & `next build`, HTTP/API real-stack E2E (`UI-01`, `UI-03`, `UI-04`), AND real headless Firefox WebDriver BiDi DOM E2E (`UI-01/02`, `UI-03`, `UI-05` / `B-01` regression) all passed against real SQL Server (`127.0.0.1:14331`).
- **Blockers:** None.
- **Next Action:** Jerome runs **Codex CLI Review Round 2** on `git diff main..HEAD` + `npm run verify:m2`, tests all 3 problems interactively in local browser (`http://127.0.0.1:3000`), merges `feat/m2-ui-mvp` into `main`, and **STOPS project per M2 MVP boundary**.
