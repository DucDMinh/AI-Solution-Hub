# Spec Update — CR-045 Bỏ bấm toàn bộ thẻ giải pháp, chỉ mở Chi tiết bằng nút "Chi tiết"

- Ngày 2026-12-11
- Spec version 10.1.0 → 10.2.0 (MINOR — thu hẹp vùng bấm của thẻ, không bỏ liên kết Chi tiết)
- Trigger `feature-update`
- Phân loại **MODIFY** (đổi hành vi tương tác của R-20/CR-037)

## Yêu cầu

- Ở Library (lưới và danh sách), thân thẻ giải pháp — ảnh hoặc ảnh thay thế, tiêu đề, mô tả, khoảng trống,
  badge, chỉ số, địa điểm — **không còn** là vùng bấm mở trang Chi tiết.
- Chỉ liên kết **Chi tiết** trên thẻ mở trang Chi tiết, giữ nguyên ngữ cảnh bộ lọc và dùng được bằng bàn phím.
- Các nút chức năng hiện có (Danh sách rút gọn, Hồ sơ giải pháp, Đánh giá) và các thẻ lọc giữ thao tác riêng.

## Ảnh hưởng

- **Req:** SỬA CR-037 (R-20): bỏ vế "bấm ảnh/tiêu đề/mô tả/khoảng trống để mở Chi tiết". CR-044 (đang pending)
  mục D6 "giữ nguyên bấm thẻ" bị vô hiệu bởi CR-045; CR-044 chỉ còn bộ nút Like/Shortlist + liên kết Chi tiết.
- **API/DB:** không đổi.
- **UI:** bỏ lớp stretched-link (`after:absolute after:inset-0`) của liên kết Chi tiết và lớp phòng hộ
  `relative isolate`/`z-20` trên `Card`; thân thẻ trở lại con trỏ mặc định.

## Trạng thái phát hành

- Đã implement cùng ngày. `spec/test-scope/current.json` sinh ở `scopeVersion` 52 (CR-043 đang lập kế hoạch
  chuyển sang 53 khi phát hành).
