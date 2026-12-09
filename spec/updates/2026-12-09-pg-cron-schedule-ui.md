# Spec Update — 2026-12-09 pg-cron-schedule-ui

**spec_version:** 6.3.0 → 7.0.0 (MAJOR — bỏ phần requirement nút đồng bộ thủ công)
**Trigger:** feature-update
**Requirements:** THÊM **R-45** (xem/sửa lịch tự động trên màn Đồng bộ); SỬA **R-16** (đoạn CR-012 "Cập nhật ngay" bị thay thế — không còn nút thủ công); SỬA R-10 (bỏ Sync Now); làm rõ R-02/R-37; THÊM §13 mục 21.
**Change request:** CR-028 (phụ thuộc CR-027).

## Thay đổi

- Màn Đồng bộ có khối **"Lịch tự động"** đọc lịch **từ DB** (`cron.job`) qua API, không hardcode ở web: 1–3 mốc giờ Việt Nam, biểu thức cron UTC, trạng thái `jobExists`/`readable`/`editable`.
- `GET /api/sync/schedule` + `POST /api/sync/schedule` (`{times:["HH:mm",…]}`) — **cả hai công khai, không token** (mô hình mở CR-004/CR-011). **Rủi ro đã chấp nhận:** ai biết URL cũng đổi được giờ sync; sync một chiều Sheets → DB + guard chống chạy trùng + guard 30% dòng lỗi nên không mất dữ liệu. Route schedule **không** yêu cầu token nên không trả lỗi xác thực; mã lỗi còn lại là 400/409/503.
- Validate: 1–3 mốc `HH:mm`, **cùng một phút**, không trùng mốc; sai → `400 VALIDATION_ERROR`, không ghi DB. Hợp lệ → dựng `M H1,H2,H3 * * *` UTC, `cron.alter_job(...)` rồi đọc lại `cron.job` xác nhận.
- Biên: chưa có job → `409 SYNC_SCHEDULE_MISSING` (không tạo job rác); thiếu quyền/không có kết nối session → `503 SYNC_SCHEDULE_FORBIDDEN_DB`; lịch dạng lạ → chỉ đọc (`editable=false`).
- **Kết nối DB cho `cron.*`:** bằng env riêng `DATABASE_URL_SESSION` (session/direct 5432). Tạo/sửa job qua pooler 6543 (transaction mode) không được tài liệu hoá → thiếu env này trả 503, **không** tự dùng `DATABASE_URL` production thay thế.
- `cron.alter_job` khi job đang chạy chỉ đổi metadata, áp dụng lần kế tiếp — chấp nhận.
- **Bỏ nút đồng bộ thủ công trên web:** không còn "Đồng bộ ngay" (màn Đồng bộ) và "Cập nhật ngay" (Header); dọn hook `useRunSync`, thông báo kết quả bấm tay và test tương ứng; không còn client nào gọi `POST /api/sync`. Giữ hiển thị trạng thái/lần gần nhất/số mới/lỗi, poll 5 giây khi đang chạy và tải lại dữ liệu khi lượt kết thúc.
- `POST /api/sync` vẫn tồn tại làm đường dự phòng curl/script (README ghi cách dùng).
- Giới hạn: không thêm/xoá mốc ngoài 1–3 mốc cùng phút; không đổi nguồn Sheet; không đổi cơ chế chống chạy trùng.

## Ảnh hưởng

- `packages/core/src/sync/schedule.ts` (dựng/parse biểu thức cron + đổi giờ VN↔UTC), `packages/contracts/src/sync-schedule.ts`.
- `apps/api/src/modules/sync/{schedule.ts,routes.ts}`, `apps/api/src/app.ts` (pool session cho `cron.*`).
- Web: `apps/web/src/components/sync/sync-schedule.tsx` (mới), `sync-screen.tsx` (bỏ nút, thêm khối lịch), `sync-run.tsx` → `sync-status-data.ts` (bỏ `useRunSync`), `layout/sync-status.tsx`, `layout/topbar.tsx`, `news/news-screen.tsx` (import).
- Docs: `docs/API_SPEC.md` §6 (2 endpoint + mã lỗi), `docs/DESIGN.md` (luồng sửa lịch + bỏ nút), `docs/PERMISSION.md` (bảng endpoint: schedule công khai, chỉ cron cần token), `README.md` (đổi giờ, giới hạn role postgres, dự phòng curl).
- Test: `packages/core/src/__tests__/sync-schedule.test.ts`, `apps/api/src/__tests__/api-sync-schedule.test.ts`, `apps/web/src/components/sync/sync-schedule.test.tsx`, cập nhật `sync-screen.test.tsx`.
- Không đổi schema DB, không migration; không đổi hành vi dữ liệu sync.

## Reconcile 7.0.1 (2026-12-09, spec-validator)

- `GET /api/sync/schedule` đọc `cron.job` bằng **pool chính** (`DATABASE_URL`) vì chỉ là SELECT; chỉ `POST` (alter) mới dùng `DATABASE_URL_SESSION`. Thiếu env session → GET vẫn trả lịch, POST trả 503.
- Thiếu quyền `cron.*` (`42501`) → `503 SYNC_SCHEDULE_FORBIDDEN_DB`, **không** trả `readable=false` (chỉ `42P01` mới `readable=false`).
- Bổ sung mã `500 SYNC_SCHEDULE_VERIFY_MISMATCH` (alter xong đọc lại lệch/không đọc lại được → không báo thành công giả) vào R-45/API_SPEC/README/DESIGN.
- Bổ sung điều kiện validate "các mốc phải sắp tăng" (code đã chặt hơn spec cũ).
