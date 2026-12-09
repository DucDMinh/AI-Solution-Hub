# Spec Update — CR-022 · 2026-12-09

- **Spec version** 4.1.0 → 4.2.0 (MINOR)
- **Trigger** `feature-update`
- **Phân loại** MODIFY
- **Nguồn** CR-022, phạm vi đã duyệt ngày 2026-12-09

## Thay đổi yêu cầu

- R-20 hiển thị toàn bộ thẻ thiết bị và thẻ tùy chỉnh gắn với giải pháp trong lưới và danh sách Library. Mỗi mã xuất hiện một lần. Tên thẻ giống Chi tiết và dùng mã gốc nếu danh mục thiếu tên.
- R-20 và R-21 chuyển thao tác lọc trên thẻ giải pháp sang các thẻ được gắn. Bốn badge metadata tiếp tục hiển thị thông tin. CR-022 thay yêu cầu tương tác trên thẻ của CR-018.
- R-21 bấm thẻ để bật/tắt mã tương ứng trong bộ lọc `tags`, OR trong nhóm, AND với nhóm khác. URL giữ từ khóa, thứ tự và điều kiện lọc hiện có, kể cả khi tải lại trang.

## Phạm vi ảnh hưởng

- Library, thẻ giải pháp và cách lấy danh sách/tên thẻ dùng chung với Chi tiết.
- Kiểm tra lưới, danh sách, di động, thẻ dài, thẻ trùng mã, tên thiếu và giải pháp chưa được gắn thẻ.
- Dùng hợp đồng lọc `tags` hiện có. Phạm vi gồm thay đổi giao diện và trạng thái bộ lọc trên web.
