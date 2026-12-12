# Tài liệu Thiết kế Kỹ thuật – Nền tảng Luyện tập T-SQL IT004 (UIT)
**Phiên bản:** Phase 1 – Kiến trúc Lõi, Sandbox & Bộ máy Chấm bài  
**Mục tiêu:** Xây dựng hệ thống web thực hành T-SQL chuyên biệt cho môn *Thực hành Cơ sở dữ liệu (IT004 – UIT)* chạy trên **Microsoft SQL Server thực tế**, hỗ trợ chuẩn xác `SET DATEFORMAT DMY`, `TOP N WITH TIES`, `SMALLDATETIME`, `TRIGGER` (`INSERTED`/`DELETED`) và `Stored Procedure`.

---

## 1. Kiến trúc Thông tin & Stack Công nghệ

### 1.1. 4 Phân hệ Chức năng Chính
1. **Không gian Thực hành T-SQL (Interactive SQL Workspace):**
   * *Cột trái:* Đề bài, thẻ gợi ý mở khóa theo **Quy trình tư duy 4 bước**, và **Sơ đồ ERD tương tác** (nhấp vào bảng xem PK/FK và cảnh báo nút thắt).
   * *Cột phải trên:* **Monaco Editor** cấu hình autocomplete T-SQL theo lược đồ, nút bật/tắt nhanh `SET DATEFORMAT DMY`, công cụ xem dữ liệu mẫu.
   * *Cột phải dưới:* Bảng kết quả, so sánh chênh lệch (**Diff Engine**) với đáp án chuẩn, lỗi SQL Server gốc và thẻ cảnh báo từ **T-SQL Trap Linter**.
2. **Thư viện Bài tập Phân tầng (Structured Problem Bank):** Lọc đồng thời theo 3 trục: *Lược đồ* (QLBH / QLGV / Đề thi), *Dạng bài* (13 chuyên đề), và *Mức độ* (Cơ bản / Phân loại / Câu sao `*`).
3. **Sổ tay Tra cứu Nhanh (Cheat Sheet Drawer):** Thanh trượt chứa thứ tự thực thi 6 bước của `SELECT`, kiểu dữ liệu T-SQL và ánh xạ *Từ khóa đề bài → Mẫu code* (tự động khóa khi vào chế độ Thi thử).
4. **Phòng Thi Giả lập IT004 (Exam Simulator):** Đề thi 60/70/90 phút (3 phần chuẩn), đồng hồ đếm ngược, cảnh báo phân bổ thời gian và xuất trọn bộ bài làm thành file `<MSSV>.sql`.

### 1.2. Stack Công nghệ
* **Frontend:** Next.js (TypeScript) + Tailwind CSS + **Monaco Editor** + **React Flow** (ERD tương tác).
* **Backend API:** NestJS (TypeScript) sử dụng driver `mssql` (`tedious`).
* **Platform DB:** Microsoft SQL Server 2022 (lưu 7 bảng lõi của hệ thống).
* **T-SQL Sandbox:** Container **Microsoft SQL Server 2022 on Linux (Docker)** tách biệt mạng nội bộ (`internal: true`), kết hợp **Database Pool + Database Snapshot**.

---

## 2. Cấu trúc Danh mục Bài tập (4 Nhóm – 13 Chuyên đề)

