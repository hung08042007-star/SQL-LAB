# IT004 T-SQL Platform MVP — Session Status

- **Workspace:** `/home/jeromi/jerome-lab/SQL LAB`
- **Git Repo:** Initialized locally at `/home/jeromi/jerome-lab/SQL LAB` (isolated from any parent directory `.git`).
- **Active Harness:** `docs/AGENTIC_HARNESS.md` + `AGENTS.md` + `docs/specs/MVP_SELECT.md` (Repo-First, Single-Writer on `feat/*`, Independent Review via Codex CLI, Gatekeeper Jerome).

---

## M0 — Preflight, Specification & Plan Review

- **Status:** **PASS**
- **Agents / Sessions:**
  - Lead Agent (`4f60de2e-dc07-4c81-8f0e-d5ca72e6e56c`)
  - Independent Reviewer (`0ec19e75-ce5a-4ae5-9d07-2d3f6c1d0aa8`, read-only)
- **Key Verified Evidence:**
  - Host: Fedora Linux Asahi Remix 44, `7.1.13-401.asahi.fc44.aarch64+16k` (ARM64 + 16 KB host pages), Node `v22.23.1`, npm `10.9.8`.
  - Real SQL Server verified via `muvm --mem=3072` + 4 KB-block `ext4` loopback + `bwrap` (`MSSQL_RPC_PORT=13500`) + `passt -4 -p 127.0.0.1:14331:1433`:
    - `@@VERSION`: `Microsoft Azure SQL Edge Developer (RTM) - 15.0.2000.1574 (ARM64)`
    - `SET DATEFORMAT DMY; SELECT CAST('25/12/2006' AS SMALLDATETIME)` → `2006-12-25T00:00:00.000Z`, `date_format = 'dmy'`
    - `SELECT TOP 1 WITH TIES ...` → returned all tied rows.
  - `IMPLEMENTATION_PLAN.md` passed Independent Review in Round 2 (all 4 BLOCKERs and 5 NON-BLOCKERs resolved).
- **Note:** Ephemeral M0 preflight `muvm` process stopped on server restart; repeatable `scripts/sql-dev.sh` will be created in Gate 1.

---

## Gate 0 — Git Baseline & Agentic Harness Setup

- **Status:** **PASS (Pending Gatekeeper Inspection by Jerome)**
- **Agent:** Antigravity (Lead Implementer)
- **Files Created / Updated:**
  - `.gitignore` (hardened for Node/NestJS/Next.js/secrets/runtime data)
  - `AGENTS.md` (shared rules, 6 Non-Negotiable Invariants, roles, 4-part Comprehension Gate)
  - `docs/AGENTIC_HARNESS.md` (copied from `/home/jeromi/Downloads/it004_agentic_harness.md` for Repo-First)
  - `docs/specs/MVP_SELECT.md` (Gate 1 spec with `NULL-01`, `NULL-02`, `NULL-03`, `SEC-01` + Gate 2 roadmap)
  - `docs/skills/implement-slice.md` (Single-Writer implementation checklist)
  - `docs/skills/independent-review.md` (Read-only Codex CLI review checklist)
  - `SESSION_STATUS.md` (this file)
- **Git State:**
  - Isolated repo initialized on `main` with baseline M0/T1-0 commit + Gate 0 harness commit.
  - Working branch `feat/m1-null-slice` created from `main`.
- **Blockers:** None.
- **Next Action:** Jerome inspects Gate 0 (`git status`, `git log --oneline`, `git branch`, reads `AGENTS.md` and `docs/specs/MVP_SELECT.md`) and approves starting **Gate 1 (`feat/m1-null-slice`)**.

---

## Gate 1 — M1 Partial (`qlbh-02-never-bought-null`)
- **Status:** `PENDING`

## Gate 2 — M1 Full (3 QLBH Problems, 5 Verdicts, Full Isolation)
- **Status:** `PENDING`

## Gate 3 — M2 MVP (Minimal Web Workspace & Real E2E)
- **Status:** `PENDING`
