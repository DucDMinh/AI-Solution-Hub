# Spec Update — 2026-12-09 Tự động đồng bộ Google Sheets theo lịch

- **spec_version:** 3.0.0 → 3.1.0 (MINOR)
- **Trigger:** feature-update
- **Change:** CR-010 (MODIFY)
- **Yêu cầu:** R-10 và ngoại lệ phạm vi CR-002 tại §13 mục 12
**Liên quan:** R-11, R-12, R-14, R-15, R-16, R-19

- Kích hoạt một lần chạy đồng bộ Sheet → PostgreSQL vào 08:15, 14:15 và 20:15 theo `Asia/Ho_Chi_Minh` trên môi trường triển khai.
- Cron và Sync Now dùng chung khóa PostgreSQL, luồng đồng bộ và nhật ký. Phân biệt nguồn bằng `trigger_type=cron|manual`.
- Áp dụng cùng quy tắc kiểm tra Sheet, cập nhật dữ liệu nguồn và bảo toàn dữ liệu nội bộ. Lỗi khi đọc hoặc xử lý Sheet được báo qua nhật ký đồng bộ.
- Sync Now tiếp tục hoạt động. Đồng bộ ngược về Sheet, catch-up và thông báo thuộc kế hoạch hiện có ngoài đợt thay đổi này.

## Ảnh hưởng

Tác vụ chạy theo lịch, backend đồng bộ và cấu hình triển khai. Schema hiện hành đã hỗ trợ `trigger_type`. Test scope 10 mô tả phạm vi dự kiến trước triển khai.
