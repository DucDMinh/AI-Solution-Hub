# Spec Update — CR-024 · 2026-12-09

- **Spec version** 4.2.0 → 5.0.0 (MAJOR)
- **Trigger** feature-update
- **Phân loại** MODIFY

## Thay đổi yêu cầu

R-21 đổi cách kết hợp nhiều giá trị trong nhóm Thẻ từ OR sang AND. Hợp của thẻ thiết bị và thẻ tùy chỉnh phải chứa đủ giá trị đã chọn. Các thẻ dư vẫn hợp lệ. Bỏ lựa chọn cuối loại điều kiện Thẻ. Giữ cách phân tích query và so khớp mã, nhãn, alias đã có.

## Phạm vi ảnh hưởng

- URL Library đã lưu có thể trả ít kết quả hơn khi có nhiều giá trị thẻ.
- Áp dụng cho GET /api/solutions và tập dùng cho Bài trước/Bài tiếp trong Chi tiết.
- Các nhóm lọc khác, tìm kiếm, sắp xếp, hợp đồng cú pháp và cơ sở dữ liệu giữ hành vi hiện hành.
