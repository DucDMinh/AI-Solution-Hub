# CR-060 — Đăng ký bot Telegram, chọn theo lĩnh vực

**spec_version:** 19.0.0 → 20.0.0 (MAJOR) · **test scope:** 69 → 70 (implemented) · **Trigger:** feature-update.

Change request: `spec/changes/archive/2026-12-15-telegram-subscriptions.md`. Đã implement, phase 3 merge tại `8cf96ed`.

**Requirements:**
- SỬA R-36: người nhận là người đăng ký bot; lệnh `/start`, `/linhvuc`, `/stop`, `/help`; chọn theo lĩnh vực; webhook; giới hạn gửi; dữ liệu cá nhân; `notified_at`.
- SỬA R-02 (ngoại lệ webhook; đăng ký nhận tin không phải tài khoản), R-03 (không phải đa người dùng), R-18 (gộp lĩnh vực), R-37, R-40, §13 mục 8; THÊM §13 mục 37.

**Vì sao MAJOR:** bỏ cấu hình `TELEGRAM_CHAT_ID` và chat nhận tin theo môi trường; đảo quy tắc "thử lại không giới hạn" và "lỗi vĩnh viễn không xử lý riêng" mà user đã xác nhận ở CR-059; đổi nghĩa `notified_at`.

**Quan hệ với BRD:** thay thêm câu ngoài phạm vi "Không mở rộng thành hệ thống đa người dùng" cho riêng người nhận thông báo. `docs/BRD.md` không sửa.

**Mặc định, user đã duyệt cùng plan ngày 2026-12-15 (D13: giới hạn trả lời chỉ áp cho tin nhắn bot gửi, không áp cho nút bấm):**

| # | Mặc định | Phương án khác |
|---|---|---|
| D1 | Chưa chọn gì = nhận mọi lĩnh vực, kể cả lĩnh vực mới sau này | Chưa chọn = không nhận |
| D2 | Phần chưa gửi được hết hạn sau 7 ngày; dòng đã xong xoá sau 30 ngày | Giữ thử lại không giới hạn (hàng chờ phình theo số người) |
| D3 | 403 hoặc "chat not found" = huỷ đăng ký, xoá dữ liệu | Giữ đăng ký, tạm ngưng |
| D4 | `notified_at` set khi có ít nhất một phần đã gửi và không còn phần chờ; không ai nhận thì để trống | Set ngay khi xếp hàng |
| D5 | `/stop` xoá hẳn dữ liệu, không giữ cờ "đã huỷ" | Giữ dòng đánh dấu |
| D6 | Không giới hạn số người đăng ký, không duyệt | Đặt trần số người hoặc mã mời |
| D7 | Thêm bảng mới, không sửa bảng của 0008; bảng cũ để không dùng | Sửa unique của 0008 (`HIGH_RISK_MIGRATION`) |
| D8 | Đăng ký webhook bằng script chạy tay một lần mỗi môi trường | API tự đăng ký khi khởi động |
| D9 | Tin khác trong chat riêng: trả lời hướng dẫn ngắn | Im lặng |
| D10 | Telegram gửi lại một cập nhật thì chấp nhận trả lời trùng (kể cả tin chào) | Lưu `update_id` để khử trùng (thêm cột hoặc bảng) |
| D11 | Chưa áp 0009 thì gộp thẻ lĩnh vực bỏ qua bước chuyển lựa chọn | Để gộp thẻ lỗi |
| D12 | Giới hạn trả lời: 10/phút mỗi chat, hướng dẫn cho tin thường 1/phút, toàn bot 5/giây | Không trả lời tin thường; hoặc không giới hạn |

**Ảnh hưởng:** API (endpoint mới, luồng đồng bộ Solutions, gộp thẻ lĩnh vực), schema (migration 0009 chỉ thêm bảng), biến môi trường API trên Render. Web không đổi.

**Không còn hiệu lực:** nhóm Telegram từng cấu hình bằng `TELEGRAM_CHAT_ID` không nhận tin nữa; phần còn chờ trong `notification_deliveries` không được gửi.
