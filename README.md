# IT004 T-SQL Practice Platform — Local MVP (M0–M2)

Local-only, stateless T-SQL practice workspace for **3 `SELECT` problems** on the **QLBH** practice schema, graded against **real Microsoft SQL Server** (`SQL Server 2022` on x86_64 via Docker Compose, or `Azure SQL Edge Developer 15.0.2000.1574 ARM64` on macOS Apple Silicon / Fedora Asahi).

> **Attribution:** All schemas, datasets, and problem wordings in `fixtures/v1/` are custom practice fixtures inspired by the IT004 `QLBH` 5-table domain (`KHACHHANG`, `NHANVIEN`, `SANPHAM`, `HOADON`, `CTHD`). They are **NOT** official UIT exam papers.
>
> **MVP Scope Notice:** This is a **local-only** MVP (`M0–M2`). User login/auth, Platform DB (7 tables), dashboards, DDL/DML/Trigger/SP execution, database snapshot pools, Exam Simulator, interactive React Flow ERD, advanced Trap Linter, and public deployment hardening are intentionally out of scope (`M3–M6` backlog). **Do NOT expose this local MVP to the public internet.**

---

## 1. Architecture & Local Topology

| Service | Address | Stack / Notes |
| :--- | :--- | :--- |
| **SQL Server** | `127.0.0.1:14331` | Real Microsoft SQL Server (`docker-compose.yml` on Windows/Linux/macOS, or `scripts/sql-dev.sh` via `muvm`+`bwrap`+`ext4` on Fedora Asahi `aarch64+16k`). Isolated DBs: `IT004_QLBH_STD` (`it004_ro_std`) & `IT004_QLBH_EDGE` (`it004_ro_edge`). |
| **Backend API** | `127.0.0.1:3001` | NestJS (TypeScript) + `mssql` (`tedious`) + Vitest. Stateless; admin credentials isolated strictly to offline `bootstrap.ts`. |
| **Frontend Web** | `127.0.0.1:3000` | Next.js 15 (TypeScript) + Tailwind CSS + locally bundled Monaco Editor (`sql` mode). Runtime `/api/*` proxy to `127.0.0.1:3001`. |

---

## 2. Quick Start for Teammates (Clone & Run Locally)

### Prerequisites
- **Node.js `>= 22`** and **npm `>= 10`**
- **Container runtime** (pick your OS below):
  - **Windows / Linux (x86_64):** Docker Desktop or Docker Engine (`docker compose`)
  - **macOS Apple Silicon (M1–M4):** Docker Desktop (`docker compose`)
  - **Fedora Asahi (`aarch64+16k`):** local image `mcr.microsoft.com/azure-sql-edge:latest`, `muvm`, `bwrap`, `mkfs.ext4`, `/dev/kvm`
- **Optional (for running `npm run verify:m2`):** **Firefox** with WebDriver BiDi support available in `PATH` (`firefox --version`).

### Step 1 — Clone, Install Dependencies & Create `.env`
```bash
git clone <repo-url>
cd <repo-folder>
npm install
cp .env.example .env
```
Open `.env` and set strong local passwords (minimum 8 chars with uppercase, lowercase, digit, symbol — **avoid unquoted `#`** because `dotenv` treats `#` as a comment):
- `SQL_ADMIN_PASSWORD` (used only by local SQL Server startup & `npm run db:seed`)
- `SQL_RO_STD_PASSWORD` (read-only login for `IT004_QLBH_STD`)
- `SQL_RO_EDGE_PASSWORD` (read-only login for `IT004_QLBH_EDGE`)

> **macOS Apple Silicon (M1–M4) only:** Also uncomment/set this line in `.env`:
> ```env
> SQL_DOCKER_IMAGE=mcr.microsoft.com/azure-sql-edge:latest
> ```
> Never commit `.env` to Git (it is already in `.gitignore`).

### Step 2 — Start Local SQL Server (Choose Your OS)

