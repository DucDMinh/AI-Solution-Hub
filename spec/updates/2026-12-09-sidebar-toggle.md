# Spec Update — 2026-12-09 sidebar-toggle

**spec_version:** 7.0.1 → 7.1.0 (MINOR — thêm requirement mới về khung điều hướng)
**Trigger:** feature-update
**Requirements:** THÊM R-46; THÊM §13 mục 22.
**Change request:** CR-026.
**Implementation:** chưa implement tại thời điểm phát hành (scope 28, `implementationStatus: pending`).

## Thay đổi

- **THÊM R-46 — Đóng/mở thanh điều hướng trên desktop (CR-026):** từ 1024px trở lên thanh trên cùng có nút ẩn hoàn toàn / hiện lại thanh điều hướng; khi ẩn, nội dung chiếm toàn bộ chiều ngang và thanh điều hướng không nhận focus bàn phím, không được trình đọc màn hình đọc. Nút có nhãn tiếng Việt có dấu + `aria-expanded`/`aria-controls`.
- **Không nhớ trạng thái:** mỗi lần tải trang thanh điều hướng luôn mở; đổi route trong app giữ nguyên trạng thái đang chọn; không lưu ở trình duyệt hay URL.
- **Dưới 1024px:** giữ nguyên drawer hiện có; mỗi độ rộng chỉ một nút điều hướng hiển thị (không có hai nút trùng chức năng).
- **Chuyển động:** ≤ 200 ms và tắt khi `prefers-reduced-motion`; không nhảy bố cục khi đóng/mở.
- **In (Ctrl+P) không đổi:** sidebar vẫn **ẩn** như hiện tại (CSS `@media print` của `globals.css` ẩn `[data-app-shell] > aside`), chỉ in vùng nội dung; trạng thái đóng/mở không làm đổi bản in.
- **§13 mục 22:** ghi quyết định của user (ẩn hoàn toàn, không nhớ trạng thái), phạm vi không đổi DB/API/contract.

## Ảnh hưởng

- **Modules:** `navigation`, `app-shell`.
- **Web:** `apps/web/src/components/layout/app-shell.tsx` (trạng thái đóng/mở, lưới `--shell-nav`, `inert` + ẩn trượt, giữ `aside` là con trực tiếp cho rule in), `apps/web/src/components/layout/topbar.tsx` (nút desktop `aria-expanded`/`aria-controls`, hai nút CSS-split mobile/desktop), test mới `app-shell-sidebar-toggle.test.tsx`.
- **Dependents:** độ rộng vùng nội dung của mọi màn trong `(app)` khi đóng; `mobile-drawer.tsx` không sửa nhưng phải kiểm không hồi quy.
- **Regression:** drawer mobile (mở/Esc/scrim/trả focus), skip link, sticky topbar/toolbar Library, bảng rộng Tin tức, in Portfolio.
- **Docs:** `.context/design-spec.md` (bỏ ghi chú "không collapse sidebar ở desktop"), `docs/DESIGN.md` (đoạn as-built ở close-out).
- **Không đổi:** API, DB/migration, contract, nội dung `sidebar.tsx`.
