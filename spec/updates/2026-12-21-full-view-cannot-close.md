# Spec Update — CR-078 · Xem đầy đủ: bảng Xem nhanh không còn phủ lên và che nút đóng
- **Ngày** 2026-12-21
- **Phiên bản** 23.6.0 (không đổi): bug thuần, `SPECIFICATIONS.md` R-55 không đổi hành vi mô tả
- **Test scope** 96 → 97
- **Trigger** `bug-fix`
- **Trạng thái** Một task (`phase-1-task-01`). Reviewer STRICT round 1 PASS: `.context/review-reports/bug-full-view-cannot-close-phase-1-task-01-round-1-review.md`.

Nguồn yêu cầu: bấm «Xem đầy đủ» trong bảng Xem nhanh dưới 1280px thì bảng Xem nhanh (z-15) vẫn nằm trên bảng đầy đủ (z-11) và che nút đóng; trên điện thoại che trọn bảng đầy đủ.

## Requirements
- **Không đổi requirement.** R-55 (xem nhanh và xem đầy đủ) giữ nguyên; đây là lỗi lớp hiển thị so với hành vi đã mô tả.
- Không bump `spec_version` (theo `.agent/spec-publish.md` Rule 2), vẫn sinh scope để test biết vùng vừa sửa.

## Ảnh hưởng
- **Dưới `xl` (1280px), khi Xem đầy đủ đang mở:** bảng Xem nhanh và nền mờ ẩn (`invisible`, `aria-hidden`). Vẫn mount nên giữ cuộn và trạng thái; đóng Xem đầy đủ thì hiện lại đúng bài đang mở.
- **Từ `xl`:** không đổi (bảng Xem nhanh vẫn nằm cạnh bảng đầy đủ như trước).
- **Không đổi:** API, dữ liệu, phím tắt, thứ tự Tab, hiệu ứng trượt (CR-074).
