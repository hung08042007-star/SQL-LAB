# Spec: MVP `SELECT` Grading (`QLBH` Practice Fixtures)

- **Fixture Attribution:** All schemas, datasets, and problem statements in `fixtures/v1/` are **custom practice fixtures** inspired by the IT004 `QLBH` 5-table domain (`KHACHHANG`, `NHANVIEN`, `SANPHAM`, `HOADON`, `CTHD`). They are **NOT** official UIT exam papers.
- **Technical Contract Reference:** Full API JSON shapes, TDS normalization rules, `sql-guard` grammar, and error-classification matrix are locked in `IMPLEMENTATION_PLAN.md` (§3–§5).

---

## Gate 1 — M1 Partial: Vertical Slice `qlbh-02-never-bought-null` (MERGED)

| Test ID | Scenario | Real DB Assertion | Expected Outcome |
| :--- | :--- | :--- | :--- |
| **`NULL-01`** | Submit wrong `NOT IN (SELECT MAKH FROM HOADON WHERE YEAR(NGHD) = 2006)` | Live `IT004_QLBH_STD` + `IT004_QLBH_EDGE` | HTTP `200`, overall `WA`, Standard `AC`, Edge `WA` (`actualRowCount: 0`, `ROW_COUNT_MISMATCH`, `hasMissingRows: true`, `hasExtraRows: false`). |
| **`NULL-02`** | Submit fixed `NOT EXISTS` and equivalent `LEFT JOIN ... IS NULL` | Live Standard + Edge | HTTP `200`, overall `AC`, Standard `AC`, Edge `AC`. |
| **`NULL-03`** | Inspect Edge `WA` + Edge runtime error sanitization (`CAST(HOTEN AS INT)` on hidden `KH06`) | Live Edge `WA` & `SQL_ERROR` responses | `actualPreview === null`, `previewTruncated === false`, no forbidden count/row keys, exact generic sanitized messages in `datasets.edge.error.message` and `summary`, zero hidden values (`KH06`, `Bui Quoc Phong`). |
| **`SEC-01`** | Cross-DB read `IT004_QLBH_EDGE.dbo.KHACHHANG` & writes via `it004_ro_std` | Direct SQL Server execution + API submission | Denied by SQL Server (`916`/`229`/`262`); API returns `SQL_ERROR` + Edge `SKIPPED`, zero hidden Edge data. |

---

## Gate 2 — M1 Full: All 3 QLBH Problems, All 5 Verdicts & Bidirectional Isolation (ACTIVE)

### Problems Added in Gate 2
1. **`qlbh-01-date-order` (`orderSensitive: true`):**
   - Liệt kê hóa đơn (`SOHD`, `NGHD`, `TRIGIA`) từ ngày `01/10/2006` đến hết ngày `31/12/2006` (DMY) có `TRIGIA >= 500000`, sắp xếp theo `NGHD ASC, SOHD ASC`.
   - Expected columns: `[{ name: "SOHD", type: "decimal" }, { name: "NGHD", type: "datetime" }, { name: "TRIGIA", type: "decimal" }]`.
   - Edge traps: `10/02/2006` (DMY vs MDY), `31/12/2006` with exact `TRIGIA = 500000`, same-date pair `15/11/2006` (`SOHD 2004` has `3,200,000`, `SOHD 2005` has `1,800,000`).
2. **`qlbh-03-max-ties` (`orderSensitive: false`):**
   - Tìm tháng (`THANG`) và tổng doanh thu (`DOANHTHU`) của tháng có tổng `TRIGIA` lớn nhất năm `2006`; liệt kê tất cả các tháng đồng hạng.
   - Expected columns: `[{ name: "THANG", type: "decimal" }, { name: "DOANHTHU", type: "decimal" }]`.
   - Edge traps: 2 tied months in 2006 (Month 10 = `5,000,000` including walk-in invoice `2003`, Month 11 = `5,000,000`), plus 2007 month exceeding `5,000,000`.

### Mandatory Acceptance Tests (`npm run verify:m1` — Gate 2)

