# CR-062 — Giới hạn dữ liệu đọc từ DB: danh sách, đếm, Chi tiết đọc hai pha, cache chỉ mục

**spec_version:** 21.3.0 → 21.4.0 (MINOR) · **test scope:** 74 → 75 · **Trigger:** feature-update · **implementationStatus:** implemented.

Change request: `spec/changes/2026-12-16-solutions-list-sql-pushdown.md`. Plan và kết quả triển khai: `tasks/feature-solutions-list-sql-pushdown/README.md`. Đã triển khai trong mã nguồn (task-01, task-02, task-04, task-05; task-03 đã bỏ, không tính là đã làm).

**Requirements:**
- THÊM: R-52 — Giới hạn dữ liệu đọc từ DB (phi chức năng). Danh sách, đếm và điều hướng Chi tiết đọc chỉ mục nhẹ (pha 1), rồi đọc đầy đủ các bài của trang hiện tại (pha 2); Chi tiết đọc tươi dòng giải pháp và tính previousId/nextId từ chỉ mục; `GET /api/tags` đếm từ cùng ảnh chụp; ảnh chụp trong bộ nhớ có TTL mặc định 300 000 ms (`SOLUTION_INDEX_TTL_MS`, `0` tắt) và vô hiệu khi ghi qua API (evaluation, scrolled, sync, ghi thẻ, backfill thẻ). Ghi ngoài API hoặc từ instance khác hiện sau tối đa TTL.
- SỬA (làm rõ, không đổi ý): CR-021 — câu về đếm bằng `pageSize=1` thêm nghĩa ở tầng DB: không đọc lại cả bảng cho mỗi request, request đếm đọc tối đa một dòng đầy đủ (theo R-52).
- KHÔNG ĐỔI: contract và DTO của `GET /api/solutions`, `GET /api/solutions/:id`, `GET /api/tags`; thứ tự kết quả; mọi quy tắc lọc, tìm kiếm, phân loại Mới/Lưu trữ và `is_archived`; hành vi nhìn thấy trên Library và Chi tiết.
- KHÔNG LÀM (không ghi là đã làm): lớp LRU cho dòng đầy đủ (task-03 gốc đã bỏ); gom 8 request đếm của Library (hoãn).

**Yêu cầu môi trường:** CR-062 không thêm migration. Chỉ mục nhẹ đọc cột `read_at` (migration 0010, CR-061) và `scrolled_at` (migration 0011, CR-064), nên DB phải đã áp cả hai trước khi chạy bản này, kể cả khi deploy production.

**Ảnh hưởng:** module `solutions` (danh sách, đếm, điều hướng Chi tiết, ảnh chụp chỉ mục), module `tags` (`GET /api/tags`), các điểm vô hiệu ảnh chụp trong `solutions/routes.ts`, `sync/routes.ts`, `tags/routes.ts` và `server.ts`. Test hồi quy: các luồng list, đếm, Chi tiết và tags (lọc nhiều điều kiện, domain, khoảng ngày, tìm kiếm, sắp xếp, phân trang, điều hướng); gate Postgres thật là kiểm tra bổ sung khi có DB test.

**Scope sinh:** `spec/test-scope/current.json` (scopeVersion 75). Bản scope 74 được lưu tại `spec/test-scope/archive/test-scope-21.3.0-74.json`.
