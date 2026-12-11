# Spec Update — CR-041 Quản lý thẻ: bỏ dòng ghi chú, bỏ "Thứ tự", thu gọn mỗi thẻ một dòng

- Ngày 2026-12-11
- Spec version 9.2.0 → 9.3.0 (MINOR)
- Trigger `feature-update`
- Phân loại REMOVE + MODIFY (UI-only)

## Yêu cầu

- Bỏ dòng ghi chú dưới tên thẻ trong Quản lý thẻ (dạng "N giải pháp · Thứ tự N · #hex").
- Bỏ "Thứ tự" khỏi giao diện quản lý thẻ: không hiển thị trong danh sách, không còn ô nhập trong form tạo/sửa thẻ (kể cả tạo từ Chi tiết giải pháp); payload tạo/sửa không còn gửi `sort_order` (server dùng mặc định 0 khi tạo mới, giữ nguyên giá trị cũ khi sửa).
- Thu gọn danh sách thẻ: mỗi thẻ một dòng — chấm màu (nếu có), tên hiển thị, slug (muted, cùng dòng, cắt gọn khi dài) và cụm nút thao tác; ở màn ≥640px giữ một dòng, màn hẹp không tràn ngang, nút giữ touch target ≥44px và nhãn truy cập.
- Sửa R-35: bỏ "thứ tự" khỏi các hành vi sửa thẻ trên giao diện ("đổi màu, ẩn/hiện"). Cột `tag_definitions.sort_order` giữ nguyên trong DB/API cho việc sắp xếp — không migration, không đổi API contract.

## Ảnh hưởng kiểm thử

Kiểm tra màn Quản lý thẻ: hiển thị một dòng mỗi thẻ (tên + slug cùng dòng, không còn "giải pháp"/"Thứ tự"), tạo/sửa thẻ từ cả màn quản lý và Chi tiết giải pháp (payload không còn `sort_order`), ẩn/hiện (`role="switch"`), gộp cùng nhóm, lọc/tìm theo tên/slug/nhóm. API/DB không đổi: POST/PATCH `/api/tags` vẫn nhận `sort_order` tùy chọn ở tầng contract như trước.
