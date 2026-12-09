# Spec Update — 2026-12-09 Tùy chỉnh lịch đồng bộ Google Sheets

- **Spec version** 3.1.0 → 3.2.0 (MINOR)
- **Trigger** feature-update
- **Change** CR-011 (MODIFY)
- **Yêu cầu chính** R-10
- **Liên quan** R-02, R-12, R-16

Màn **Đồng bộ** cho phép xem và sửa ba giờ hằng ngày khác nhau dùng chung một giá trị phút theo `Asia/Ho_Chi_Minh`. Lịch khởi tạo của CR-010 là 08:15, 14:15 và 20:15. Backend quy đổi lịch giữa giờ Việt Nam và UTC. Lịch thực tế được đọc từ Cron Job hiện có trên Render và dùng để xác nhận sau khi lưu.

Theo mô hình truy cập mở đã duyệt, người truy cập được ứng dụng hoặc API có thể thay đổi lịch và API ghi áp dụng kiểm tra Origin hiện có. Khóa bí mật Render và ID Cron Job do cấu hình máy chủ xác định. Backend chỉ cho phép thay đổi trường lịch của đúng dịch vụ, dùng khóa ở phía máy chủ và trả lỗi đã loại bỏ thông tin nhạy cảm.

Tính năng dùng đúng một Render Cron Job và lệnh đồng bộ CR-010, cùng khóa, Sync Now và nhật ký. Phạm vi thay đổi gồm màn Đồng bộ, API lịch và hướng dẫn bật chỉnh lịch. Thao tác lưu lịch chỉ cập nhật cấu hình Cron Job. Thử nghiệm Render khi kích hoạt xác nhận lịch mới thực sự điều khiển lần chạy tiếp theo.

## Điều kiện bật trên môi trường triển khai

Xác nhận Cron Job có sẵn và lịch do API Render quản lý trước khi bật chỉnh lịch cho API ứng dụng. Nếu Cron Job vẫn do Blueprint chính quản lý, tách riêng định nghĩa và sync Blueprint theo quy trình vận hành để giữ dịch vụ hiện tại và tránh lịch cố định ghi đè lịch đã chọn. Nếu môi trường chưa có Cron Job thì thiết lập đúng một dịch vụ theo cấu hình CR-010 rồi mới bật chỉnh lịch. Test scope 11 ở trạng thái dự kiến đến khi triển khai.
