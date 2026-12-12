# IT004 T-SQL Practice Platform — Agentic AI Harness & Step-by-Step Playbook

- **Chủ dự án (Gatekeeper):** Jerome (UIT)
- **Workspace:** `/home/jeromi/jerome-lab/SQL LAB`
- **Phạm vi MVP (M0–M2):** Web local-only, stateless luyện 3 bài `SELECT` trên QLBH, chấm trên engine thật (Azure SQL Edge ARM64 `127.0.0.1:14331` chạy qua `muvm` 4 KB + ext4 loopback trên Fedora Asahi 16 KB).
- **Ngoài phạm vi M0–M2:** Login người dùng, dashboard, DDL/DML, public deployment.
- **Mục tiêu kép:** (1) Hoàn thiện MVP M0–M2 đáng tin cậy trên DB thật; (2) Vận hành kiến trúc Agentic AI chuyên nghiệp trên CLI mà Jerome vẫn nắm chắc luồng hệ thống, không rơi vào nợ hiểu biết (*comprehension debt*).

## 1. Kiến trúc phân vai & tận dụng tính năng Agentic hiện đại

Nguyên tắc cốt lõi là **Repo-First** (mọi luật, spec và trạng thái nằm trong file + Git, không phụ thuộc lịch sử chat) và **Single-Writer** (tại một thời điểm chỉ có một agent sửa code trên cùng nhánh).

| Công cụ / Vai trò | Tài nguyên | Chức năng Agentic tận dụng | Quyền hạn |
|---|---|---|---|
| **Jerome** (Gatekeeper) | CLI / Terminal | Chốt spec, chạy lệnh `verify`, duyệt diff theo cổng hiểu biết, quyết định qua mốc | Quyết định cuối cùng & merge vào `main` |
| **Gemini** (Architect & Auditor) | Google AI Pro | Thiết kế spec, viết prompt giao việc, audit bằng chứng/diff, giải thích stack NestJS/Next.js theo ngữ cảnh | Không sửa repo trực tiếp |
| **Antigravity (Anti)** (Lead Implementer) | Agentic IDE / CLI | Đọc `AGENTS.md` + `docs/specs/`, thực thi lát cắt dọc, chạy test thật, cập nhật `SESSION_STATUS.md` | Single-Writer trên branch tính năng |
| **Codex CLI** (Independent Reviewer) | ChatGPT Plus | Đọc `AGENTS.md` + `git diff` với context sạch (độc lập với người viết), tự chạy lại `npm run verify:m1` | Read-only (chỉ trả verdict PASS/FAIL + bằng chứng) |
| **Hermes CLI** (Sidekick & Study Buddy) | $100 API (DeepSeek 4.1 / GLM Flash 5.3) | GLM Flash 5.3: giải thích file/diff từng bước cho Jerome học ngược. DeepSeek 4.1: pre-check diff theo luật và chạy batch evals về sau | Read-only ở M1; mở rộng sau khi M1 partial xanh |

### Các năng lực Agentic áp dụng theo cấp độ (từ dễ đến nâng cao)

1. **Cấp 1 — Bắt buộc ngay ở Gate 0 & M1 Partial:**
   - **Instruction File (`AGENTS.md`):** Chuẩn chung đặt ở thư mục gốc để Anti, Codex và Hermes cùng đọc một bộ luật.
   - **Spec-Driven Development (`docs/specs/MVP_SELECT.md`):** Đặc tả hành vi có thể kiểm chứng gắn với Test ID cụ thể (`NULL-01`, `NULL-02`, `NULL-03`).
   - **Verification Harness (`npm run verify:m1`):** Cổng kiểm chứng tự động bằng một lệnh CLI (preflight DB trong `muvm` → seed check → acceptance test thật → kiểm tra cô lập login).
   - **Cross-Session Handoff (`SESSION_STATUS.md`):** Bàn giao trạng thái xuyên phiên và xuyên tool bằng file có cấu trúc.
2. **Cấp 2 — Kích hoạt khi vào M1 Full:**
   - **Reusable Skills (`docs/skills/`):** Tách quy trình lặp lại thành skill (`implement-slice.md`, `independent-review.md`, `explain-slice.md`) để gọi lại ổn định bằng slash command (nếu phiên hỗ trợ) hoặc prompt chuẩn.
   - **Ratcheting (Khóa chặt lỗi lặp):** Mỗi lỗi thật phát sinh trong quá trình chạy (ví dụ sai `DATEFORMAT dmy`, lộ số dòng Edge, dùng mock) được biến ngay thành 1 test case trong `verify` hoặc 1 bất biến trong `AGENTS.md`.
   - **Git Worktree (Tùy chọn khi contract đã khóa):** Chỉ tách song song Runner và Fixtures bằng `git worktree` riêng biệt khi contract và quyền sở hữu file đã rõ ràng; không chạy hai writer trên cùng thư mục.
