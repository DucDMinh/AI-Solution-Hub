# Spec Update — 2026-12-09 quick-evaluation

**spec_version:** 4.4.0 → 4.5.0 (MINOR)
**Trigger:** feature-update
**Requirements:** SỬA R-28 (đánh giá nhanh từ Library), THÊM §13 mục 17.
**Change request:** CR-020.

## Thay đổi

- **R-28 — CR-020:** thẻ giải pháp trong lưới và danh sách có nút "Đánh giá" mở **dialog** (dùng `ui/dialog` sẵn có), prefill trạng thái + ghi chú hiện tại, 3 trạng thái + ô ghi chú. Dùng đúng `PATCH /api/solutions/:id/evaluation` và quy tắc R-28 (`not_feasible` bắt buộc ghi chú, không autosave). Lưu thành công → đóng dialog, badge đổi ngay tại chỗ, giữ vị trí cuộn/trang; thẻ không còn khớp bộ lọc Khả thi vẫn hiện tới lần tải lại; bộ đếm có thể cập nhật nền. Huỷ/Esc bỏ draft, focus về nút Đánh giá; lỗi API giữ dữ liệu. Thẻ archived vẫn đánh giá được.

## Ảnh hưởng

- Web: `solution-card.tsx` + component mới `evaluation-popover.tsx`, có thể tách logic dùng chung với `detail/evaluation-panel.tsx`.
- Không đổi API/contract/DB/migration. Không đụng Detail/Portfolio/Shortlist.
