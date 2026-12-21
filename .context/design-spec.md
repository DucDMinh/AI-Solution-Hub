# Design Spec - AI Solutions Hub

- **Nguồn thị giác:** `AI-Solutions-Hub.html` (prototype chạy được, SHA-256 `dc41b6489180238c515c7b2484c8504777bbfb8d21975f08f4ed28bcda2d1476`)
- **Token:** `skills/react-nodejs/design-tokens.md` (đã trích từ prototype, có bảng điều chỉnh a11y)
- **Stack đích:** Next.js App Router + Tailwind CSS v4 + shadcn/ui + `lucide-react` + `next/font` (Be Vietnam Pro)
- **Canonical requirements:** `SPECIFICATIONS.md` R-01..R-42
- **Trạng thái:** CR-068 (2026-12-17) đổi token và shell sang NTA v2 theo `docs/design-preview/2026-12-17-redesign-nta-v2.html`; chờ user xác nhận token mới. Trước đó: CONFIRMED. Checkpoint `⏸ confirm design tokens` `ok`; source + token + screen/responsive/component specs đã reconcile. `PENDING-UI-01` formal close trong `SPECIFICATIONS.md` chỉ qua `/change` / `change-request`, không tự sửa trong `/design`.
- **Phạm vi:** chỉ design. Không sửa `docs/API_SPEC.md`, `docs/ERD.md`, `docs/BRD.md`.
- **CR-004 (2026-12-08):** không còn đăng nhập. Màn `/login`, `/account` và nút tài khoản đã bỏ; mọi screen mở thẳng.
- **CR-026 (2026-12-09):** desktop ≥1024px có nút ẩn/hiện hoàn toàn sidebar (mặc định mở, không nhớ trạng thái). Mobile `<lg` giữ nguyên drawer. Chi tiết ở §1 và §5.
- **CR-030 (2026-12-09):** điều chỉnh vị trí nút của CR-026 - sidebar mở: nút đóng nằm **trong sidebar, cùng hàng logo** (cuối hàng, lề phải), topbar không còn nút đóng/mở; sidebar đóng: nút mở ở **topbar**. Mỗi thời điểm chỉ một nút. Mobile `<lg` không đổi (drawer + nút menu, không thêm nút mới). Cơ chế/giới hạn của CR-026 giữ nguyên.

> **Design Read (một dòng):** một workspace dữ liệu nội bộ cho một người dùng Việt Nam ngồi bàn giấy, cần quét nhanh hàng chục giải pháp AI, đánh giá khả thi, so sánh và xuất Portfolio; ngôn ngữ xanh rừng + giấy ấm, dày thông tin, chuyển động tối thiểu.

**Dials:** `DESIGN_VARIANCE 3` · `MOTION_INTENSITY 2` · `VISUAL_DENSITY 7` (lý do ở token §0).

---

## 0. Nguyên tắc xuyên suốt

1. **Shell cố định, nội dung đổi.** Sidebar + topbar là khung duy nhất; mọi screen render vào `<main>`.
2. **Panel là khối section, card là entity.** Không lồng panel trong panel; không dùng card để bọc đoạn văn.
3. **Bảng là công dân hạng nhất.** Mọi bảng nằm trong wrapper cuộn ngang có `tabindex=0`, `role=region`, `aria-label`.
4. **Một accent hành động.** Chỉ `--brand` (link, nav active) và gradient `--grad` (CTA chính) được làm nổi. Sidebar navy `--nav` là khối tối có chủ đích; nền app là lavender nhạt. Các màu khác chỉ tồn tại trong badge ngữ nghĩa.
5. **Số liệu thật.** Stat, metrics, timestamp dùng `tabular-nums`; không hiển thị số tròn giả.
6. **Không em-dash.** Dùng `-`, dấu phẩy, ngoặc hoặc xuống dòng.
7. **Light only.** `color-scheme: light` toàn app; dialog, print preview cũng light.
8. **Mọi trạng thái đều có thiết kế.** Mỗi screen định nghĩa đủ `loading / empty / error / success / disabled`.

---

## 1. App shell

### Layout

```
┌──────────────┬─────────────────────────────────────────────┐
│ sidebar      │ topbar (sticky, blur)                       │
│ 208px        │  ô tìm · sync summary · (nút mở khi đóng)  │
│              ├─────────────────────────────────────────────┤
│  brand + nút │ main (max 1728px, gutter 16→50px)           │
│  nav group 1 │  page head                                  │
│  nav group 2 │  content                                    │
│              │                                             │
└──────────────┴─────────────────────────────────────────────┘
```

- Desktop `lg` (≥1024px): sidebar pin dạng grid `208px 1fr` (mẫu v2 `.shell`); không còn mốc `2xl` nâng cột. Sidebar `position: sticky; top: 0; height: 100dvh; overflow-y: auto`.
- Desktop đóng/mở sidebar (CR-026, vị trí nút theo CR-030): ẩn/hiện **hoàn toàn** cột sidebar (không thu thành thanh icon). Ẩn: cột về 0, `<main>` chiếm toàn bộ chiều ngang (không còn khoảng trống 208px). Mỗi lần tải trang sidebar **luôn mở** - trạng thái không được lưu (không storage/cookie/URL); đổi route giữ nguyên trạng thái đang mở/đóng. Sidebar ẩn vẫn nằm trong DOM (giữ `aria-controls` hợp lệ) nhưng không nhận focus bàn phím: Tab từ nút mở ở topbar nhảy thẳng vào nội dung; focus đang nằm trong sidebar lúc đóng được trả về nút mở ở topbar.
- Vị trí nút (CR-030, chỉ desktop `≥lg`, mỗi thời điểm đúng **một** nút):
  - Sidebar **mở**: nút đóng nằm **trong sidebar, cùng hàng logo đầu sidebar** (cuối hàng, lề phải, icon `PanelLeftClose`, `title="Ẩn thanh điều hướng"`). **Topbar không có nút** đóng/mở sidebar (gỡ khỏi cây DOM, không chỉ ẩn CSS).
  - Sidebar **đóng**: nút mở nằm ở **topbar** (icon `PanelLeftOpen`, `title="Hiện thanh điều hướng"`); nút đóng trong sidebar không render (aside vẫn trong DOM nhưng `inert`/`invisible`).
  - Focus hoán đổi hai chiều: đóng khi focus trong sidebar (hoặc trên nút đóng) → focus về nút mở ở topbar; mở từ topbar → focus về nút đóng trong sidebar. Không rơi về `body`, không cướp focus khi đóng/mở không phát từ nút (vd đổi route).
- Mobile `<lg`: sidebar off-canvas drawer, mở bằng nút menu trong topbar; kèm scrim `rgba(19,39,29,.42)` click để đóng; đóng bằng `Esc`; focus trap; `aria-expanded` + `aria-controls="sidebar"` trên nút mở. Drawer mobile độc lập với trạng thái desktop: mỗi breakpoint chỉ hiện một nút điều hướng (`<lg` nút menu, `≥lg` nút đóng trong sidebar khi mở / nút mở ở topbar khi đóng), không có breakpoint nào hai nút cùng chức năng. **Drawer mobile không có nút đóng/mở sidebar mới** - chỉ nút X sẵn có của drawer và nút menu.
- Chuyển động đóng/mở cột sidebar ≤200ms; `prefers-reduced-motion` → đổi tức thì, không trễ; nội dung sidebar không xuống dòng/nhảy bố cục khi cột co lại (nút trong hàng logo dùng `shrink-0`, chiều rộng sidebar cố định 208px). In (`@media print`) giữ nguyên quy ước in hiện có, trạng thái đóng/mở không làm đổi bản in và sidebar vẫn ẩn khi in.
- Topbar: cao 70px, `background: rgba(246,246,253,.94)`, `backdrop-filter: blur(10px)`, border-bottom `--line`, z `--z-topbar`. Không còn tiêu đề màn (R-53).
- Main: `padding: 24px var(--gutter) 56px`; `padding-top` tăng ở `md`.
- Skip link "Bỏ qua điều hướng" hiện khi focus, nhảy tới `#main`.

### Components