| Nhóm danh mục | Chuyên đề / Dạng bài | Lược đồ chính | Điểm kiểm tra & Bẫy trọng tâm |
| :--- | :--- | :--- | :--- |
| **A. DDL / DML** | 1. Tạo bảng, PK, FK & `ALTER TABLE` | QLBH, QLGV, Đề 11/12 | Thứ tự cha–con, vòng tham chiếu `KHOA ↔ GIAOVIEN`, `LOP ↔ HOCVIEN`, `SET DATEFORMAT DMY`. |
| **A. DDL / DML** | 2. Cập nhật & Sao chép (`INSERT`, `UPDATE`, `DELETE`, `SELECT INTO`) | QLBH, QLGV | Giá trị dẫn xuất (`DIEMTB`, `XEPLOAI`), an toàn `WHERE`, `CAST` không làm tròn. |
| **B. Truy vấn Nền tảng** | 3. Mẫu 1 – Lọc đa tiêu chí, chuỗi & ngày tháng | QLBH, QLGV | Độ ưu tiên `AND`/`OR`, gom `IN`, tính tuổi bằng `DATEADD(YEAR, -18, GETDATE())`. |
| **B. Truy vấn Nền tảng** | 4. Mẫu 2 – Nối nhiều bảng, Self-Join & "Vừa A vừa B" | QLBH, QLGV | `DISTINCT` tránh lặp 1–N; `INTERSECT` hoặc Self-Join; tự nối `DIEUKIEN`. |
| **B. Truy vấn Nền tảng** | 5. Mẫu 3 – Phủ định tập hợp ("Không / Chưa từng") | QLBH, QLGV | Bẫy `NULL` của `NOT IN` (khách vãng lai); đặt lọc thời gian *bên trong* `NOT EXISTS`. |
| **B. Truy vấn Nền tảng** | 6. Mẫu 4 – Gom nhóm & Lọc nhóm (`GROUP BY` / `HAVING`) | QLBH, QLGV, Đề 12 | Tách `WHERE` và `HAVING`; phân biệt `COUNT(DISTINCT MASP)` với `SUM(SL)`. |
| **C. Truy vấn Nâng cao** | 7. Mẫu 5 – Cực trị toàn cục & Đồng hạng | QLBH, QLGV, Đề 11 | Xử lý đồng hạng bằng `TOP 1 WITH TIES` hoặc `HAVING ... >= ALL (...)`. |
| **C. Truy vấn Nâng cao** | 8. Mẫu 6 – Cực trị theo phân nhóm ("Mỗi nước / Từng lớp") | QLBH (C43), QLGV | Derived Table + `JOIN` (bắt buộc Alias) hoặc `RANK() OVER (PARTITION BY ...)`. |
| **C. Truy vấn Nâng cao** | 9. Mẫu 7 – Top N dòng vs. Top N mức giá/hạng | QLBH (C27–31) | Tách `SELECT DISTINCT TOP 3 GIA` và phân biệt phạm vi toàn bảng / nhóm con. |
| **C. Truy vấn Nâng cao** | 10. Mẫu 8 – Phép chia ("Tất cả") vs. "Môn nào cũng đạt" | QLBH (C19), QLGV (C31, 33) | Phép chia 2 lớp `NOT EXISTS`; "môn nào cũng đạt" phải `INNER JOIN KETQUATHI`. |
| **C. Truy vấn Nâng cao** | 11. Mẫu 9 – Trạng thái lần thi sau cùng (`MAX(LANTHI)`) | QLGV (C32) | Correlated Subquery khớp đồng thời cả `MAHV` và `MAMH`. |
| **D. Ràng buộc & SP** | 12. Ràng buộc nội bảng (`CHECK`) & Liên bảng (`TRIGGER`) | QLBH, QLGV | `CHECK` 1 dòng (`KQUA`–`DIEM`); `TRIGGER` dùng `IF EXISTS` trên `INSERTED`/`DELETED` đa dòng. |
| **D. Ràng buộc & SP** | 13. Thủ tục lưu trữ (`Stored Procedure`) | QLBH, QLGV | Tham số `INPUT`/`OUTPUT`, xử lý `ISNULL` khi không có bản ghi. |

---

## 3. Thiết kế Cơ sở Dữ liệu Lõi (Platform DB – 7 Bảng)

Hệ thống sử dụng SQL Server 2016+ với ràng buộc `ISJSON()` kiểm soát cấu hình JSON cho ERD, gợi ý 4 bước và mảng bẫy phát hiện.

