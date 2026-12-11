# Spec Update — CR-051 Hiện ngay dữ liệu đã xem và phản hồi ngay khi thao tác trên thẻ

- Spec **13.0.0 → 13.1.0 (MINOR)**. Trigger `feature-update`. Người dùng chốt phương án ngày 2026-12-11: hiện dữ liệu cũ ngay rồi tải lại ngầm; Thích, Danh sách rút gọn, Đã đọc hiện ngay trên giao diện, lỗi thì hoàn lại.
- **R-20.** Thư viện giữ dữ liệu đã tải trong bộ nhớ theo đúng điều kiện request. Quay lại điều kiện đã xem thì hiện ngay rồi tải nền một lần; tải nền lỗi giữ dữ liệu; Thử lại bỏ qua cache. Dữ liệu hiện lại không đảo ngược thao tác đã làm trong phiên.
- **R-50.** Số Đã thích ở sidebar đổi ngay, lỗi thì hoàn lại. Thời điểm thẻ rời mục Đã thích không đổi.
- **R-51.** Bài rời danh sách Đã đọc/chưa đọc và số ở sidebar đổi ngay, trước khi API trả về; lỗi thì hoàn lại kèm thông báo.
- **§13 mục 33 (mới).**
- **Không đổi:** API, contract, DB, migration. Ngoài phạm vi: form Lưu đánh giá ở Chi tiết, Quản lý thẻ, các màn khác.
- **Bàn giao.** Scope **61** nối tiếp scope 60 (CR-050).