| Vùng | Nội dung |
|---|---|
| Brand | logo NTA chữ trắng không khẩu hiệu (`apps/web/public/brand/nta-logo-white.png`, rộng 128px) trên nền `--nav`; dòng "AI Solutions Hub" (bỏ "Không gian nội bộ", R-53); hàng logo `gap-1 px-2 pt-2`, cao 52px, không xuống dòng ở sidebar 208px. Khi sidebar desktop mở: nút đóng ở **cuối hàng logo** (`ml-auto shrink-0`, Button `size="icon" variant="ghost"`, icon `PanelLeftClose`, `aria-label="Thanh điều hướng"`, `aria-expanded="true"`, `aria-controls` trỏ sidebar desktop, `title="Ẩn thanh điều hướng"`) - CR-030 |
| Nav nhóm 1 "Khám phá" | Home (`House`, `/`), Thư viện giải pháp (`LayoutGrid`, `/solutions`), Danh sách rút gọn (`Bookmark`, `?shortlisted=1`), Đã thích (`Heart`), Đã đọc (`BookOpenCheck`), Hồ sơ giải pháp (`Folder`, `/portfolio`), Tin tức (`Newspaper`, CR-023) |
| Nav nhóm 2 "Vận hành" | Phân tích (`ChartColumn`), Nhật ký đồng bộ (`RefreshCw`), Quản lý thẻ (`Tag`), Thông báo (`Bell`, sắp có, chưa có link). Chưa có trong nav NTA v2: So sánh, Kiểm tra nguồn, Sao lưu & khôi phục (còn trong spec gốc, chờ quyết định) |
| Nav item | cao 44px, radius 9px, icon 20px + label 14px; active: bg `--nav-active` (`#313763`), ink `--nav-ink`, weight 600, `aria-current="page"`; hover: bg `rgba(255,255,255,.06)` |
| Nav count | pill nhỏ bên phải cho Shortlist / So sánh / Portfolio khi > 0; `aria-label` đầy đủ ở link |
| Đã thích (CR-044) | Mục nhóm "Khám phá" mở `/solutions?liked=1`, có pill số lượng khi > 0. Khi mục này được chọn, trạng thái active thuộc link Đã thích. |
| Đã đọc (CR-044) | Mục nhóm "Khám phá" mở `/solutions?read=1`, có pill số lượng khi > 0. Khi mục này được chọn, trạng thái active thuộc link Đã đọc. |
| Sidefoot | Đã bỏ (CR-006): sidebar kết thúc sau nav, không có khối chân |
| Topbar crumb | Bỏ hẳn tiêu đề màn (R-53); topbar có ô tìm kiếm (phím `/`, Ctrl+K) và trạng thái đồng bộ bên phải |
| Topbar actions | sync summary (dot trạng thái + text + "mới" + giờ); nút mở sidebar chỉ hiện `≥lg` **khi sidebar đóng** (CR-030): icon `PanelLeftOpen`, `aria-label="Thanh điều hướng"`, `aria-expanded="false"`, `aria-controls` trỏ sidebar desktop, `title="Hiện thanh điều hướng"`; khi sidebar mở topbar **không render** nút này (nút đóng nằm trong sidebar, xem hàng Brand). Mobile: nút menu "Mở điều hướng" (`<lg`) giữ nguyên, đặt cùng vị trí thị giác |

### States

- **Sync summary:** `ok` (dot xanh), `running` (dot amber + text "Đang đồng bộ"), `fail` (dot đỏ + text "Thất bại"). Luôn có text, không truyền đạt chỉ bằng màu.
- **Nav count = 0:** ẩn pill, không hiện "0".
- **Loading shell:** sidebar + topbar render ngay; chỉ `<main>` có skeleton.

### Interactions

- Click nav = điều hướng client-side, giữ scroll restoration.
- Mobile: mở drawer thì khoá scroll body; điều hướng xong tự đóng.
- Desktop (CR-026, vị trí nút theo CR-030): sidebar mở - bấm nút đóng trong hàng logo cuối sidebar để ẩn hoàn toàn sidebar; sidebar đóng - bấm nút mở ở topbar để hiện lại. Đóng thì sidebar không nhận focus, nội dung rộng hết cỡ; focus hoán đổi sang nút thay thế (đóng → nút mở topbar; mở → nút đóng trong sidebar), không rơi về `body`. Đổi route khi đang đóng vẫn đóng. Không lưu trạng thái: lần tải trang sau sidebar mở lại. Mobile drawer: nút X sẵn có + `Esc`/scrim, không có nút mới.

---

## 2. Screen inventory

| # | Screen | Route đề xuất | Requirements | Phase |
|---|---|---|---|---|
| 1 | ~~Đăng nhập~~ (đã bỏ, CR-004) | `/login` → 307 `/` | R-02 | - |
| 2 | Home | `/` | R-53, R-54, R-20, R-21, R-22, R-23 | 1 |
| 2b | Thư viện giải pháp | `/solutions` (không còn redirect về `/`) | R-54, R-20, R-21, R-22, R-23 | 1 |
| 3 | Shortlist (ĐÃ THAY) | `/solutions?shortlisted=1` (filter Thư viện) | R-27, R-29 | 1 |
| 4 | Chi tiết giải pháp (bảng xem đầy đủ) | `/solutions/[id]` | R-24, R-25, R-26, R-27, R-28, R-29, R-55 | 1 |
| 5 | So sánh | `/compare` | R-30, R-31 | 2 |
| 6 | Portfolio builder | `/portfolio` | R-32, R-33, R-34 | 2 |
| 7 | Portfolio lịch sử | `/portfolio?tab=history` | R-34 | 2 |
| 8 | Phân tích | `/analytics` | R-16, R-19 | 1 |
| 9 | Nhật ký đồng bộ | `/sync` | R-10..R-16 | 1 |
| 10 | Quản lý thẻ | `/tags` | R-18, R-35 | 3 |
| 11 | Thông báo | `/notifications` | R-36 | 3 |
| 12 | Kiểm tra nguồn | `/sources` | R-08, R-09, R-15 | 1 |
| 13 | Sao lưu & khôi phục | `/backup` | R-14, R-41 | 4 |
| 14 | ~~Tài khoản~~ (đã bỏ, CR-004) | `/account` → 307 `/` | R-02 | - |
| 15 | Danh mục màn hình | `/guide` | R-03 | 4 |
| 16 | Tìm với Gemini | `/gemini` | R-41 | 4 |
| 17 | Không tìm thấy | `not-found` | - | 1 |
| 18 | Tin tức (CR-023, CR-035/036, CR-047/048) | `/news` | R-43, R-47, R-48, R-49 | 4 |

> Phase 4 (Guide, Gemini, backup/restore, source URL check, evaluation history, sync row log, export Excel, dashboard mở rộng) giữ spec ở mức khung; chi tiết chốt khi mở Phase 4.
> Screen #12 chỉ kiểm tra kết nối/schema Sheet (Phase 1). Việc kiểm tra URL nguồn tự động sau sync (R-41) là hạng mục Phase 4, chỉ cảnh báo trong detail + sync log, không xoá record và không chặn sync.

---

## 3. Screen specs

> CR-068 Phase 6 (2026-12-18): Home, Thư viện, thẻ, xem nhanh và xem đầy đủ đã đối chiếu với code NTA v2 (xem `docs/DESIGN.md`). Các màn Shortlist, Chi tiết (thay bằng xem đầy đủ), So sánh, Portfolio và các màn khác giữ spec gốc để truy vết.

### Screen: Đăng nhập

> **[ĐÃ BỎ — CR-004]** Màn này không còn; `/login` redirect 307 về `/`. Spec dưới đây chỉ giữ để truy vết.

#### Layout
- Split 2 cột từ `lg`: trái 44% là art panel nền `--brand-deep`, phải là form trên `--canvas`.
- Mobile: chỉ form, header nhỏ có brandmark; art panel ẩn hoàn toàn.
- Form cột đơn rộng tối đa 400px, căn giữa dọc.

#### Components
- Art panel: brandmark + tên app, h1 40px "Thư viện giải pháp AI của bạn", 3 dòng lợi ích ngắn có icon (`RefreshCw`, `Columns2`, `Folder`), dòng chân "Google Sheets là nguồn dữ liệu mẫu". Nền có 1 lớp pattern rất nhẹ từ token, không gradient text.
- Form: label + input email (type `email`, `autocomplete="username"`), label + input mật khẩu (`autocomplete="current-password"`) kèm nút icon `Eye`/`EyeOff` (`aria-label` đổi theo trạng thái, `aria-pressed`), nút "Đăng nhập" primary full-width, link "Quên mật khẩu?" (chỉ hiện nếu R-04 cho phép flow này).
- Không có link đăng ký. Không có social login. Không "remember me" (session do server quyết định).