| Test ID | Scenario | Real DB Assertion | Expected Outcome |
| :--- | :--- | :--- | :--- |
| **`DATE-01`** | `qlbh-01-date-order`: submit reference (`BETWEEN '01/10/2006' AND '31/12/2006' ... ORDER BY NGHD ASC, SOHD ASC`) and equivalent (`>=`/`<=` with `CAST(... AS SMALLDATETIME)`) | Live Standard + Edge | Both return HTTP `200`, `verdict: "AC"`, Standard `AC` (3 rows), Edge `AC` (5 rows, excluding `10/02/2006`). |
| **`DATE-02`** | `qlbh-01-date-order`: submit `TRIGIA > 500000` (misses Edge boundary `500000`) and `ORDER BY NGHD ASC, TRIGIA ASC` (wrong tie-break on `15/11/2006`) | Live Standard + Edge | Both pass Standard (`AC`) and fail Edge (`WA`: `ROW_COUNT_MISMATCH` for `> 500000`, `ORDER_MISMATCH` for wrong tie-break) with zero Edge data/index leakage. |
| **`DATE-03`** | `qlbh-01-date-order`: submit `ORDER BY NGHD DESC` | Live Standard + Edge | HTTP `200`, `verdict: "WA"`, Standard `WA` with `reasonCode: "ORDER_MISMATCH"` and `orderMismatch.firstMismatchRowIndex === 0`. |
| **`TIES-01`** | `qlbh-03-max-ties`: submit `SELECT TOP 1 ...` (missing `WITH TIES`) | Live Standard + Edge | HTTP `200`, `verdict: "WA"`, Standard `AC` (1 row), Edge `WA` (`actualRowCount: 1`, `ROW_COUNT_MISMATCH`, `hasMissingRows: true`, `hasExtraRows: false`). |
| **`TIES-02`** | `qlbh-03-max-ties`: submit `TOP 1 WITH TIES`, equivalent `HAVING >= ALL`, equivalent CTE `DENSE_RANK()`, and wrong missing-alias `SELECT TOP 1 WITH TIES MONTH(NGHD), SUM(TRIGIA)` | Live Standard + Edge | Reference + 2 equivalents return `AC`; missing-alias returns `WA` (`COLUMN_NAME_MISMATCH`). |
| **`VERDICT-01`** | Duplicate multiplicity & multiset mismatch on `qlbh-02` (query returning duplicate `KH04` alongside expected rows) | Live Standard + Edge | HTTP `200`, `verdict: "WA"`, Standard `diff.reasonCode === "DUPLICATE_MISMATCH"` (`extraRowCount: 1`, `missingRowCount: 0`). |
| **`VERDICT-02`** | `SQL_ERROR` cases: syntax error, `GO` batch, semicolon-less multi-statement, `SELECT INTO`, and `>500` rows (`OUTPUT_LIMIT_EXCEEDED`) | Live Standard (Edge short-circuited) | HTTP `200`, `verdict: "SQL_ERROR"` (NEVER `WA`), `datasets.edge.verdict === "SKIPPED"`. |
| **`VERDICT-03`** | Real SQL Server `TIMEOUT` on Standard (heavy Cartesian query exceeding `QUERY_TIMEOUT_MS`) AND real Edge-only `TIMEOUT` (fast on Standard, heavy only when hidden `KH06` exists) | Live SQL Server `requestTimeout` | Standard timeout: HTTP `200`, `verdict: "TIMEOUT"`, Edge `SKIPPED`. Edge-only timeout: HTTP `200`, `verdict: "TIMEOUT"`, Standard `AC`, Edge `TIMEOUT` with sanitized generic message. |
| **`VERDICT-04`** | Real `SYSTEM_ERROR` via closed local TCP port (no mock) for both Standard unreachable and Edge-only unreachable | Real `tedious` `ConnectionError` (`ECONNREFUSED`) | HTTP `503`, `verdict: "SYSTEM_ERROR"` (NEVER `WA`); Standard unreachable → Edge `SKIPPED`; Edge-only unreachable → Standard `AC`, Edge `SYSTEM_ERROR` with sanitized generic message. |
| **`SEC-02`** | Bidirectional DB isolation: `it004_ro_std` denied cross-DB read from `IT004_QLBH_EDGE` & writes on `STD`; `it004_ro_edge` denied cross-DB read from `IT004_QLBH_STD` & writes/DDL on `EDGE` | Direct SQL Server connections as both logins | Every cross-DB read and write/DDL statement rejected by SQL Server permissions. |
| **`API-01`** | `GET /api/health` | Live NestJS HTTP + both DBs | HTTP `200`, `status: "ok"`, `sqlServer.connected: true`, `databases.standard.connected: true`, `databases.edge.connected: true`. |
| **`API-02`** | `GET /api/problems`, `GET /api/problems/:id`, `404` unknown id, `400` empty / `>16KB` SQL | Live NestJS HTTP + Standard preview | Lists all 3 problems without `oracles`/`solutionSql`; detail returns tabular QLBH schema + live Standard `sampleRows` without any Edge-only rows (`KH06`); validation returns `404`/`400`. |
