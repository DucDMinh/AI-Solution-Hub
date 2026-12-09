# Spec Update — CR-018 · 2026-12-09

- **Spec version** 4.0.0 → 4.1.0 (MINOR)
- **Trigger** `feature-update`
- **Phân loại** MODIFY
**Nguồn** CR-018, phạm vi đã chốt ngày 2026-12-09

## Thay đổi yêu cầu

- R-20 bổ sung thao tác bấm badge Lĩnh vực, Khả thi, Công nghệ và Trạng thái trên thẻ giải pháp để bật hoặc tắt giá trị lọc tương ứng trong Library. Áp dụng ở chế độ lưới, danh sách và trên thiết bị di động.
- R-21 áp dụng OR giữa giá trị cùng nhóm và AND giữa nhóm cho thao tác bấm badge. Giá trị lọc đồng bộ với bộ lọc hiện có và URL. Tìm kiếm, sắp xếp và các giá trị lọc khác tiếp tục áp dụng.
- Khi kết quả hiện tại đã thu hẹp, có thể dùng bộ lọc Library để thêm giá trị từ các thẻ đang bị ẩn. Bấm badge trên thẻ đang hiển thị chỉ đổi trạng thái của giá trị tương ứng.

## Phạm vi ảnh hưởng

- Library dùng các tham số lọc hiện có `domain`, `feasibility`, `techType` và `status`. Đối chiếu `domain` theo slug của giải pháp.
- Kiểm tra thao tác Shortlist, Portfolio và liên kết Chi tiết trên thẻ sau khi bổ sung điều khiển badge.
- Phạm vi ngoài CR-018 gồm badge trên trang Chi tiết, hợp đồng API và lược đồ cơ sở dữ liệu.