#### States
- **Idle:** nút disabled cho tới khi cả 2 field có giá trị.
- **Submitting:** nút giữ nguyên width, hiện spinner 16px + "Đang đăng nhập", field disabled, `aria-busy="true"`.
- **Error:** callout đỏ trên form, `role="alert"`, message trung tính ("Email hoặc mật khẩu không đúng"), giữ nguyên email, xoá mật khẩu, focus về input mật khẩu.
- **Locked/rate-limited:** callout amber với thời gian chờ còn lại.
- **Expired session:** callout info "Phiên đã hết hạn, vui lòng đăng nhập lại".

#### Interactions
- Enter submit form. Không submit khi đang gửi.
- `Caps Lock` đang bật → helper text dưới input mật khẩu.
- Sau đăng nhập thành công → redirect tới `?next=` nếu hợp lệ (same-origin path), mặc định `/`.
- Không hiện/ẩn layout gây nhảy (reserve chỗ cho callout).

---

### Screen: Thư viện giải pháp

#### Layout
- Thư viện có breadcrumb "Home > Thư viện giải pháp", `<h1>` "Thư viện giải pháp" và phụ đề, không có banner hay số liệu (R-54). Home có banner "Khám phá thư viện" và bốn số liệu trước cùng vùng điều khiển.
- Panel điều khiển (card surface, radius 16px, padding 12–14px, border + `shadow-xs`) gồm 2 hàng:
  - Ô tìm nằm trên topbar (portal, phím `/`, Ctrl+K); số kết quả chỉ còn vùng `aria-live` ẩn (`data-testid=library-total`).
  - Hàng lọc một hàng (R-21, `library-filters.tsx`): Sắp xếp (pill), chip Lĩnh vực (chọn nhiều, "Tất cả" bỏ chọn, có số đếm), nút phễu `aria-expanded` mở các nhóm còn lại (Công nghệ, Quy mô, Khả thi, Thẻ, "Chỉ mục đã chọn" khi có, khoảng ngày), và chọn kiểu hiển thị lưới/danh sách ở cuối hàng. Pill tổng số đã bỏ (CR-068).
- Chip điều kiện đang lọc (search, khoảng ngày, từng giá trị filter) + "Xóa lọc" hiện dưới panel khi có điều kiện; chip khoảng ngày hiển thị `DD/MM/YYYY` khớp định dạng ô chọn ngày (URL/API vẫn `YYYY-MM-DD`).
- **Tab Mới / Lưu trữ (CR-050, chỉ trang chủ):** hàng tab nằm giữa panel điều khiển/chip điều kiện và danh sách; mỗi tab có nhãn và badge số bài khớp điều kiện hiện tại ("—" khi đang tải hoặc lỗi đếm). Tab đang chọn phân biệt bằng nền/viền token `--brand-soft`/`--brand` và chữ đậm, không chỉ bằng màu. `role="tablist"/"tab"/"tabpanel"`, `aria-selected`, phím trái/phải đổi tab và giữ focus trên tab được chọn, vùng chạm ≥44px. Đã đọc, Đã thích, Danh sách rút gọn không có tab và không có heading nhóm. Dải tiêu đề nhóm Mới/Lưu trữ (CR-046) bị bỏ.
- Nhãn **Mới** trên thẻ ở cả lưới và danh sách, cũng như đầu bài trong xem đầy đủ, dùng nền xanh đậm với chữ trắng đậm. Thông tin phân trang nằm dưới danh sách.
- Mobile (dưới 701px): chip và hàng lọc cuộn ngang; panel lựa chọn (kể cả Sắp xếp) và popover khoảng ngày thành bảng dính đáy màn hình; grid 1 cột, list ảnh thu nhỏ.

#### Components
- **Solution card:** cover 16:9 `loading="lazy"` + `width/height`; nhãn trạng thái Mới/Lưu trữ (theo `status`) và tim trên ảnh; body gồm Lĩnh vực, Khả thi và thẻ bấm để lọc (`SolutionTags`), title 17px (2 dòng clamp, bấm mở xem nhanh), summary 2 dòng clamp, meta hàng cuối (địa điểm, ngày cập nhật). Không còn badge Công nghệ, chỉ số hay phần cứng trên thẻ (R-20). Chân thẻ có **Danh sách rút gọn**, **Đã đọc** và liên kết **Xem chi tiết** (mở xem nhanh; vẫn là link thật tới `/solutions/[id]`). **Thích** nằm trên ảnh. Các nút có vùng chạm tối thiểu 44 px và `aria-pressed`.
- **Filter pill:** button `role="combobox"` với `aria-expanded`/`aria-controls`, mở listbox chọn nhiều; mỗi lựa chọn có số đếm và checkbox, "Tất cả" reset nhóm; badge trên pill = số mục đã chọn; Escape/click ngoài đóng và trả focus.
- **Date popover:** pill "Khoảng ngày"; nháp 2 input date, "Áp dụng" mới ghi URL, "Xóa" bỏ cả khoảng; Escape/click ngoài đóng và trả focus (kể cả khi focus còn ở nút mở); tự canh phải khi sát mép viewport. (CR-033) Ô Từ có `max` = hôm nay (giờ VN); ô Đến có `max` = hôm nay và `min` = Từ khi đã nhập; đổi Từ cập nhật `min` ngay. "Áp dụng" với khoảng sai (`Đến < Từ` hoặc ngày > hôm nay) không ghi URL, giữ popover mở và focus ô sai — không message riêng, không disable nút (trình duyệt chặn chọn bằng `min`/`max`). Deep link/URL có ngày tương lai hoặc khoảng ngược bị chuẩn hoá (bỏ đầu tương lai; bỏ `updatedTo` khi `updatedFrom` sau `updatedTo`); URL/API vẫn `YYYY-MM-DD`, chip vẫn `DD/MM/YYYY`.
- **Topbar:** không còn tiêu đề màn (R-53). Ô tìm kiếm ở topbar: Home và Thư viện đưa ô tìm của danh sách lên topbar (portal, `topbar-search.tsx`); màn khác Enter mở `/solutions?search=…`. Trạng thái đồng bộ bên phải.

#### States
- **Loading:** skeleton 6 card; pill tổng số hiện "—" thay vì số. Quay lại tab/bộ lọc/trang đã xem thì hiện ngay dữ liệu cũ, không skeleton, và tải nền (CR-051).
- **Empty theo tab (CR-050):** tab đang mở rỗng nhưng tab kia còn kết quả: nói rõ tab này không có bài và một action chuyển sang tab kia. Cả hai tab rỗng mới dùng các empty state bên dưới ("Không còn giải pháp chưa đọc" hoặc không khớp bộ lọc).
- **Empty (chưa sync):** empty state dashed, icon `Sheet`, "Chưa có dữ liệu giải pháp".
- **Empty (filter không khớp):** icon `Search`, "Không tìm thấy giải pháp phù hợp", CTA "Xóa bộ lọc" hoặc "Xóa tìm kiếm".
- **Error:** error callout trong vùng kết quả, giữ toolbar/filter; nút "Thử lại".
- **Partial data:** badge "Thiếu khỏi Sheet" trên card archive; card vẫn mở detail và đánh giá được.

#### Interactions
- Search debounce 300ms; Enter tìm ngay; `/` focus search (không khi đang gõ trong control khác).
- Filter AND giữa nhóm, OR trong nhóm trừ Thẻ (Thẻ yêu cầu đủ mọi giá trị — CR-024); đổi filter/search/sort/pageSize đưa về trang 1.
- Đổi view giữ filter/search/sort; lưu preference vào localStorage.
- Nút Thích và Danh sách rút gọn cập nhật tại chỗ qua `PATCH /api/solutions/:id/evaluation`. Bật Danh sách rút gọn cập nhật badge thành Khả thi ngay. Lỗi lưu hoàn lại trạng thái liên quan và hiện thông báo.
- Mục **Đã thích** mở Thư viện với chip Đã thích có thể xóa. Khi thao tác trên thẻ làm bài không còn khớp mục hoặc bộ lọc đang xem (bỏ Thích, bật/bỏ Danh sách rút gọn), thẻ rời danh sách ngay, API chạy ngầm, lỗi thì hiện lại kèm thông báo (CR-057).
- **Đã đọc** cập nhật trạng thái, đưa bài ra khỏi phạm vi màn đang xem và đổi số ở sidebar ngay trước khi API trả về, lỗi thì hoàn lại (CR-051); lưu xong thì tải lại nền danh sách cùng số đếm. Bài đã đọc rời trang chủ và xem được ở mục **Đã đọc**. Đã thích và Danh sách rút gọn vẫn gồm bài đã đọc. Khi thẻ đang có focus rời danh sách, focus chuyển về vùng tìm kiếm và lọc mà không cuộn trang.
- Phân trang server-side, `page`/`pageSize` giữ trên URL; `page` vượt tổng → trang cuối.

