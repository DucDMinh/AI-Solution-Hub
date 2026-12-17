# Spec Update — CR-067 (2026-12-17 remove-auto-archive-on-scroll)

**spec_version:** 21.4.0 → 22.0.0 (MAJOR)

**Trigger:** feature-update (REMOVE)

**Requirements:**

- BỎ CR-064 và CR-065 trong R-20 (tự chuyển thẻ sang Lưu trữ khi cuộn).
- THÊM đoạn CR-067 trong R-20: trên Trang chủ, tab Mới / Lưu trữ chỉ theo `status` của Google Sheet. Cuộn không ghi nhận gì. Bài đã bị chuyển do cuộn quay lại đúng tab theo Sheet. Số bài trên tab, pill tổng, số đếm thẻ, Bài trước/Bài tiếp và nhãn trên thẻ cùng quy tắc.
- SỬA R-52: bỏ điểm vô hiệu cache sau `POST /api/solutions/scrolled`; chỉ mục nhẹ không còn cần `scrolled_at`.
- GIỮ: CR-066 (tự mở Lưu trữ khi Mới hết bài), R-51 (bài đã đọc ẩn khỏi Trang chủ), R-14.

**Ảnh hưởng:**

- Breaking: bỏ `POST /api/solutions/scrolled`. Tham số `home=1` không còn đổi phân loại.
- DB: không migration, không sửa dữ liệu. Cột `scrolled_at` (migration 0011) được giữ, không đọc và không ghi.
- Module: Library (web), solutions và tags API.
- Tab trình duyệt mở từ trước khi deploy vẫn gọi endpoint đã bỏ và có thể hiện thông báo lỗi lưu cho tới khi tải lại trang.

**Trạng thái:** đã triển khai trong mã nguồn. Task: `tasks/feature-remove-auto-archive-on-scroll/phase-1-task-01.md`.
