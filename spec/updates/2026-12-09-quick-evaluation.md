# Spec Update — 2026-12-09 quick-evaluation

**spec_version:** 4.4.0 → 4.5.0 (MINOR)
**Trigger:** feature-update
**Requirements:** SỬA R-28 (đánh giá nhanh từ Library), THÊM §13 mục 17.
**Change request:** CR-020.

## Thay đổi

- **R-28 — CR-020:** thẻ giải pháp trong lưới và danh sách có nút "Đánh giá" mở popover/dialog tại chỗ gồm 3 trạng thái + ô ghi chú. Dùng đúng `PATCH /api/solutions/:id/evaluation` và quy tắc R-28 (`not_feasible` bắt buộc ghi chú, không autosave). Lưu xong badge đổi ngay, giữ vị trí cuộn/trang; không ảnh hưởng Shortlist/Portfolio; lỗi API giữ dữ liệu đang nhập.

## Ảnh hưởng

- Web: `solution-card.tsx` + component mới `evaluation-popover.tsx`, có thể tách logic dùng chung với `detail/evaluation-panel.tsx`.
- Không đổi API/contract/DB/migration. Không đụng Detail/Portfolio/Shortlist.