---

### Screen: Xem nhanh và xem đầy đủ (CR-068 R-55, as-built)

#### Xem nhanh (`quick-view.tsx`, `use-quick-view.ts`)
- Bấm tiêu đề hoặc "Xem chi tiết" mở bảng; Ctrl/Cmd/Shift/Alt/giữa chuột giữ hành vi link tới `/solutions/[id]`.
- Từ 1280px bảng neo mép phải cửa sổ, đầu bảng ngay dưới topbar và chạy tới đáy cửa sổ (dính `top: 71px`, cao `100dvh - 71px`), nằm cạnh cả banner, số liệu, bộ lọc, danh sách và phân trang (CR-073); rộng 345px (dạng danh sách 360px, từ 1440px 415px), lưới chuyển auto-fill tối thiểu 262px. Nền `surface` trắng, viền `line-strong`, bóng đổ sang trái `-10px 0 28px rgba(40,40,130,.12)`. Cột trái dùng container query: số liệu 2x2 khi cột hẹp. Thẻ bài đang mở có `ring-2 ring-brand`; link tiêu đề của thẻ mang `aria-current="true"`. Dưới 1280px bảng phủ lên, có nền mờ, bẫy Tab; Esc và Ctrl+K đóng.
- CR-074 chuyển động: bấm mở thì bảng Xem nhanh và Xem đầy đủ trượt vào từ mép phải 220 ms `cubic-bezier(.22,1,.36,1)`, nền mờ hiện dần 180 ms; không có hiệu ứng đóng, khi Home tự mở sẵn, khi mở thẳng/tải lại, khi đổi bài trong bảng đang mở; `prefers-reduced-motion` hiện ngay.
- Ảnh hoặc placeholder sát mép trên và hai bên. Nút đóng tròn nền tối nằm trên khung, ngoài vùng chữ của placeholder. Lưới gồm tiêu đề kèm Thích, thẻ bấm để lọc, tóm tắt, "Kết quả & hiệu quả", năm triển khai, cập nhật và khối "Thông tin khác" (dòng rỗng ẩn). Danh sách gồm nhãn lĩnh vực, tóm tắt, kết quả và bảng thông tin. Cuối bảng có liên kết "Xem đầy đủ" và nút Danh sách rút gọn dạng chữ.
- Home từ 1280px mở sẵn bài đầu danh sách; Thư viện chỉ mở khi người dùng chọn. Dữ liệu lấy từ trang đang xem, không gọi thêm request.
- Đóng bằng X, Esc, nền mờ (dưới 1280px). Bài rời danh sách do thao tác người dùng (Thích, Rút gọn, Đã đọc, Khả thi) , tải nền làm mất bài hoặc người dùng đổi trang, bộ lọc, tìm kiếm khiến bài rời danh sách thì bảng đóng và không tự mở bài khác; bảng chỉ mở lại khi người dùng chọn bài (CR-071).

#### Xem đầy đủ (`/solutions/[id]`, `full-view-panel.tsx`)
- Dialog neo phải, rộng 860px (max 100%), mép trên 14px; bo góc trái 14px; dưới 700px sát mép trên và không bo.
- Hai chế độ: **A** mở từ trong app (slot `@full`): nền giữ màn đang mở, đóng bằng Back. **B** mở thẳng hoặc tải lại: nền là Thư viện `/solutions${query}`, đóng bằng replace tới đúng `/solutions${query}` (D1).
- Nền inert và khoá cuộn có bộ đếm. Nền mờ đóng cả xem nhanh phía sau; X và Esc thì không. Esc đóng lightbox hoặc hộp sửa thẻ trước.
- Bốn tab: Tổng quan, Tính năng, Nguồn & video, Đánh giá. Panel không unmount khi đổi tab.
- Thanh gọn dính chỉ ba nút nổi (Thích, Danh sách rút gọn, Đã đọc), không nền, hiện khi tiêu đề cuộn khỏi vùng bảng.
- Đánh giá chưa lưu: hỏi xác nhận trước khi đóng bằng X, Esc, nền mờ hoặc đổi bài.
- Bài trước/sau dùng replace, không thêm mục lịch sử.

#### States
- Tải: skeleton và nút đóng luôn có nhãn "Đóng".
- 404: "Không tìm thấy giải pháp" kèm "Về Thư viện" (đóng theo chế độ).
- Lỗi: thông báo trong bảng kèm "Thử lại".

---

### Screen: Shortlist (ĐÃ THAY — CR-054, CR-068)

> **[ĐÃ THAY]** Không có route `/shortlist`. Danh sách rút gọn là filter `?shortlisted=1` của Thư viện (xem `docs/DESIGN.md`). Spec dưới đây chỉ giữ để truy vết.

#### Layout
- Page head "Shortlist" + mô tả "Những giải pháp bạn đã đánh dấu để xem lại".
- Không hero. Stat row 3 ô: Đang chọn, Khả thi, Cần đánh giá.
- Giữ toolbar rút gọn: search + sort + view toggle (không cần filter panel).
- Grid/list giống Thư viện.

#### Components
- Card giống Thư viện, nhưng action chính là "Bỏ khỏi shortlist" (toggle đang active).
- Nếu item archive: badge đỏ "Thiếu khỏi Sheet" + action chỉnh status bị disable kèm tooltip lý do.

#### States
- **Empty:** icon `Bookmark`, "Shortlist đang trống", mô tả cách thêm từ Thư viện, CTA "Mở Thư viện".
- **Loading:** skeleton 4 card.
- **Error:** inline error panel + "Thử lại".

#### Interactions
- Bỏ shortlist có undo 5s qua toast (optimistic).
- Sort mặc định: mới đánh dấu trước.

---

### Screen: Chi tiết giải pháp (ĐÃ THAY — CR-068 R-55)

> **[ĐÃ THAY]** Trang này thành bảng xem đầy đủ trên nền Home hoặc Thư viện (mục trên). Spec dưới đây chỉ giữ để truy vết.

#### Layout
- Từ `lg`: grid `1.68fr 1fr`; cột trái nội dung, cột phải rail hành động sticky (`top: 88px`).
- Mobile: 1 cột, rail biến thành khối cuối trang (sau nội dung), không sticky.
- Head: back link ("Về Thư viện" hoặc "Về Shortlist" theo nguồn điều hướng), hàng chip domain + tech + status + archive, h1 32-40px, summary 17px muted, hàng meta 4 ô (Lĩnh vực, Công nghệ, Địa điểm, Nguồn). Đầu trang còn có năm triển khai, ngày cập nhật, các tag và nút bật/tắt shortlist (R-24, FR-DETAIL-002).
- Media: ảnh chính 16:9 full width cột trái; nếu có nhiều ảnh → strip thumbnail 72×48 bên dưới, click đổi ảnh chính. Ảnh mở được lightbox phóng to và chuyển giữa nhiều ảnh; video YouTube được nhúng trong trang (R-24, FR-DETAIL-003).

#### Components
- **Content sections:** "Vấn đề", "Giải pháp", "Kết quả & hiệu quả", "Phần cứng & phần mềm", "Ghi chú nội bộ". Mỗi section: h2 20px, body 15px `--ink-soft`, `max-width: 68ch`.
- **Nguồn:** panel nhỏ có link gốc (`ArrowUpRight`, `rel="noopener noreferrer"`), mã row Sheet nếu có.
- **Rail - Đánh giá khả thi:** 3 lựa chọn dạng segmented dọc (Khả thi / Cần xem xét / Không khả thi), mỗi lựa chọn 44px, `role="radiogroup"`. Chọn → lưu ngay, hiện "Đã lưu lúc HH:mm" (không toast mỗi lần).
- **Rail - Ghi chú:** textarea 6 dòng, nút "Lưu ghi chú" chỉ enable khi dirty; counter ký tự; helper về ghi chú không được hứa riêng tư (CR-004: ai truy cập cũng thấy; helper cũ "Chỉ bạn thấy ghi chú này" không còn đúng).
- **Rail - Hành động:** "Thêm vào So sánh" (toggle), "Thêm vào Portfolio" (toggle, chỉ feasible), "Đổi trạng thái" (New ↔ Archive), "Mở Google Sheet" (external), "Sao chép liên kết" (copy URL).
- **Prev/next:** 2 nút ở cuối cột trái, kèm tên giải pháp kế tiếp; disable khi hết danh sách; giữ nguyên context filter/shortlist.
- **Archive lock:** khi `is_archived` → rail hiện callout đỏ "Bản ghi đã thiếu khỏi Google Sheet", mọi action ghi (status, feasibility, note) disable + tooltip.