```sql
CREATE DATABASE IT004_Platform;
GO
USE IT004_Platform;
GO

-- 1. USERS
CREATE TABLE users (
    user_id       INT IDENTITY(1,1) PRIMARY KEY,
    mssv          VARCHAR(15)   NOT NULL UNIQUE,
    full_name     NVARCHAR(100) NOT NULL,
    email         VARCHAR(150)  NOT NULL UNIQUE,
    password_hash VARCHAR(255)  NOT NULL,
    role          VARCHAR(20)   NOT NULL DEFAULT 'student',
    created_at    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CHK_users_role CHECK (role IN ('student', 'admin'))
);

-- 2. SCHEMAS
CREATE TABLE schemas (
    schema_id          INT IDENTITY(1,1) PRIMARY KEY,
    code               VARCHAR(30)   NOT NULL UNIQUE,
    name               NVARCHAR(150) NOT NULL,
    erd_json           NVARCHAR(MAX) NOT NULL,
    init_sql_standard  NVARCHAR(MAX) NOT NULL,
    init_sql_edge_case NVARCHAR(MAX) NOT NULL,
    schema_traps_json  NVARCHAR(MAX) NULL,
    CONSTRAINT CHK_schemas_erd_json   CHECK (ISJSON(erd_json) = 1),
    CONSTRAINT CHK_schemas_traps_json CHECK (schema_traps_json IS NULL OR ISJSON(schema_traps_json) = 1)
);

-- 3. CATEGORIES
CREATE TABLE categories (
    category_id  INT IDENTITY(1,1) PRIMARY KEY,
    parent_group VARCHAR(30)   NOT NULL,
    name         NVARCHAR(150) NOT NULL,
    slug         VARCHAR(100)  NOT NULL UNIQUE,
    order_index  INT           NOT NULL DEFAULT 1,
    CONSTRAINT CHK_categories_group CHECK (parent_group IN ('DDL_DML', 'BASIC_QUERY', 'ADV_QUERY', 'CONSTRAINT_SP'))
);

-- 4. PROBLEMS
CREATE TABLE problems (
    problem_id         INT IDENTITY(1,1) PRIMARY KEY,
    schema_id          INT           NOT NULL,
    category_id        INT           NOT NULL,
    title              NVARCHAR(200) NOT NULL,
    description_md     NVARCHAR(MAX) NOT NULL,
    problem_type       VARCHAR(20)   NOT NULL,
    difficulty         VARCHAR(20)   NOT NULL,
    solution_sql       NVARCHAR(MAX) NOT NULL,
    hints_4_steps_json NVARCHAR(MAX) NULL,
    order_sensitive    BIT           NOT NULL DEFAULT 0,
    CONSTRAINT FK_problems_schema   FOREIGN KEY (schema_id)   REFERENCES schemas(schema_id),
    CONSTRAINT FK_problems_category FOREIGN KEY (category_id) REFERENCES categories(category_id),
    CONSTRAINT CHK_problems_type    CHECK (problem_type IN ('SELECT', 'DDL', 'DML', 'CHECK', 'TRIGGER', 'PROCEDURE')),
    CONSTRAINT CHK_problems_diff    CHECK (difficulty IN ('easy', 'medium', 'hard', 'star')),
    CONSTRAINT CHK_problems_hints   CHECK (hints_4_steps_json IS NULL OR ISJSON(hints_4_steps_json) = 1)
);

-- 5. TEST_CASES
CREATE TABLE test_cases (
    test_case_id     INT IDENTITY(1,1) PRIMARY KEY,
    problem_id       INT           NOT NULL,
    dataset_type     VARCHAR(20)   NOT NULL,
    setup_sql        NVARCHAR(MAX) NULL,
    assertion_sql    NVARCHAR(MAX) NULL,
    expected_outcome VARCHAR(20)   NOT NULL,
    is_hidden        BIT           NOT NULL DEFAULT 1,
    CONSTRAINT FK_testcases_problem FOREIGN KEY (problem_id) REFERENCES problems(problem_id) ON DELETE CASCADE,
    CONSTRAINT CHK_testcases_ds     CHECK (dataset_type IN ('standard', 'edge_case')),
    CONSTRAINT CHK_testcases_out    CHECK (expected_outcome IN ('result_set', 'must_succeed', 'must_fail'))
);

-- 6. EXAM_SESSIONS
CREATE TABLE exam_sessions (
    session_id        INT IDENTITY(1,1) PRIMARY KEY,
    user_id           INT            NOT NULL,
    duration_minutes  INT            NOT NULL,
    started_at        DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
    submitted_at      DATETIME2      NULL,
    score             DECIMAL(4,2)   NULL,
    exported_sql_file NVARCHAR(MAX)  NULL,
    CONSTRAINT FK_exams_user   FOREIGN KEY (user_id) REFERENCES users(user_id),
    CONSTRAINT CHK_exams_dur   CHECK (duration_minutes IN (60, 70, 90)),
    CONSTRAINT CHK_exams_score CHECK (score IS NULL OR (score BETWEEN 0 AND 10)),
    CONSTRAINT CHK_exams_time  CHECK (submitted_at IS NULL OR submitted_at >= started_at)
);

-- 7. SUBMISSIONS
CREATE TABLE submissions (
    submission_id       INT IDENTITY(1,1) PRIMARY KEY,
    user_id             INT           NOT NULL,
    problem_id          INT           NOT NULL,
    session_id          INT           NULL,
    submitted_sql       NVARCHAR(MAX) NOT NULL,
    status              VARCHAR(10)   NOT NULL,
    passed_tests        INT           NOT NULL DEFAULT 0,
    total_tests         INT           NOT NULL DEFAULT 0,
    detected_traps_json NVARCHAR(MAX) NULL,
    execution_time_ms   INT           NOT NULL DEFAULT 0,
    created_at          DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_submissions_user    FOREIGN KEY (user_id)    REFERENCES users(user_id),
    CONSTRAINT FK_submissions_problem FOREIGN KEY (problem_id) REFERENCES problems(problem_id),
    CONSTRAINT FK_submissions_session FOREIGN KEY (session_id) REFERENCES exam_sessions(session_id),
    CONSTRAINT CHK_submissions_status CHECK (status IN ('AC', 'WA', 'RE', 'TLE')),
    CONSTRAINT CHK_submissions_tests  CHECK (passed_tests >= 0 AND total_tests >= passed_tests),
    CONSTRAINT CHK_submissions_traps  CHECK (detected_traps_json IS NULL OR ISJSON(detected_traps_json) = 1)
);

CREATE NONCLUSTERED INDEX IX_problems_schema_cat ON problems(schema_id, category_id, difficulty);
CREATE NONCLUSTERED INDEX IX_submissions_user_prob ON submissions(user_id, problem_id, created_at DESC);
CREATE NONCLUSTERED INDEX IX_testcases_problem ON test_cases(problem_id, is_hidden);
GO
```

