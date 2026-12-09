# Spec Update — 2026-12-09 library-page-size

**spec_version:** 6.1.0 → 6.2.0 (MINOR)
**Trigger:** feature-update
**Requirements:** SỬA R-20 (đoạn CR-021), cập nhật §13 mục 16.
**Change request:** CR-029 (nối tiếp CR-021).

## Thay đổi

- Library mặc định **10 bài/trang** (thay vì cố định 24).
- Người dùng chọn **5–10 bài/trang** (5, 6, 7, 8, 9, 10) bằng điều khiển cạnh phân trang.
- `pageSize` giữ trên URL (`?pageSize=M`) và trong `localStorage`; URL thắng giá trị đã nhớ.
- `pageSize` ngoài 5–10 → dùng giá trị đã nhớ hoặc mặc định 10.
- Đổi số bài/trang cũng đưa về trang 1 (như filter/search/sort).
- `page`/`pageSize` không truyền sang link Chi tiết/bài trước/bài tiếp.
- API mặc định 20 giữ nguyên; không đổi contract/DB.

## Ảnh hưởng

- `apps/web/src/lib/library-query.ts` (pageSize, localStorage, query string)
- `apps/web/src/components/library/library-screen.tsx`, `library-pagination.tsx`
- Test: `library-screen.test.tsx`, `layer0-lib.test.ts`, `library-filters.test.tsx`
- Không đổi backend/DB/migration.