#### States
- **Loading:** skeleton head + 3 đoạn + rail.
- **Not found:** empty state "Không tìm thấy giải pháp", mô tả, CTA "Về Thư viện".
- **Note saved / saving / error:** trạng thái cạnh nút lưu, `aria-live="polite"`; lỗi giữ nội dung đã gõ.
- **Feasibility save error:** revert lựa chọn cũ + callout lỗi trong rail.
- **Image error:** fallback sage + icon `Image`.

#### Interactions
- Status đổi → badge và nav count cập nhật, toast xác nhận; archive cần confirm dialog.
- Copy link → toast "Đã sao chép liên kết".
- Note autosave **không** bật ở Phase 1 (tránh mất dữ liệu); chỉ lưu theo nút, cảnh báo khi rời trang lúc dirty (`beforeunload`).
- Prev/next giữ scroll về đầu trang.

---

### Screen: So sánh

#### Layout
- Page head "So sánh giải pháp" + mô tả, action "Xuất so sánh" (ghost, `Download`).
- Nếu <2 item: empty state lớn + picker.
- Nếu ≥2: bảng matrix cuộn ngang, cột đầu sticky trái (label), 2-3 cột giải pháp.
- Mobile: matrix cuộn ngang, cột label sticky 120px; có hint "Vuốt ngang để xem".

#### Components
- **Cột giải pháp header:** cover nhỏ 16:9, title, domain chip, nút remove (`X`, `aria-label` "Bỏ [tên] khỏi so sánh").
- **Hàng so sánh:** Lĩnh vực, Công nghệ, Khả thi, Địa điểm, Phần cứng, Phần mềm, Tóm tắt, Kết quả, Thẻ, Nguồn. Ô text dài clamp 4 dòng + "Xem thêm" mở dialog? Phase 2 chốt: cho phép wrap đầy đủ, không cắt, vì đây là màn đọc kỹ.
- **Highlight:** hàng "Khả thi" dùng badge màu; không tô nền cả cột (tránh 1 cột trông như được chọn).
- **Picker:** panel "Thêm giải pháp" liệt kê solution feasible chưa có trong compare, search nhỏ, checkbox; item đã đủ 3 → disabled.
- **Export:** dialog chọn "Sao chép Markdown" / "In / Lưu PDF" (dùng print stylesheet), kèm preview text.

#### States
- **Empty (<2):** icon `Columns2`, "Chọn ít nhất 2 giải pháp để so sánh", picker hiện ngay bên dưới.
- **Loading:** skeleton matrix 6 hàng.
- **Error:** panel lỗi + "Thử lại".
- **Item bị archive giữa chừng:** badge cảnh báo trong header cột, vẫn hiển thị dữ liệu cũ.

#### Interactions
- Remove cột → nếu còn <2 thì quay về empty state (có undo qua toast).
- Export PDF dùng `window.print()` với print CSS; đảm bảo không cắt cột (matrix chuyển sang layout dọc khi print nếu >2 cột).
- Link compare chia sẻ được qua query `?ids=a,b,c`; invalid id bị bỏ qua kèm callout.

---

### Screen: Portfolio (builder)

#### Layout
- Page head "Portfolio" + mô tả + CTA primary "Tạo Portfolio mới".
- Tabs: "Trình dựng" / "Lịch sử bản xuất (N)".
- Builder 1 cột: form cấu hình + chọn giải pháp phía trên, bên dưới là preview canvas giả lập tờ A4 (CR-031).
- Mobile: form trước, preview sau; có nút "Xem trước" mở full-screen dialog.

#### Components
- **Bước 1 - Chọn giải pháp:** list checkbox solution feasible, mỗi item có cover nhỏ, title, domain + địa điểm; đếm "Đã chọn 4/8".
- **Bước 2 - Cấu hình:** input Tiêu đề Portfolio (bắt buộc, max 80), textarea Mô tả (max 280), select Bố cục (`grid-2`, `list`, `cover`), color swatch accent giới hạn trong token (brand/lime/orange/blue), toggle "Hiện trang bìa", toggle "Hiện thông tin liên hệ".
- **Bước 3 - Sắp thứ tự:** danh sách item đã chọn, nút lên/xuống (`ChevronUp/Down`) và kéo-thả có keyboard fallback; số thứ tự 1,2,3.
- **Preview (CR-031):** canvas nền `#e1e9f1`, mỗi tờ giấy trắng `210×297 mm` (padding `14mm 15mm 13mm`) có bóng `0 10px 30px rgba(16,40,63,.18)`, xếp dọc cách 22px; khung preview tự thu nhỏ tờ (`zoom` qua `--pf-scale`, tối đa 1, hook `use-fit-scale.ts`) để thấy trọn bề rộng tờ ở mọi cỡ màn, vẫn giữ cuộn ngang làm dự phòng, không tràn ngang cả trang; khi in `zoom: 1`. Bản in: `@page { size: A4; margin: 0 }`, mỗi tờ `break-after: page`, `print-color-adjust: exact`; bìa hero xanh đậm full-bleed, mục lục STT 2 chữ số + bảng 7 cột, mỗi giải pháp một tờ có masthead/footer; palette in `#10283f` / `#174f9a` / `#edf4fa` / `#dcf58d`, font Be Vietnam Pro.
- **Action bar:** "Lưu nháp" (ghost), "Xuất Portfolio" (primary). Xuất mở dialog chọn định dạng.

#### States
- **Empty:** icon `Folder`, "Chưa chọn giải pháp nào", mô tả, CTA "Chọn từ Thư viện".
- **Chưa đủ điều kiện xuất:** nút Xuất disabled + helper "Cần tiêu đề và ít nhất 1 giải pháp".
- **Saving:** nút "Đang lưu...", disable form.
- **Error:** callout trên action bar, giữ toàn bộ input.
- **Success:** dialog kết quả với "Tải xuống" + "Xem lịch sử".

#### Interactions
- Chọn/bỏ item cập nhật preview ngay (client-side, không gọi API mỗi tick).
- Reorder có announce cho screen reader ("Đã chuyển [tên] lên vị trí 2").
- Xuất xong → chuyển sang tab Lịch sử, toast "Đã tạo Portfolio".
- Rời trang khi có thay đổi chưa lưu → confirm.

---

### Screen: Portfolio (lịch sử)

#### Layout
- Cùng page head; tab "Lịch sử bản xuất" active.
- Bảng: Tên Portfolio, Ngày xuất, Số giải pháp, Định dạng, Thao tác.

#### Components
- Row action: "Tải xuống" (`Download`), "Xem" (`Eye`, mở preview dialog), "Xoá" (`Trash2`, danger + confirm).
- Empty state khi chưa có bản xuất.
- Nếu file đã mất khỏi storage → badge đỏ "Không còn tệp", disable tải.

#### States
- Loading skeleton 5 hàng; error panel; empty state.
- Xoá: confirm dialog nêu rõ tên + ngày, không hoàn tác.

#### Interactions
- Sort mặc định ngày xuất giảm dần; filter theo định dạng nếu >20 bản.
- Tải xuống dùng signed URL, không mở tab trắng.

---

### Screen: Phân tích

#### Layout
- Page head "Phân tích" + mô tả "Bức tranh tổng quan về thư viện giải pháp".
- Stat row 4 ô: Tổng, Khả thi, Đang đánh giá, Đã archive.
- Grid 2 cột từ `md`: panel "Theo lĩnh vực", "Theo công nghệ"; 2 cột tiếp: "Theo trạng thái", "Theo mức khả thi".
- Panel "Độ phủ thẻ" nếu R-18 cho phép: top 8 tag + số lượng.

#### Components
- **Bar row:** label trái (tên nhóm), số phải, track 8px pill, fill theo token; mỗi hàng cao 32px, gap 10px.
- Màu fill: brand cho nhóm chính, xen kẽ `#a4b965` và `#c78f60` để phân biệt hàng, luôn kèm số.
- Nếu tổng = 0: panel hiện empty state nhỏ, không vẽ bar rỗng.