---

## 4. Kiến trúc Cô lập Sandbox (Docker + Database Pool NestJS)

### 4.1. Cấu hình `docker-compose.yml`
Tách biệt `platform-db` và `mssql-sandbox` (đặt trong mạng `sandbox_net` với `internal: true`, giới hạn 2 CPU / 2GB RAM).

```yaml
version: "3.9"

services:
  platform-db:
    image: mcr.microsoft.com/mssql/server:2022-latest
    container_name: it004_platform_db
    environment:
      ACCEPT_EULA: "Y"
      MSSQL_PID: "Developer"
      MSSQL_SA_PASSWORD: "${PLATFORM_SA_PASSWORD}"
      MSSQL_MEMORY_LIMIT_MB: 1024
    volumes:
      - platform_data:/var/opt/mssql
    networks:
      - app_net

  mssql-sandbox:
    image: mcr.microsoft.com/mssql/server:2022-latest
    container_name: it004_mssql_sandbox
    environment:
      ACCEPT_EULA: "Y"
      MSSQL_PID: "Developer"
      MSSQL_SA_PASSWORD: "${SANDBOX_SA_PASSWORD}"
      MSSQL_MEMORY_LIMIT_MB: 2048
      MSSQL_AGENT_ENABLED: "false"
    deploy:
      resources:
        limits:
          cpus: "2.0"
          memory: 2560M
    tmpfs:
      - /var/opt/mssql/tmp:size=256M
    volumes:
      - sandbox_data:/var/opt/mssql/data
      - ./docker/sandbox-init.sql:/init/sandbox-init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "/opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P \"$${MSSQL_SA_PASSWORD}\" -C -Q \"SELECT 1\" || exit 1"]
      interval: 10s
      timeout: 5s
      retries: 10
    networks:
      - sandbox_net

  api:
    build: ./backend
    container_name: it004_api
    depends_on:
      mssql-sandbox:
        condition: service_healthy
      platform-db:
        condition: service_started
    environment:
      SANDBOX_HOST: "mssql-sandbox"
      SANDBOX_ADMIN_USER: "sa"
      SANDBOX_ADMIN_PASS: "${SANDBOX_SA_PASSWORD}"
      SANDBOX_RUNNER_USER: "sandbox_runner"
      SANDBOX_RUNNER_PASS: "${SANDBOX_RUNNER_PASSWORD}"
      SANDBOX_POOL_SIZE: 5
      SANDBOX_TIMEOUT_MS: 5000
    ports:
      - "3000:3000"
    networks:
      - app_net
      - sandbox_net

networks:
  app_net:
    driver: bridge
  sandbox_net:
    driver: bridge
    internal: true

volumes:
  platform_data:
  sandbox_data:
```

