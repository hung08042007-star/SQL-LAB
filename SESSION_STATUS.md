# IT004 T-SQL Platform MVP — Session Status

- **Workspace:** `/home/jeromi/jerome-lab/SQL LAB`
- **Git Repo:** Initialized locally at `/home/jeromi/jerome-lab/SQL LAB` (isolated from any parent directory `.git`).
- **Active Harness:** `docs/AGENTIC_HARNESS.md` + `AGENTS.md` + `docs/specs/MVP_SELECT.md` (Repo-First, Single-Writer on `feat/*`, Independent Review via Codex CLI, Gatekeeper Jerome).

---

## M0 — Preflight, Specification & Plan Review

- **Status:** **PASS**
- **Agents / Sessions:** Lead Agent (`4f60de2e-dc07-4c81-8f0e-d5ca72e6e56c`), Independent Reviewer (`0ec19e75-ce5a-4ae5-9d07-2d3f6c1d0aa8`).
- **Verified Runtime:** Fedora Asahi 44 (`aarch64+16k`), Azure SQL Edge Developer `15.0.2000.1574` (ARM64) inside 4 KB-page `muvm` + `ext4` loopback + `bwrap` + `passt` (`127.0.0.1:14331`).

---

## Gate 0 — Git Baseline & Agentic Harness Setup

- **Status:** **PASS** (Gatekeeper verified by Jerome)
- **Commits on `main`:**
  - `cb7e35e`: M0 baseline & T1-0 manifests
  - `adfe5c8`: `AGENTS.md`, `docs/AGENTIC_HARNESS.md`, `docs/specs/MVP_SELECT.md`, `docs/skills/*`

---

## Gate 1 — M1 Partial (`qlbh-02-never-bought-null` Vertical Slice)

- **Status:** **READY FOR CODEX INDEPENDENT REVIEW** (Implementer checks **PASS**)
- **Branch:** `feat/m1-null-slice` (NOT merged to `main`, NOT pushed)
- **Agent:** Antigravity (Lead Implementer — Single-Writer)
- **Key Deliverables:**
  - Local SQL Server daemon manager: `scripts/sql-dev.sh` (`systemd-run --user` unit `it004-sql-dev.service`, zero secrets in argv/logs)
  - Verification harness: `scripts/verify-m1.mjs` (`npm run verify:m1`)
  - Versioned QLBH v1 fixtures & hand-verified oracles: `fixtures/v1/sql/{schema,seed-standard,seed-edge}.sql`, `fixtures/v1/{ORACLE_NOTES.md,problems.v1.json,corpus.v1.json}`
  - Backend NestJS slice: `backend/src/config/env.ts`, `backend/src/fixtures/*`, `backend/src/runner/{bootstrap,semaphore,sql-guard,sql-runner.service}.ts`, `backend/src/grader/{value-normalizer,result-comparator,grading.service}.ts`, `backend/src/api/{health,problems}.controller.ts`, `backend/src/{app.module,main}.ts`
  - Tests: `backend/test/unit/{sql-guard,result-comparator}.spec.ts` (12 tests) + `backend/test/integration/m1-partial.integration.spec.ts` (`NULL-01`, `NULL-02`, `NULL-03`, `SEC-01`)
- **Commands & Observed Results:**
  - `npm run db:start` → `SQL Server ready on 127.0.0.1:14331 ({"ver":"15.0.2000.1574","ed":"Azure SQL Edge Developer (64-bit)"})`
  - `npm run db:seed` → `IT004_QLBH_STD` (`KHACHHANG=5, HOADON=7, NULL_MAKH=0`, `it004_ro_std`) & `IT004_QLBH_EDGE` (`KHACHHANG=6, HOADON=10, NULL_MAKH=1`, `it004_ro_edge`)
  - `npm run verify:m1` → **PASS** (exit 0): TypeScript build clean, 12/12 unit tests passed, 4/4 real SQL Server integration tests (`NULL-01`, `NULL-02`, `NULL-03`, `SEC-01`) passed.
- **Blockers:** None.
- **Next Action:** Jerome runs **Codex CLI** independent review on `git diff main..HEAD` + `npm run verify:m1` (read-only), completes Comprehension Gate, and merges `feat/m1-null-slice` into `main`.

---

## Gate 2 — M1 Full (3 QLBH Problems, 5 Verdicts, Full Isolation)
- **Status:** `PENDING`

## Gate 3 — M2 MVP (Minimal Web Workspace & Real E2E)
- **Status:** `PENDING`
