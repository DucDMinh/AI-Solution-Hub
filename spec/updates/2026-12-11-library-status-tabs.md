# Spec Update — CR-050 Tab Mới / Lưu trữ ở trang chủ

- Spec **12.1.0 → 13.0.0 (MAJOR)**. Trigger `feature-update`. Người dùng duyệt kế hoạch ngày 2026-12-11. **Chưa implement tại thời điểm phát hành.**
- MAJOR vì đổi ngữ nghĩa R-20 (nhóm thành tab), bỏ bộ lọc Trạng thái của R-21 và đổi thứ tự trả về của `GET /api/solutions`.
- **R-20.** Trang chủ có tab Mới / Lưu trữ theo `status`, mỗi tab phân trang riêng; tìm kiếm, bộ lọc, khoảng ngày, sắp xếp, số bài/trang dùng chung, đổi tab về trang 1. Dùng URL `status` làm tab. Badge số bài trên mỗi tab, empty state theo tab, "Xóa lọc" giữ tab, tab theo ARIA. Đã đọc, Đã thích và Danh sách rút gọn là một danh sách gộp, bỏ qua `status`.
- **R-21 / CR-012.** [DEPRECATED — CR-050] bộ lọc và chip Trạng thái ở mọi màn. Số đếm trang chủ tính theo tab đang mở; ba màn còn lại giữ cách đếm.
- **R-22.** Reset toàn bộ ở trang chủ giữ tab.
- **R-25.** Bài trước/Bài tiếp từ trang chủ nằm trong tab. Ngữ cảnh khác và truy cập trực tiếp đi theo một sort chung cho cả hai trạng thái.
- **R-37.** `GET /api/tags` thêm `status` tùy chọn (chỉ đổi `count`). `GET /api/solutions` bỏ quy tắc `new` đứng trước `archive`.
- **R-51.** Phân loại theo `status` không đổi, cách trình bày theo R-20/CR-050.
- **§13 mục 32 (mới), mục 25 (chú thích).** Thay phần mô tả hai nhóm của CR-032 (mục 25) và dải tiêu đề nhóm Mới của CR-046. Nhãn Mới trên thẻ và Chi tiết giữ nguyên.
- **Ảnh hưởng phụ của việc đổi thứ tự:** Bài trước/Bài tiếp ở mọi ngữ cảnh không lọc `status`; thứ tự danh sách giải pháp chọn trong Portfolio Builder, kéo theo thứ tự ban đầu khi chọn bằng preset.
- **Không đổi:** schema DB, migration, đồng bộ Sheet, tham số `status` của `GET /api/solutions`, `docs/BRD.md`.
- **Bàn giao.** Scope **60** nối tiếp scope 59 (CR-049), `implementationStatus: pending` lúc phát hành (đã chuyển `implemented` ở close-out).

**Close-out (2026-12-11):** đã implement; `implementationStatus: implemented`.
