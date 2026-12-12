# Skill: Implement Vertical Slice (`implement-slice`)

**Role:** Antigravity (Lead Implementer — Single-Writer on feature branch)

## Pre-Conditions
1. Read `AGENTS.md`, `docs/specs/MVP_SELECT.md`, `IMPLEMENTATION_PLAN.md`, and `SESSION_STATUS.md`.
2. Confirm you are on the assigned feature branch (`git branch --show-current`, NEVER `main`).
3. Confirm live SQL Server availability at `127.0.0.1:14331` before running integration verification (do not mock if DB is down — start via `scripts/sql-dev.sh` or report `BLOCKED`).

## Execution Steps
1. **Stay Strictly Within Slice Scope:** Only implement the files and Test IDs required by the current Gate in `docs/specs/MVP_SELECT.md`. Do NOT pull in future Gate or M3–M6 backlog work.
2. **Enforce All 6 Invariants in `AGENTS.md`:**
   - Never touch `IT004_ANTIGRAVITY_HANDOFF.md` or the original Phase 1 design doc.
   - Keep `SQL_ADMIN_*` credentials strictly inside `bootstrap.ts`; runtime API uses only `it004_ro_std` and `it004_ro_edge`.
   - Use `request.arrayRowMode = true` and TDS `column.type.name` normalization.
   - Never leak hidden Edge rows, expected rows, or `expectedRowCount`.
3. **Run Real Verification:**
   - Run the Gate's single-command verification (`npm run verify:m1` or `npm run verify:m2`) against real SQL Server (`127.0.0.1:14331`).
   - Max 2 self-fix cycles if a failure occurs; if unresolved, stop and record `BLOCKED` in `SESSION_STATUS.md`.
4. **Update State & Commit on Feature Branch:**
   - Update `SESSION_STATUS.md` with exact commands, PASS/FAIL/BLOCKED result, and changed files.
   - Commit clean changes to the feature branch (`feat/*`). NEVER `git push` or merge to `main`.
5. **Deliver Mandatory 4-Part Comprehension Gate Report:**
   1. `git diff --stat main..HEAD` & file list.
   2. Commands run, real output, and `127.0.0.1:14331` status.
   3. 5-line Vietnamese flow map (Request → Controller → Runner/login → Normalizer/Comparator → JSON response).
   4. Risks, unverified areas, and work intentionally deferred to the next Gate.