3. **Cấp 3 — Kích hoạt sau M1 Full / M2:**
   - **Workflow Evals (Hermes + DeepSeek 4.1):** Chạy bộ kiểm thử hồi quy tự động qua nhiều truy vấn SQL bẫy (`NULL`, đồng hạng, sai định dạng ngày, timeout, SQL lỗi cú pháp) để đo độ ổn định `pass^k` thay vì tin vào một lần chạy thử.

## 2. Luật bất biến của dự án (Non-Negotiable Invariants)

Mọi agent (Anti, Codex, Hermes) bắt buộc tuân thủ các ràng buộc sau; vi phạm bất kỳ mục nào đều bị đánh **FAIL** khi review:

1. **Bảo toàn tài liệu gốc:** Không sửa đổi `IT004_ANTIGRAVITY_HANDOFF.md` và `t_i_li_u_thi_t_k_k_thu_t_l_tr_nh_phase_1_it004_sql_platform.md`.
2. **Cô lập quyền DB:** Standard và Edge dùng 2 login read-only riêng biệt, mỗi login chỉ đọc đúng fixture DB của mình. Quyền bootstrap/admin tách hẳn khỏi đường chạy bài nộp. SQL guard chỉ hỗ trợ UX; quyền DB mới là ranh giới bảo mật.
3. **Đọc & so sánh kết quả chuẩn xác:** Dùng `arrayRowMode` và chuẩn hóa theo TDS metadata. So theo thứ tự dòng khi đề yêu cầu thứ tự; các bài còn lại so theo multiset (giữ nguyên số lần xuất hiện của dòng trùng). Expected rows được tính độc lập với grader.
4. **Bộ 5 Verdict & luật Edge:** Verdict gồm `AC`, `WA`, `SQL_ERROR`, `TIMEOUT`, `SYSTEM_ERROR`. Edge tự động `SKIPPED` nếu Standard gặp `SQL_ERROR`, `TIMEOUT` hoặc `SYSTEM_ERROR`. Phản hồi của Edge chỉ trả thông tin chẩn đoán được phép — tuyệt đối không lộ dòng dữ liệu, đáp án hay số dòng kỳ vọng.
5. **No Mock = No Pass:** Không dùng mock DB hoặc mock kết quả làm bằng chứng vượt mốc. Mọi acceptance test phải chạy trên Azure SQL Edge thật tại `127.0.0.1:14331`.
6. **Ngân sách & điều kiện dừng:** Tối đa 2 vòng tự sửa lỗi cho mỗi sự cố; nếu gặp lỗi mất kết nối `muvm`/endpoint, thiếu quyền, hoặc mâu thuẫn spec thì dừng ngay và báo Jerome. Không tự động `git push` hay merge vào `main`. Dừng dự án sau khi hoàn tất M2.

## 3. Lộ trình từng bước (Gate 0 → M2 MVP)

Phiên chat này sẽ đi tuần tự từng Gate. Chỉ chuyển sang Gate tiếp theo khi Jerome xác nhận đã đủ bằng chứng của Gate hiện tại.

### Gate 0 — Dựng nền Git & Bộ khung Harness (Chưa code tính năng)

- **Mục tiêu:** Đưa repo vào trạng thái kiểm soát được trước khi động vào M1.
- **Việc cần làm:**
  1. Khởi tạo Git tại `/home/jeromi/jerome-lab/SQL LAB`, tạo `.gitignore` chuẩn cho Node/NestJS/Next.js, commit toàn bộ trạng thái M0 + 6 file T1-0 lên `main` làm baseline.
  2. Tạo `AGENTS.md` ở thư mục gốc và `docs/specs/MVP_SELECT.md` (chốt trước lát cắt `qlbh-02-never-bought-null`).
  3. Tạo 2 skill tối thiểu trong `docs/skills/`: `implement-slice.md` và `independent-review.md`.
  4. Tạo nhánh làm việc `feat/m1-null-slice`.
- **Điều kiện qua Gate 0:** `git status` sạch, có commit baseline trên `main`, tồn tại đủ `AGENTS.md`, `docs/specs/MVP_SELECT.md` và nhánh `feat/m1-null-slice`.

### Gate 1 — M1 Partial: Lát cắt dọc `qlbh-02-never-bought-null`

- **Mục tiêu:** Chứng minh toàn bộ đường ống backend (API → Runner 2 login → Grader → Verdict → Response không rò rỉ) chạy thật từ đầu đến cuối trên 1 bài.
- **Acceptance Tests bắt buộc trong `docs/specs/MVP_SELECT.md`:**
  - `NULL-01`: Bài nộp dùng `NOT IN` vượt qua Standard nhưng trượt Edge (do bẫy `MAKH = NULL`), trả verdict `WA`.
  - `NULL-02`: Bài nộp sửa bằng `NOT EXISTS` vượt qua cả Standard và Edge, trả verdict `AC`.
  - `NULL-03`: Kiểm tra payload phản hồi của Edge khi trượt không chứa dòng dữ liệu, đáp án hay số dòng kỳ vọng.