- **Windows / Linux (x86_64) / macOS Apple Silicon (Docker Compose):**
  ```bash
  docker compose up -d
  ```
  Wait ~15 seconds on first boot for SQL Server to initialize `master`, then verify logs with `docker compose logs --tail 20 sql-sandbox`.

- **Fedora Asahi (`aarch64+16k`):**
  ```bash
  npm run db:start
  npm run db:status
  ```

### Step 3 — Seed Standard & Edge Databases
```bash
npm run db:seed
```
Expected output:
```text
Seeded IT004_QLBH_STD (login=it004_ro_std): KHACHHANG=5, HOADON=7, NULL_MAKH=0
Seeded IT004_QLBH_EDGE (login=it004_ro_edge): KHACHHANG=6, HOADON=10, NULL_MAKH=1
```

### Step 4 — Start the Web Workspace Locally
Open **two terminals** in the repo root:
```bash
# Terminal 1: Backend API on http://127.0.0.1:3001
npm run backend:dev

# Terminal 2: Frontend Web on http://127.0.0.1:3000
npm run frontend:dev
```
Open **http://127.0.0.1:3000** in your browser!

### Step 5 — Run Automated Verification Suites (Optional)
```bash
# M1 Gate: TypeScript build + 12 unit tests + 15 real SQL Server integration tests
npm run verify:m1

# M2 Gate: Backend & Frontend builds + real-stack HTTP E2E + headless Firefox DOM E2E
npm run verify:m2
```

### Stopping Local SQL Server
- **Windows / Linux x86_64 / macOS:** `docker compose down` *(add `-v` to wipe local DB volume)*
- **Fedora Asahi:** `npm run db:stop`

### Quick Troubleshooting
- **`Login failed for user 'sa'` during `db:seed`:**
  1. Check `.env` has no unquoted `#` character in `SQL_ADMIN_PASSWORD`.
  2. If you changed `SQL_ADMIN_PASSWORD` *after* the container first booted, reset the SQL volume (`docker compose down -v && docker compose up -d`).
- **`Could not connect` / `ETIMEOUT` on `127.0.0.1:14331`:**
  - Wait ~15–20 seconds after first `docker compose up -d` and check `docker compose logs sql-sandbox` for `SQL Server is now ready for client connections`.
- **`muvm: command not found`:**
  - `npm run db:start` is only for Fedora Asahi (`aarch64+16k`). On Windows, Linux x86_64, or macOS, use `docker compose up -d` instead.

---

## 3. Reproducing the Mandatory Web Demo (`Standard PASS / Edge FAIL -> Fix -> AC`)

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

## 4. Documented Deviations from Original Phase 1 Design Doc

1. **SQL Server Runtime on ARM64+16K Host:** Uses `mcr.microsoft.com/azure-sql-edge:latest` (SQL Server engine `15.0.2000.1574` ARM64) inside 4 KB-page `muvm` + `ext4` loopback + `bwrap` on Fedora Asahi `aarch64+16k`, because 16 KB host pages crash SQL Server's embedded `jemalloc` under direct Docker. Teammates on x86_64 or macOS Apple Silicon use `docker-compose.yml` with standard TDS config and zero code changes.
2. **Versioned Filesystem Fixtures (No 7-Table Platform DB):** Uses `fixtures/v1/` instead of `IT004_Platform` (permitted by handoff for stateless M0–M2 MVP).
3. **Two Isolated Read-Only Logins (No Snapshot Pool Yet):** Uses `it004_ro_std` (`IT004_QLBH_STD` only) and `it004_ro_edge` (`IT004_QLBH_EDGE` only) instead of `Pool_QLBH_01..05`, because MVP grades `SELECT` only (`DDL/DML/Trigger/SP` snapshot pools belong to M4).
4. **Deferred Backlog (M3–M6):** No login/auth, dashboard, Exam Simulator, React Flow ERD, or advanced Trap Linter.
