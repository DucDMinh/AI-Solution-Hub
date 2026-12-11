# Spec Update — 2026-12-11 library-page-size-options

**spec_version:** 9.3.0 → 10.0.0 (MAJOR: đổi tập giá trị hợp lệ, bỏ 6–9)
**Trigger:** feature-update
**Requirements:** SỬA R-20 (đoạn CR-021), cập nhật §13 mục 16.
**Change request:** CR-042.

## Thay đổi

- Số bài/trang chọn một trong 5, 10, 15, 20, 25, 30 (trước: 5–10). Mặc định giữ 10.
- Giá trị trên URL hoặc đã nhớ nằm ngoài danh sách (ví dụ 7) về mặc định theo quy tắc sẵn có.
- Sửa hiển thị: số hai chữ số không bị tách dòng; danh sách đủ sáu mục khi viewport đủ cao.

## Ảnh hưởng kiểm thử

Phân trang Library, URL/localStorage `pageSize`, chiều cao tối đa của các bộ chọn dùng chung (bộ lọc Library, Nhóm thẻ, Nhóm deal). API và DB không đổi.
