# Spec Update — 2026-12-09 Đồng bộ chỉ đọc cột A–U (21 trường)

- **Spec version** 3.3.0 → 4.0.0 (MAJOR)
- **Trigger** feature-update
- **Change** CR-013 (MODIFY), `spec/changes/2026-12-09-sync-columns-a-u.md`
- **Trạng thái** spec delta đã ghi; code chưa implement tại thời điểm phát hành

## Requirements

| Mục | Thay đổi |
|---|---|
| R-08 | SỬA: range nguồn `A:W` → `A:U` (21 cột). Cột V/W ngoài range nên không đọc, không validate, không ảnh hưởng khi Sheet còn dữ liệu cũ. Giữ nguyên quyền ghi E/V/W và Apps Script `onEdit` — đó là thiết kế hoãn của R-13. |
| R-09 | SỬA: "Schema nguồn 23 trường A–W" → "Schema nguồn 21 trường A–U"; bỏ mapping V `statusUpdatedAt` và W `statusUpdatedBy` khỏi schema nguồn đồng bộ. V/W chỉ còn là thiết kế hoãn của R-13 (CR-002). THÊM làm rõ: UPSERT không ghi `status_updated_at`/`status_updated_by`; bản ghi mới để `NULL`, bản ghi đã có (kể cả khôi phục từ archive) giữ nguyên. Hai cột vẫn tồn tại theo R-17 và field API không đổi. |

Không đổi: R-10, R-11, R-12, R-13, R-14, R-15, R-17. Bản ghi mới vẫn `statusUpdatedAt`/`statusUpdatedBy` là `NULL` đúng như schema DB hiện tại; không có DDL.

## Ảnh hưởng

- `packages/core/src/sheet/parse.ts`: `SHEET_COLUMNS` còn 21 cột A–U; bỏ `statusUpdatedAt`/`statusUpdatedBy` khỏi `SheetSolution`, `Cells`, `parseRow`; header và dòng legacy 23 ô vẫn đọc được (ô thừa bị bỏ qua).
- `apps/api/src/modules/sync/sheets-client.ts`: `RANGE` → `Solutions!A:U`.
- `apps/api/src/modules/sync/service.ts`: bỏ hai cột khỏi `SOURCE_COLUMNS`, `upsertParams`, thông báo lỗi header còn "21 cột A–U". INSERT bản ghi mới để DB tự `NULL` hai cột; `ON CONFLICT DO UPDATE` không chạm hai cột nên bản ghi đã có (kể cả restore) giữ nguyên.
- Test: `packages/core/src/__tests__/sheet.test.ts`, `apps/api/src/__tests__/api-sync.test.ts`.
- Docs as-built: `docs/sheet-template.csv`, `docs/API_SPEC.md` §6 (luồng sync), `docs/DESIGN.md` (dòng sync `A:W`), `README.md:75`.
- Không đổi: contract API, schema DB, migration, giao diện, `statusUpdatedAt`/`statusUpdatedBy` trong response.

## Ghi chú kỹ thuật

- Khi R-13 được mở lại (đồng bộ status hai chiều), freshness/LWW phải dùng `sheet_updated_at` (cột U `updatedAt`) vì V/W không còn được đọc. Apps Script và quyền ghi E/V/W vẫn giữ nguyên trong spec, nhưng dữ liệu V/W do Sheet tự sinh sẽ không đi vào DB qua luồng sync này.
- Dòng legacy còn 23 ô không phải lỗi: parser chỉ đọc 21 ô đầu, V/W bị bỏ qua. Header sai ở bất kỳ ô nào trong A–U vẫn fail-closed (không ghi/archive).

## Scope sinh

`spec/test-scope/current.json` — scopeVersion 13 (do spec-publisher phát hành cùng close-out).
