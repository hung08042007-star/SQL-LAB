# IT004 T-SQL Practice Platform — Local MVP (M0–M2)

Local-only, stateless T-SQL practice workspace for **3 `SELECT` problems** on the **QLBH** practice schema, graded against **real Microsoft SQL Server** (`Azure SQL Edge Developer 15.0.2000.1574 ARM64` on Fedora Asahi `aarch64+16k`, or any local SQL Server 2022 instance on x86_64).

> **Attribution:** All schemas, datasets, and problem wordings in `fixtures/v1/` are custom practice fixtures inspired by the IT004 `QLBH` 5-table domain (`KHACHHANG`, `NHANVIEN`, `SANPHAM`, `HOADON`, `CTHD`). They are **NOT** official UIT exam papers.
>
> **MVP Scope Notice:** This is a **local-only** MVP (`M0–M2`). User login/auth, Platform DB (7 tables), dashboards, DDL/DML/Trigger/SP execution, database snapshot pools, Exam Simulator, interactive React Flow ERD, advanced Trap Linter, and public deployment hardening are intentionally out of scope (`M3–M6` backlog). **Do NOT expose this local MVP to the public internet.**

---

## 1. Architecture & Local Topology

| Service | Address | Stack / Notes |
| :--- | :--- | :--- |
| **SQL Server** | `127.0.0.1:14331` | Azure SQL Edge Developer ARM64 inside 4 KB-page `muvm` + 4 KB `ext4` loopback + `bwrap` + `passt` (`scripts/sql-dev.sh`). Isolated DBs: `IT004_QLBH_STD` (`it004_ro_std`) & `IT004_QLBH_EDGE` (`it004_ro_edge`). |
| **Backend API** | `127.0.0.1:3001` | NestJS (TypeScript) + `mssql` (`tedious`) + Vitest. Stateless; admin credentials isolated strictly to offline `bootstrap.ts`. |
| **Frontend Web** | `127.0.0.1:3000` | Next.js 15 (TypeScript) + Tailwind CSS + locally bundled Monaco Editor (`sql` mode). Proxies `/api/*` to `127.0.0.1:3001`. |

---

## 2. Quick Start (From Clean Workspace)

### Prerequisites
- Node.js `>= 22`, npm `>= 10`
- On **Fedora Asahi (`aarch64+16k`)**: Docker image `mcr.microsoft.com/azure-sql-edge:latest`, `muvm`, `bwrap`, `mkfs.ext4`, `/dev/kvm`.
- On **x86_64 Linux/macOS/Windows**: any local SQL Server 2022 Docker container listening on `127.0.0.1:14331` (set `SQL_HOST`/`SQL_PORT` in `.env`; no code changes required).

### Step 1 — Install Dependencies & Configure Local `.env`
```bash
npm install
cp .env.example .env
```
Edit `.env` and set strong local passwords for `SQL_ADMIN_PASSWORD`, `SQL_RO_STD_PASSWORD`, and `SQL_RO_EDGE_PASSWORD` (avoid unquoted `#` characters for `dotenv` compatibility). Never commit `.env`.

### Step 2 — Start Real SQL Server & Seed Fixtures
```bash
npm run db:start
npm run db:status
npm run db:seed
```
Expected `db:seed` output:
- `IT004_QLBH_STD` (`it004_ro_std`): `KHACHHANG=5, HOADON=7, NULL_MAKH=0`
- `IT004_QLBH_EDGE` (`it004_ro_edge`): `KHACHHANG=6, HOADON=10, NULL_MAKH=1`

### Step 3 — Run Automated Verification Suites
```bash
# M1 Gate: TypeScript build + 12 unit tests + 15 real SQL Server integration tests
npm run verify:m1

# M2 Gate: Backend & Frontend builds + real-stack E2E across all 3 QLBH problems
npm run verify:m2
```

### Step 4 — Run Interactive Web Workspace Locally
Open two terminals:
```bash
# Terminal 1: Backend API on http://127.0.0.1:3001
npm run backend:dev

# Terminal 2: Frontend Web on http://127.0.0.1:3000
npm run frontend:dev
```
Open **http://127.0.0.1:3000** in your browser.

To stop the local SQL Server instance cleanly when done:
```bash
npm run db:stop
```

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

1. **SQL Server Runtime on ARM64+16K Host:** Uses `mcr.microsoft.com/azure-sql-edge:latest` (SQL Server engine `15.0.2000.1574` ARM64) inside 4 KB-page `muvm` + `ext4` loopback + `bwrap` instead of x86_64 Docker `mssql/server:2022-latest` directly, because Fedora Asahi's 16 KB host pages crash SQL Server's embedded `jemalloc` under direct Docker. Standard TDS connection config preserves full compatibility with SQL Server 2022 on x86_64.
2. **Versioned Filesystem Fixtures (No 7-Table Platform DB):** Uses `fixtures/v1/` instead of `IT004_Platform` (permitted by handoff for stateless M0–M2 MVP).
3. **Two Isolated Read-Only Logins (No Snapshot Pool Yet):** Uses `it004_ro_std` (`IT004_QLBH_STD` only) and `it004_ro_edge` (`IT004_QLBH_EDGE` only) instead of `Pool_QLBH_01..05`, because MVP grades `SELECT` only (`DDL/DML/Trigger/SP` snapshot pools belong to M4).
4. **Deferred Backlog (M3–M6):** No login/auth, dashboard, Exam Simulator, React Flow ERD, or advanced Trap Linter.
