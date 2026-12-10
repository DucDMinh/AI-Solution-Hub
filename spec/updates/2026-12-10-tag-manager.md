# Spec Update — CR-034 Hoàn thiện Quản lý thẻ

- Ngày 2026-12-10
- Spec version 7.5.0 → 7.6.0 (MINOR)
- Trigger `feature-update`
- Phân loại ADDITIVE

## Yêu cầu

- Kích hoạt màn Quản lý thẻ theo R-35, trước đây hoãn trong CR-002. Mở màn từ sidebar.
- Tạo thẻ ở màn quản lý. Tại chi tiết giải pháp, tạo thẻ tùy chỉnh và gắn thẻ vào giải pháp.
- Sửa nhãn hiển thị, màu, thứ tự và ẩn/hiện. Giữ slug khi đổi nhãn. Ẩn khỏi bộ chọn giữ nguyên dữ liệu đã gắn theo R-18.
- Chỉ cho phép gộp trong cùng nhóm. Chuyển liên kết sang thẻ đích trong một giao dịch, loại trùng và giữ alias của thẻ nguồn. Đồng bộ Google Sheets nhận diện tên cũ bằng alias và sử dụng slug đích.

## Ảnh hưởng kiểm thử

Kiểm tra API đọc và ghi thẻ, bộ chọn và lọc tại Library, thẻ trên chi tiết giải pháp, đồng bộ Google Sheets và các bản ghi cũ có thẻ chưa có định nghĩa. Kiểm tra cập nhật đồng thời với lần đồng bộ, xung đột alias và slug giống nhau ở các nhóm khác nhau. Thông báo Telegram/Email vẫn theo phạm vi R-36.
