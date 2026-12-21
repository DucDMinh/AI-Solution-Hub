# Spec Update — CR-079 · Đóng bảng Xem đầy đủ thì đóng luôn bảng Xem nhanh
- **Ngày** 2026-12-21
- **Phiên bản** 23.6.0 → 23.7.0 (MINOR): đổi hành vi đóng đã mô tả ở R-55
- **Test scope** 97 → 98
- **Trigger** `feature-update`
- **Trạng thái** Một task (`phase-1-task-01`). Reviewer STRICT: `.context/review-reports/feature-close-quick-view-with-full-phase-1-task-01-round-1-review.md` (round 1 FAIL do import thừa, đã sửa; round 2 ghi trong cùng report).

Nguồn yêu cầu: «lúc thoát từ "xem đầy đủ" thì thoát cả "xem chi tiết" đi» (Xem chi tiết = bảng Xem nhanh).

## Requirements
- **R-55 (sửa):** X, Esc, bấm nền mờ và Back đều đóng bảng Xem đầy đủ và đóng cả Xem nhanh phía sau, về danh sách với hai bảng đã đóng. Thay quy tắc 23.2.0 (chỉ nền mờ đóng cả hai; X/Esc giữ Xem nhanh).
- Xem đầy đủ mở thẳng từ danh sách (không qua Xem nhanh): đóng không làm hiện Xem nhanh nào.
- Giữ: Home không mở lại bài đầu (CR-071), không hiệu ứng đóng (CR-074), ẩn Xem nhanh dưới xl lúc Xem đầy đủ mở (CR-078), hỏi xác nhận khi có đánh giá chưa lưu (từ chối thì không đóng gì).

## Ảnh hưởng
- Home và Thư viện, mọi cỡ màn hình. Focus trả về thẻ đã mở, không còn thì thanh công cụ.
- Không đổi API, dữ liệu, phím tắt.
