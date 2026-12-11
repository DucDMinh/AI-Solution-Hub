# CR-053 — Tổng bộ lọc Mới và Lưu trữ

Người dùng duyệt kế hoạch ngày 2026-12-11. Spec 14.0.0 → 15.0.0 (MAJOR), test scope 62 → 63.

- Sửa R-20/R-21. Ở trang chủ, số đếm từng lựa chọn lọc, gồm Lĩnh vực và Thẻ, tính trên giải pháp chưa đọc thuộc hai trạng thái Mới và Lưu trữ.
- Pill tổng đếm mọi kết quả khớp từ khóa, điều kiện và khoảng ngày hiện tại ở cả hai tab. Cùng bộ lọc cho cùng tổng khi đổi tab. Trạng thái tải/lỗi được phân biệt với số 0.
- Danh sách, badge, phân trang và ngữ cảnh Chi tiết vẫn theo tab. Đã đọc, Đã thích và Danh sách rút gọn giữ phạm vi riêng. Giữ API và schema hiện tại.
- Kiểm thử tập trung 86/86 PASS. Lint, typecheck, build, Reviewer và kiểm định pha đều PASS. GET trên dữ liệu thật xác nhận 1 Mới + 25 Lưu trữ = 26 chung và 168 lựa chọn thẻ.
