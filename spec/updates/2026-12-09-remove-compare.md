# Spec Update — 2026-12-09 remove-compare

**spec_version:** 4.5.0 → 5.0.0 (MAJOR)
**Trigger:** feature-update
**Requirements:** SỬA R-23, SỬA R-37, DEPRECATED R-30/R-31, sửa R-01/R-39/§13 mục 4+7+12, THÊM §13 mục 18.
**Change request:** CR-017.

## Thay đổi

- **R-23:** chỉ còn chọn nhanh Portfolio; bỏ lựa chọn Compare.
- **R-30/R-31:** đánh dấu `[DEPRECATED — CR-017]`; mục 7 đổi thành "Compare Mode [DEPRECATED — CR-017]".
- **R-37:** bỏ `POST /api/compare`, `POST /api/compare/export`.
- **R-01/R-39/§13 mục 4, 7, 12:** bỏ tham chiếu Compare, giữ Shortlist + Portfolio.
- Không đổi DB schema; không thêm migration.

## Ảnh hưởng

- Web: xoá route `/(app)/compare` (truy cập trả **404**), `components/compare/*`, `CompareBar`, phần compare trong `picks-provider`, nút compare trong `PickButtons`, link/nav compare ở sidebar/app-shell, rail compare ở Detail; sửa `(app)/layout.tsx`, test liên quan, `README.md`.
- Docs: `docs/API_SPEC.md`, `docs/DESIGN.md` reconcile bỏ Compare.
- Giữ nguyên Shortlist, Portfolio. Compare state chỉ nằm trong bộ nhớ (`useState`) — không có localStorage key nào để dọn; chỉ bỏ state/API khỏi context.