### 4.2. Phân quyền Sandbox & Khôi phục Snapshot
* Tắt `xp_cmdshell`, `Ad Hoc Distributed Queries`, `Ole Automation Procedures`.
* Tạo tài khoản `sandbox_runner` (`DENY VIEW ANY DATABASE`), chỉ cấp `db_datareader`, `db_datawriter`, `db_ddladmin` và `GRANT EXECUTE` trong từng slot `Pool_QLBH_01..05` / `Pool_QLGV_01..05`.
* Chụp Snapshot gốc (`Pool_QLBH_01_Snap`) ngay sau khi dựng dữ liệu sạch. Sau mỗi phiên chấm bài DDL/Trigger, quyền `sa` chạy:
  ```sql
  ALTER DATABASE [Pool_QLBH_01] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
  RESTORE DATABASE [Pool_QLBH_01] FROM DATABASE_SNAPSHOT = 'Pool_QLBH_01_Snap';
  ALTER DATABASE [Pool_QLBH_01] SET MULTI_USER;
  ```

### 4.3. Luồng thực thi trong NestJS
1. **Bài `SELECT`:** Chạy trực tiếp trên DB Read-Only (`QLBH_RO`, `QLBH_EDGE_RO`) không chiếm slot Pool.
2. **Bài DDL / `CHECK` / `TRIGGER` / `SP`:**
   * `SandboxPoolService.acquire(schema)` mượn 1 slot sạch (hàng đợi bất đồng bộ, timeout chờ 15s).
   * `SqlExecutorService.executeIsolated()` tách script theo từ khóa `GO` (`splitGoBatches`), mở kết nối bằng `sandbox_runner` với `requestTimeout: 5000` và `SET LOCK_TIMEOUT 3000; SET DATEFORMAT DMY;`.
   * Chạy lần lượt các batch của sinh viên rồi chạy tiếp kịch bản Unit Test.
   * Trong khối `finally`, đóng kết nối `runnerPool` và gọi `resetAndRelease()` để khôi phục Snapshot.

---

## 5. Bộ máy Chấm bài Tự động (Grading Engine)

### 5.1. Bộ dữ liệu biên (Edge-Case Database) cho `SELECT`
Truy vấn `SELECT` được chấm song song trên **Standard DB** và **Edge-Case DB** (chứa sẵn dữ liệu gài bẫy):
* **QLBH:** Hóa đơn `MAKH = NULL` (bắt bẫy `NOT IN`); 2 tháng năm 2006 đồng hạng doanh thu cao nhất (`5.000.000` – bắt thiếu `WITH TIES`); 2 sản phẩm Trung Quốc đồng hạng giá cao nhất (`99.000` – bắt `ROW_NUMBER()` và quên `DISTINCT`).
* **QLGV:** Học viên `K1199` chưa từng thi môn nào (bắt quên `INNER JOIN KETQUATHI` trong bài "môn nào cũng đạt"); Học viên `K1198` thi `CSDL` 3 lần (lần 3 mới đậu) và thi `CTDL` 1 lần đậu luôn (bắt `MAX(LANTHI)` quên khớp `MAMH`).