#### States
- Loading skeleton 4 panel; error panel; empty toàn trang khi chưa sync.
- Không có animation bar grow khi vào trang (motion intensity 2); chỉ transition khi dữ liệu đổi.

#### Interactions
- Click một bar row → điều hướng Thư viện với filter tương ứng (query string).
- Tooltip không cần; số đã hiển thị.

---

### Screen: Nhật ký đồng bộ

#### Layout
- Page head "Nhật ký đồng bộ" + mô tả + CTA "Đồng bộ ngay" (primary, `RefreshCw`) + ghost "Kiểm tra nguồn".
- Sync status card: 4 ô (Lần chạy gần nhất, Trạng thái, Bản ghi mới, Bản ghi lỗi) + dòng "Lịch tự động 08:15 hằng ngày".
- Callout cảnh báo nếu có lần chạy `partial` hoặc `fail` gần nhất: nêu số row lỗi + link "Xem chi tiết".
- Bảng 10 lượt gần nhất: Thời gian (UTC+7), Nguồn, Mới, Cập nhật, Khôi phục, Lỗi, Trạng thái, Chi tiết.
- Nếu >10: link "Xem toàn bộ lịch sử" (Phase 3 nếu cần paging).

#### Components
- Badge trạng thái: `Thành công` (green), `Đang đồng bộ` (amber + spinner 12px), `Thất bại` (red), `Một phần` (orange).
- Nút "Đồng bộ ngay": disable khi đang chạy, label đổi "Đang đồng bộ..." + spinner.
- Dialog chi tiết: id, thời gian, nguồn, 4 stat, danh sách row lỗi (nếu có) với mã row + lý do; nút "Sao chép lỗi".

#### States
- **Running:** status card cập nhật live (poll 3s hoặc SSE nếu có); bảng thêm dòng mới ở đầu khi xong.
- **Fail:** callout đỏ + hướng dẫn kiểm tra quyền Sheet; giữ lịch sử cũ.
- **Partial:** callout amber, nêu rõ "12/230 dòng lỗi, dữ liệu hợp lệ vẫn được cập nhật" (R-15).
- **Empty:** chưa từng sync → empty state + CTA.
- **Lock contention:** nếu có sync đang chạy → nút disable, note "Một lượt đồng bộ đang chạy" (R-10).

#### Interactions
- Đồng bộ ngay cần confirm dialog nếu lần trước chạy < 5 phút ("Vừa đồng bộ 2 phút trước, vẫn tiếp tục?").
- Không cho mở 2 dialog chi tiết cùng lúc.

---

### Screen: Quản lý thẻ

#### Layout
- Page head "Quản lý thẻ" + mô tả + CTA "Tạo thẻ".
- Toolbar: search theo tên, filter nhóm (Từ Sheet / Tùy chỉnh), toggle "Chỉ hiện thẻ đang dùng".
- Bảng: Thẻ (swatch + label), Slug, Nhóm, Màu, Thứ tự, Hiển thị, Số giải pháp, Thao tác.

#### Components
- Swatch 12px radius 4px + label.
- Badge nhóm: `Sheet` (neutral) / `Tùy chỉnh` (blue).
- Toggle Hiển thị inline (switch 44px hit area), lưu ngay.
- Row actions: Sửa (`Pencil`), Xoá (`Trash2`), Gộp (chỉ khi ≥2 thẻ được chọn).
- Dialog tạo/sửa: Tên hiển thị (max 55), Slug (readonly khi sửa, mono), Nhóm (chỉ khi tạo), Màu (CR-058: mặc định Tự động, ô chọn màu + mã màu, chỉ gợi ý màu chưa thẻ nào dùng; không có Không màu), Thứ tự (number 1..999), Toggle "Hiện trong bộ lọc". Footer Huỷ / Lưu.
- Dialog gộp: chọn thẻ đích, cảnh báo số giải pháp sẽ chuyển, không hoàn tác.

#### States
- Validation inline: tên trùng, thứ tự trùng, slug không hợp lệ.
- Empty: "Chưa có thẻ tùy chỉnh" + CTA; nếu chỉ có thẻ Sheet thì note nguồn.
- Error khi lưu: giữ dialog, callout lỗi, focus field lỗi.
- Xoá thẻ đang dùng: confirm nêu số giải pháp bị ảnh hưởng.

#### Interactions
- Đổi thứ tự bằng nút lên/xuống trong dialog hoặc kéo trong bảng (chốt Phase 3).
- Toggle hiển thị optimistic + rollback.
- Search debounce 250ms.

---

### Screen: Thông báo

#### Layout
- Page head "Thông báo" + mô tả "Bản tin tổng hợp 08:15 mỗi ngày".
- 2 cột từ `lg`: trái cấu hình, phải preview bản tin.

#### Components
- Toggle "Bật thông báo tổng hợp".
- Time input "Giờ gửi" mặc định 08:15, timezone hiển thị "(UTC+7)".
- Checkbox nhóm nội dung: Giải pháp mới, Thay đổi trạng thái, Lỗi đồng bộ, Shortlist quá 14 ngày chưa đánh giá.
- Kênh: Email (input email readonly; không còn tài khoản, nguồn địa chỉ chốt cùng OPEN-01), In-app (toggle).
- Nút "Gửi thử" (ghost) + "Lưu cài đặt" (primary).
- Preview panel: dựng bản tin mẫu từ dữ liệu hiện tại, hiển thị đúng như email (font, spacing), có nhãn "Xem trước".

#### States
- Chưa cấu hình: form mặc định + preview rỗng có hướng dẫn.
- Saving/saved indicator; lỗi gửi thử → callout.
- Tắt thông báo: form mờ (disabled) nhưng giữ giá trị.

#### Interactions
- Gửi thử rate-limit 1 lần/phút, nút disable kèm countdown.
- Thay đổi chưa lưu khi rời trang → confirm.

---

### Screen: Kiểm tra nguồn

#### Layout
- Page head "Kiểm tra nguồn" + CTA "Kiểm tra ngay".
- Status card: Kết nối Sheet (OK/Lỗi), Lần kiểm tra gần nhất, Số dòng đọc được, Quyền ghi.
- Panel "Cột bắt buộc A-W": checklist 23 trường, mỗi dòng có trạng thái (có/thiếu/sai kiểu) + sample value.
- Panel "Liên kết nguồn": danh sách URL/file đang dùng, trạng thái truy cập, nút mở ngoài.

#### Components
- Checklist row: icon `Check` xanh / `TriangleAlert` amber / `X` đỏ + tên cột + mô tả + sample.
- Badge tổng kết: "23/23 hợp lệ" hoặc "20/23 cần sửa".
- Nút "Sao chép báo cáo" (copy text) để gửi hỗ trợ.

#### States
- Checking: skeleton + spinner trong nút, disable.
- Error kết nối: callout đỏ, nêu bước kiểm tra quyền, không hiện checklist rỗng.
- Partial: hiện rõ cột nào lỗi + row mẫu.

#### Interactions
- Kiểm tra là read-only, không ghi Sheet (R-08).
- Refresh không mất kết quả cũ cho tới khi có kết quả mới.

---

### Screen: Sao lưu & khôi phục

#### Layout
- Page head "Sao lưu & khôi phục" + CTA "Tạo bản sao lưu" (primary, `Database`).
- Note: "Bản sao lưu chứa toàn bộ dữ liệu nội bộ: giải pháp, thẻ, ghi chú, lịch sử."
- Bảng: Mã, Thời gian, Kích thước, Nguồn, Trạng thái, Thao tác.
- Panel "Khôi phục" nếu chọn 1 bản: mô tả hệ quả + nút nguy hiểm.

#### Components
- Row actions: Tải xuống (`Download`), Khôi phục (`RefreshCw`, danger ghost), Xoá (`Trash2`).
- Restore dialog: bắt buộc gõ `KHOI PHUC` để xác nhận; nêu rõ dữ liệu hiện tại sẽ bị thay thế; nút "Khôi phục" đỏ.
- Trạng thái: `Hoàn tất` (green), `Đang tạo` (amber), `Lỗi` (red).

#### States
- Creating: dòng mới xuất hiện với trạng thái "Đang tạo" + spinner, poll tới khi xong.
- Empty: chưa có bản sao lưu → empty state + CTA.
- Error: callout + "Thử lại"; không cho restore bản lỗi.
- Restore success: toast + reload dữ liệu; restore fail: giữ nguyên dữ liệu cũ, hiện lỗi.

