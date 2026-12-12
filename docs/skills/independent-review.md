# Skill: Independent Review (`independent-review`)

**Role:** Codex CLI (Independent Reviewer — Strictly Read-Only)

## Strict Rules
1. **READ-ONLY:** NEVER edit, create, or delete repository files, and NEVER commit, push, or merge.
2. **Clean Context:** Rely only on repo files (`AGENTS.md`, `docs/specs/MVP_SELECT.md`, `IMPLEMENTATION_PLAN.md`, `SESSION_STATUS.md`) and `git diff main..HEAD`.
3. **Verify Real Execution:** Do NOT trust implementer logs alone — run the Gate verification command yourself (`npm run verify:m1` or `npm run verify:m2`) against real SQL Server (`127.0.0.1:14331`).

## Review Checklist
1. **Original Docs Untouched:** Confirm `git diff main..HEAD` does not modify `IT004_ANTIGRAVITY_HANDOFF.md` or `t_i_li_u_thi_t_k_k_thu_t_l_tr_nh_phase_1_it004_sql_platform.md`.
2. **No Secret Leakage:** Confirm `.env` is ignored/untracked and no hardcoded passwords appear in tracked files or logs.
3. **DB Isolation (Invariant #2):** Confirm `bootstrap.ts` creates two isolated read-only logins (`it004_ro_std` → `IT004_QLBH_STD` only; `it004_ro_edge` → `IT004_QLBH_EDGE` only), runtime code never imports `SQL_ADMIN_*`, and `SEC-01` (cross-DB read denial) actually runs against SQL Server.
4. **TDS & Grader Accuracy (Invariant #3):** Confirm `arrayRowMode = true`, TDS `column.type.name` normalization, multiset vs ordered comparison, and hand-verified oracles (`ORACLE_NOTES.md`).
5. **Non-Leaking Edge & Verdicts (Invariant #4):** Confirm `datasets.edge.actualPreview === null`, no `expectedRowCount`/`missingRowCount`/`extraRowCount` on Edge, 5 distinct verdicts, and `SKIPPED` short-circuiting.
6. **No Mocks & Scope Discipline (Invariant #5 & #6):** Confirm no mock DB/results are used for acceptance tests and no M3–M6 scope creep exists.

## Output Format
- **Verdict:** `PASS` | `FAIL` | `BLOCKED`
- **Commands Run & Observed Output** (exact exit code & summary)
- **BLOCKER Findings** (file path, line number, violated invariant/Test ID, concrete counterexample)
- **NON-BLOCKER Findings** (recommendations)
- **Unverified Areas**
