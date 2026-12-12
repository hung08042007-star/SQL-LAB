# Spec: Gate 3 — M2 Minimal Local Web Workspace

- **Scope Authority:** `IT004_ANTIGRAVITY_HANDOFF.md` (M2A, M2B, M2C) & `AGENTS.md`.
- **Stack:** Next.js (App Router, TypeScript) + Tailwind CSS + Monaco Editor (`127.0.0.1:3000`), backed exclusively by the real NestJS API (`127.0.0.1:3001`) and real Azure SQL Edge (`127.0.0.1:14331`).
- **Strictly Out of Scope (M3–M6):** User login/auth, Platform DB, dashboards, interactive React Flow ERD, advanced Trap Linter, DDL/DML/Trigger/SP execution, exam simulator, public deployment.

---

## Mandatory Acceptance Tests (`npm run verify:m2` + Real Browser Check)

| Test ID | Scenario | Verification Method | Expected Outcome |
| :--- | :--- | :--- | :--- |
| **`UI-01`** | Load workspace at `http://127.0.0.1:3000`, fetch problem list and problem detail for all 3 QLBH problems from real backend (zero frontend mock fixtures) | `frontend/e2e/workspace.e2e.mjs` + live browser | Renders 3 problems (`QLBH-01`, `QLBH-02`, `QLBH-03`), description, required columns, tabular 5-table QLBH schema (PK/FK/types), and live Standard sample rows (`KH01..KH05`, zero hidden Edge data `KH06`). |
| **`UI-02`** | Edit T-SQL in Monaco Editor (bundled locally, no CDN failure) and submit with loading state | Live browser check + `next build` | Editor loads cleanly in T-SQL mode, supports typing/replacing SQL, shows loading indicator while grading, and allows repeated edit + resubmit. |
| **`UI-03`** | **Mandatory Edge-Catch → Fix → AC Web Demo (`qlbh-02-never-bought-null`)** | Automated E2E (`verify:m2`) + live browser walkthrough | 1) Submit `NOT IN (SELECT MAKH FROM HOADON WHERE YEAR(NGHD) = 2006)` → UI renders overall **`WA`**, Standard **`AC`** (2 rows), Edge **`WA`** (`ROW_COUNT_MISMATCH`, `hasMissingRows: true`, NO hidden Edge rows/counts). 2) Edit to `NOT EXISTS (...)` and resubmit → UI renders overall **`AC`** (Standard `AC` + Edge `AC`). |
| **`UI-04`** | All 3 QLBH problems (`qlbh-01-date-order`, `qlbh-02-never-bought-null`, `qlbh-03-max-ties`) pass E2E on real backend + SQL Server, and SQL errors (`GO`/syntax) display `SQL_ERROR` + Edge `SKIPPED` cleanly | Automated E2E (`verify:m2`) | All 3 reference solutions return `AC`; `qlbh-03` `TOP 1` returns Standard `AC` / Edge `WA`; syntax/`GO` returns `SQL_ERROR` + Edge `SKIPPED`. |
| **`UI-05`** | **Stale-Submission Race Regression (`B-01`):** Submit `qlbh-02-never-bought-null` (`NOT EXISTS`) and switch to `qlbh-03-max-ties` 5ms later while submission is in flight | Real headless Firefox DOM E2E (`frontend/e2e/browser.e2e.mjs` inside `verify:m2`) | In-flight `QLBH-02` request is aborted/ignored; `QLBH-03` shows its own starter SQL and **zero** stale verdict (`[data-testid="overall-verdict"]` absent, `QLBH-03` tab not marked `AC`). |