#### Interactions
- Tải xuống file JSON có timestamp trong tên.
- Không auto-backup ẩn; lịch backup (nếu có) hiển thị rõ.

---

### Screen: Tài khoản

> **[ĐÃ BỎ — CR-004]** Màn này không còn; `/account` redirect 307 về `/`. Spec dưới đây chỉ giữ để truy vết.

#### Layout
- Page head "Tài khoản".
- 2 panel: "Thông tin đăng nhập" (email readonly, vai trò "Chủ sở hữu", phiên hiện tại) và "Đổi mật khẩu".
- Panel nguy hiểm: "Đăng xuất khỏi thiết bị này".

#### Components
- Đổi mật khẩu: mật khẩu hiện tại, mật khẩu mới (helper: tối thiểu 8 ký tự, có số), xác nhận mật khẩu mới; nút "Cập nhật mật khẩu".
- Strength meter 3 mức (yếu/vừa/mạnh) chỉ dùng màu + text.
- Nút Đăng xuất (danger ghost, confirm ngắn).

#### States
- Submit: disable + spinner; success: chuyển về trang đăng nhập kèm thông báo đã cập nhật mật khẩu (không còn phiên để hiện tại chỗ); error inline đúng field.
- Mật khẩu hiện tại sai → focus lại field đó, không xoá 2 field mới (trừ khi policy yêu cầu).

#### Interactions
- Không có "xoá tài khoản" (R-02, R-07).
- Đổi mật khẩu thành công → thu hồi **mọi** phiên, kể cả phiên hiện tại; user đăng nhập lại (`SPECIFICATIONS.md` §13 mục 3).

---

### Screen: Danh mục màn hình (Guide)

#### Layout
- Page head "Danh mục màn hình" + mô tả.
- Hai cột từ `md`: mục lục sticky trái (240px) + nội dung phải.
- Nội dung chia section: Bắt đầu, Đồng bộ Sheet, Đánh giá khả thi, So sánh, Portfolio, Câu hỏi thường gặp.

#### Components
- Mục lục anchor list, active theo scroll (IntersectionObserver), `aria-current="true"`.
- Callout info cho lưu ý nghiệp vụ quan trọng.
- Nút "Mở Thư viện" ở cuối mỗi nhóm.

#### States
- Static content, không loading. 404 section → về đầu trang.
- In được (print stylesheet) nếu user cần.

#### Interactions
- Anchor click cuộn mượt trừ khi reduced motion.
- Deep link `#/guide#sync` phải hoạt động.

---

### Screen: Tìm với Gemini

#### Layout
- Page head "Tìm với Gemini" + mô tả "Dùng ngữ cảnh thư viện để gợi ý giải pháp".
- 2 cột từ `lg`: trái prompt + preset, phải kết quả.
- Trạng thái chưa cấu hình API key → callout info thay cho form (Phase 4).

#### Components
- Preset prompt chips: "Gợi ý giải pháp cho khách sạn 4 sao", "So sánh công nghệ X", "Tóm tắt 5 giải pháp mới".
- Textarea prompt (max 1000, counter), nút "Gửi" (primary, `Send`), nút "Xoá".
- Kết quả: panel markdown-safe, nút "Sao chép", "Lưu vào ghi chú" (nếu R-41 cho phép), disclaimer "Nội dung do AI tạo, cần kiểm chứng".

#### States
- Idle: hướng dẫn + preset.
- Streaming: hiện text dần + nút "Dừng".
- Empty result, rate limit, lỗi API → callout tương ứng.
- Disabled khi thiếu cấu hình hoặc ngoài Phase 4.

#### Interactions
- Enter gửi, Shift+Enter xuống dòng.
- Không tự gửi lại khi mở lại trang; lịch sử prompt chỉ trong phiên.

---

### Screen: Tin tức (CR-023)

- Page head "Tin tức" + mô tả "Deal và bảng giá API, đồng bộ từ Google Sheet.". Không có action riêng: đồng bộ bằng "Cập nhật ngay" ở Header hoặc "Đồng bộ ngay" ở màn Nhật ký đồng bộ.
- Tablist hai nhóm "Model Ảnh" (mặc định) và "Chat & Sub", cao tối thiểu 44px, pill; tab chọn dùng nền `--brand-soft`, chữ `--brand`. Bàn phím: mũi tên, Home, End; chọn không lưu vào URL.
- Bảng `DataTable`: Model Ảnh 9 cột, Chat & Sub 10 cột; cột giá căn phải, `tabular-nums`; ô chữ dài xuống dòng; cuộn ngang trong khung bảng ở 375px, trang không cuộn ngang.
- Ngày `DD/MM/YYYY`; giá số hiển thị USD, `N/A` giữ nguyên; ô trống `—`. Dưới bảng: "Đồng bộ lần cuối: DD/MM/YYYY HH:mm" (giờ Việt Nam) khi có dữ liệu.
- States: loading (`aria-busy`), empty ("Chưa có dữ liệu Tin tức. Bấm Cập nhật ngay để đồng bộ."), error (nút "Thử lại"). Nhóm rỗng chỉ báo empty cho nhóm đó.
- Nhật ký đồng bộ: thêm cột "Tin tức" (badge Thành công/Thất bại/Bỏ qua + số dòng); cột Lỗi tách `Solutions: …` / `Tin tức: …` khi Tin tức có lỗi; Header hiện "Tin tức lỗi" khi lượt gần nhất có Tin tức thất bại.
- **Tab Cụm tin (CR-048):** trên desktop, cột danh sách khoảng 21% và cột panel chiếm phần còn lại. Header danh sách và panel có nền trắng, đường phân cách, badge tròn đếm cụm/deal. Card cụm có ngày, mã, tiêu đề, badge hai nhóm và badge Mới cho cụm mới nhất. Card được chọn có nền xanh nhạt và vạch xanh đậm ở cạnh trái, kèm `aria-pressed`. Panel đặt hai ô tóm tắt có icon, tiêu đề, số deal và nội dung bên trên hai nhóm deal. Mỗi nhóm có tiêu đề và số lượng. Card deal dạng hàng trắng, viền mảnh, bóng nhẹ; tên và mức giảm bên trái, giá và tiết kiệm căn phải, nút viền **Xem deal** kèm mũi tên ở cuối. Tại chiều rộng hẹp, hai nhóm và nội dung card xuống hàng. Phân trang và trạng thái tải/rỗng/lỗi giữ theo R-48. Phạm vi áp dụng là nội dung tab Cụm tin.
- **Responsive Cụm tin (CR-047):** dưới `lg` xếp dọc 1 cột: header danh sách → card cụm → panel chi tiết; mọi khối `min-w-0`, chữ dài tự xuống dòng, không cuộn ngang ở 375px và không tràn ở 200% zoom. Chọn card trên mobile không tự cuộn/cướp focus; panel nằm ngay dưới danh sách trong cùng luồng trang.
- **Tab Deal Giảm Giá Chi Tiết (CR-049):** thanh lọc theo bản HTML v2 gồm ô Tìm kiếm deal, dropdown Cụm tin (mã và tiêu đề hai dòng), dropdown Nhóm và Xóa lọc. Dropdown có menu trong trang, dấu chọn, thao tác bàn phím và vùng chạm 44 px. Desktop đặt cùng hàng theo tỷ lệ 1.4:1.15:.83, tablet đưa tìm kiếm lên hàng riêng, mobile xếp dọc. Dòng kết quả hiện tổng và điều kiện đang áp dụng.

---

### Screen: Không tìm thấy (404)

- Empty state giữa main: icon `Compass`/`Layers`, h1 "Không tìm thấy trang", mô tả ngắn, CTA "Về Thư viện", link phụ "Mở Danh mục màn hình".
- Không hiện sidebar count lỗi; shell vẫn hoạt động.

---

## 4. Trạng thái dùng chung

| Trạng thái | Quy ước |
|---|---|
| **Loading** | Skeleton theo layout thật (không spinner toàn trang). Chỉ dùng spinner trong nút/khu vực nhỏ. `aria-busy="true"` trên vùng đang tải. |
| **Empty** | Dashed border `#c9d5c9`, bg `--surface-muted`, icon tile 48px sage, h2 20px, mô tả 1-2 câu, **một** action chính. Không dùng minh hoạ vector tự vẽ. |
| **Error** | Callout trong ngữ cảnh (không dialog chặn), ink `--danger-ink`, bg `--danger-bg`, icon `TriangleAlert`, message nêu việc user làm được, nút "Thử lại". |
| **Success** | Toast góc phải dưới 4s + trạng thái inline bền nếu là hành động quan trọng (lưu ghi chú). |
| **Disabled** | Opacity .48 + `cursor: not-allowed`, giữ nguyên kích thước; luôn kèm lý do qua tooltip/helper nếu không hiển nhiên. |
| **Saving** | Label đổi + spinner 14px, không đổi width nút. |
| **Offline** | Banner mỏng trên topbar "Mất kết nối, đang thử lại..." + chặn action ghi. |

