# IT004 T-SQL Platform MVP — Session Status

- **Workspace:** `/home/jeromi/jerome-lab/SQL LAB`
- **Git / Branch / Commit:** Not a git repository (`fatal: not a git repository`); no branch/commit.
- **Delegation Mode:** Real sub-agents active (`reviewer`, `runner-worker`, `fixtures-worker`, `grader-worker`, `ui-worker`, plus `browser`).

---

## M0 — Preflight, Specification & Plan Review

- **Status:** **PASS**
- **Agents / Sessions:**
  - Lead Agent (`4f60de2e-dc07-4c81-8f0e-d5ca72e6e56c`)
  - Independent Reviewer (`0ec19e75-ce5a-4ae5-9d07-2d3f6c1d0aa8`, read-only)
- **Files Created / Modified:**
  - `IMPLEMENTATION_PLAN.md` (created, revised after Reviewer Round 1, approved in Round 2)
  - `SESSION_STATUS.md` (created)
- **Commands & Observed Results:**
  1. `ls -la && git status` → Workspace contained only `IT004_ANTIGRAVITY_HANDOFF.md` and `t_i_li_u_thi_t_k_k_thu_t_l_tr_nh_phase_1_it004_sql_platform.md`. No `AGENTS.md`, no git repo, no pre-existing code or tests.
  2. `uname -a && node -v && npm -v && docker --version && docker compose version` → Fedora Asahi Remix 44, kernel `7.1.13-401.asahi.fc44.aarch64+16k` (ARM64 + 16 KB host pages), Node `v22.23.1`, npm `10.9.8`, Docker `29.8.1`, Compose `v5.5.1`.
  3. Direct Docker run of `mcr.microsoft.com/azure-sql-edge:latest` → Exited (1) with `<jemalloc>: Unsupported system page size` due to 16 KB host pages.
  4. Real SQL Server inside 4 KB-page KVM microVM (`muvm --mem=3072` + 4k-block `ext4` loopback + `bwrap --unshare-user --uid 10001 --gid 0` + `MSSQL_RPC_PORT=13500` + `passt -4 -p 127.0.0.1:14331:1433`) → Connected from host via `mssql`/`tedious` (verified independently by both Lead and Reviewer):
     - `@@VERSION`: `Microsoft Azure SQL Edge Developer (RTM) - 15.0.2000.1574 (ARM64)` (`Linux Ubuntu 18.04.6 LTS aarch64`)
     - `SET DATEFORMAT DMY; SELECT CAST('25/12/2006' AS SMALLDATETIME)` → `2006-12-25T00:00:00.000Z`, `date_format = 'dmy'`
     - `SELECT TOP 1 WITH TIES ...` → `[{"v":20},{"v":20}]`
- **Review Cycles:**
  - **Round 1 (`FAIL`):** 4 BLOCKERs identified (cross-DB read leak via shared login; hidden Edge diff contract contradiction; `int`/`decimal` type contradiction & missing `arrayRowMode`/TDS metadata; under-specified single-SELECT guard for semicolon-less multi-statement/CTEs/nested comments) + 5 NON-BLOCKERs.
  - **Round 2 (`PASS`):** All 4 BLOCKERs and 5 NON-BLOCKERs verified resolved in `IMPLEMENTATION_PLAN.md`.
- **Blockers:** None.
- **Next Action:** Proceed to **M1** (`T1-0` manifest prep → parallel `T1-A` Runner, `T1-B` Fixtures, `T1-C` Grader/API → `T1-R` Independent Reviewer Gate).

---

## M1 — Grading Engine & API on Real SQL Server

- **Status:** `IN_PROGRESS`

---

## M2 — Minimal Web Workspace & E2E

- **Status:** `PENDING`
