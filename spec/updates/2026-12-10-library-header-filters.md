# CR-032 — Library: bỏ tiêu đề + 4 thẻ thống kê, thiết kế lại tìm kiếm/lọc

- Ngày: 2026-12-10
- Loại: MODIFY (UI-only, không đổi API/DB/contract)
- Spec: 7.4.0 · Scope: 32 · R-20, R-21
- Change doc: `spec/changes/archive/2026-12-10-library-header-filters.md` (local)
- Preview đã duyệt: `docs/design-preview/2026-12-09-library-redesign.html`

## Thay đổi

1. Bỏ `PageHead` title/description; `h1` "Thư viện giải pháp" là sr-only.
2. Bỏ 4 `StatCard`/`LibraryStats`; tổng số thành pill trong toolbar, lấy `pagination.total` theo bộ lọc.
3. Toolbar 2 hàng: search + tổng + sort + view; filter pill + shortlist + popover khoảng ngày.
4. Filter popover chọn nhiều, số đếm, badge số đã chọn, "Tất cả" reset; date popover nháp + Áp dụng/Xóa; Escape/click ngoài đóng và trả focus (kể cả focus ở trigger).
5. Chip điều kiện + "Xóa lọc"; heading nhóm "Mới"/"Lưu trữ" kèm số đếm trong trang.
6. Topbar chỉ còn tên màn hiện tại (bỏ "Không gian làm việc ›").

## Không đổi

- API, DB, migration, contract, sync, evaluation, shortlist, phân trang server-side, tag AND, URL sync.
- Design tokens toàn cục; không thêm dependency.

## Acceptance

- Không còn PageHead/4 thẻ; tổng số đúng theo filter.
- Hai hàng control đúng preview; filter/pill/badge/chip/date hoạt động; topbar không còn breadcrumb.
- A11y: `aria-expanded`/`aria-controls`/`aria-pressed`, Escape + trả focus, bàn phím, `h1` sr-only.
- Responsive 375/768/1280; không tràn ngang.

## Out of scope

- Thay đổi API/DB/contract.
- `lib/filter-counts.ts` fan-out ~11 request/lần đổi filter (đề xuất task riêng).
- Browser visual regression; residual risk do chưa chạy browser trong session này.

## Verify

- `pnpm exec vitest run apps/web/src/components/library apps/web/src/components/layout` → 134/134 PASS.
- `pnpm typecheck`, `pnpm lint` → PASS.
- Reviewer STRICT PASS round 2 (report local `.context/review-reports/feature-library-header-filters-phase-1-task-01-round-2-review.md`).
- Full suite 635/636; 1 flake app-shell polling pass khi chạy riêng (residual risk).
