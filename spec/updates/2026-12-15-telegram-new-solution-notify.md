# CR-059 — Thông báo giải pháp mới qua Telegram

**spec_version:** 18.0.0 → 19.0.0 (MAJOR) · **test scope:** 68 → 69 (implemented) · **Trigger:** feature-update.

User yêu cầu và chốt 4 điểm ngày 2026-12-15. Chi tiết: `spec/changes/2026-12-15-telegram-new-solution-notify.md`. Đã implement và merge tại `28b9a92`.

**Requirements:**
- SỬA R-36: gửi sau mỗi đợt đồng bộ; Telegram trước, Email hoãn; một tin tổng hợp mỗi đợt; chat riêng theo môi trường; quy tắc gửi lại; định nghĩa `notified_at`.
- SỬA R-40, §13 mục 8; THÊM §13 mục 36. OPEN-01 giữ nguyên (chỉ chặn Email).

**Vì sao MAJOR:** đảo hai quy tắc đã chốt (chỉ gửi sau 08:15 và dồn bài; `notified_at` chỉ set khi cả hai kênh gửi xong).

**Quan hệ với BRD:** thay FR-NOTI-001, BR-023 và dòng ngoài phạm vi "không gửi ở đợt 14:15, 20:15 và Sync Now". `docs/BRD.md` không sửa (cùng cách với CR-004, CR-050).

**Mặc định đã được user xác nhận khi duyệt plan (2026-12-15):** không gửi bù bài xuất hiện khi chưa cấu hình; nạp lần đầu vào DB trống không gửi; không rõ Telegram đã nhận thì gửi lại; thử lại không giới hạn số lần, kể cả qua đợt Solutions thất bại; huỷ bài bị archive trước khi gửi; cắt tên bài quá dài. URL web production: `https://aihub.ntasolution.vn`.

**User chốt sau phase 1:** ghi hàng chờ lỗi không làm đợt đồng bộ thất bại; bài của đợt đó không được thông báo, chỉ ghi log.

**Hệ quả của thử lại không giới hạn:** không có cảnh báo chủ động khi một tin kẹt mãi (chỉ xem qua log và `last_error`); `POST /api/sync` công khai nên gọi lặp lúc Telegram đang lỗi sẽ gọi lại Telegram mỗi lần.

**Ảnh hưởng:** luồng đồng bộ Solutions (cron và manual), schema (bảng mới `notification_deliveries`, migration 0008), biến môi trường API trên Render. Web không đổi.
