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

- **Status:** **READY FOR CODEX INDEPENDENT REVIEW & JEROME BROWSER WALKTHROUGH** (Implementer checks **PASS**)
- **Branch:** `feat/m2-ui-mvp` (NOT merged to `main`, NOT pushed)
- **Agent:** Antigravity (Lead Implementer — Single-Writer) + `browser` subagent (`32952199-d5ca-44ac-a065-b914cd766f7d`)
- **Key Deliverables:**
  - Spec: `docs/specs/MVP_WEB_M2.md` (`UI-01..04`)
  - Frontend Workspace (`frontend/`): Next.js 15 (TypeScript) + Tailwind CSS + locally bundled Monaco T-SQL Editor (`monaco-editor` + `@monaco-editor/react`, zero CDN dependency), runtime `/api/[...path]` proxy to real NestJS backend (`IT004_API_ORIGIN`), 3-problem switcher, tabular QLBH 5-table schema + live Standard sample rows (`SchemaPreview.tsx`), Monaco editor (`SqlEditor.tsx`), non-leaking Standard/Edge verdict & diff cards (`GradingResult.tsx`), stateless `localStorage` draft persistence (`Workspace.tsx`). Zero mocked frontend fixtures, zero M3–M6 scope creep.
  - Real-Stack E2E & Harness: `frontend/e2e/workspace.e2e.mjs`, `scripts/verify-m2.mjs` (`npm run verify:m2`).
  - Documentation: `README.md` (prerequisites, `.env` setup, `db:start`/`db:seed`, `verify:m1`/`verify:m2`, local dev startup, step-by-step `QLBH-02` web demo reproduction, and documented deviations from Phase 1 design doc).
- **Commands & Observed Results:**
  - `npm run verify:m1` → **PASS** (exit 0): TypeScript build clean, 12/12 unit tests + 15/15 real SQL Server integration tests passed (zero regression).
  - `npm run verify:m2` → **PASS** (exit 0): Backend `tsc`, Frontend `tsc --noEmit` & `next build`, real Backend (`127.0.0.1:3101`) + real Frontend (`127.0.0.1:3100`) + real-stack E2E (`UI-01`, `UI-03`, `UI-04`) all passed.
  - Live Browser Walkthrough (`http://127.0.0.1:3000`, `browser` subagent `32952199-d5ca-44ac-a065-b914cd766f7d`, host-verified origin `http://127.0.0.1:3000`): confirmed SQL Server `15.0.2000.1574 · Connected`, 3 problem tabs, live Standard sample rows (`KH01..KH05`, no `KH06`), Monaco T-SQL Editor (0 uncaught console errors), and full `QLBH-02` web demo (`NOT IN` → Overall `WA`, Standard `AC`, Edge `WA` without leaking hidden rows → edit to `NOT EXISTS` → resubmit → Overall `AC`, Standard `AC`, Edge `AC`).
- **Blockers:** None.
- **Next Action:** Jerome runs **Codex CLI Independent Review** on `git diff main..HEAD` + `npm run verify:m2`, tests all 3 problems interactively in local browser (`http://127.0.0.1:3000`), merges `feat/m2-ui-mvp` into `main`, and **STOPS project per M2 MVP boundary** (do NOT start M3–M6).
