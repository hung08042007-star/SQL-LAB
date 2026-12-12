# IT004 T-SQL Platform — Antigravity Session Handoff

## 1. Trạng thái và nguồn ưu tiên

- Đã review bản “Tài liệu Thiết kế Kỹ thuật – Nền tảng Luyện tập T-SQL IT004 (UIT)”. Chưa kiểm repo, chưa chạy SQL Server hay test, chưa xác minh khả năng dùng sub-agent trong phiên Anti. Không suy ra bất kỳ milestone nào đã hoàn thành.
- Đọc AGENTS.md và quy ước repo nếu có. Dùng handoff này để xác định phạm vi triển khai; dùng tài liệu thiết kế gốc để tham chiếu tính năng dài hạn. Nếu hai tài liệu khác nhau, không tự nới phạm vi. Nếu thiếu bản gốc, ghi nhận; vẫn có thể làm preflight và chốt MVP theo file này nếu đủ dữ liệu.
- Dùng tên M0–M6 bên dưới để tránh nhầm nhãn Phase 1/2 của tài liệu gốc.

## 2. Mục tiêu và giới hạn

Hoàn thành **M0 → M1 → M2** theo từng cửa kiểm định, rồi dừng. MVP local-only: chọn bài QLBH → nhập SELECT → chạy trên SQL Server thật với standard + edge → nhận verdict và diff. Chỉ ba bài. Ưu tiên tái sử dụng stack hiện có; thiết kế gốc đề xuất Next.js/TypeScript, NestJS, SQL Server 2022, Monaco. Không đổi DB engine để báo pass. Không yêu cầu platform DB riêng hay 7 bảng lõi cho MVP nếu fixture có phiên bản đã đủ.

Không triển khai login, dashboard, thi thử, ERD tương tác, linter nâng cao, SQL ghi dữ liệu, database snapshot pool hoặc public deployment. Chỉ dùng instance dev riêng với dữ liệu mẫu, local-only, không dùng DB thật của dự án khác. Credentials bootstrap không đi vào đường thực thi bài nộp; không ghi secret vào repo/log. Không push, merge main, deploy, xóa dữ liệu hoặc ghi đè thay đổi đang có của Jerome.

## 3. Milestone và gate

### M0 — Preflight và đặc tả, chưa code tính năng

- Kiểm kê repo, nhánh, working tree, tài liệu và test sẵn có. Kiểm Docker, kiến trúc máy đích và kết nối SQL Server thật; ghi version và kết quả, không tự thay bằng mock.
- Chốt ba bài: lọc ngày có ORDER BY; “chưa từng” với NULL ở bộ edge; cực trị có đồng hạng. Ghi nguồn lược đồ/đề; nếu tự tạo fixture, ghi rõ là fixture luyện tập, không gán cho đề thi UIT.
- Viết IMPLEMENTATION_PLAN.md: task ID, owner, file/module, phụ thuộc, acceptance test; contract API; quy tắc grading; giả định/blocker. Reviewer phản biện contract và coverage trước khi code.
- **Gate:** startup/kết nối DB đã xác nhận, contract và matrix có thể thực thi. Thiếu hạ tầng thì ghi BLOCKED; làm phần đặc tả độc lập, không báo M0 pass.

### M1 — Grading qua API trên SQL Server thật

- **M1A Runner:** bootstrap/seed lặp lại được; init standard + edge; tài khoản thực thi chỉ đọc trên fixture được cấp; đầu vào là một SELECT, không hỗ trợ GO hay script nhiều batch; thiết lập DMY nhất quán trên cùng session chạy query. Quy định deadline, giới hạn kích thước input/output và concurrency. Kiểm quyền cấu hình; không coi regex/linter là ranh giới bảo mật.
- **M1B Fixtures:** phiên bản hóa đề, expected columns/rows kiểm tay, lời giải đúng và tối thiểu một lời giải sai đại diện mỗi bài. Ít nhất một lời giải sai pass standard nhưng fail edge. Không dùng chính grader để sinh oracle.
- **M1C Grader:** so theo số lần xuất hiện của từng dòng nếu đề không yêu cầu thứ tự; nếu có yêu cầu, dùng thứ tự và quy tắc đồng hạng đã ghi trong đề. Chốt trước chính sách alias/cột, NULL, decimal và ngày; đối chiếu giá trị có kiểu, không chỉ chuỗi hiển thị. Trả diff có giới hạn, không lộ đáp án hoặc fixture ẩn; phân biệt AC, WA, lỗi SQL, timeout và lỗi hệ thống.
- **Gate:** integration test thật chứng minh lời giải đúng và một lời giải tương đương pass; duplicate, thứ tự và NULL được xử lý đúng; lời giải sai qua standard bị edge bắt; syntax/timeout/lỗi hạ tầng không bị gộp thành WA. Chạy lại được từ môi trường fixture sạch.

