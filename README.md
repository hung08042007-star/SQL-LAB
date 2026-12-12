# IT004 T-SQL Practice Platform — Local MVP (M0–M2)

Local-only, stateless T-SQL practice workspace for **3 `SELECT` problems** on the **QLBH** practice schema, graded against **real Microsoft SQL Server** (`SQL Server 2022` on Windows/Linux x86_64 via Docker Compose, or `Azure SQL Edge Developer 15.0.2000.1574 ARM64` on macOS Apple Silicon / Fedora Asahi).

> **Attribution:** All schemas, datasets, and problem wordings in `fixtures/v1/` are custom practice fixtures inspired by the IT004 `QLBH` 5-table domain (`KHACHHANG`, `NHANVIEN`, `SANPHAM`, `HOADON`, `CTHD`). They are **NOT** official UIT exam papers.
>
> **MVP Scope Notice:** This is a **local-only** MVP (`M0–M2`). User login/auth, Platform DB (7 tables), dashboards, DDL/DML/Trigger/SP execution, database snapshot pools, Exam Simulator, interactive React Flow ERD, advanced Trap Linter, and public deployment hardening are intentionally out of scope (`M3–M6` backlog). **Do NOT expose this local MVP to the public internet.**

---

## 1. Quick Start (4 Commands — Zero Manual `.env` Editing!)

### Prerequisites
- **Git**, **Node.js `>= 22`** (`node -v`), **npm `>= 10`**
- **Windows / Linux (x86_64) / macOS Apple Silicon (M1–M4):** **Docker Desktop** (make sure Docker Desktop is running!) or Docker Engine with `docker compose`
- **Fedora Asahi (`aarch64+16k` only):** local image `mcr.microsoft.com/azure-sql-edge:latest`, `muvm`, `bwrap`, `mkfs.ext4`, `/dev/kvm`
- **Optional (only for `npm run verify:m2`):** **Firefox** with WebDriver BiDi in `PATH`

### A. Windows (PowerShell/CMD), Linux x86_64, and macOS Apple Silicon (Recommended)
```bash
git clone <repo-url>
cd <repo-folder>
npm install
npm run setup:docker
npm run dev
```
Open **http://127.0.0.1:3000** in your browser!

What `npm run setup:docker` automatically does for you:
1. Runs `npm run env:init` to generate a gitignored local `.env` with strong random SQL passwords (and auto-selects `azure-sql-edge` on macOS Apple Silicon or `mssql/server:2022-latest` on Windows/Linux x86_64).
2. Starts SQL Server locally (`docker compose up -d`, bound strictly to `127.0.0.1:14331`).
3. Waits until SQL Server accepts TDS connections.
4. Runs `npm run db:seed` to create `IT004_QLBH_STD` (`it004_ro_std`) and `IT004_QLBH_EDGE` (`it004_ro_edge`).

What `npm run dev` does:
- Starts both **Backend API (`http://127.0.0.1:3001`)** and **Frontend Web (`http://127.0.0.1:3000`)** in a single terminal (`Ctrl+C` stops both). *(You can still run `npm run backend:dev` and `npm run frontend:dev` separately if preferred.)*

**Next time you come back** (no reinstall or re-seed needed):
```bash
docker compose up -d
npm run dev
```
**When finished** (free RAM): press `Ctrl+C`, then run `docker compose down` *(add `-v` to wipe the local SQL volume)*.

### B. Fedora Asahi (`aarch64+16k`)
```bash
npm install
npm run env:init
npm run db:start
npm run db:seed
npm run dev
```
Stop SQL Server when done: `npm run db:stop`.

---

## 2. Automated Verification Suites

```bash
# M1 Gate: TypeScript build + 12 unit tests + 15 real SQL Server integration tests
npm run verify:m1

# M2 Gate: Backend & Frontend builds + real-stack HTTP E2E + headless Firefox DOM E2E
npm run verify:m2
```

---

## 3. Architecture & Local Topology

| Service | Address | Stack / Notes |
| :--- | :--- | :--- |
| **SQL Server** | `127.0.0.1:14331` | Real Microsoft SQL Server (`docker-compose.yml` on Windows/Linux/macOS, or `scripts/sql-dev.sh` via `muvm`+`bwrap`+`ext4` on Fedora Asahi `aarch64+16k`). Isolated DBs: `IT004_QLBH_STD` (`it004_ro_std`) & `IT004_QLBH_EDGE` (`it004_ro_edge`). |
| **Backend API** | `127.0.0.1:3001` | NestJS (TypeScript) + `mssql` (`tedious`) + Vitest. Stateless; admin credentials isolated strictly to offline `bootstrap.ts`. |
| **Frontend Web** | `127.0.0.1:3000` | Next.js 15 (TypeScript) + Tailwind CSS + locally bundled Monaco Editor (`sql` mode). Runtime `/api/*` proxy to `127.0.0.1:3001`. |

