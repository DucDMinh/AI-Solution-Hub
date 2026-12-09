# Spec Update — 2026-12-09 sidebar-toggle-inside

**spec_version:** 7.1.0 → 7.2.0 (MINOR — sửa hành vi/vị trí nút của requirement hiện có)
**Trigger:** feature-update
**Requirements:** SỬA R-46 (vị trí nút đóng/mở theo trạng thái); THÊM §13 mục 23.
**Change request:** CR-030 (sửa CR-026).
**Implementation:** chưa implement tại thời điểm phát hành (scope 29, `implementationStatus: pending`).

## Thay đổi

- **SỬA R-46 — vị trí nút đóng/mở sidebar desktop (CR-030):** sidebar đang mở → nút đóng nằm **trong sidebar, cùng hàng logo ở đầu sidebar**, topbar không còn nút đóng/mở sidebar; sidebar đang đóng → nút mở nằm ở **topbar**. Mỗi thời điểm chỉ **một** nút đóng/mở sidebar hiển thị (không bao giờ đồng thời hai nút). Bỏ diễn đạt cũ "thanh trên cùng có một nút" ở CR-026/scope 28.
- **Giữ nguyên nhãn/aria:** tiếng Việt có dấu, `aria-expanded`, `aria-controls="sidebar-desktop"`; nút trong sidebar có `title` "Ẩn thanh điều hướng", nút mở ở topbar có `title` "Hiện thanh điều hướng".
- **Focus (làm rõ trong R-46):** đóng khi focus đang trong sidebar (kể cả ở nút đóng) → focus về nút mở ở topbar, không rơi về `body`; mở từ nút ở topbar → focus vào nút đóng trong sidebar; Tab khi đóng không vào sidebar.
- **Giữ nguyên các ràng buộc còn lại:** không lưu trạng thái (mỗi lần tải trang luôn mở; đổi route giữ nguyên trạng thái đang chọn; không lưu ở trình duyệt hay URL); chuyển động ≤ 200 ms + tắt khi `prefers-reduced-motion`, không nhảy bố cục; in (Ctrl+P) vẫn ẩn sidebar (`[data-app-shell] > aside { display: none }`), trạng thái đóng/mở không làm đổi bản in.
- **Mobile/tablet < 1024px không đổi:** vẫn drawer + nút menu trên topbar. Nút đóng mới chỉ thuộc bản desktop — `SidebarContent` dùng chung cho drawer mobile nhưng drawer không có thêm nút đóng này (chỉ giữ nút X sẵn có của drawer).
- **§13 mục 23:** ghi quyết định của user (2026-12-09) sửa CR-026 theo hướng trên; phạm vi không đổi DB/API/contract.

## Trước → sau (R-46)

| | Trước (CR-026, spec 7.1.0) | Sau (CR-030, spec 7.2.0) |
|---|---|---|
| Sidebar mở | Nút đóng ở topbar (`PanelLeftClose`, title "Ẩn thanh điều hướng") | Nút đóng trong sidebar, hàng logo đầu sidebar (title giữ nguyên); topbar không còn nút đóng/mở |
| Sidebar đóng | Nút mở ở topbar (`PanelLeftOpen`, title "Hiện thanh điều hướng") | Giữ nguyên ở topbar |
| Số nút hiển thị | 1 (luôn ở topbar) | 1 tại mỗi thời điểm, vị trí thay theo trạng thái |

## Ảnh hưởng

- **Modules:** `navigation`, `app-shell`.
- **Files dự kiến:** `apps/web/src/components/layout/sidebar.tsx` (thêm nút đóng ở hàng logo + prop chỉ truyền cho bản desktop), `apps/web/src/components/layout/app-shell.tsx` (giữ state `navOpen`, truyền callback/ref xuống sidebar desktop, chuyển focus khi nút thay thế), `apps/web/src/components/layout/topbar.tsx` (chỉ render nút mở khi đang đóng), test `app-shell-sidebar-toggle.test.tsx`.
- **Docs ở bước build:** `.context/design-spec.md` (design delta: nút trong sidebar khi mở / ở topbar khi đóng — thay mô tả nút ở topbar của CR-026), `docs/DESIGN.md` (as-built ở close-out).
- **Dependents:** vùng nội dung mọi màn trong `(app)` khi đóng/mở (không đổi cơ chế lưới/`inert` của CR-026); `mobile-drawer.tsx` không sửa nhưng phải kiểm không hồi quy (đặc biệt nút đóng mới không lọt vào drawer).
- **Regression:** drawer mobile (mở/đóng Esc/scrim/trả focus), skip link, thứ tự Tab, sticky topbar/toolbar Library, bảng rộng (Tin tức) khi sidebar đóng/mở, in Portfolio.
- **Không đổi:** API, DB/migration, contract, nội dung/mục sidebar, trạng thái không lưu, rule in.
