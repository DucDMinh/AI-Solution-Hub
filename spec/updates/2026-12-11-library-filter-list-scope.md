# Spec Update — 2026-12-11 · CR-055

**Phiên bản** 15.1.0 → 15.2.0 (MINOR)

**Trigger** `feature-update`

- **R-21** Danh sách rút gọn, Đã thích và Đã đọc tính lựa chọn lọc và số đếm trên toàn bộ tập giải pháp tương ứng trước phân trang. Từ khóa, khoảng ngày và các bộ lọc tùy chọn vẫn được áp dụng vào danh sách kết quả, còn số đếm lấy từ phạm vi nền của từng mục. Ẩn lựa chọn có số đếm bằng không và giữ điều kiện đang chọn để người dùng có thể bỏ.
- **R-21** Làm mới số đếm liên quan khi thay đổi trạng thái Danh sách rút gọn, Đã thích hoặc Đã đọc. Trang chủ tiếp tục tính gộp cả hai tab trên tập giải pháp chưa đọc.
- **R-37** `GET /api/tags` nhận hai tham số tùy chọn `shortlisted=true|false` và `liked=true|false` để giới hạn số đếm. Chúng kết hợp với các điều kiện phạm vi thẻ hiện hữu theo AND. Cách đếm mặc định được giữ khi không truyền cờ mới.