- **Việc cần làm:**
  1. Anti cài dependencies, seed `fixtures/v1/` vào DB thật (Standard + Edge), dựng runner + grader + endpoint chấm bài cho lát cắt này.
  2. Anti tạo lệnh `npm run verify:m1` kiểm tra kết nối `127.0.0.1:14331` và chạy lại `NULL-01`, `NULL-02`, `NULL-03` trên DB thật.
  3. Anti cập nhật `SESSION_STATUS.md`, commit lên `feat/m1-null-slice` và xuất báo cáo bàn giao.
  4. Codex CLI review độc lập `git diff main..HEAD` và tự chạy lại `npm run verify:m1`.
  5. Jerome gửi kết quả qua phiên này để audit + giải thích luồng NestJS/`mssql` → Merge vào `main`, ghi nhận **M1 Partial**.

### Gate 2 — M1 Full: Đủ 3 bài QLBH, đủ 5 Verdict & Kiểm tra cô lập

- **Mục tiêu:** Mở rộng harness và dữ liệu để hoàn thiện toàn bộ backend M1.
- **Việc cần làm:**
  1. Mở rộng `docs/specs/MVP_SELECT.md` thêm bài 1 (lọc hóa đơn ngày DMY, ngưỡng trị giá, thứ tự `NGHD`/`SOHD` — test so theo vị trí) và bài 3 (tháng doanh thu cao nhất 2006 với đồng hạng `TOP 1 WITH TIES` — test multiset/ties).
  2. Bổ sung test xác minh đủ 5 verdict (`AC`, `WA`, `SQL_ERROR`, `TIMEOUT`, `SYSTEM_ERROR`) và trạng thái Edge `SKIPPED` khi Standard lỗi.
  3. Bổ sung test cô lập quyền bằng chính 2 login read-only (thử đọc chéo DB hoặc ghi/DDL đều phải bị từ chối ở tầng DB).
  4. Tùy chọn: nếu contract và phân vùng file giữa `fixtures/v1/` và backend runner đã rõ, có thể tách 2 `git worktree` để thực hành song song có kiểm soát.
  5. Codex CLI review độc lập + chạy `npm run verify:m1` xanh toàn bộ → Merge vào `main`, chốt **M1 PASS**.

### Gate 3 — M2 MVP: Kết nối giao diện Next.js + Monaco & E2E

- **Mục tiêu:** Hoàn thiện giao diện luyện tập local (Next.js + Tailwind + Monaco Editor) nối vào backend M1.
- **Việc cần làm:**
  1. Chốt spec M2 (chọn 1 trong 3 bài → gõ SQL trên Monaco → bấm chấm → hiển thị verdict + phản hồi chẩn đoán Standard/Edge đúng giới hạn).
  2. Anti triển khai UI trên nhánh `feat/m2-ui-mvp`, viết lệnh `npm run verify:m2` chạy E2E trên stack thật.
  3. Codex CLI review độc lập + kiểm tra UI không hiển thị dữ liệu nhạy cảm của Edge.
  4. Jerome tự tay chạy thử cả 3 bài trên trình duyệt local → Chốt **M2 PASS** và dừng theo đúng phạm vi MVP.

## 4. Cổng chống nợ hiểu biết (Comprehension Gate)

Vì Jerome đang làm quen dần với NestJS, Next.js, `mssql` và Vitest, mọi lần Anti bàn giao một lát cắt đều phải nộp kèm **Báo cáo 4 mục** sau:

1. **Tóm tắt phạm vi:** `git diff --stat` và danh sách file mới/sửa.
2. **Bằng chứng chạy thật:** Lệnh đã chạy (`npm run verify:m1`...) và log PASS/FAIL thực tế, kèm trạng thái `127.0.0.1:14331`.
3. **Bản đồ luồng 5 dòng (tiếng Việt):** Request đi từ controller nào → service nào gọi `mssql` bằng login nào → hàm nào chuẩn hóa TDS & so sánh → trả về cấu trúc JSON nào.
4. **Điểm rủi ro / việc chưa làm:** Ghi rõ những gì cố tình để lại cho lát cắt sau.

Trước khi merge bất kỳ nhánh nào vào `main`, Jerome dùng Hermes (GLM Flash 5.3) hoặc gửi trực tiếp vào phiên Gemini này để giải thích 2–3 đoạn code cốt lõi của lát cắt đó. Chỉ merge khi chính Jerome giải thích lại được luồng chạy chính bằng lời của mình.

## 5. Cách sử dụng file này trong phiên chat

- Mỗi khi hoàn thành một bước, bạn chỉ cần nhắn theo mẫu ngắn: **"Xong Gate X — [dán output / diff / báo cáo của Anti hoặc Codex]"**.
- Phiên này sẽ đối chiếu trực tiếp với các luật bất biến ở Mục 2 và tiêu chí qua cổng ở Mục 3, chỉ ra lỗ hổng (nếu có), giải thích phần tech stack liên quan, rồi xuất tiếp prompt chuẩn cho bước kế tiếp.
