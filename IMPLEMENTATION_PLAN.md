# IT004 T-SQL Platform MVP — Implementation Plan (M0–M2)

> **Scope Authority:** Strictly governed by [IT004_ANTIGRAVITY_HANDOFF.md](file:///home/jeromi/jerome-lab/SQL%20LAB/IT004_ANTIGRAVITY_HANDOFF.md). Original architecture reference: [t_i_li_u_thi_t_k_k_thu_t_l_tr_nh_phase_1_it004_sql_platform.md](file:///home/jeromi/jerome-lab/SQL%20LAB/t_i_li_u_thi_t_k_k_thu_t_l_tr_nh_phase_1_it004_sql_platform.md).
> **Stop Boundary:** Complete M0 → M1 → M2, then STOP. Backlog M3–M6 is strictly out of scope. Local-only MVP; no public deploy, no push, no merge to `main`.

---

## 1. M0 Preflight Inventory & Environment Verification

### 1.1 Repository & Working Tree Inventory
- **Workspace path:** `/home/jeromi/jerome-lab/SQL LAB`
- **Git status:** Not a git repository (`fatal: not a git repository`). No branch or commit history exists.
- **Existing files before takeover:**
  1. `IT004_ANTIGRAVITY_HANDOFF.md` — authoritative M0–M6 scope and gates.
  2. `t_i_li_u_thi_t_k_k_thu_t_l_tr_nh_phase_1_it004_sql_platform.md` — Phase 1 technical design reference.
- **Missing expected files:** `AGENTS.md` (not present), existing source code (none), existing tests (none), `package.json` (none).
- **Sub-agent Delegation:** **Supported and active** (`define_subagent`, `invoke_subagent`, `send_message`, `browser`). Dedicated sub-agents defined: `reviewer` (independent critique & verification, read-only on repo files), `runner-worker`, `fixtures-worker`, `grader-worker`, `ui-worker`. Max 2–3 concurrent workers; disjoint file ownership.

### 1.2 Host Architecture & Real SQL Server Verification
- **Host OS / Kernel:** Fedora Linux Asahi Remix 44, `7.1.13-401.asahi.fc44.aarch64+16k` (**ARM64 with 16 KB host page size**), 8 CPUs, 7.3 GiB RAM, ~5.3 GiB free disk on `/`.
- **Tooling installed:** Node `v22.23.1`, npm `10.9.8`, Docker `29.8.1`, Docker Compose `v5.5.1`, Podman `5.8.4`, `muvm` (4 KB page KVM microVM), `bwrap`, `mkfs.ext4`, `/dev/kvm`, `firefox`.
- **Direct Docker finding:** Local image `mcr.microsoft.com/azure-sql-edge:latest` (`arm64/linux`) crashed on direct `docker run` with `<jemalloc>: Unsupported system page size` and `Out of memory allocating bitmask: Cannot allocate memory` because Fedora Asahi uses 16 KB host pages while SQL Server's embedded jemalloc requires 4 KB pages.
- **Verified Real SQL Server Solution (No Mock, No Engine Swap):**
  - Exported `mcr.microsoft.com/azure-sql-edge:latest` rootfs and booted `/opt/mssql/bin/sqlservr` inside Asahi's 4 KB-page KVM microVM (`muvm --mem=3072`) with:
    - Native 4 KB-block `ext4` loopback image mounted at `/run/mssql-data` (for SQL Server `O_DIRECT` + `ForceFlush`),
    - `bwrap --unshare-user --uid 10001 --gid 0` + `MSSQL_RPC_PORT=13500`,
    - `passt` IPv4 port forwarding bound strictly to `127.0.0.1:14331 -> guest:1433` (with guest ARP warmup packet).
  - **Observed live host TDS verification (`mssql` / `tedious` -> `127.0.0.1:14331`, verified by Lead and independently re-verified by Reviewer):**
    - `@@VERSION`: `Microsoft Azure SQL Edge Developer (RTM) - 15.0.2000.1574 (ARM64)` (`Linux Ubuntu 18.04.6 LTS aarch64`)
    - `SERVERPROPERTY('ProductVersion')`: `15.0.2000.1574`
    - `SERVERPROPERTY('Edition')`: `Azure SQL Edge Developer (64-bit)`
    - `SET DATEFORMAT DMY; SELECT CAST('25/12/2006' AS SMALLDATETIME)` → `2006-12-25T00:00:00.000Z`, `sys.dm_exec_sessions.date_format = 'dmy'`
    - `SELECT TOP 1 WITH TIES v FROM (VALUES (10),(20),(20)) AS t(v) ORDER BY v DESC` → `[{"v":20},{"v":20}]`

### 1.3 Documented Deviations from Original Design Doc
| Area | Original Design Doc | MVP Decision | Reason |
| :--- | :--- | :--- | :--- |
| SQL Server runtime | `mcr.microsoft.com/mssql/server:2022-latest` Docker container | `mcr.microsoft.com/azure-sql-edge:latest` (SQL Server engine 15.0.2000.1574 ARM64) inside `muvm` (4k-page microVM) + `bwrap` + ext4 loopback, bound to `127.0.0.1:14331` | Target host is ARM64 (`aarch64+16k`). SQL Server 2022 Linux image is x86_64-only and 16k host pages break jemalloc under direct Docker. Backend uses standard TDS config (`SQL_HOST`, `SQL_PORT`) so x86_64 SQL Server 2022 works unchanged. |
| Platform DB (7 tables) | `IT004_Platform` SQL Server DB | Versioned filesystem fixtures (`fixtures/v1/`) | Explicitly permitted by handoff for MVP; keeps scope focused on grading correctness. |
| Sandbox Pool + Snapshot | `Pool_QLBH_01..05` + `DATABASE_SNAPSHOT` | 2 read-only databases (`IT004_QLBH_STD`, `IT004_QLBH_EDGE`) with **two isolated read-only logins** (`it004_ro_std` and `it004_ro_edge`) | M1–M2 only grade `SELECT` queries; write isolation/snapshot pool belongs to M4. Separate logins prevent cross-DB 3-part name leakage of hidden edge data. |
| Auth, Dashboard, Exam, ERD, Linter | Full 4-module platform | Excluded | Explicitly deferred to M3–M6 by handoff. |

---

## 2. MVP Stack & Repository Layout

Aligned with the original design doc's TypeScript stack (npm workspaces, Node 22):

```text
.
├── package.json                     # Root npm workspace scripts (db:*, test, dev)
├── .env.example                     # Non-secret template for SQL_HOST/PORT/ADMIN/RO_STD/RO_EDGE
├── .gitignore                       # Ignores .env, node_modules, .next, dist, runtime sql data
├── IMPLEMENTATION_PLAN.md           # This plan
├── SESSION_STATUS.md                # Milestone status, commands, evidence, blockers
├── README.md                        # M2C startup, seed, test, and demo instructions
├── scripts/
│   └── sql-dev.sh                   # Repeatable local-only SQL Server (muvm+bwrap) start/stop/status
├── fixtures/
│   └── v1/
│       ├── sql/
│       │   ├── schema.sql           # QLBH practice schema DDL (5 tables)
│       │   ├── seed-standard.sql    # Public standard dataset (visible sample data)
│       │   └── seed-edge.sql        # Hidden edge-case dataset (NULL MAKH, ties, boundary/DMY dates)
│       ├── problems.v1.json         # 3 problem specs, metadata, schema summary, hand-verified oracles
│       ├── corpus.v1.json           # Reference, equivalent, and wrong SQL test corpus
│       └── ORACLE_NOTES.md          # Manual arithmetic/derivation of all 3 standard + edge oracles
├── backend/                         # NestJS (TypeScript) + mssql (tedious) + vitest
│   ├── package.json
│   ├── tsconfig.json
│   ├── src/
│   │   ├── main.ts                  # Binds 127.0.0.1:3001 (CORS for 127.0.0.1:3000 / localhost:3000)
│   │   ├── app.module.ts
│   │   ├── config/
│   │   │   └── env.ts               # Validated env config (strict separation: admin vs ro_std vs ro_edge)
│   │   ├── runner/                  # [M1A Owner: runner-worker]
│   │   │   ├── bootstrap.ts         # Offline CLI to seed IT004_QLBH_STD & IT004_QLBH_EDGE + ro_std/ro_edge logins
│   │   │   ├── sql-guard.ts         # Token-level single-SELECT & no-GO/multi-statement UX guard
│   │   │   ├── semaphore.ts         # Concurrency limiter + queue timeout
│   │   │   └── sql-runner.service.ts# Isolated ro_std/ro_edge pools, DMY session, arrayRowMode, timeout, row cap
│   │   ├── fixtures/                # [M1B Owner: fixtures-worker]
│   │   │   ├── fixture-types.ts     # Shared TypeScript interfaces for problems/oracles/corpus/API contracts
│   │   │   └── fixture-loader.service.ts # Loads & validates v1 fixtures (public vs private views)
│   │   ├── grader/                  # [M1C Owner: grader-worker]
│   │   │   ├── value-normalizer.ts  # TDS-metadata typed canonicalization (NULL, decimal, datetime, string, boolean)
│   │   │   ├── result-comparator.ts # Positional column/type check, multiset vs ordered comparison, bounded diff
│   │   │   └── grading.service.ts   # Orchestrates std + edge runs, short-circuit rules, verdict classification
│   │   └── api/                     # [M1C Owner: grader-worker]
│   │       ├── health.controller.ts # GET /api/health (verifies live SQL Server via ro_std & ro_edge)
│   │       └── problems.controller.ts # GET /api/problems, GET /api/problems/:id, POST /api/submissions
│   └── test/
│       ├── unit/
│       │   ├── sql-guard.spec.ts
│       │   └── result-comparator.spec.ts
│       └── integration/
│           ├── runner.integration.spec.ts
│           └── grading.integration.spec.ts
└── frontend/                        # Next.js (TypeScript) + Tailwind CSS + Monaco Editor [M2]
    ├── package.json
    ├── next.config.ts
    ├── src/
    │   ├── app/
    │   │   ├── layout.tsx
    │   │   ├── page.tsx
    │   │   └── globals.css
    │   ├── lib/
    │   │   └── api.ts               # Typed client calling real backend API
    │   └── components/
    │       ├── ProblemList.tsx
    │       ├── SchemaPreview.tsx    # Tabular schema + standard sample rows
    │       ├── SqlEditor.tsx        # Monaco Editor (T-SQL)
    │       └── GradingResult.tsx    # Verdict badge, std/edge breakdown, diff/errors
    └── e2e/
        └── workspace.e2e.mjs        # Real E2E against live frontend + backend + SQL Server
```

---

## 3. Fixture Specification (3 QLBH Practice Problems)

> **Attribution Notice:** All schemas, datasets, and problem wordings in `fixtures/v1/` are **custom practice fixtures** created for IT004 T-SQL practice based on the classic QLBH domain (5 tables: `KHACHHANG`, `NHANVIEN`, `SANPHAM`, `HOADON`, `CTHD`). They are **NOT** official UIT exam papers.

### 3.1 Schema (`qlbh-v1`) & Dataset Invariants
1. `KHACHHANG (MAKH CHAR(4) PK, HOTEN NVARCHAR(40) NOT NULL, DCHI NVARCHAR(50), SODT VARCHAR(20), NGSINH SMALLDATETIME, NGDK SMALLDATETIME, DOANHSO MONEY)`
2. `NHANVIEN (MANV CHAR(4) PK, HOTEN NVARCHAR(40) NOT NULL, SODT VARCHAR(20), NGVL SMALLDATETIME)`
3. `SANPHAM (MASP CHAR(4) PK, TENSP NVARCHAR(40) NOT NULL, DVT NVARCHAR(20), NUOCSX NVARCHAR(40), GIA MONEY NOT NULL)`
4. `HOADON (SOHD INT PK, NGHD SMALLDATETIME NOT NULL, MAKH CHAR(4) NULL FK→KHACHHANG, MANV CHAR(4) NOT NULL FK→NHANVIEN, TRIGIA MONEY NOT NULL)`
5. `CTHD (SOHD INT FK→HOADON, MASP CHAR(4) FK→SANPHAM, SL INT NOT NULL, PK(SOHD, MASP))`

**Dataset Invariants (enforced in `seed-standard.sql` and `seed-edge.sql`):**
- All `HOADON.NGHD` values in `qlbh-v1` have midnight time (`00:00:00`) so `NGHD BETWEEN '01/10/2006' AND '31/12/2006'` and `NGHD >= '01/10/2006' AND NGHD <= '31/12/2006'` behave identically to "từ ngày `01/10/2006` đến hết ngày `31/12/2006`".
- `seed-standard.sql` and `seed-edge.sql` are each unified datasets shared across all 3 problems. Every invoice added to `seed-edge.sql` (including 2006 walk-in invoices with `MAKH = NULL`) MUST be accounted for in the hand-verified oracles of **all 3** problems in `ORACLE_NOTES.md`.

### 3.2 Canonical Type Enum
One single closed canonical type enum is used everywhere (fixtures, API responses, and grader):
```ts
type CanonicalColumnType = 'decimal' | 'datetime' | 'string' | 'boolean';
```
SQL Server integer types (`INT`, `BIGINT`, `SMALLINT`, `TINYINT`) and numeric/currency types (`DECIMAL`, `NUMERIC`, `MONEY`, `SMALLMONEY`, `FLOAT`, `REAL`) all map to canonical type `'decimal'` (see §5.2.2).

### 3.3 Three Locked MVP Problems
1. **`qlbh-01-date-order`** — *Lọc hóa đơn theo khoảng ngày (DMY) và sắp xếp có thứ tự*
   - **Prompt:** Liệt kê các hóa đơn (`SOHD`, `NGHD`, `TRIGIA`) được lập từ ngày `01/10/2006` đến hết ngày `31/12/2006` (định dạng `DMY`) có `TRIGIA >= 500000`. Sắp xếp theo `NGHD` tăng dần; nếu cùng `NGHD`, sắp xếp theo `SOHD` tăng dần.
   - **Required columns (exact case-insensitive names & order):** `SOHD` (`decimal`), `NGHD` (`datetime`), `TRIGIA` (`decimal`).
   - **Order policy:** `orderSensitive: true` (deterministic total order via `NGHD ASC, SOHD ASC`, since `SOHD` is PK).
   - **Standard vs Edge traps:**
     - Standard: distinct `NGHD` values in range with `TRIGIA > 500000` (none equal to exact `500000`); tests `DMY` date parsing (`'01/10/2006'`..`'31/12/2006'`) and `ORDER BY NGHD ASC`.
     - Edge:
       - Includes an invoice on exact boundary `31/12/2006` with exact `TRIGIA = 500000` (catches `>` vs `>=` and `<` vs `<=`).
       - Includes an invoice on `10/02/2006` (Feb 10 in DMY, which is outside Oct–Dec, vs Oct 2 in MDY, which would falsely enter Oct–Dec!) with `TRIGIA >= 500000` — genuine DMY-vs-MDY trap.
       - Includes **two invoices on the exact same `NGHD` (`15/11/2006`)** where the lower `SOHD` has higher `TRIGIA` than the higher `SOHD` (catches wrong tie-break `ORDER BY NGHD ASC, TRIGIA ASC` or `ORDER BY NGHD DESC`).
   - **Representative wrong solutions:**
     - Wrong-1 (`ORDER BY NGHD DESC`): fails ordering on both Standard and Edge.
     - Wrong-2 (`TRIGIA > 500000`): passes Standard, fails Edge (misses boundary `500000`).
     - Wrong-3 (`ORDER BY NGHD ASC, TRIGIA ASC`): passes Standard (distinct dates), fails Edge (swaps the two `15/11/2006` rows).

2. **`qlbh-02-never-bought-null`** — *Khách hàng chưa từng mua hàng trong năm 2006 (Bẫy NULL ở Edge)* **[Primary Standard-PASS / Edge-FAIL Demo]**
   - **Prompt:** Liệt kê mã khách hàng (`MAKH`) và họ tên (`HOTEN`) của những khách hàng **chưa từng** lập hóa đơn nào trong năm `2006`. Không yêu cầu thứ tự sắp xếp.
   - **Required columns:** `MAKH` (`string`), `HOTEN` (`string`).
   - **Order policy:** `orderSensitive: false` (multiset comparison).
   - **Standard vs Edge traps:**
     - Standard: all `HOADON.MAKH` values are non-NULL; includes customers who bought in 2006, a customer who bought **2+ times in 2007 only** (0 in 2006), a customer who bought in **both 2006 and 2007**, and a customer with zero invoices. (This also ensures naive `LEFT JOIN ... WHERE YEAR(NGHD) <> 2006` produces both wrong customers AND duplicate rows, exercising multiset multiplicity.)
     - Edge: adds walk-in customer invoice(s) in 2006 with **`HOADON.MAKH = NULL`**, plus customers with 2005/2007-only invoices.
   - **Representative wrong solution (Standard-PASS / Edge-FAIL):**
     ```sql
     SELECT MAKH, HOTEN
     FROM KHACHHANG
     WHERE MAKH NOT IN (
       SELECT MAKH FROM HOADON WHERE YEAR(NGHD) = 2006
     )
     ```
     Passes Standard (no `NULL` in `HOADON.MAKH`), fails Edge (returns 0 rows due to SQL three-valued logic with `NULL`).
   - **Correct & equivalent solutions:**
     - Reference: `SELECT k.MAKH, k.HOTEN FROM KHACHHANG k WHERE NOT EXISTS (SELECT 1 FROM HOADON h WHERE h.MAKH = k.MAKH AND YEAR(h.NGHD) = 2006)`
     - Equivalent-1: `SELECT k.MAKH, k.HOTEN FROM KHACHHANG k LEFT JOIN HOADON h ON k.MAKH = h.MAKH AND YEAR(h.NGHD) = 2006 WHERE h.SOHD IS NULL`
     - Equivalent-2: `SELECT MAKH, HOTEN FROM KHACHHANG WHERE MAKH NOT IN (SELECT MAKH FROM HOADON WHERE YEAR(NGHD) = 2006 AND MAKH IS NOT NULL)`

3. **`qlbh-03-max-ties`** — *Tháng có tổng doanh thu cao nhất năm 2006 (Đồng hạng)* **[Secondary Standard-PASS / Edge-FAIL Demo]**
   - **Prompt:** Tìm tháng (`THANG`) và tổng doanh thu (`DOANHTHU`) của tháng có tổng `TRIGIA` lớn nhất trong năm `2006`. Nếu nhiều tháng cùng đạt tổng doanh thu lớn nhất, liệt kê **tất cả** các tháng đồng hạng. Đặt tên cột kết quả là `THANG` và `DOANHTHU`. Không yêu cầu thứ tự sắp xếp.
   - **Required columns:** `THANG` (`decimal`), `DOANHTHU` (`decimal`).
   - **Order policy:** `orderSensitive: false` (multiset comparison).
   - **Standard vs Edge traps:**
     - Standard: unique winning month in 2006.
     - Edge: **two months tied** for highest 2006 total `SUM(TRIGIA)` (computed across ALL 2006 rows in `seed-edge.sql`, including walk-in `MAKH = NULL` invoices!), plus 2007 invoices whose monthly sum exceeds the 2006 max (catches missing `YEAR(NGHD) = 2006`).
   - **Representative wrong solution (Standard-PASS / Edge-FAIL):**
     ```sql
     SELECT TOP 1 MONTH(NGHD) AS THANG, SUM(TRIGIA) AS DOANHTHU
     FROM HOADON
     WHERE YEAR(NGHD) = 2006
     GROUP BY MONTH(NGHD)
     ORDER BY SUM(TRIGIA) DESC
     ```
     Passes Standard (unique winner), fails Edge (drops second tied month).
   - **Correct & equivalent solutions:**
     - Reference: `SELECT TOP 1 WITH TIES MONTH(NGHD) AS THANG, SUM(TRIGIA) AS DOANHTHU FROM HOADON WHERE YEAR(NGHD) = 2006 GROUP BY MONTH(NGHD) ORDER BY SUM(TRIGIA) DESC`
     - Equivalent-1: `SELECT MONTH(NGHD) AS THANG, SUM(TRIGIA) AS DOANHTHU FROM HOADON WHERE YEAR(NGHD) = 2006 GROUP BY MONTH(NGHD) HAVING SUM(TRIGIA) >= ALL (SELECT SUM(TRIGIA) FROM HOADON WHERE YEAR(NGHD) = 2006 GROUP BY MONTH(NGHD))`
     - Equivalent-2 (CTE): `WITH Monthly AS (SELECT MONTH(NGHD) AS THANG, SUM(TRIGIA) AS DOANHTHU, DENSE_RANK() OVER (ORDER BY SUM(TRIGIA) DESC) AS rnk FROM HOADON WHERE YEAR(NGHD) = 2006 GROUP BY MONTH(NGHD)) SELECT THANG, DOANHTHU FROM Monthly WHERE rnk = 1`

### 3.4 Hand-Verified Oracle Rule
- Expected columns, canonical types, and expected rows in `fixtures/v1/problems.v1.json` MUST be derived manually from `seed-standard.sql` and `seed-edge.sql` by `fixtures-worker` (never generated by running the Grader).
- `fixtures-worker` documents the exact manual derivation for all 3 problems on both datasets in `fixtures/v1/ORACLE_NOTES.md`.

---

## 4. Locked API Contract (M1 → M2)

Base URL (local dev): `http://127.0.0.1:3001`

### 4.1 `GET /api/health`
Verifies live SQL Server connectivity using **both** read-only logins (`it004_ro_std` on `IT004_QLBH_STD` and `it004_ro_edge` on `IT004_QLBH_EDGE`).
- `200 OK`:
  ```json
  {
    "status": "ok",
    "sqlServer": {
      "connected": true,
      "productVersion": "15.0.2000.1574",
      "edition": "Azure SQL Edge Developer (64-bit)"
    },
    "databases": {
      "standard": { "name": "IT004_QLBH_STD", "connected": true },
      "edge": { "name": "IT004_QLBH_EDGE", "connected": true }
    }
  }
  ```
- `503 Service Unavailable` if either database connection fails (`status: "degraded"`).

### 4.2 `GET /api/problems`
Lists the 3 MVP problems (public metadata only — NEVER returns `solutionSql`, `expectedRows`, or edge dataset info).
- `200 OK`:
  ```json
  {
    "fixtureVersion": "qlbh-v1",
    "attribution": "Custom practice fixtures for IT004 QLBH domain (not official UIT exam papers).",
    "problems": [
      {
        "id": "qlbh-01-date-order",
        "code": "QLBH-01",
        "title": "...",
        "topic": "Lọc ngày & Sắp xếp",
        "difficulty": "easy",
        "orderSensitive": true,
        "expectedColumns": [
          { "name": "SOHD", "type": "decimal" },
          { "name": "NGHD", "type": "datetime" },
          { "name": "TRIGIA", "type": "decimal" }
        ]
      }
    ]
  }
  ```

### 4.3 `GET /api/problems/:id`
Returns public problem detail, QLBH tabular schema metadata, and live Standard sample rows queried from `IT004_QLBH_STD` via `it004_ro_std` (capped at max 20 rows per table, deterministic PK order). NEVER returns `solutionSql`, expected rows, or edge dataset info.
- `sampleRows` shape: `Array<Record<string, string | number | boolean | null>>` (dates serialized as ISO-8601 `YYYY-MM-DD` / `YYYY-MM-DDTHH:mm:ss.SSS`, `NULL` as `null`).
- `200 OK`:
  ```json
  {
    "id": "qlbh-02-never-bought-null",
    "code": "QLBH-02",
    "title": "...",
    "descriptionMd": "...",
    "orderSensitive": false,
    "orderRule": null,
    "expectedColumns": [
      { "name": "MAKH", "type": "string" },
      { "name": "HOTEN", "type": "string" }
    ],
    "starterSql": "SELECT MAKH, HOTEN\nFROM KHACHHANG\n",
    "schema": {
      "name": "QLBH (Practice Fixture v1)",
      "tables": [
        {
          "name": "KHACHHANG",
          "columns": [
            { "name": "MAKH", "sqlType": "CHAR(4)", "pk": true, "nullable": false, "fk": null }
          ],
          "sampleRows": [
            { "MAKH": "KH01", "HOTEN": "Nguyen Van A", "DCHI": "TP.HCM", "SODT": "0901000001", "NGSINH": "1985-04-12", "NGDK": "2006-01-10", "DOANHSO": 1500000 }
          ]
        }
      ]
    }
  }
  ```
- `404 Not Found` if `id` does not exist; `503 Service Unavailable` if `IT004_QLBH_STD` is unreachable.

### 4.4 `POST /api/submissions`
Grades a single `SELECT` query against real SQL Server (`IT004_QLBH_STD` via `it004_ro_std`, then `IT004_QLBH_EDGE` via `it004_ro_edge`).

- **Request:**
  ```json
  {
    "problemId": "qlbh-02-never-bought-null",
    "sql": "SELECT MAKH, HOTEN FROM KHACHHANG WHERE MAKH NOT IN (SELECT MAKH FROM HOADON WHERE YEAR(NGHD) = 2006)"
  }
  ```
- **Request Validation Errors:**
  - Unknown `problemId` → HTTP `404` `{ "error": "PROBLEM_NOT_FOUND", "message": "..." }`
  - Missing/non-string/whitespace-only `sql` or `Buffer.byteLength(sql, 'utf8') > 16384` → HTTP `400` `{ "error": "INVALID_INPUT", "message": "..." }`

- **Closed TypeScript Schema for Grading Response:**
  ```ts
  type OverallVerdict = 'AC' | 'WA' | 'SQL_ERROR' | 'TIMEOUT' | 'SYSTEM_ERROR';
  type DatasetVerdict = 'AC' | 'WA' | 'SQL_ERROR' | 'TIMEOUT' | 'SYSTEM_ERROR' | 'SKIPPED';

  type DiffReasonCode =
    | 'COLUMN_COUNT_MISMATCH'
    | 'COLUMN_NAME_MISMATCH'
    | 'TYPE_MISMATCH'
    | 'ROW_COUNT_MISMATCH'
    | 'DUPLICATE_MISMATCH'
    | 'ORDER_MISMATCH'
    | 'CONTENT_MISMATCH';

  interface ColumnMismatchDetail {
    expectedCount: number;
    actualCount: number;
    expectedNames: string[];
    actualNames: string[];
  }

  interface TypeMismatchDetail {
    columnIndex: number;
    columnName: string;
    expectedType: CanonicalColumnType;
    actualType: CanonicalColumnType;
  }

  interface OrderMismatchDetail {
    firstMismatchRowIndex: number; // 0-based; Standard dataset ONLY (always null on hidden Edge)
  }

  interface GradingErrorDetail {
    code: string;        // e.g., 'MULTI_BATCH_NOT_ALLOWED' | 'SINGLE_SELECT_REQUIRED' | 'SELECT_INTO_NOT_ALLOWED' | 'MULTIPLE_RESULTSETS_NOT_ALLOWED' | 'OUTPUT_LIMIT_EXCEEDED' | 'SQL_EXECUTION_ERROR' | 'QUERY_TIMEOUT' | 'DB_UNAVAILABLE' | 'QUEUE_TIMEOUT' | 'INTERNAL_ERROR'
    message: string;     // Sanitized diagnostic message (never includes credentials)
    sqlNumber?: number;  // SQL Server error number when available (e.g., 102, 207, 229, 242, 1222)
    lineNumber?: number; // Line number adjusted for runner prolog offset when available
  }

  // Public Standard dataset result (isHidden: false)
  interface StandardDatasetResult {
    dataset: 'standard';
    isHidden: false;
    verdict: DatasetVerdict;
    executionTimeMs: number;
    actualRowCount: number | null;
    expectedRowCount: number | null;
    actualColumns: string[] | null;
    actualPreview: Array<Array<string | number | boolean | null>> | null; // max 20 rows of student's own output on public Standard DB
    previewTruncated: boolean;
    diff: {
      reasonCode: DiffReasonCode;
      message: string;
      columnMismatch: ColumnMismatchDetail | null;
      typeMismatch: TypeMismatchDetail | null;
      orderMismatch: OrderMismatchDetail | null;
      missingRowCount: number;
      extraRowCount: number;
      extraRows: Array<Array<string | number | boolean | null>>; // max 5 unexpected rows from student's own output
    } | null;
    error: GradingErrorDetail | null;
  }

  // Hidden Edge dataset result (isHidden: true) — STRICT NON-LEAKING CONTRACT
  interface EdgeDatasetResult {
    dataset: 'edge';
    isHidden: true;
    verdict: DatasetVerdict;
    executionTimeMs: number;
    actualRowCount: number | null; // student's own row count only; NEVER expectedRowCount
    actualColumns: string[] | null;
    actualPreview: null;           // ALWAYS null (prevents reading hidden Edge DB via SELECT *)
    previewTruncated: false;       // ALWAYS false
    diff: {
      reasonCode: DiffReasonCode;
      message: string;             // generic structural explanation only
      columnMismatch: ColumnMismatchDetail | null;
      typeMismatch: TypeMismatchDetail | null;
      hasMissingRows: boolean;     // boolean only — NEVER missingRowCount/expectedRowCount
      hasExtraRows: boolean;       // boolean only — NEVER extraRowCount/extraRows
    } | null;
    error: GradingErrorDetail | null;
  }

  interface SubmissionResponse {
    problemId: string;
    verdict: OverallVerdict;
    summary: string;
    executionTimeMs: number;
    datasets: {
      standard: StandardDatasetResult;
      edge: EdgeDatasetResult;
    };
  }
  ```

- **Execution & Short-Circuit Semantics:**
  1. **Pre-execution `sql-guard.ts` rejection:** Neither DB is queried; HTTP `200`, overall `verdict: 'SQL_ERROR'`, `datasets.standard.verdict = 'SQL_ERROR'` (with `error`), `datasets.edge.verdict = 'SKIPPED'` (`error: null`, `diff: null`).
  2. **Standard executes first:**
     - If Standard returns `SQL_ERROR`, `TIMEOUT`, or `SYSTEM_ERROR` → **short-circuit Edge** (`datasets.edge.verdict = 'SKIPPED'`, avoids burning another 3s timeout or repeating fatal infra/syntax error). Overall verdict equals Standard verdict (`503` if `SYSTEM_ERROR`, else `200`).
     - If Standard returns `AC` or `WA` → **always run Edge** so the user sees both Standard and Edge results (and never short-circuits Edge on `WA`).
  3. **Overall verdict aggregation when both ran:**
     - If either is `SYSTEM_ERROR` → `SYSTEM_ERROR` (HTTP `503`).
     - Else if either is `TIMEOUT` → `TIMEOUT` (HTTP `200`).
     - Else if either is `SQL_ERROR` → `SQL_ERROR` (HTTP `200`).
     - Else if both are `AC` → `AC` (HTTP `200`).
     - Else → `WA` (HTTP `200`).

---

## 5. Grading & Runner Rules (Locked Contract)

### 5.1 Runner Rules (M1A)
1. **Strict Credential & Login Separation (Real Security Boundary):**
   - Admin credentials (`SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`) are loaded **ONLY** by `backend/src/runner/bootstrap.ts` (offline seed CLI), never imported by NestJS runtime.
   - Runtime API (`SqlRunnerService`) maintains **two isolated read-only pools**:
     - `standardPool` authenticates as `SQL_RO_STD_USER` (`it004_ro_std`) → database `IT004_QLBH_STD`.
     - `edgePool` authenticates as `SQL_RO_EDGE_USER` (`it004_ro_edge`) → database `IT004_QLBH_EDGE`.
   - In SQL Server (`bootstrap.ts`):
     - Both `it004_ro_std` and `it004_ro_edge` have `DENY VIEW ANY DATABASE` and zero server roles.
     - `it004_ro_std` is mapped **ONLY** to `IT004_QLBH_STD` with **ONLY** `db_datareader` (and explicit `DENY INSERT, UPDATE, DELETE, ALTER, EXECUTE ON DATABASE::[IT004_QLBH_STD]`). It has NO user in `IT004_QLBH_EDGE`, so `SELECT * FROM IT004_QLBH_EDGE.dbo.HOADON` on `standardPool` is **blocked by SQL Server** (error 916 / 229).
     - `it004_ro_edge` is mapped **ONLY** to `IT004_QLBH_EDGE` with **ONLY** `db_datareader` (and explicit `DENY INSERT, UPDATE, DELETE, ALTER, EXECUTE ON DATABASE::[IT004_QLBH_EDGE]`).
   - Neither admin nor runner credentials are ever committed to repo or logged.
2. **Token-Level Single-SELECT Guard (`sql-guard.ts` — UX & Contract Guard, NOT Security Boundary):**
   - Explicitly documented as UX + contract enforcement (DB-level permissions are the security boundary).
   - Implements a T-SQL-aware lexer handling:
     - Nested `/* /* ... */ */` block comments (valid T-SQL),
     - Single-line `-- ...` comments (including EOF without trailing newline),
     - Single-quoted `'...'` and `N'...'` string literals (with `''` escape),
     - Bracketed `[...]` and double-quoted `"..."` identifiers (with `]]` / `""` escapes).
   - Rules enforced on the stripped token stream:
     - Reject any standalone `GO` batch separator line outside strings/comments (`MULTI_BATCH_NOT_ALLOWED`).
     - Allow optional leading whitespace/comments; first significant token MUST be `SELECT`, `WITH` (CTE followed by a top-level `SELECT`), or `(` (parenthesized `SELECT`).
     - Allow set operators (`UNION`, `UNION ALL`, `INTERSECT`, `EXCEPT`) connecting top-level `SELECT` branches inside the single query, and at most one optional trailing `;`.
     - Reject any `;` followed by additional tokens (`MULTI_BATCH_NOT_ALLOWED`).
     - Reject `SELECT ... INTO` at any parenthesis depth (`SELECT_INTO_NOT_ALLOWED`).
     - Reject any second top-level statement without `;` (e.g., `SELECT 1\nSET ROWCOUNT 0\nSELECT 2` or `SELECT 1\nSELECT 2` without set operator): any top-level disallowed statement keyword (`SET`, `DECLARE`, `EXEC`, `EXECUTE`, `WAITFOR`, `USE`, `INSERT`, `UPDATE`, `DELETE`, `MERGE`, `CREATE`, `ALTER`, `DROP`, `TRUNCATE`, `GRANT`, `DENY`, `REVOKE`, `PRINT`, `RAISERROR`, `THROW`, `BEGIN`, `IF`, `WHILE`, `RETURN`, `SHUTDOWN`, `OPENROWSET`, `OPENDATASOURCE`, `DBCC`, `BACKUP`, `RESTORE`, `KILL`, `RECONFIGURE`) or a second top-level `SELECT`/`WITH` not preceded by `UNION`/`INTERSECT`/`EXCEPT` is rejected (`SINGLE_SELECT_REQUIRED` / `MULTI_BATCH_NOT_ALLOWED`).
3. **Session Consistency, Positional Metadata & Caps:**
   - Every submission query executes with `request.arrayRowMode = true` so `mssql`/`tedious` preserves exact column positions, duplicate column names, and unnamed computed columns (`""`), alongside per-column TDS type metadata (`column.type.name`).
   - Runner prepends prolog on the **same session and request** ending with `;\n` (required for CTEs starting with `WITH` and safe against leading comments):
     ```sql
     SET DATEFORMAT DMY; SET LOCK_TIMEOUT 2000; SET ROWCOUNT 501;
     <student_sql>
     ```
     (Line numbers reported in SQL Server `RequestError` are adjusted by `-1` to match the student's 1-based line numbers.)
   - Multi-resultset response (`recordsets.length !== 1`) → `SQL_ERROR` (`MULTIPLE_RESULTSETS_NOT_ALLOWED`).
   - Row count `> 500` (501 rows returned due to `SET ROWCOUNT 501`) → `SQL_ERROR` (`OUTPUT_LIMIT_EXCEEDED`).
4. **Limits & `tedious` Error-Classification Matrix:**
   - `MAX_SQL_BYTES = 16384`, `QUERY_TIMEOUT_MS = 3000`, `LOCK_TIMEOUT_MS = 2000`, `MAX_OUTPUT_ROWS = 500`, `MAX_CONCURRENCY = 4`, `QUEUE_TIMEOUT_MS = 5000`.
   - **Error Mapping:**
     | Failure Source | Verdict | HTTP Status | Error `code` |
     | :--- | :--- | :--- | :--- |
     | `sql-guard.ts` violation | `SQL_ERROR` | `200` | `MULTI_BATCH_NOT_ALLOWED` / `SINGLE_SELECT_REQUIRED` / `SELECT_INTO_NOT_ALLOWED` |
     | `recordsets.length !== 1` | `SQL_ERROR` | `200` | `MULTIPLE_RESULTSETS_NOT_ALLOWED` |
     | `rows.length > 500` | `SQL_ERROR` | `200` | `OUTPUT_LIMIT_EXCEEDED` |
     | `RequestError` (`code === 'ETIMEOUT'` or `number === 1222`) | `TIMEOUT` | `200` | `QUERY_TIMEOUT` |
     | `RequestError` (other SQL numbers: 102, 207, 208, 229, 242, 916, etc.) | `SQL_ERROR` | `200` | `SQL_EXECUTION_ERROR` |
     | `ConnectionError` (incl. connect `ETIMEOUT`, `ESOCKET`, `ELOGIN`) / Pool error | `SYSTEM_ERROR` | `503` | `DB_UNAVAILABLE` |
     | Concurrency semaphore `QueueTimeoutError` | `SYSTEM_ERROR` | `503` | `QUEUE_TIMEOUT` |
     | Unexpected internal exception | `SYSTEM_ERROR` | `503` | `INTERNAL_ERROR` |

### 5.2 Typed Normalization & Comparison Rules (M1C)
1. **Column Count & Names:**
   - Using `arrayRowMode = true` column metadata array `columns`:
   - If `actualColumns.length !== expectedColumns.length` → `WA` (`COLUMN_COUNT_MISMATCH`).
   - Compare positionally: `actualColumns[i].name.trim().toUpperCase() === expectedColumns[i].name.toUpperCase()`. Mismatch or empty name `""` → `WA` (`COLUMN_NAME_MISMATCH`).
2. **TDS-Metadata Typed Canonicalization (`value-normalizer.ts`):**
   - Inspect **TDS column metadata `column.type.name`** (case-insensitive), NOT JS `typeof` alone (critical because `tedious` delivers `BigInt` as JS `string` and `SmallDateTime` as UTC `Date`).
   - TDS Type Family Mapping:
     - `Int`, `BigInt`, `SmallInt`, `TinyInt`, `Decimal`, `Numeric`, `Money`, `SmallMoney`, `Float`, `Real` → `'decimal'`
     - `Date`, `SmallDateTime`, `DateTime`, `DateTime2`, `DateTimeOffset` → `'datetime'`
     - `Char`, `NChar`, `VarChar`, `NVarChar`, `Text`, `NText`, `UniqueIdentifier` → `'string'`
     - `Bit` → `'boolean'`
   - Cell Normalization:
     - `value === null || value === undefined` → `{ kind: 'null' }`. Matches ONLY `{ kind: 'null' }` (never `""`, `0`, or `'NULL'`). **Untyped `NULL` nuance:** In SQL Server, `SELECT NULL AS col` emits TDS type `Int`; therefore, `TYPE_MISMATCH` is checked on **non-NULL cells** (and when all rows are empty, column metadata is still checked except when all cells are NULL; specifically: if a row has a non-NULL cell whose TDS type family !== `expectedColumns[i].type` → `WA` with `TYPE_MISMATCH`; if a column has rows and the expected cell is non-NULL while actual is `NULL`, row comparison detects content mismatch without false type error).
     - `'decimal'` → `{ kind: 'decimal', canonical: string }`:
       - Accepts JS `string` (for `BigInt` / decimal strings) or finite JS `number` (rejects `NaN`/`Infinity`).
       - Expands scientific notation (`1e-7` → `0.0000001`, `1.5e+6` → `1500000`) via exact string digit shifting (no float precision loss on `BigInt` strings!).
       - Strips leading integer zeros (keeping single `"0"`), strips trailing fractional zeros and trailing decimal point (`"0.00"` → `"0"`, `"0.50"` → `"0.5"`, `"500000.0000"` → `"500000"`), normalizes `"-0"` → `"0"`.
     - `'datetime'` → `{ kind: 'datetime', canonical: 'YYYY-MM-DDTHH:mm:ss.SSS' }`:
       - Driver configured with `options.useUTC = true`. Reads `getUTCFullYear()`, `getUTCMonth()`, `getUTCDate()`, `getUTCHours()`, `getUTCMinutes()`, `getUTCSeconds()`, `getUTCMilliseconds()` from `Date` objects so stored SQL Server wall-clock date/time is preserved without host timezone shift. Distinct from `'string'` `'2006-10-15'`.
     - `'string'` → `{ kind: 'string', canonical: string }`:
       - Right-trims trailing ASCII spaces (`s.replace(/ +$/, '')`) to align SQL Server `CHAR(N)` right-padding with `VARCHAR(N)` while preserving leading spaces and exact case/Unicode characters.
     - `'boolean'` → `{ kind: 'boolean', canonical: 'true' | 'false' }`.
3. **Row Comparison:**
   - `orderSensitive: false`: **Multiset equality** on canonical typed row tuples (keyed by JSON serialization of typed `{kind, canonical}` cells, comparing exact multiplicity counts). If distinct row set matches but counts differ → `DUPLICATE_MISMATCH`; else if total row counts differ → `ROW_COUNT_MISMATCH`; else `CONTENT_MISMATCH`.
   - `orderSensitive: true`: First checks multiset equality; if multiset matches (same rows and counts) but positional sequence `actual[i] !== expected[i]` → `ORDER_MISMATCH` (with `firstMismatchRowIndex` on Standard, `null` on Edge). Otherwise reports `DUPLICATE_MISMATCH` / `ROW_COUNT_MISMATCH` / `CONTENT_MISMATCH`.
4. **Strict Non-Leaking Diff Policy:**
   - **Standard (`isHidden: false`):** Bounded `actualPreview` (max 20 rows), `expectedRowCount`, `actualRowCount`, `missingRowCount`, `extraRowCount`, up to 5 `extraRows` from student's own output, and `orderMismatch.firstMismatchRowIndex`. Never exposes `solutionSql` or full expected oracle table.
   - **Edge (`isHidden: true`):** `actualPreview` is ALWAYS `null`, `previewTruncated` is ALWAYS `false`, `expectedRowCount` / `missingRowCount` / `extraRowCount` / `extraRows` / `firstMismatchRowIndex` are **NEVER** exposed. Returns ONLY `reasonCode`, generic non-leaking `message`, `actualRowCount`, `hasMissingRows` (boolean), `hasExtraRows` (boolean), and non-row-leaking `columnMismatch` / `typeMismatch`.

---

## 6. Task Breakdown, Ownership & Acceptance Matrix

**Sequencing Note:** Immediately after M0 PASS, Lead creates root/backend workspace manifests (`package.json`, `backend/package.json`, `backend/tsconfig.json`, `.gitignore`, `.env.example`) and installs backend dependencies once so `runner-worker`, `fixtures-worker`, and `grader-worker` can run in parallel on strictly disjoint files without manifest write conflicts.

| Task ID | Milestone | Owner | Owned Files / Modules | Dependencies | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **T0-1** | M0 | Lead | Workspace audit, SQL Server preflight, `IMPLEMENTATION_PLAN.md`, `SESSION_STATUS.md` | None | Repo audited; real SQL Server connected with version & T-SQL verified; plan complete. |
| **T0-2** | M0 | `reviewer` | Read-only critique of `IMPLEMENTATION_PLAN.md` | T0-1 | Independent review of API contract, grading rules, security boundaries, and acceptance coverage; zero unresolved blockers before M1 starts. |
| **T1-0** | M1 Prep | Lead | `package.json`, `.gitignore`, `.env.example`, `backend/package.json`, `backend/tsconfig.json`, `backend/vitest.config.ts` | M0 PASS | Shared workspace manifests & backend deps installed; disjoint worker directories ready. |
| **T1-A** | M1A | `runner-worker` | `scripts/sql-dev.sh`, `backend/src/config/env.ts`, `backend/src/runner/*`, `backend/test/unit/sql-guard.spec.ts`, `backend/test/integration/runner.integration.spec.ts` | T1-0 (+ `fixtures/v1/sql/*` for seed integration) | Repeatable SQL start + idempotent seed for `IT004_QLBH_STD` & `IT004_QLBH_EDGE`; two isolated logins `it004_ro_std` and `it004_ro_edge` denied writes/DDL/view-any-db AND cross-DB `SELECT` from `IT004_QLBH_EDGE.dbo.HOADON` on `standardPool` denied by SQL Server; DMY active on execution session; `arrayRowMode = true`; token-level `sql-guard` rejects `GO`, semicolon-less multi-statement, `SELECT INTO`, allows CTEs; timeout, 500-row cap, concurrency verified against real SQL Server. |
| **T1-B** | M1B | `fixtures-worker` | `fixtures/v1/sql/schema.sql`, `fixtures/v1/sql/seed-standard.sql`, `fixtures/v1/sql/seed-edge.sql`, `fixtures/v1/problems.v1.json`, `fixtures/v1/corpus.v1.json`, `fixtures/v1/ORACLE_NOTES.md`, `backend/src/fixtures/*` | T1-0 | 3 versioned QLBH practice problems (attributed as practice fixtures); hand-verified expected columns/types/rows across unified std & edge datasets documented in `ORACLE_NOTES.md`; >=1 reference, >=1 equivalent, >=1 wrong solution per problem; `qlbh-02` (`NOT IN`) and `qlbh-03` (`TOP 1`) wrong solutions pass Standard and fail Edge; `qlbh-01` has `10/02/2006` DMY trap, `31/12/2006` `500000` boundary, and same-date `15/11/2006` tie-break; fixture loader strips hidden fields on public views. |
| **T1-C** | M1C | `grader-worker` | `backend/src/grader/*`, `backend/src/api/*`, `backend/src/main.ts`, `backend/src/app.module.ts`, `backend/test/unit/result-comparator.spec.ts`, `backend/test/integration/grading.integration.spec.ts` | T1-0 (unit work parallel); T1-A + T1-B for integration | Unit tests for TDS-metadata typed normalization (NULL, `BigInt` string, `DECIMAL`/`MONEY`, scientific notation, UTC `SMALLDATETIME`, `CHAR` right-trim), multiset duplicates, order+tie-break, column/alias rules, non-leaking hidden Edge diff. Real SQL Server integration tests proving: reference & equivalent pass; duplicates/order/NULL handled; std-pass/edge-fail caught; syntax/timeout/system errors strictly distinct from WA; cross-DB query blocked; clean re-seed repeatable. |
| **T1-R** | M1 Gate | `reviewer` | Independent code review + test re-run (read-only) | T1-A, T1-B, T1-C | Reviewer verifies diff, scope, security boundaries, zero leakage, and independently runs full unit + real SQL Server integration suite from clean re-seed. Max 2 fix–review cycles. |
| **T2-A/B** | M2A/M2B | `ui-worker` | `frontend/*` (Next.js + Tailwind + Monaco Editor) | M1 PASS | Minimal local workspace: select any of 3 problems, view description + tabular QLBH schema + live standard sample rows, edit T-SQL in Monaco, submit with loading state, view verdict + Standard/Edge diff or SQL/timeout/system error, edit & resubmit. No mocked frontend fixtures, no out-of-scope M3–M6 features. |
| **T2-C** | M2C | `ui-worker` + Lead | `frontend/e2e/workspace.e2e.mjs`, `README.md` | T2-A/B | Real E2E against live frontend + backend + SQL Server covering all 3 problems AND demonstrating on web: submit `qlbh-02` `NOT IN` → Standard PASS / Edge FAIL (`WA`), edit to `NOT EXISTS` → resubmit → `AC`. Verified visually via built-in browser subagent + automated E2E. |
| **T2-R** | M2 Gate | `reviewer` | Independent review + E2E/regression re-run (read-only) | T2-C | Reviewer checks scope, README commands, and independently runs backend + frontend tests from clean fixture state. Max 2 fix–review cycles. |

---

## 7. Known Assumptions, Risks & Blockers

1. **Asahi 16 KB page kernel:** Resolved in M0 via `muvm` (4 KB KVM microVM) + native `ext4` loopback + `bwrap` + `passt`. Risk: host currently has ~5.3 GiB free disk, so we keep `node_modules` lean and avoid extra container image copies.
2. **Port hygiene:** Local-only ports: SQL Server `127.0.0.1:14331`, NestJS API `127.0.0.1:3001`, Next.js Frontend `127.0.0.1:3000`.
3. **Browser E2E tooling:** System has `firefox` and built-in `browser` subagent; no system Chromium binary installed. For M2C we will combine automated E2E against live frontend+backend+SQL Server and real interactive browser verification via the built-in browser subagent, explicitly noting any tooling detail in `SESSION_STATUS.md`.
4. **No `AGENTS.md` / No Git repo:** Documented in M0 inventory; we will NOT initialize git or modify non-project files unless explicitly asked.
