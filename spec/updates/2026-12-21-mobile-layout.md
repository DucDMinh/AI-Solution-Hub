# Spec Update — CR-075 · Điện thoại: ngăn kéo menu, phân trang và ô tìm bị lệch
- **Ngày** 2026-12-21
- **Phiên bản** 23.6.0 (không đổi): chỉ sửa bố cục, không đổi requirement
- **Test scope** 93 → 94
- **Trigger** `bug-fix`
- **Trạng thái** Ba task (`phase-1-task-01` ngăn kéo, `-02` phân trang, `-03` ô tìm). Task 01 commit `55be061`, task 02 commit `5672263`, task 03 chờ commit. Reviewer round 1: xem `.context/review-reports/bug-mobile-layout-phase-1-task-0{1,2,3}-round-1-review.md`.

Nguồn yêu cầu: user báo lỗi bố cục trên điện thoại (đo ở 428px), sau khi user xác nhận phạm vi 3 lỗi tách 3 task.

## Requirements
- **Không đổi requirement.** Đây là lỗi hiển thị trên màn nhỏ đối với các requirement đã có: R-46 (ngăn kéo thanh điều hướng dưới 1024px), R-21 (phân trang và danh sách Library), R-22 (ô tìm topbar, phím `/` và Ctrl+K đưa con trỏ vào ô).
- Vì không đổi requirement nên không bump `spec_version` (theo `.agent/spec-publish.md` Rule 2), vẫn sinh scope để test biết vùng vừa sửa.

## Ảnh hưởng
- **Ngăn kéo menu (dưới 1024px):** nút X nằm cuối hàng logo, không còn chiếm hàng riêng nên logo không tụt xuống. Nút X dùng chung nội dung sidebar qua `closeSlot`; desktop không đổi.
- **Phân trang (dưới `sm`):** Trước / Trang n/N / Sau nằm chung một hàng (lưới 3 cột); ô Số bài/trang xuống hàng riêng. Từ `sm` trở lên giữ bố cục cũ.
- **Ô tìm (dưới `lg`):** nhãn `Ctrl + K` bị ẩn và ô tìm không chừa chỗ cho nhãn, nên placeholder không bị đè. Từ `lg` (1024px) nhãn hiện như cũ. Phím `/` và Ctrl+K vẫn đưa con trỏ vào ô tìm.
- **Không đổi:** API, dữ liệu, bộ lọc, phân trang logic, hành vi đóng/mở ngăn kéo.
