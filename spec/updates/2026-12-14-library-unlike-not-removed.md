# CR-057 — Thẻ rời danh sách ngay khi không còn khớp mục hoặc bộ lọc

**spec_version:** 16.0.0 → 17.0.0 (MAJOR) · **test scope:** 66 → 67 · **Trigger:** bug-fix · **Trạng thái:** implemented.

User yêu cầu ngày 2026-12-14: mọi thay đổi trên thẻ Thư viện hiện ngay trên giao diện, API chạy ngầm, lỗi thì hoàn lại. Chi tiết: `spec/changes/2026-12-14-library-unlike-not-removed.md`.

**Requirements:**
- SỬA R-20: thêm đoạn CR-057 (điều kiện để thẻ còn hiện, rời ngay, hoàn lại, tải lại nền); thay câu CR-051 "Bỏ Thích ở mục Đã thích vẫn theo R-50".
- SỬA R-50: bỏ Thích ở `/?liked=1` rời ngay, thay quy tắc "lần tải kế tiếp" của CR-044.
- SỬA R-27: bật/bỏ Shortlist làm bài rời ngay khỏi mục Danh sách rút gọn hoặc bộ lọc Khả thi không còn khớp.
- SỬA R-51: bỏ phần so sánh với thời điểm cũ của nút Thích.
- §13: chú thích mục 33, thêm mục 34.

**Vì sao MAJOR:** đảo một quy tắc đã phát hành của R-50; `docs/SPEC_VERSIONING.md` xếp đổi ngữ nghĩa requirement vào MAJOR (cùng loại với CR-052, CR-056).

**Ảnh hưởng:** màn Thư viện (`library-screen.tsx`, `visible-solutions.ts`), thao tác lưu trên thẻ (`picks-provider.tsx`, `use-solution-edits.ts`). API, contract, DB và dữ liệu giữ nguyên.

**Test cần chạy:** xem `acceptance` trong `spec/test-scope/current.json`. Ca cũ "bỏ thích giữ thẻ đến lần tải sau" nay đảo kỳ vọng.

**Tài liệu as-built:** đã reconcile `docs/DESIGN.md` và `.context/design-spec.md`.