### 5.2. Nguyên tắc & Kịch bản Unit Test cho `TRIGGER` đa dòng
* **Kỹ thuật cốt lõi:** Lưu kết quả chấm vào biến bảng `@TestResults` (miễn nhiễm với `ROLLBACK TRANSACTION` do Trigger gọi), bọc từng test case trong `BEGIN TRY ... END TRY BEGIN CATCH ... END CATCH` độc lập và kiểm tra trạng thái thực tế trong bảng gốc (Ground-Truth Check).
* **6 Test Case chuẩn cho Trigger `HOADON.NGHD >= KHACHHANG.NGDK`:**
  1. `TC01`: `INSERT` 1 dòng hợp lệ (`NGHD >= NGDK`) → Phải lưu thành công.
  2. `TC02`: `INSERT` 1 dòng vi phạm (`NGHD < NGDK`) → Phải bị chặn và `ROLLBACK` (xác nhận dòng không tồn tại).
  3. `TC03`: `INSERT` khách vãng lai (`MAKH = NULL`) → Phải cho phép lưu.
  4. `TC04`: `INSERT` đa dòng đều hợp lệ (2 dòng cùng lúc) → Bắt lỗi 512 (*Subquery returned more than 1 value*) nếu viết biến đơn.
  5. `TC05`: `INSERT` đa dòng hỗn hợp (1 hợp lệ + 1 vi phạm) → Cả 2 dòng phải bị hủy toàn bộ.
  6. `TC06`: `UPDATE` ngược trên `KHACHHANG` (`NGDK > NGHD` đã có) → Kiểm tra Trigger 2 chiều.

---

## 6. Bộ Phân tích Tĩnh T-SQL Trap Linter (`TRAP_01` → `TRAP_08`)

Chạy trước khi gửi câu lệnh vào SQL Server Sandbox, sử dụng **xóa comment giữ nguyên số dòng (`\n`)** và **bộ quét ngoặc cân bằng (`findMatchingParen`)** để trả về JSON khớp `submissions.detected_traps_json`:

| Mã bẫy (`trap_code`) | Mức độ | Dấu hiệu phát hiện |
| :--- | :--- | :--- |
| `TRAP_01_DATEFORMAT` | `error` / `warning` | Có hằng `'dd/mm/yyyy'` nhưng thiếu `SET DATEFORMAT DMY`. |
| `TRAP_02_NOT_IN_NULL` | `error` / `warning` | `NOT IN (SELECT ...)` không có `IS NOT NULL` (đặc biệt `MAKH`, `TRGLOP`, `TRGKHOA`). |
| `TRAP_03_TOP_NO_TIES` | `error` / `warning` | `SELECT TOP 1` (không phải `DISTINCT TOP`) nhưng thiếu `WITH TIES`. |
| `TRAP_04_DATE_MATH_CAST` | `error` / `warning` | `GETDATE() - <cột>` hoặc `CAST(... AS INT)` trên biểu thức chia/thập phân. |
| `TRAP_05_DERIVED_NO_ALIAS` | `error` | `FROM (SELECT ...)` hoặc `JOIN (SELECT ...)` thiếu bí danh sau dấu `)`. |
| `TRAP_06_CASE_ORDER` | `warning` | Nhánh `CASE WHEN` có ngưỡng thấp đặt trước ngưỡng cao. |
| `TRAP_07_MAX_LANTHI_NO_MAMH` | `error` | Subquery `MAX(LANTHI)` khớp `MAHV` nhưng quên khớp `MAMH`. |
| `TRAP_08_TIME_OUTSIDE_NOT_EXISTS` | `error` | Lọc `YEAR(NGHD)` ở bảng ngoài `SANPHAM` thay vì đặt bên trong `NOT EXISTS`. |