### M2 — Workspace web tối thiểu

- **M2A:** đề, schema dạng bảng, data mẫu standard và editor theo stack hiện có.
- **M2B:** nộp bài, loading, verdict, diff hoặc lỗi hữu ích, sửa và nộp lại.
- **M2C:** E2E dùng backend thật. README có startup, seed, test và cách chạy demo.
- **Gate:** từ workspace sạch chạy lại được ba bài. Demo bắt lỗi edge trên web, sửa rồi nhận AC. Không dùng fixture giả ở frontend để nghiệm thu. Dừng sau khi ghi bàn giao.

### Backlog — Chưa được phép bắt đầu

- **M3:** mở rộng QLGV/SELECT theo từng cụm có fixture; linter chỉ là gợi ý.
- **M4:** kiểm chứng reset/cô lập riêng rồi mới làm DML → DDL/CHECK → trigger đa dòng → stored procedure. Không cấp lại môi trường nếu reset chưa xác nhận.
- **M5:** exam session, timer, lưu câu, nộp và export SQL.
- **M6:** tài khoản, lịch sử, thống kê và quyết định triển khai riêng. Local MVP không chứng minh an toàn để mở public.

## 4. Phân công và vòng kiểm định

Lead duyệt contract, phân file, tích hợp và chốt gate. Giao Runner, Fixtures và Grader cho agent riêng khi khả thi; Grader có thể làm comparator sau khi chốt contract nhưng integration đợi Runner + Fixtures. UI Agent làm sau khi API ổn định. Reviewer độc lập đọc diff, đối chiếu scope và chạy lại test; không tự sửa patch đang review. Tối đa 2–3 worker hoạt động cùng lúc; tránh ghi chồng file. Nếu phiên không có delegation, ghi rõ fallback tuần tự và dùng lượt/phiên review riêng nếu khả thi; không gọi self-review là review độc lập.

1. Lead giao card: mục tiêu, file được sửa, phụ thuộc, điều kiện nghiệm thu, ngoài phạm vi.
2. Worker trả diff/file, lệnh đã chạy, kết quả và phần chưa kiểm.
3. Reviewer phản biện dựa trên acceptance test và phản ví dụ nghiệp vụ. Phân loại blocker / non-blocker, ghi test hoặc file liên quan.
4. Worker sửa → reviewer chạy lại → Lead chạy regression sau tích hợp. Tối đa hai vòng sửa–review mỗi mốc; chưa đạt thì BLOCKED, không hạ chuẩn, bỏ test hay báo PASS bằng mock.
5. Cập nhật SESSION_STATUS.md sau từng mốc: PASS/FAIL/BLOCKED, branch/commit nếu có, agent/phiên thực tế, file đổi, lệnh + kết quả, blocker và hành động kế tiếp. Chỉ mở mốc tiếp theo khi gate hiện tại PASS. Sau M2 hoặc blocker không tự xử lý được, báo Jerome.

## 5. Bằng chứng bàn giao tối thiểu

- IMPLEMENTATION_PLAN.md, SESSION_STATUS.md và README có lệnh chạy lại.
- Báo kết quả theo M0/M1/M2, lệnh test thực tế, kết quả và phần chưa verify.
- Ghi bài nào minh họa standard-pass/edge-fail và cách tái hiện luồng nộp bài trên web.
- Danh sách quyết định lệch thiết kế gốc và lý do. Không tuyên bố đã deploy, đã merge hay an toàn cho public.
