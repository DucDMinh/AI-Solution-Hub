# Spec Update — 2026-12-09 library-date-filter-pagination

**spec_version:** 4.3.0 → 4.4.0 (MINOR)
**Trigger:** feature-update
**Requirements:** SỬA R-20 (phân trang Library), SỬA R-21 (lọc theo ngày cập nhật), làm rõ R-37 (`updatedFrom`/`updatedTo`), THÊM §13 mục 16.
**Change requests:** CR-016 (lọc theo ngày), CR-021 (phân trang).

## Thay đổi

- **R-20 — CR-021:** Library tải theo trang `page` + `pageSize=24` cố định (không selector, không `pageSize` trên URL; API default 20 giữ nguyên). Có Trước/Sau + dòng "Trang X/Y", tổng số, disable đúng đầu/cuối, ẩn khi tổng 0; `page` không hợp lệ → 1, vượt tổng → trang cuối. `?page=N` giữ trên URL (replaceState như filter), đổi search/sort/filter về trang 1. Không tải toàn bộ danh sách, kể cả bộ đếm filter (đếm bằng `pageSize=1` lấy `pagination.total`). Hai nhóm Mới/Lưu trữ tách trong phạm vi trang; thẻ thống kê vẫn tổng toàn bộ. `page` không truyền sang link Chi tiết/bài trước/bài tiếp.
- **R-21 — CR-016:** thêm khoảng `Từ ngày`–`Đến ngày` (`<input type="date">`) lọc trên `sheetUpdatedAt`/`sheet_updated_at` theo ngày lịch giờ Việt Nam, bao gồm hai đầu; một đầu vẫn lọc được; bản ghi thiếu `sheet_updated_at` bị loại khi bật lọc; AND với search và các nhóm khác; URL giữ `updatedFrom`/`updatedTo` (`YYYY-MM-DD`); khoảng ngược trả rỗng; ngày sai định dạng → API 400 `VALIDATION_ERROR`, chuỗi rỗng = không lọc, web bỏ giá trị không hợp lệ. Khoảng ngày là chip đã chọn: bỏ được, bị reset xoá, tính vào empty-state và giữ khi mở Chi tiết.
- **R-37:** `GET /api/solutions` thêm `updatedFrom`/`updatedTo`; CR-021 dùng `page`/`pageSize` sẵn có, không đổi contract.

## Ảnh hưởng

- Contract: `packages/contracts/src/filters.ts` (`SolutionFilterQuerySchema`).
- API: `apps/api/src/modules/solutions/list-query.ts` + route danh sách.
- Web: `apps/web/src/lib/library-query.ts`, `library-filters.tsx`, `library-screen.tsx`, `library-pagination.tsx` (mới), `filter-counts.ts` (bỏ fetch-all), test `library-screen.test.tsx` + `layer0-lib.test.ts`.
- Docs: `docs/API_SPEC.md` (tham số `updatedFrom`/`updatedTo`).
- Không migration, không đổi DB schema. Không đụng Detail/Portfolio/Shortlist/Compare.