**Định dạng đối tượng JSON đầu ra:**
```json
{
  "trap_code": "TRAP_02_NOT_IN_NULL",
  "severity": "error",
  "line": 6,
  "snippet": "NOT IN (SELECT MAKH FROM HOADON ...)",
  "message": "Cột trong NOT IN có thể chứa NULL (như HOADON.MAKH khách vãng lai)...",
  "suggestion": "Đổi sang dùng NOT EXISTS (SELECT 1 FROM ... WHERE ...)..."
}
```

---

## 7. Lộ trình Triển khai Tổng thể & Chuẩn bị cho Phase 2

### 7.1. Lộ trình 4 Giai đoạn (8 Tuần)
| Giai đoạn | Thời gian | Mục tiêu & Sản phẩm bàn giao |
| :--- | :--- | :--- |
| **Giai đoạn 1: Core Sandbox & MVP Truy vấn** | Tuần 1–2 | Dựng Docker SQL Server Linux, API thực thi an toàn (Read-only + Timeout), giao diện Workspace cơ bản với Monaco Editor, nạp 2 lược đồ QLBH/QLGV + 20 câu Mẫu 1–4. |
| **Giai đoạn 2: Trọn bộ 9 Mẫu & Edge-Case Grading** | Tuần 3–4 | Bơm Edge-Case DB, hoàn thiện **Result Set Diff Engine**, nạp đủ bài tập Mẫu 5–9, tích hợp **T-SQL Trap Linter** (gạch chân lỗi theo `line` trên Monaco) và **ERD tương tác**. |
| **Giai đoạn 3: Chấm DDL, `CHECK`, `TRIGGER` & `SP`** | Tuần 5–6 | Kích hoạt Database Pool + Snapshot Restore, hoàn thiện Unit Test Runner (đa dòng cho Trigger, tham số `OUTPUT` cho Stored Procedure). |
| **Giai đoạn 4: Phòng Thi Giả lập & Cá nhân hóa** | Tuần 7–8 | Ra mắt **Exam Simulator** (60/70/90 phút, khóa Cheat Sheet, xuất `<MSSV>.sql`), **Dashboard phân tích điểm yếu** theo chuyên đề và top bẫy hay mắc. |

### 7.2. Danh mục Công việc Trọng tâm Bước sang Phase 2
Để chuyển từ bản thiết kế nền tảng (Phase 1) sang triển khai thực tế ở **Phase 2**, cần hoàn thiện tiếp 4 hạng mục kỹ thuật sau:
1. **Result Set Diff Engine (Backend TypeScript):** Thuật toán so sánh tập dòng giữa truy vấn sinh viên và đáp án chuẩn (xử lý `order_sensitive`, chuẩn hóa định dạng ngày `SMALLDATETIME`/`DATETIME`, số thực `DECIMAL`/`MONEY`, và sinh dữ liệu Diff từng dòng/ô cho UI).
2. **Thiết kế UI/UX & Component Frontend (Next.js):** Wireframe chi tiết màn hình *Interactive SQL Workspace*, tích hợp Monaco Editor Markers (nhận mảng `DetectedTrap[]`), React Flow ERD tương tác và Drawer tra cứu nhanh.
3. **Bộ API & Truy vấn Thống kê Dashboard:** Xây dựng các truy vấn T-SQL phân tích dữ liệu từ `submissions` (dùng `OPENJSON(detected_traps_json)`) để thống kê tỷ lệ hoàn thành theo 13 chuyên đề và Top 3 bẫy T-SQL sinh viên hay mắc nhất.
4. **Module Exam Simulator & Export `<MSSV>.sql`:** Cơ chế gom toàn bộ bài làm trong 1 `exam_sessions`, tự động chèn header `USE <DB>; GO; SET DATEFORMAT DMY;`, comment mã câu hỏi và tải về file `.sql` chuẩn nộp bài thi UIT.