---

## 5. Responsive matrix

| Screen | 375px | 768px | 1280px |
|---|---|---|---|
| Shell | Drawer + topbar 2 hàng | Drawer | Sidebar pin 208px + nút đóng trong sidebar hàng logo khi mở / nút mở ở topbar khi đóng (CR-026, CR-030) |
| Library | 1 cột card, hàng lọc cuộn ngang, popover thành bottom-sheet; 2 tab Mới/Lưu trữ cùng một hàng (CR-050) | 2 cột card, filter wrap, toolbar 1 hàng | 3 cột card, toolbar 1 hàng |
| Xem đầy đủ (R-55) | Bảng toàn màn, max 100% | Bảng neo phải, max 100%, mép trên 14px | Bảng 860px neo phải, Thư viện ở nền |
| Xem nhanh (R-55) | Phủ lên, nền mờ, bẫy Tab | Phủ lên, nền mờ | Neo phải từ dưới topbar tới đáy cửa sổ, cạnh toàn bộ nội dung màn, không nền mờ (CR-073) |
| Compare | Matrix cuộn ngang, label sticky 120px | 2 cột + label | 3 cột + label |
| Portfolio | Form → preview, preview mở dialog | 1 cột | 2 cột form/preview |
| Analytics | 1 cột panel, bar full width | 2 cột | 2 cột, panel rộng hơn |
| Sync/Tags/Backup | Bảng cuộn ngang, cột chính sticky | Bảng đủ | Bảng đủ + toolbar 1 hàng |
| Tin tức - Cụm tin (CR-047) | Xếp dọc: danh sách cụm → panel, không cuộn ngang | Xếp dọc | 2 cột: danh sách cụm trái, panel phải |
| ~~Login~~ (đã bỏ, CR-004) | - | - | - |

---

## 6. Accessibility (bắt buộc)

- **Contrast:** mọi cặp text/nền theo token §1 đạt ≥4.5:1; focus ring ≥3:1. Không dùng `--ink-faint` cho label.
- **Placeholder ảnh giải pháp (CR-069 Phase 1):** Tỷ lệ 16:9, chữ viết tắt từ tên, dấu hiệu “Chưa có ảnh” và tên truy cập bắt đầu bằng “Chưa có ảnh”. Phần mềm dùng nền `--lav-2` với chữ `--brand-ink` (6,71:1). Kết hợp dùng nền `--nav-active` với chữ `--nav-ink` (10,06:1). Khung áp dụng khi thiếu ảnh hoặc tải lỗi trên Home, Thư viện, Xem nhanh, Chi tiết và Hồ sơ. Khi bật Ảnh ở Hồ sơ, bản xem trước và bản in dùng chung khung.
- **Keyboard:** mọi action tới được bằng Tab; thứ tự focus theo DOM; dialog trap focus + trả focus về trigger; `Esc` đóng dialog/drawer.
- **Touch target:** ≥44×44px cho mọi control, kể cả icon button trong bảng.
- **Form:** label luôn hiển thị (không placeholder-as-label), `aria-describedby` cho helper/error, error `role="alert"`.
- **Table:** `<caption>` hoặc heading + `aria-label`; header `scope="col"`; wrapper `role="region" tabindex="0" aria-label="Bảng ..."`.
- **Status:** không truyền đạt chỉ bằng màu; badge luôn có text.
- **Motion:** respect `prefers-reduced-motion`; không animation lặp vô hạn.
- **Ngôn ngữ:** `<html lang="vi">`; nội dung tiếng Anh (tên công nghệ) giữ nguyên, không dịch máy.
- **Zoom:** không chặn zoom; layout không vỡ ở 200% (bảng cuộn, card 1 cột).

---

## 7. Nội dung & microcopy

- Giọng điệu: trực tiếp, nghiệp vụ, không marketing. "Đồng bộ ngay", "Lưu ghi chú", "Bỏ khỏi shortlist".
- Không dùng từ mơ hồ: "có thể", "có lẽ". Nêu rõ hệ quả trước hành động phá huỷ.
- Số và ngày theo `vi-VN`: `07/12/2026 08:15`, phân cách nghìn dấu chấm.
- Không em-dash; không dấu `…` trong nút; không viết hoa toàn bộ câu.
- Empty state luôn nói **bước tiếp theo**, không chỉ nói "không có dữ liệu".

---

## 8. Anti-slop checklist cho reviewer

- [ ] Không gradient text, không glow, không glassmorphism trang trí.
- [ ] Không 3 card feature đều nhau; không section numbering `01 / 02`.
- [ ] Không em-dash, không icon emoji.
- [ ] Không màu ngoài token; badge dùng đúng cặp ink/bg.
- [ ] Không radius lạ ngoài shape lock (4/5/9/12/14/16/pill).
- [ ] Không shadow đen; shadow tint xanh.
- [ ] Mọi screen có đủ loading/empty/error.
- [ ] Không animation layout (`width/height/top/left/margin`).
- [ ] Bảng có wrapper cuộn + keyboard.
- [ ] Mọi icon-only button có `aria-label` + 44px.

---

## 9. Câu hỏi mở (chốt ở checkpoint hoặc Phase tương ứng)

| ID | Câu hỏi | Ảnh hưởng | Đề xuất |
|---|---|---|---|
| `OPEN-D1` | Có cần dark mode không? | Token, mọi screen | **Không** ở Phase 1-3; prototype light-only |
| `OPEN-D2` | Library dùng pagination hay "Tải thêm"? | R-20 | "Tải thêm" nếu <200 record, chốt theo API Phase 1 |
| `OPEN-D3` | Detail có autosave ghi chú? | R-29 | Không; lưu theo nút + cảnh báo rời trang |
| `OPEN-D4` | Đổi mật khẩu có logout phiên khác? | R-04/R-06 | **KHÔNG CÒN ÁP DỤNG** (CR-004): đã bỏ đăng nhập và phiên |
| `OPEN-D5` | Compare export dạng gì? | R-31 | Copy Markdown + in/PDF qua print CSS |
| `OPEN-D6` | Gemini có lưu lịch sử prompt? | R-41 | Không ở Phase 4 đầu; chỉ trong phiên |
| `OPEN-D7` | Rail đánh giá ghi "chọn → lưu ngay", R-28 yêu cầu một nút "Lưu đánh giá" lưu cả feasibility + note | R-28, task 1.06 | Chưa chốt; hỏi user trước wave C |
| `OPEN-D8` | "Archive lock" khoá cả feasibility/note, `SPECIFICATIONS.md` §13 mục 7 chỉ khoá đổi status | §13.7, R-26, task 1.06 | Chưa chốt; hỏi user trước wave C |
| `OPEN-D9` | Hai nhóm new/archive kết hợp thế nào với phân trang, filter status và thứ tự prev/next | R-20, R-25, task 1.04/1.05 | Chưa chốt; hỏi user trước wave B |

> `PENDING-UI-01` trong `SPECIFICATIONS.md` (thiếu visual reference) **đã có nguồn thay thế** là prototype này. Việc đổi trạng thái gate là thay đổi spec → phải đi qua `change-request`/`/change`, không tự sửa trong bước design.

---

## 10. Diagram

- **Architecture (đã có):** `docs/diagrams/ai-solutions-hub-architecture.html` (archify output, validate 9/9 PASS, kèm PNG light/dark + delivery receipt). Không vẽ lại.
- **Screen flow (best-effort, BLOCKED):** không tìm thấy archify CLI trong môi trường (`archify`/`bin/archify.mjs` không có; chỉ có `~/.claude/plugins`). Theo `.agent/design.md` bước 3: ghi blocker và bỏ qua, không fail bước design. Khi cần, chạy `npx skills add tt-a1i/archify -g` rồi vẽ `workflow` cho luồng Library → Detail → Compare/Portfolio.

---

*Sinh bởi `/design` (`.agent/design.md`) từ `AI-Solutions-Hub.html`. Mọi layout/component ở trên bám theo view function của prototype; phần bổ sung là trạng thái, a11y và responsive đã chuẩn hoá.*
