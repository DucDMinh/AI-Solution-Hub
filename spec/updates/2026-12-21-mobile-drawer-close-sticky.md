# Spec Update — CR-076 · Ngăn kéo menu: nút đóng cuộn mất, bị kéo dài khi chữ phóng to
- **Ngày** 2026-12-21
- **Phiên bản** 23.6.0 (không đổi): sửa lỗi bố cục, không đổi requirement
- **Test scope** 94 → 95
- **Trigger** `bug-fix`
- **Trạng thái** Một task (`phase-1-task-01`). Hồi quy từ CR-075 task-01 (`55be061`). Reviewer STRICT round 1: `.context/review-reports/bug-mobile-drawer-close-sticky-phase-1-task-01-round-1-review.md`.

## Requirements
- **Không đổi requirement.** Lỗi hiển thị của R-46 (ngăn kéo thanh điều hướng dưới 1024px). Không bump `spec_version` (`.agent/spec-publish.md` Rule 2), vẫn sinh scope.

## Ảnh hưởng
- **Ngăn kéo menu (dưới 1024px):** hàng logo + nút «Đóng điều hướng» dính trên cùng (sticky) nên không cuộn mất khi menu cao hơn màn hình; nút X cố định 44x44 ở mọi cỡ chữ. Desktop không đổi.
- **Không đổi:** API, dữ liệu, điều hướng, hành vi Esc/nền mờ/trả focus.
