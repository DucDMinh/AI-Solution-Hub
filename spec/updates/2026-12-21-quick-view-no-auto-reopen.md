# Spec Update — CR-071 · Xem nhanh không tự mở lại khi đổi trang, bộ lọc, tìm kiếm

- **Ngày** 2026-12-21
- **Phiên bản** 23.3.0 → 23.4.0 (MINOR)
- **Test scope** 89 → 90
- **Trigger** `bug-fix` (kèm MODIFY R-55)
- **Trạng thái** Đã triển khai và qua Reviewer STRICT PASS (vòng 1).

Nguồn yêu cầu: user báo trực tiếp qua `/fix-bug`: đang bật preview mà sang trang mới, lọc hoặc tìm kiếm thì preview của bài đầu tiên tự hiện lại. Mốc kiểm scope: `origin/staging` (scope 85), local 89, nên cấp 90.

## Requirements

- **R-55 (SỬA)** — Câu cuối mục "Xem nhanh" đổi từ "Người dùng tự đổi trang hoặc bộ lọc thì Home mở bài đầu của danh sách mới" thành: đổi trang, bộ lọc hoặc tìm kiếm khiến bài đang mở rời danh sách thì bảng đóng và Home không mở bài đầu của danh sách mới; chỉ mở lại khi người dùng chọn bài. Home chỉ mở sẵn bài đầu khi vừa tải, không mở lại sau khi bảng đã đóng vì bài rời danh sách. Bài vẫn còn trong danh sách mới thì bảng giữ nguyên.

## Ảnh hưởng

- Home từ 1280px (Thư viện không tự mở nên không đổi). Bỏ cơ chế giữ `heldQuery`/`carryHold`/`keepHold` vì mọi trường hợp bài rời danh sách nay đều khóa tự mở.
- Giữ: mở sẵn lần tải đầu, hẹp rồi rộng lại mở lại bảng mở sẵn, bài rời do Thích/Rút gọn/Đã đọc/tải nền đóng bảng, focus fallback, xem đầy đủ, bấm ra ngoài đóng xem nhanh.
- Điểm chấp nhận: cửa sổ đang hẹp (bảng Home mở sẵn đã đóng), đổi trang/bộ lọc rồi kéo rộng lại thì Home mở bài đầu của danh sách lúc đó (tương đương tải lần đầu); danh sách ban đầu rỗng rồi lọc ra có bài thì Home mở bài đầu.