---

## 4. Reproducing the Mandatory Web Demo (`Standard PASS / Edge FAIL -> Fix -> AC`)

1. Open **http://127.0.0.1:3000** and select **`QLBH-02` (`Phủ định tập hợp & Bẫy NULL`)**.
2. Notice in the **Dữ liệu mẫu (Standard)** tab that `HOADON.MAKH` has **no `NULL` rows** in Standard DB.
3. Paste the classic `NOT IN` trap query into Monaco Editor and click **Nộp bài**:
   ```sql
   SELECT MAKH, HOTEN
   FROM KHACHHANG
   WHERE MAKH NOT IN (
     SELECT MAKH
     FROM HOADON
     WHERE YEAR(NGHD) = 2006
   );
   ```
4. **Observed result:**
   - Overall Verdict: **`WA`**
   - **Standard Dataset:** **`AC`** (`2/2` rows: `KH04`, `KH05`)
   - **Edge-Case Dataset (Ẩn):** **`WA`** (`0` rows returned, `ROW_COUNT_MISMATCH`, `Có dòng bị thiếu`, zero hidden Edge rows/counts leaked — because Edge DB contains walk-in invoice `MAKH = NULL` in 2006).
5. Edit the query to use `NOT EXISTS` and click **Nộp bài** again:
   ```sql
   SELECT k.MAKH, k.HOTEN
   FROM KHACHHANG k
   WHERE NOT EXISTS (
     SELECT 1
     FROM HOADON h
     WHERE h.MAKH = k.MAKH
       AND YEAR(h.NGHD) = 2006
   );
   ```
6. **Observed result:** Overall Verdict **`AC`** (both **Standard `AC`** and **Edge-Case `AC`**).

*(Bonus demo: try **`QLBH-03`** with `SELECT TOP 1 ...` without `WITH TIES` to see Standard `AC` / Edge `WA` on 2 tied 2006 revenue months, then add `WITH TIES` to get `AC`.)*

---

## 5. Quick Troubleshooting (Windows / macOS / Linux)

- **PowerShell says *"running scripts is disabled on this system"* when running `npm`:**
  Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once in PowerShell, or use Command Prompt (CMD) / Git Bash.
- **`docker compose` fails to connect to Docker daemon:**
  Open **Docker Desktop** and wait until the bottom-left status shows **Engine running**.
- **`Login failed for user 'sa'` after editing `.env` manually:**
  Ensure there is no unquoted `#` in `SQL_ADMIN_PASSWORD`, then recreate the SQL volume: `docker compose down -v && npm run setup:docker`.
- **`muvm: command not found`:**
  `npm run db:start` is only for Fedora Asahi (`aarch64+16k`). On Windows, Linux x86_64, or macOS, use `npm run setup:docker` instead.

---

## 6. Documented Deviations from Original Phase 1 Design Doc

1. **SQL Server Runtime on ARM64+16K Host:** Uses `mcr.microsoft.com/azure-sql-edge:latest` (SQL Server engine `15.0.2000.1574` ARM64) inside 4 KB-page `muvm` + `ext4` loopback + `bwrap` on Fedora Asahi `aarch64+16k`, because 16 KB host pages crash SQL Server's embedded `jemalloc` under direct Docker. Teammates on Windows/Linux x86_64 or macOS Apple Silicon use `npm run setup:docker` (`docker-compose.yml`) with standard TDS config and zero code changes.
2. **Versioned Filesystem Fixtures (No 7-Table Platform DB):** Uses `fixtures/v1/` instead of `IT004_Platform` (permitted by handoff for stateless M0–M2 MVP).
3. **Two Isolated Read-Only Logins (No Snapshot Pool Yet):** Uses `it004_ro_std` (`IT004_QLBH_STD` only) and `it004_ro_edge` (`IT004_QLBH_EDGE` only) instead of `Pool_QLBH_01..05`, because MVP grades `SELECT` only (`DDL/DML/Trigger/SP` snapshot pools belong to M4).
4. **Deferred Backlog (M3–M6):** No login/auth, dashboard, Exam Simulator, React Flow ERD, or advanced Trap Linter.
