# IT004 T-SQL Platform MVP — Session Status

- **Workspace:** `/home/jeromi/jerome-lab/SQL LAB`
- **Git Repo:** Initialized locally at `/home/jeromi/jerome-lab/SQL LAB`.
- **Active Harness:** `docs/AGENTIC_HARNESS.md` + `AGENTS.md` + `docs/specs/MVP_SELECT.md` (Repo-First, Single-Writer on `feat/*`, Independent Review via Codex CLI, Gatekeeper Jerome).

---

## M0 — Preflight, Specification & Plan Review

- **Status:** **PASS**
- **Verified Runtime:** Fedora Asahi 44 (`aarch64+16k`), Azure SQL Edge Developer `15.0.2000.1574` (ARM64) inside 4 KB-page `muvm` + `ext4` loopback + `bwrap` + `passt` (`127.0.0.1:14331`).

---

## Gate 0 — Git Baseline & Agentic Harness Setup

- **Status:** **PASS** (`main` commits `cb7e35e`, `adfe5c8`)

---

## Gate 1 — M1 Partial (`qlbh-02-never-bought-null` Vertical Slice)

- **Status:** **PASS & MERGED INTO `main`** (merge commit `6749996`, Codex CLI Round 2 Verdict: `PASS`, Jerome Comprehension Gate completed)

---

## Gate 2 — M1 Full (All 3 QLBH Problems, All 5 Verdicts & Bidirectional Isolation)

- **Status:** **READY FOR CODEX INDEPENDENT REVIEW** (Implementer checks **PASS**)
- **Branch:** `feat/m1-full` (NOT merged to `main`, NOT pushed)
- **Agent:** Antigravity (Lead Implementer — Single-Writer)
- **Key Deliverables:**
  - Expanded `docs/specs/MVP_SELECT.md` with Gate 2 acceptance Test IDs (`DATE-01..03`, `TIES-01..02`, `VERDICT-01..04`, `SEC-02`, `API-01..02`).
  - Expanded `fixtures/v1/{ORACLE_NOTES.md,problems.v1.json,corpus.v1.json}` with hand-verified oracles and test corpora for all 3 QLBH practice problems (`qlbh-01-date-order`, `qlbh-02-never-bought-null`, `qlbh-03-max-ties`).
  - Fixed real bug caught by `TIES-02`: allowed `SELECT TOP N WITH TIES` in `backend/src/runner/sql-guard.ts` and ratcheted it into `backend/test/unit/sql-guard.spec.ts`.
  - Added optional `@Optional() @Inject(RUNTIME_CONFIG_OVERRIDE)` + `edgeSqlPort` in `backend/src/runner/sql-runner.service.ts` and `backend/src/config/env.ts` so `VERDICT-03` (Standard & Edge-only real SQL Server `TIMEOUT`) and `VERDICT-04` (Standard & Edge-only real TCP `SYSTEM_ERROR` 503) run with zero mocks.
  - Added Codex Gate 1 non-blocker exact-message assertions to `NULL-03` (`m1-partial.integration.spec.ts`).
  - Added `backend/test/integration/m1-full.integration.spec.ts` (11 real SQL Server integration tests) and updated `scripts/verify-m1.mjs`.
- **Commands & Observed Results (from clean re-seed):**
  - `npm run db:seed` → cleanly recreated & seeded `IT004_QLBH_STD` (`KHACHHANG=5, HOADON=7, NULL_MAKH=0`) and `IT004_QLBH_EDGE` (`KHACHHANG=6, HOADON=10, NULL_MAKH=1`).
  - `npm run verify:m1` → **PASS** (exit 0): TypeScript build clean, **12/12** unit tests passed, **15/15** real SQL Server integration tests passed (`NULL-01..03`, `SEC-01`, `DATE-01..03`, `TIES-01..02`, `VERDICT-01..04`, `SEC-02`, `API-01..02`).
- **Blockers:** None.
- **Next Action:** Jerome runs **Codex CLI Independent Review** on `git diff main..HEAD` + `npm run verify:m1`, completes Comprehension Gate, and merges `feat/m1-full` into `main` to close **M1 PASS** and unlock **Gate 3 (M2 Web UI)**.

---

## Gate 3 — M2 MVP (Minimal Web Workspace & Real E2E)
- **Status:** `PENDING`
