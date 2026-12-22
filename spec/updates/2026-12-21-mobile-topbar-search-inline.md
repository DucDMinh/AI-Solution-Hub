# Spec Update — CR-077 · Điện thoại: ô tìm kiếm cùng hàng với nút mở sidebar
- **Ngày** 2026-12-21
- **Phiên bản** 23.6.0 (không đổi): chỉ đổi bố cục topbar dưới lg, `SPECIFICATIONS.md` không mô tả số hàng của topbar
- **Test scope** 95 → 96
- **Trigger** `feature-update`
- **Trạng thái** Một task (`phase-1-task-01`). Reviewer STRICT round 1 PASS: `.context/review-reports/feature-mobile-topbar-search-inline-phase-1-task-01-round-1-review.md`.

Nguồn yêu cầu: user đề nghị chuyển thanh tìm kiếm lên ngang nút mở sidebar (ảnh iPhone staging: ô tìm ở hàng 2).

## Requirements
- **Không đổi requirement.** R-53 (topbar: ô tìm kiếm, trạng thái đồng bộ bên phải) và R-22 (phím `/` và Ctrl+K) giữ nguyên. Số hàng của topbar chỉ nằm ở `docs/DESIGN.md` (as-built), đã reconcile.
- Không bump `spec_version` (theo `.agent/spec-publish.md` Rule 2, như CR-075 và CR-076), vẫn sinh scope để test biết vùng vừa đổi.

## Ảnh hưởng
- **Topbar dưới `lg` (1024px):** một hàng, cao 70px (trước 115px): nút «Mở điều hướng» 44x44, ô tìm giãn lấp phần còn lại (cao 44, chữ 16px), dấu trạng thái đồng bộ. Placeholder bị cắt bằng «…» khi hết chỗ (ở 320px còn khoảng 167px chỗ chữ).
- **Từ `lg`:** không đổi (ô tìm tối đa 503px, nhãn Ctrl + K hiện).
- **Không đổi:** API, dữ liệu, thứ tự Tab, label nút, phím tắt.
