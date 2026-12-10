# CR-033 — Library: chặn khoảng ngày không hợp lệ

- Ngày: 2026-12-10
- Loại: MODIFY (UI-only; không đổi API/DB/contract)
- Spec: 7.5.0 · Scope: 34 · R-21
- Change doc: `spec/changes/2026-12-10-library-date-range-validation.md`
- Plan: `tasks/feature-library-date-range-validation/phase-1-task-01.md`

## Thay đổi

1. Popover "Khoảng ngày" (Library): `Từ ngày` có `max = hôm nay`; `Đến ngày` có `max = hôm nay`, `min = Từ ngày` khi đã nhập.
2. "Hôm nay" = ngày lịch `Asia/Ho_Chi_Minh` qua helper `todayInVietnam()` (không lệch timezone).
3. Bấm "Áp dụng" với khoảng sai (`Đến < Từ`, `Từ > hôm nay`, `Đến > hôm nay`) → không ghi URL, popover vẫn mở, focus ô sai; không thêm message lỗi, không disable nút.
4. Deep link/URL: chuẩn hoá `updatedFrom`/`updatedTo` — bỏ đầu ngày ở tương lai; nếu `from > to` thì bỏ `to`, giữ `from`. URL/API vẫn `YYYY-MM-DD`.

## Không đổi

- `GET /api/solutions`, contract, DB, migration: khoảng ngược vẫn trả rỗng (200); ngày sai định dạng vẫn 400.
- Format chip ngày (bug `library-date-chip-format`, scope 33) giữ nguyên `DD/MM/YYYY`.
- Design token, layout, các filter/pagination/shortlist/tag AND.

## Acceptance

- Cả hai ô ngày có `max = hôm nay (VN)`; ô Đến có `min` động theo Từ.
- Không áp dụng được khoảng sai; khoảng hợp lệ vẫn áp dụng + URL sync như cũ.
- Deep link sai bị chuẩn hoá, không gửi khoảng sai lên API.
- Test library + lib PASS; typecheck/lint PASS; reviewer STRICT PASS.

## Out of scope

- Thông báo lỗi tuỳ biến / disable nút / auto-clamp (user chốt chỉ `min`/`max` + chặn áp dụng).
- Đổi API/DB/contract; đổi format chip (done ở scope 33).

## Verify

- (cập nhật sau khi builder/reviewer chạy)
