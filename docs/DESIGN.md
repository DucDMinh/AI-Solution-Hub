# AI Solutions Hub — Technical Design Index

- **Status:** Architecture baseline approved; visual/UI design extracted from `AI-Solutions-Hub.html` and confirmed (tokens)
- **Updated:** 2026-12-18 (CR-068 Phase 6: đối chiếu route, shell, xem nhanh, xem đầy đủ, thẻ với code)
- **Main design doc:** `docs/specs/2026-12-07-ai-solutions-hub-design.md`
- **Visual reference (source of truth):** `AI-Solutions-Hub.html` (prototype, SHA-256 `dc41b6489180238c515c7b2484c8504777bbfb8d21975f08f4ed28bcda2d1476`) *(File html đã xoá khỏi repo ngày 2026-12-18 theo yêu cầu user, còn trong lịch sử git trước commit `e1f8d17`; `*.html` được bỏ qua trong `.gitignore`.)*
- **Design tokens:** `skills/react-nodejs/design-tokens.md`
- **Screen specs:** `.context/design-spec.md`
- **Architecture diagram:** `docs/diagrams/ai-solutions-hub-architecture.html` (**lỗi thời từ CR-004:** còn vẽ tài khoản cố định, session guard và session cookie — những thứ này đã bỏ) *(File html đã xoá khỏi repo ngày 2026-12-18 theo yêu cầu user, còn trong lịch sử git trước commit `e1f8d17`; `*.html` được bỏ qua trong `.gitignore`.)*

> File này là entry point cho thiết kế kỹ thuật hiện tại. Visual language và screen specs đã được trích từ prototype nội bộ; `PENDING-UI-01` trong `SPECIFICATIONS.md` chỉ được đóng chính thức qua change request, không tự sửa trong bước design.

## 1. Product Scope

AI Solutions Hub là hệ thống nội bộ theo mục đích sử dụng nhưng truy cập mở (không đăng nhập, CR-004; rủi ro: `docs/PERMISSION.md`), quản lý giải pháp AI từ Google Sheets, đánh giá khả thi và xuất Portfolio. Không có register, multi-user, RBAC, cổng khách/đối tác, Portfolio V2/V3 hoặc KPI/SLA tự đặt.

Canonical requirements: `SPECIFICATIONS.md` v1.0.1 R-01..R-42 và `docs/BRD.md` v1.1.

## 2. Architecture Baseline

### Runtime

| Runtime | Responsibility |
|---|---|
| Next.js / Vercel | Frontend và same-origin `/api/*` rewrite |
| Fastify / Render | Typed business API (không xác thực), transactions |
| Node Worker / Render | Cron, Sheet sync, Outbox, PDF/Excel, backup (thông báo Telegram nằm trong API, CR-059) |
| Supabase PostgreSQL | Business data, jobs, Outbox/history, deliveries (bảng auth còn nhưng không dùng) |
| Supabase Storage | Immutable Portfolio exports và managed backups |

### Monorepo

```text
apps/
  web/        Next.js + Tailwind + shadcn/ui
  api/        Fastify API
  worker/     Node Worker + Playwright
packages/
  core/       Domain/sync/filter/export rules
  contracts/  Shared types + runtime schemas
  db/         Drizzle schema + versioned migrations
```

Vercel proxy `/api/*` giữ web và API same-origin; không có cookie hay phiên. API không thực hiện long-running PDF/backup trong request.

## 3. Key Design Decisions

| Area | Decision |
|---|---|
| Auth | Không xác thực (CR-004): web và API nghiệp vụ công khai (cron và webhook Telegram xác thực bằng header riêng); Origin check cho mutation không phải kiểm soát truy cập |
| Sync | UPSERT theo ID; preserve internal fields; row lỗi không chặn row hợp lệ; guard fail-closed khi tỷ lệ dòng lỗi >30% (`MAX_INVALID_ROW_RATIO`) |
| Status | Transactional Outbox + LWW + optimistic version + status history |
| Outbox | `cancelled` duy nhất; không persist `skipped` |
| Timestamp | Naive timestamp theo Asia/Ho_Chi_Minh → UTC; hòa giữ DB |
| Search | Full-text 6 trường BRD OR tag slug/display_label predicate |
| Filter | AND giữa các nhóm, AND giữa các giá trị Thẻ, OR giữa các giá trị trong từng nhóm còn lại. Không có `tagMode`. |
| Quản lý thẻ (CR-034, CR-041) | Sidebar mở `/tags`. API ghi danh mục và liên kết trong PostgreSQL. Gộp thẻ và đồng bộ Solutions dùng chung khóa giao dịch để lần đồng bộ sau nhận diện alias mới. Mỗi thẻ một dòng: chấm màu (nếu có), tên hiển thị, slug và nút Hiện/Ẩn – Sửa – Gộp; không hiển thị số giải pháp, thứ tự hay mã màu. Form tạo/sửa thẻ không còn trường Thứ tự; `sort_order` vẫn do API dùng để sắp xếp. |
| Sort | `sheet_updated_at` → `added_date` → `id`; feasibility rank khi chọn Khả thi trước |
| Đọc và cache (CR-062, CR-063) | Danh sách và điều hướng Chi tiết đọc hai pha. Pha 1 lọc, sắp xếp, đếm và phân trang trên ảnh chụp trong bộ nhớ mỗi instance: chỉ mục nhẹ của `ai_solutions` và toàn bộ `tag_definitions` (`apps/api/src/modules/solutions/solution-cache.ts`; cột ở `solution-columns.ts`). Pha 2 đọc đầy đủ cột chỉ cho id của trang. Request đồng thời lúc cache lạnh gộp thành một lần đọc mỗi bảng; hết hạn theo `SOLUTION_INDEX_TTL_MS` (mặc định 5 phút, `0` tắt). Vô hiệu sau mọi ghi đi qua API (đánh giá, bài đã cuộn, đồng bộ, ghi thẻ, backfill màu thẻ). `GET /api/tags` đếm từ cùng ảnh chụp. Giới hạn: ghi ngoài API chỉ hiện sau tối đa TTL; pha 1 có thể cũ trong TTL trong khi pha 2 đọc tươi, nên một trang có thể chứa bài không còn khớp bộ lọc. Một instance mỗi môi trường (`render.yaml: plan: free`). Cần migration 0010 và 0011 trên DB đích. Mục đích giảm egress Supabase; contract không đổi, chi tiết ở `docs/API_SPEC.md` §5 và §7 |
| Archived | Xem/evaluate/shortlist/tag được; khóa status, cấm Portfolio mới |
| Cron | pg_cron 3 mốc/ngày (08:15/14:15/20:15 VN) + advisory lock; **không catch-up** mốc bị lỡ (R-44) |
| Notification | Telegram từ API sau mỗi đợt đồng bộ (CR-060); hàng chờ theo chat và giải pháp; Email hoãn |
| Export | Background jobs; file mới bất biến; delete export không xóa solution |
| UI stack | shadcn/ui + Tailwind; dependency bổ sung phải có lý do rõ |

Email provider/recipients/secrets là quyết định mở duy nhất, phải chốt trước Phase 3.

> **As-built (2026-12-08):** filter/search/sort/pagination của danh sách nằm ở
> `apps/api/src/modules/solutions/list-query.ts` (không phải `packages/core/src/filter/query-builder.ts`).
> Web tải đủ dữ liệu qua `apps/web/src/lib/fetch-all-solutions.ts` (`pageSize=100`, gọi tuần tự). Dừng khi gặp
> trang rỗng, hoặc trang ngắn (<100 mục) mà `pagination.totalPages` không báo còn trang sau; trang đầy thì luôn
> đi tiếp dù `totalPages` báo thiếu. `MAX_PAGES=1000` là giới hạn cứng chống loop.
> Shortlist là filter `?shortlisted=1` trong Library, không có route `/shortlist` riêng; không có màn `/sources`
> (kiểm nguồn gộp vào `/sync`) — CR-003.
> **CR-068 Phase 1.** Trang chủ ở `/` và Thư viện ở `/solutions`, mỗi màn có một mục sidebar riêng. Ba cờ `shortlisted`, `liked` và `read` thuộc Thư viện. Link cũ ở `/` mang ít nhất một cờ có giá trị `1` hoặc `true` chuyển sang `/solutions` và giữ toàn bộ query (`apps/web/next.config.ts`). Link danh sách từ Phân tích trỏ về Thư viện. `/solutions/[id]` là bảng xem đầy đủ mở trên nền Home hoặc Thư viện, không còn trang riêng (mục Xem đầy đủ bên dưới). Route `/login` và `/account` redirect 307 về `/` (`next.config.ts`). Cây route: `app/(app)/page.tsx` (Home, `variant="home"`), `app/(app)/solutions/page.tsx` (Thư viện, `variant="library"`), `app/(app)/solutions/[id]/page.tsx` (mở thẳng hoặc tải lại, chế độ B). Slot song song `app/(app)/@full`: `(.)solutions/[id]/page.tsx` là chặn cho link mở từ trong app (chế độ A); `default.tsx` và `[...rest]/page.tsx` trả null. `app/(app)/layout.tsx` đặt `full` ngoài nền inert.

**Ẩn/hiện sidebar trên desktop (CR-026, vị trí nút theo CR-030, as-built):** Từ 1024px trở lên, sidebar đóng/mở **hoàn toàn** (không thu thành thanh icon), mỗi thời điểm đúng **một** nút điều hướng. Khi sidebar **mở**, nút đóng nằm **trong sidebar ở cuối hàng logo** (`apps/web/src/components/layout/sidebar.tsx`, `title` "Ẩn thanh điều hướng"); `Topbar` không render nút đóng/mở. Khi sidebar **đóng**, nút mở nằm ở **topbar** (`title` "Hiện thanh điều hướng"), sidebar biến mất và nội dung chiếm hết chiều ngang. Hai nút không bao giờ cùng tồn tại trong DOM. Focus hoán đổi theo trạng thái: đóng khi focus trong sidebar (kể cả trên nút đóng) → focus về nút mở ở topbar; mở từ topbar → focus vào nút đóng trong sidebar; không cướp focus khi thao tác không phát từ nút. Sidebar đóng vẫn ở trong trang nhưng `inert`/`invisible` nên Tab không vào. Nút có nhãn tiếng Việt "Thanh điều hướng", `aria-expanded` và `aria-controls="sidebar-desktop"`. Trạng thái không được lưu: mỗi lần tải trang sidebar luôn mở; đổi route khi đang đóng thì vẫn đóng. Chuyển động bề rộng ≤200ms và tắt khi người dùng bật giảm chuyển động; `visibility` không animate khi mở để focus ăn ngay, chỉ trễ 200ms khi đóng. Dưới 1024px không đổi: drawer mobile với nút menu cũ, drawer **không** có thêm nút đóng mới. Bản in giữ quy ước cũ (sidebar không in), trạng thái đóng/mở không làm đổi kết quả in.

**Khung ứng dụng và tìm kiếm (CR-068 Phase 2, as-built).** Sidebar navy rộng 208 px từ 1024 px với logo NTA, nhóm Khám phá (Home, Thư viện giải pháp, Danh sách rút gọn, Đã thích, Đã đọc, Hồ sơ giải pháp, Tin tức) và Vận hành (Phân tích, Nhật ký đồng bộ, Quản lý thẻ, Thông báo sắp có), số đếm ở Danh sách rút gọn, Đã thích, Đã đọc và Hồ sơ giải pháp. So sánh, Kiểm tra nguồn và Sao lưu & khôi phục chưa có trong nav NTA v2. Thanh điều hướng cuộn độc lập khi cửa sổ thấp. Dưới 1024 px, nút menu mở drawer. Topbar sticky cao tối thiểu 70 px, đặt ô tìm cùng hàng trên desktop và một hàng riêng trên màn hẹp. Từ 1180 px, trạng thái đồng bộ hiển thị giờ, số mục mới và «Tin tức lỗi» khi có. Ở chiều rộng nhỏ hơn, dấu trạng thái vẫn hiện và trình đọc màn hình vẫn đọc được các nhãn.

Home và Thư viện đưa ô tìm của danh sách lên topbar bằng portal, dùng chung trạng thái bộ lọc và URL đã có. Gõ lọc sau 300 ms, Enter áp dụng ngay, và thay đổi từ khóa đưa danh sách về trang 1. Ở các màn khác, Enter mở `/solutions?search=…`. Phím `/` hoặc Ctrl+K đưa focus vào ô tìm. Khi đang nhập trong trường khác, `/` vẫn là ký tự nhập.

**Home và Thư viện (CR-068 Phase 3, as-built).** `/` render `LibraryScreen variant="home"` với `HomeHero` (banner gradient + ảnh, nút `Link` "Khám phá thư viện" → `/solutions`) và `HomeStats` (bốn `Link`: Giải pháp AI → `/solutions`, đọc `GET /api/solutions?pageSize=1` lấy `pagination.total`; Danh sách rút gọn → `/solutions?shortlisted=1`; Đã thích → `/solutions?liked=1`; Đã đọc → `/solutions?read=1`; đang tải/lỗi hiện "—"). `/solutions` render `variant="library"` với breadcrumb "Home > Thư viện giải pháp", tiêu đề và phụ đề, không có banner/số liệu. Biến thể chọn bằng prop `variant` từ `page.tsx`, không suy từ pathname.

Lọc Lĩnh vực bằng `DomainChips` (nút `aria-pressed`, chọn nhiều, "Tất cả" bỏ chọn, số đếm CR-055, màu thẻ CR-058); các bộ lọc còn lại, pill Shortlist và khoảng ngày nằm sau nút phễu `aria-expanded` (đóng mặc định theo R-21, mở sẵn và tự mở khi có bộ lọc trong hàng đang bật). Từ 700px xuống, chip và hàng lọc cuộn ngang, panel lựa chọn (kể cả Sắp xếp) và popover Khoảng ngày là bảng dính đáy màn hình để không bị hàng cuộn cắt. Sắp xếp giữ giá trị `sort` cũ, chỉ đổi nhãn "Đọc gần nhất"/"Đọc cũ nhất" ở phạm vi Đã đọc. Thẻ lưới và hàng danh sách dùng chung `SolutionTags` (Lĩnh vực, Khả thi, thẻ bấm để lọc), `SolutionMeta` (địa điểm, ngày cập nhật) và `SolutionFooter` (Danh sách rút gọn, Đã đọc và "Xem chi tiết"); tim nằm trên bìa (`PickButtons variant="heart"`), nhãn theo `solution.status`. Bỏ khỏi thẻ badge Công nghệ (`techType`), tối đa 3 chỉ số (`metrics`) và dòng phần cứng (`hardware`) — vẫn hiển thị ở xem nhanh/xem đầy đủ. Lưới 1 cột, 2 cột từ 701px và 3 cột từ `xl`; dưới 701px chip và bộ lọc cuộn ngang trong hàng. `PickButtons` có 5 biến thể `toggle|heart|mini|square|text` và prop `buttons`; biến thể `text` không đặt `aria-label` để giữ tên nút theo chữ hiển thị. Không đổi API/schema.

**Xem nhanh (CR-068 Phase 4, as-built).** Bấm thường vào tiêu đề hoặc "Xem chi tiết" mở bảng `QuickView` (trạng thái ở `use-quick-view.ts`), liên kết vẫn trỏ `/solutions/[id]` nên Ctrl/Cmd/Shift/giữa chuột giữ hành vi trình duyệt; bảng lấy dữ liệu từ trang đang xem, không gọi thêm request. Từ 1280px bảng dính cạnh danh sách dưới topbar và lưới chuyển sang `auto-fill` tối thiểu 262px; dưới mức đó bảng là hộp thoại modal có nền mờ và bẫy Tab. Home từ 1280px mở sẵn bài đầu (bảng mở sẵn tự đóng khi thu hẹp), Thư viện chỉ mở khi người dùng chọn. Bài đang mở rời danh sách do thao tác của người dùng (Thích, Rút gọn, Đã đọc, Khả thi) thì bảng đóng và không tự mở bài khác. Tải nền làm mất bài cũng đóng bảng, Home không mở bài khác cho tới khi người dùng đổi trang hoặc bộ lọc; đổi trang hoặc bộ lọc thì Home mở bài đầu của danh sách mới. Esc đóng bảng trừ khi thành phần khác đã xử lý phím đó; Ctrl+K dưới 1280px đóng bảng rồi đưa focus vào ô tìm kiếm. Phím tắt tìm kiếm chỉ bị chặn khi có hộp thoại **đang mở**.

**Xem đầy đủ (CR-068 Phase 5, as-built).** `/solutions/[id]` là một `role="dialog"` (`apps/web/src/components/detail/full-view-panel.tsx`) rộng 860px (max 100%), neo mép phải, mép trên 14px; dưới 700px sát mép trên. URL giữ nguyên, mở được trực tiếp và tải lại (R-24). Hai chế độ: **A** mở từ trong app: link đi qua slot `@full` nên nền giữ màn đang mở và X, Esc, nền mờ, Back đóng bằng `router.back()`. **B** mở thẳng hoặc tải lại: nền là Thư viện `/solutions${query}`, đóng bằng `router.replace` tới đúng `/solutions${query}` (D1, không dựa vào lịch sử, kể cả sau khi dùng bài trước/sau); Back của trình duyệt rời app. Chỉ một bảng mở cùng lúc. Nền (sidebar, topbar, nội dung) là inert qua `full-view-context.tsx`; khoá cuộn `body` đếm số bảng đang mở nên bài trước/sau không trả cuộn sớm. Mở thì focus vào bảng, đóng thì trả về nơi mở; Tab vòng trong bảng. Nền mờ đóng cả xem nhanh phía sau (`dismissQuickView`), X và Esc thì không. Esc đóng lightbox hoặc hộp sửa thẻ (dialog con) trước, bảng đóng sau. Đánh giá chưa lưu thì hỏi xác nhận (`confirmDiscard`) trước khi đóng bằng X, Esc, nền mờ hoặc đổi bài.

Nội dung: `detail-screen.tsx` (tải; 404 hiện "Không tìm thấy giải pháp" kèm "Về Thư viện"; lỗi có thử lại); `detail-header.tsx` (nhãn trạng thái, "Thiếu khỏi Sheet" khi `isArchived`, tiêu đề kèm tim và Đã đọc, tóm tắt, lĩnh vực, khả thi, thẻ, "Mở nguồn", Danh sách rút gọn, dải Địa điểm/Cập nhật/Năm triển khai). Bốn tab (`detail-tabs.tsx`): Tổng quan (`summary`, `reason`, `impact`, `metrics`, thư viện ảnh và lightbox), Tính năng (`operationDetails`, `hardware`, `software`), Nguồn & video (`sources`, `videoUrl`), Đánh giá (khả thi, ghi chú, Lưu). Panel không unmount khi đổi tab (chỉ `hidden`) nên nội dung đang nhập không mất; tablist có phím trái/phải. Khối "Thông tin khác" (`content-sections.tsx`: Nguồn, Công nghệ, Quy mô, Cập nhật lần cuối, Danh mục) ẩn dòng rỗng thay vì hiện "—". Bài trước/sau là link `replace` và bị vô hiệu ở đầu/cuối danh sách, giữ ngữ cảnh query nhưng không mang trang.

## 4. Documentation Map

| Document | Vai trò |
|---|---|
| `docs/BRD.md` | Canonical business intent |
| `SPECIFICATIONS.md` | R-01..R-42 và business rules |
| `docs/specs/2026-12-07-ai-solutions-hub-design.md` | Architecture/components/data flow/errors/testing đã review |
| `docs/API_SPEC.md` | API design baseline |
| `docs/ERD.md` | Logical database design baseline |
| `docs/PERMISSION.md` | Truy cập mở, rủi ro + business guards |
| `.context/project-config.md` | Git/package/verify/DB/models/deploy/monitoring config |
| `.context/brainstorm-log.md` | Q&A và lý do các quyết định |
| `.context/arch/ai-solutions-hub.architecture.json` | Archify source đã validate |

## 5. Data Flow Summary

1. **Truy cập:** Web → Vercel rewrite → Fastify, không xác thực; `/login`, `/account` redirect 307 về `/`.
2. **Sync thủ công:** `POST /api/sync` đăng ký đợt đồng bộ qua khóa DB rồi đọc giá trị hiển thị của `Solutions!A:U` (21 cột A–U; V/W không đọc — CR-013). Parser giữ nguyên văn các ô mô tả, kiểm tra ô bắt buộc và chuẩn hóa các trường dùng để lọc hoặc sắp xếp. Khi qua kiểm tra dữ liệu nguồn, API upsert, archive hoặc khôi phục bản ghi và cập nhật log trong cùng transaction. UPSERT không ghi `status_updated_at`/`status_updated_by`: bản ghi mới để `NULL`, bản ghi đã có giữ nguyên. Ô metrics được lưu cả nguyên văn lẫn danh sách đã tách. Xem `packages/core/src/sheet/parse.ts` và `apps/api/src/modules/sync/service.ts`.
   **Header và làm mới dữ liệu (CR-012/CR-019/CR-028, as-built):** Header đọc `GET /api/sync/status`, hiện giờ Việt Nam, số mới và trạng thái của lượt gần nhất dưới dạng tóm tắt tĩnh (không còn popup lịch sử — CR-019) và **không còn nút "Cập nhật ngay"** (CR-028 — bỏ `useRunSync`, tách `apps/web/src/components/sync/sync-status-data.ts`); màn Đồng bộ cũng không còn nút "Đồng bộ ngay". Khi một lượt chạy xong, web phát sự kiện làm mới trong tab; mọi `useResource` đang hiển thị tải lại nền, giữ dữ liệu cũ nếu lỗi và không quay về `loading` (`apps/web/src/lib/use-resource.ts`). Khi trạng thái là `running`, Header hỏi lại mỗi 5 giây rồi phát cùng sự kiện khi lượt đó kết thúc. Vì không còn nút bấm tay, tab đang mở tự thấy dữ liệu mới sau lượt cron: poll `GET /api/sync/status` thưa (60 giây khi tab visible), đọc lại khi tab được focus/`visibilitychange`, và khi `lastSyncAt` đổi thì `refreshResources()`; tab ẩn không poll dày. Header chỉ biết một lượt do tab hoặc client khác chạy khi lần đọc trạng thái (lúc tải trang hoặc đổi màn) rơi vào lúc lượt đó đang chạy.
   Ở bảng xem đầy đủ (tab Đánh giá), biểu mẫu đánh giá giữ từng trường người dùng đã sửa và nhận giá trị mới cho các trường còn lại. URL trang giữ `shortlisted=1`, `liked=1` hoặc `read=1`, tương ứng với `shortlisted=true`, `liked=true` hoặc `read=true` khi gọi API.
   **Thanh gọn trong xem đầy đủ (CR-061, Phase 5 as-built).** `DetailActionBar` (`apps/web/src/components/detail/detail-action-bar.tsx`) chỉ hiện khi tiêu đề bài đã cuộn khỏi vùng bảng (IntersectionObserver trên `[data-full-scroll]`). Gồm đúng ba nút Thích, Danh sách rút gọn, Đã đọc (`PickButtons` kiểu `square`), dính đỉnh bảng, không có nền và cao 0 nên không đẩy nội dung. Đầu bài: tim và Đã đọc nằm cạnh tiêu đề, Danh sách rút gọn nằm dưới tóm tắt cùng liên kết "Mở nguồn". Mở bài đã đọc không tự PATCH; nút Đã đọc ở trạng thái pressed.
   **Đồng bộ tự động (CR-027, R-44, as-built):** Supabase `pg_cron` chạy `select public.cron_sync();` đúng 3 mốc 08:15 / 14:15 / 20:15 giờ VN (lịch UTC `15 1,7,13 * * *`; script versioned `packages/db/sql/supabase-cron-sync.sql`, tạo job chỉ khi chưa có). Function `public.cron_sync()` (`security definer`, `set search_path = ''`, đã revoke `public`/`anon`/`authenticated`) đọc URL + token từ Supabase Vault rồi `net.http_post` **async** (`timeout_milliseconds := 120000` cho cold start Render free) tới `POST /api/sync/cron` kèm header `x-sync-token` — token không nằm trong `cron.job.command`. Route kiểm token **trước** (thiếu → `401 SYNC_CRON_UNAUTHORIZED`, sai → `403 SYNC_CRON_FORBIDDEN`, chưa cấu hình env → `503 SYNC_CRON_NOT_CONFIGURED`, fail-closed) rồi chạy đúng `runSync(..., triggerType='cron')` như lượt tay: chung advisory lock, chung dòng `sync_logs` với `trigger_type='cron'`, chung `409 SYNC_RUNNING`, chung guard 30% dòng lỗi (R-14) và chung kết quả Solutions + Tin tức. pg_net/pg_cron **không retry**; response giữ ở `net._http_response` ~6 giờ rồi tự xoá; `cron.job_run_details` dọn bằng job thứ 2 (`trim-cron-history`, sau 7 ngày). Đường dự phòng: `POST /api/sync` gọi bằng curl/script, không token, `trigger_type='manual'`, contract không đổi. Chi tiết: `docs/API_SPEC.md` §6 và `README.md` mục "Tự động đồng bộ (Supabase pg_cron)".
   **Sửa lịch tự động (CR-028, R-45, as-built):** Màn Đồng bộ có khối "Lịch tự động" (`apps/web/src/components/sync/sync-schedule.tsx`) — đọc bằng `GET /api/sync/schedule` và lưu bằng `POST /api/sync/schedule`, **cả hai công khai, không token** (chỉ `POST /api/sync/cron` của CR-027 cần `x-sync-token`). Web hiển thị 1–3 mốc giờ Việt Nam + biểu thức cron UTC lấy từ response (`times`, `cron`), không hardcode; cờ `jobExists`/`readable`/`editable` quyết định bật/tắt ô nhập (`readable=false`: thiếu schema `cron` → chỉ đọc; thiếu quyền `42501` → `503`; `editable=false`: lịch lạ → cảnh báo, hướng dẫn sửa bằng SQL). Body `{times}` phải là 1–3 mốc `HH:mm` cùng một phút, không trùng, sắp tăng; API dựng biểu thức UTC rồi `cron.alter_job` và đọc lại `cron.job` để xác nhận. Lỗi: `400 VALIDATION_ERROR` (không ghi DB), `409 SYNC_SCHEDULE_MISSING`, `503 SYNC_SCHEDULE_FORBIDDEN_DB` (thiếu env `DATABASE_URL_SESSION` hoặc quyền `cron.*`, không tự dùng `DATABASE_URL`), `500 SYNC_SCHEDULE_VERIFY_MISMATCH` (đọc lại lệch — không báo thành công giả) — UI hiện nguyên văn. Lệnh `cron.*` chạy trên kết nối session/direct riêng; `alter_job` khi job đang chạy chỉ đổi metadata, áp dụng ở lần chạy kế tiếp; đổi giờ không ảnh hưởng dữ liệu đã sync. Rủi ro đã chấp nhận: ai biết URL cũng đổi được giờ sync (CR-004); sync một chiều Sheets → DB + guard chống chạy trùng + guard 30% nên không mất dữ liệu. Đường dự phòng khi cần chạy tay: `curl -X POST /api/sync`. Chi tiết: `docs/API_SPEC.md` §6.
3. **Evaluation:** API validate → single transaction; not_feasible bắt buộc lý do.
4. **Status:** solution + history + Outbox cùng transaction → Worker ghi E/V/W và retry.
5. **Portfolio:** chỉ feasible + active → Worker tạo file mới → Storage + metadata; export bất biến.
6. **Notification (CR-060, as-built).** Khi đủ `TELEGRAM_BOT_TOKEN` và `WEB_BASE_URL`, đợt đồng bộ thêm hàng chờ theo chat đăng ký và lĩnh vực khớp trong transaction Solutions. `SAVEPOINT` cô lập lỗi ghi hàng chờ. Sau khi ghi kết quả vào `sync_logs`, API claim theo chat, gửi tin tổng hợp và thử lại phần tồn ở lượt sau. Một lượt có ngân sách Telegram 30 giây, tối đa 5 chat đồng thời, 25 tin/giây và ít nhất 1 giây giữa hai tin cùng chat. `notified_at` được ghi khi còn ít nhất một dòng `sent` và các phần chờ đã được xử lý. Email hoãn (OPEN-01).

7. **Lệnh bot Telegram (CR-060, as-built).** `POST /api/telegram/webhook` xác thực secret, nhận lệnh chat riêng và ghi DB trước khi trả lời. Callback sửa lựa chọn trong transaction khóa dòng đăng ký. Gộp lĩnh vực chuyển lựa chọn sang slug đích trong transaction gộp thẻ. Phản hồi `blocked` chỉ dọn lượt đăng ký đã quan sát trước khi gọi Telegram. Bộ đếm trong bộ nhớ giới hạn `sendMessage` trả lời. Callback edit và answer vẫn thực hiện riêng. Secret của webhook là biến `TELEGRAM_WEBHOOK_SECRET`; script `telegram:webhook` đặt webhook và lệnh bot.

Ở chế độ List của Library, thẻ đặt thumbnail hoặc placeholder 16:9 cạnh tiêu đề và mô tả. Địa điểm, ngày cập nhật và chân thẻ nằm bên dưới và dùng toàn chiều ngang; hàng danh sách không có chỉ số hay phần cứng (`solution-row.tsx`). Grid hiển thị ảnh toàn chiều ngang ở đầu thẻ.

**Ảnh thiếu hoặc tải lỗi (CR-069 Phase 1, as-built).** Home và Thư viện ở cả lưới lẫn danh sách, Xem nhanh, đầu Chi tiết và gallery dùng chung placeholder 16:9. Khung có màu theo công nghệ, chữ viết tắt từ ba từ đầu của tên và nhãn “Chưa có ảnh”. Nút đóng Xem nhanh nằm trên khung, ngoài vùng chữ. Gallery chỉ cho phóng to khi ảnh đang chọn đã tải. Nếu ảnh đang chọn lỗi, vẫn có thể chọn ảnh khác.

**Giải pháp mới (CR-046).** Nhãn **Mới** trên thẻ lưới, thẻ danh sách và đầu bài trong xem đầy đủ dùng nền xanh đậm với chữ trắng đậm; `STATUS.new` trong `solution-view.ts` chọn biến thể nhãn dùng chung. Dải tiêu đề nhóm **Mới** của CR-046 đã được thay bằng tab (CR-050).

**Tab Mới / Lưu trữ (CR-050).** Trang chủ và Thư viện không cờ (phạm vi chưa đọc) dùng tham số URL `status` làm tab: thiếu, `new,archive` hoặc giá trị lạ là tab Mới và URL chuẩn không ghi `status`; `status=archive` là tab Lưu trữ. Request danh sách luôn gửi `status`, mỗi tab phân trang server-side riêng; tìm kiếm, bộ lọc, khoảng ngày, sắp xếp và số bài/trang dùng chung, đổi tab về trang 1. Mỗi tab có số bài khớp điều kiện hiện tại (tab không mở đếm bằng `pageSize=1`). CR-053 dùng số đếm lọc chung cho Mới và Lưu trữ trong phạm vi chưa đọc, gồm Lĩnh vực và Thẻ qua `GET /api/tags?read=false&status=new,archive`. Pill tổng ở thanh lọc là tổng kết quả khớp điều kiện trên cả hai tab. Liên kết Chi tiết từ hai danh sách chưa đọc ghi rõ `status=<tab>`, kể cả `new`. Ba màn Đã đọc, Đã thích, Danh sách rút gọn bỏ `status` và hiện một danh sách. Bộ lọc Trạng thái bị bỏ. Tab theo ARIA `tablist`/`tab`/`tabpanel`, có phím trái/phải. **Tự mở Lưu trữ (CR-066):** khi đang mở tab Mới mà danh sách vừa tải thành công xác nhận tổng Mới bằng 0, số đếm tab Lưu trữ theo cùng điều kiện lớn hơn 0, cả hai truy vấn đều `ready`, không `stale`, không `refreshFailed` và không có thẻ đang lưu tạm, màn hình tự chuyển sang Lưu trữ trang 1 qua cùng hàm đổi tab (giữ search, bộ lọc, khoảng ngày, sắp xếp, số bài/trang, kiểu hiển thị). Người dùng chủ động quay lại Mới sau khi tự chuyển thì giữ Mới cho cùng bộ lọc trong lượt xem danh sách hiện tại; đổi bộ lọc hoặc vào lại danh sách thì xét lại. Không tự chuyển ngược từ Lưu trữ.

**Phân tab theo Sheet (CR-067).** Tab Mới/Lưu trữ, điều hướng Chi tiết và số đếm thẻ chỉ dùng `status` đồng bộ từ Google Sheet. Cuộn trang không ghi gì. Cơ chế tự lưu trữ khi cuộn (CR-064, CR-065) đã bỏ cùng `POST /api/solutions/scrolled`; cột `scrolled_at` còn trong DB nhưng không được đọc hay ghi.

**Bộ lọc riêng theo mục (CR-054).** Trong cùng một tab trình duyệt, phạm vi chưa đọc, Danh sách rút gọn, Đã thích và Đã đọc lưu riêng từ khóa, nhóm lọc và khoảng ngày vào sessionStorage. Trang chủ và Thư viện không cờ dùng chung bộ lọc của phạm vi chưa đọc, áp dụng cho cả hai tab Mới/Lưu trữ. Sidebar đọc bộ lọc của mục đích trước khi điều hướng, kể cả sau khi tải lại. URL trực tiếp, Back/Forward và Quay lại từ Chi tiết dùng điều kiện trong URL. Nút Xóa lọc giữ phạm vi mục hiện tại. Cờ nhận diện mục không có chip xóa; cờ bổ sung trong liên kết kết hợp vẫn có thể xóa. Nút Đã chọn chuyển từ danh sách chưa đọc sang Danh sách rút gọn trong Thư viện và ngược lại, còn trong Đã thích hoặc Đã đọc, nút này thêm hoặc bỏ điều kiện Danh sách rút gọn.

**Lựa chọn lọc theo tập của mục (CR-055).** Danh sách rút gọn, Đã thích và Đã đọc tính số đếm trên toàn bộ tập của mục trước khi phân trang. Truy vấn đếm gửi cờ nhận diện mục tới API Thẻ và API giải pháp. Từ khóa, ngày và các bộ lọc người dùng chọn giới hạn danh sách kết quả. Lựa chọn có số đếm bằng 0 bị ẩn, trừ điều kiện đang chọn vẫn có thể bỏ. Trong Đã thích và Đã đọc, nút Đã chọn đếm riêng các bài thuộc cả mục đó và Shortlist. Sau khi lưu thay đổi đánh dấu, khóa cache đếm thay đổi theo phiên bản của dữ liệu liên quan. Trong phạm vi chưa đọc, hai tab dùng số đếm chung trên tập chưa đọc như CR-053.

**Dữ liệu đã xem hiện lại ngay (CR-051).** Các request của Thư viện (danh sách, số đếm bộ lọc, số đếm Lĩnh vực/Thẻ, số bài tab kia) được giữ trong bộ nhớ của phiên trang theo đúng key request, không dùng thư viện cache ngoài và không lưu vào trình duyệt. Cache chỉ áp dụng cho các request này, các màn khác giữ cách tải cũ. Quay lại một key đã xem thì hiện ngay dữ liệu cũ rồi tải nền đúng một lần; không dùng dữ liệu của key khác. Tải nền lỗi giữ dữ liệu đang hiện; **Thử lại** bỏ qua cache. Nếu cả trang bị ẩn do Đã đọc mà tải nền lỗi thì hiện lỗi kèm **Thử lại**. Cache giữ tối đa 50 key. Dữ liệu từ cache vẫn áp các thao tác Thích, Danh sách rút gọn và Đã đọc đã làm trong phiên.

Trong lưới và danh sách, tiêu đề thẻ và liên kết **Chi tiết** cùng mở xem nhanh (CR-045, CR-061, Q4); liên kết vẫn là `/solutions/[id]` nên Ctrl/Cmd/Shift/giữa chuột mở trang đầy đủ; thân thẻ (ảnh, mô tả, nhãn, chỉ số) không bấm được. Hai liên kết giữ ngữ cảnh bộ lọc, không mang `page`, và hỗ trợ bàn phím. Thẻ có ba nút **Thích**, **Danh sách rút gọn** và **Đã đọc** (CR-044). Khi đang ở mục Đã đọc (`read=1`), hai lựa chọn sắp xếp hiển thị là **Đọc gần nhất** / **Đọc cũ nhất** (CR-061); giá trị `sort` và URL không đổi. Việc đánh giá diễn ra ở tab Đánh giá của xem đầy đủ. Việc chọn giải pháp vào hồ sơ diễn ra tại `/portfolio`. Nguồn triển khai là `apps/web/src/components/library/solution-card.tsx`.

**Thích và danh sách Đã thích (CR-044).** Nút Thích cập nhật trên thẻ và số ở sidebar ngay khi bấm (CR-051), hoàn lại cả hai kèm thông báo nếu lưu lỗi. Sidebar hiển thị mục **Đã thích** với số kết quả từ `pagination.total` và mở `/solutions?liked=1`. Ngữ cảnh Đã thích được giữ khi mở Chi tiết, chuyển Bài trước/Bài tiếp hoặc quay về Thư viện. **Rời danh sách ngay (CR-057).** `keepsInLibraryView` (`apps/web/src/components/library/visible-solutions.ts`) xét trạng thái hiệu lực của thẻ (gồm thao tác đang chờ API) theo điều kiện đang xem: Đã đọc, Đã thích, Danh sách rút gọn và Khả thi. Thẻ không còn khớp thì ẩn trước khi API trả về; lưu lỗi thì hiện lại kèm thông báo; lưu thành công thì danh sách, tổng và phân trang tải lại nền.

**Đã đọc (CR-044).** Thẻ Library có ba nút Thích, Danh sách rút gọn và Đã đọc cùng liên kết Chi tiết. Nút Đã đọc lưu riêng cờ `is_read`; API ghi thêm `read_at` (thời điểm đánh dấu đọc: đặt khi chuyển chưa đọc → đã đọc, giữ nguyên khi đã đọc sẵn, xoá khi bỏ đánh dấu) và mục Đã đọc xếp theo `read_at` mới nhất trước, bài đã đọc từ trước chưa có `read_at` đứng cuối (CR-061). Bấm Shortlist cũng đánh dấu đã đọc (xem đoạn Danh sách rút gọn). Khi bấm, bài không còn thuộc phạm vi màn đang xem rời danh sách và số ở sidebar đổi ngay, trước khi API trả về (CR-051); lưu lỗi thì hoàn lại cả hai và hiện thông báo. Sau khi lưu thành công, Library làm mới nền danh sách và số đếm trong phạm vi hiện tại. Khi thẻ đang có focus rời danh sách, focus chuyển đến vùng tìm kiếm và lọc. Nút Đã đọc bị vô hiệu (`aria-disabled`) khi Shortlist của bài đó đang chờ lưu, để PATCH `is_read:false` không xếp sau PATCH Shortlist (CR-061).

Trang chủ và Thư viện không cờ dùng `read=false` cho danh sách, phân trang, số đếm và điều hướng Chi tiết. Mục **Đã đọc** ở sidebar mở `/solutions?read=1` và dùng `read=true`. Khi tất cả giải pháp đã được đọc, trạng thái trống trong danh sách chưa đọc có liên kết sang mục này. **Đã thích** và **Danh sách rút gọn** vẫn gồm cả bài đã đọc. CR-050: **Đã đọc**, **Đã thích** và **Danh sách rút gọn** không chia nhóm theo `status`. Chi tiết không tự đánh dấu bài đã đọc. Nếu deep link mở bài đã đọc từ ngữ cảnh chưa đọc, phần nội dung vẫn hiển thị và điều hướng trước/sau bị vô hiệu. Portfolio và Phân tích vẫn tính cả bài đã đọc.

**Danh sách rút gọn (CR-044).** Bật ở thẻ hoặc ở thanh gọn của bảng xem đầy đủ gửi một PATCH để lưu cả lựa chọn, trạng thái **Khả thi** và **Đã đọc** (`is_shortlisted:true, feasibility:feasible, is_read:true`, CR-061), giữ ghi chú và cập nhật badge ngay; bỏ Shortlist không gửi `is_read` nên Đã đọc giữ nguyên. Trong danh sách chưa đọc, bài vừa bật Shortlist rời danh sách ngay vì thành Đã đọc (R-51). Tắt bỏ lựa chọn và chuyển về Cần xem xét (CR-052). Nếu lưu lỗi, giao diện hoàn lại cả hai trạng thái và hiển thị thông báo. Khi biểu mẫu Chi tiết chỉ có ghi chú đang sửa, lần bấm **Lưu đánh giá** kế tiếp dùng giá trị khả thi vừa cập nhật. Sau khi bỏ Shortlist thành công, Thư viện làm mới dữ liệu nền và giải pháp không còn đủ điều kiện vào Hồ sơ giải pháp. CR-056: khi lần bấm **Lưu đánh giá** có đổi khả thi, form gửi kèm `is_shortlisted` trong cùng PATCH (Khả thi thì bật và gửi thêm `is_read:true` (CR-061), Cần xem xét hoặc Không khả thi thì tắt và không gửi `is_read`); lần lưu chỉ sửa ghi chú không gửi trường này. `PicksProvider` tăng revision Shortlist sau khi lưu thành công để số đếm Thư viện lấy lại từ server. Đường lưu form không gọi `refreshResources()` để Chi tiết không tải lại và giữ Bài trước/Bài tiếp; danh sách Thư viện tải lại khi được mở lại, trong lúc đó có thể hiện dữ liệu cache.

**Thẻ gắn với giải pháp trong Library (CR-022, CR-024):** Trong Grid và List, mỗi thẻ giải pháp hiển thị toàn bộ thẻ thiết bị và thẻ tùy chỉnh, gộp theo mã và dùng cùng tên như ở Chi tiết. Bấm thẻ để thêm hoặc bỏ mã trong bộ lọc Thẻ. URL giữ lựa chọn, từ khóa, sắp xếp và các bộ lọc khác. Giải pháp phải có đủ mọi thẻ đã chọn, tính gộp thẻ thiết bị và thẻ tùy chỉnh. Điều kiện Thẻ kết hợp AND với các nhóm lọc khác. Thẻ hiện nhãn trạng thái (Mới/Lưu trữ) trên ảnh và chân gồm Lĩnh vực, Khả thi, thẻ bấm để lọc; không có badge Công nghệ trên thẻ (R-20). `solution-row.tsx` là hàng dạng danh sách dùng chung các phần này. Nguồn triển khai gồm `apps/web/src/components/library/solution-card.tsx` và `apps/web/src/components/library/library-screen.tsx`.

**Màu thẻ (CR-058).** Mỗi dòng `tag_definitions` có một màu riêng. `packages/core/src/tag-color.ts` sinh màu chưa dùng theo thứ tự xác định; `apps/api/src/modules/tags/colors.ts` tạo definition cho thẻ chỉ có trong dữ liệu và gán màu dưới cùng khóa giao dịch với đồng bộ (khi API khởi động, khi đồng bộ, sau khi ghi thẻ). Không có ràng buộc unique ở database; tính duy nhất do API giữ. Web hiện chấm màu (`components/tags/tag-dot.tsx`) ở thẻ giải pháp, bộ lọc Lĩnh vực/Thẻ, Chi tiết và Quản lý thẻ; khi một tên có definition ở cả `device_tag` và `custom_tag` thì màu lấy theo `device_tag`.

Trong bảng xem đầy đủ giải pháp, văn bản căn trái trong từng khối và tự xuống dòng khi thiếu chỗ. Giãn dòng theo vai trò của tiêu đề, tóm tắt, thông tin đầu trang, nội dung và đánh giá. Mục **Giải pháp** hiển thị các bước nhận diện được trên từng hàng, giữ nhãn và số từ nguồn. Các hàng dùng chung cột nội dung để dòng tiếp theo thẳng lề. Đoạn văn và ngắt dòng gốc được giữ khi hiển thị. Quy tắc này chỉ áp dụng trong bảng xem đầy đủ (`apps/web/src/components/detail/solution-steps.tsx` và các thành phần của bảng).

**Mục Tin tức (R-43).** Mục `Tin tức` nằm cuối nhóm "Khám phá" của sidebar (`apps/web/src/components/layout/sidebar.tsx`). Màn `/news` (`apps/web/src/components/news/news-screen.tsx`) có bốn tab **Cụm tin**, **Deal Giam Gia Chi Tiet**, **Mô hình ảnh** và **Chat & Gói thuê bao**. Tab dùng `role="tablist"/"tab"/"tabpanel"` và `aria-selected`. Phím mũi tên, Home, End đổi tab và đưa focus đến tab được chọn. Trạng thái tab lưu trong phiên xem màn hình.

**Bảng giá.** Hai tab dùng `DataTable` có cuộn ngang với 9 cột cho Mô hình ảnh và 10 cột cho Chat & Gói thuê bao. Ngày hiển thị `DD/MM/YYYY`. Giá dạng số hiển thị USD tối đa 6 chữ số thập phân, giá dạng chữ giữ nguyên và ô trống hiện `—`. Dữ liệu và `lastSyncedAt` lấy từ `GET /api/news` qua `useResource`. Trường hợp bảng rỗng hiển thị thông báo chờ lượt đồng bộ tiếp theo.

**Đồng bộ.** `refreshResources()` tải lại dữ liệu sau mỗi lượt đồng bộ. Một lượt cron hoặc `POST /api/sync` gồm cả Tin tức (R-43). Màn Đồng bộ hiển thị lỗi nguyên văn của lượt gần nhất từ `logs[0]`. Header hiện "Tin tức lỗi" khi lượt gần nhất có Tin tức `failed`. Luồng đồng bộ phía API nằm trong `docs/API_SPEC.md` §6.

**Tab Cụm tin (R-48, CR-048).** Tab mặc định của `/news`. `news-clusters.tsx` tải `GET /api/news/clusters` với 5 cụm mỗi trang. Trên desktop, danh sách cụm ở trái và panel ở phải. Panel có mã, ngày, tiêu đề, số deal và hai ô tóm tắt, sau đó là hai nhóm deal. Card cụm hiển thị số deal theo nhóm và badge Mới cho cụm đầu trang 1. Card đang chọn có vạch màu bên trái và `aria-pressed`. Card deal dạng hàng gọn với thông tin giá và nút **Xem deal**. Nút mở tab Deal với `position` và mã cụm để hiển thị đúng deal đã chọn. Từ 1100px trở xuống danh sách cụm và panel xếp dọc. Hai nhóm và nội dung card thích ứng với chiều rộng panel.

**Tab Deal Giam Gia Chi Tiet (CR-036, CR-047, CR-049, R-48).** `news-deals.tsx` đọc `GET /api/news/deals`. Thanh lọc gồm ô **Tìm kiếm deal**, dropdown **Cụm tin** và dropdown **Nhóm** theo mẫu v2. Cụm tin lấy metadata có phân trang từ `GET /api/news/cluster-options`. Từ khóa, cụm và nhóm kết hợp đồng thời. Đổi điều kiện giữ hai điều kiện kia và quay về trang đầu. **Xóa lọc** đặt lại ba điều kiện. CR-047 nhận thêm `position` để chỉ hiển thị đúng deal vừa bấm từ panel cụm (kèm mã cụm); **Xem tất cả deal** hoặc sửa bộ lọc tay sẽ bỏ chế độ đơn lẻ. Chọn tab Deal bằng tay khi đang xem một deal bỏ vị trí và giữ mã cụm. Khi đã thoát chế độ đó, việc chuyển tab giữ bộ lọc hiện tại. `news-deal-list.tsx` hiển thị deal theo thứ tự dòng Sheet, kèm mã cụm, ngày, nhóm, giá, cách nhận, điều kiện và liên kết đã kiểm tra giao thức. Tab có tổng kết quả, phân trang, trạng thái rỗng và thử lại khi tải lỗi. Nội dung dài ngắt dòng trên màn hẹp. Link deal có vùng chạm 44 px dưới `lg`.

**Màn Portfolio (CR-012, as-built):** Bài đủ điều kiện khi `feasibility=feasible` và `is_archived=FALSE` (`apps/web/src/lib/portfolio-eligibility.ts`); `status=archive` vẫn được chọn. Chữ "archived"/"active" về Portfolio trong tài liệu này hiểu theo `is_archived`. Lựa chọn và thứ tự nhớ trong `localStorage` (`aih.portfolioPicks`); id không còn đủ điều kiện chỉ bị bỏ sau khi tải danh sách thành công. Cấu hình bản in không được lưu, ghi chú nội bộ mặc định tắt mỗi lần mở màn. Màn hiện tại in bằng `window.print()` (chờ ảnh tối đa 8 giây), chưa tạo file ở Worker/Storage (`apps/web/src/components/portfolio/portfolio-screen.tsx`).

**Dải ảnh Hồ sơ (CR-069 Phase 1, as-built).** Ảnh Sheet tải ngay để phục vụ in. Khi bật Ảnh, bản xem trước và bản in dùng cùng placeholder 16:9 cho giải pháp thiếu ảnh hoặc vị trí ảnh tải lỗi. Khi tắt Ảnh, cả hai ẩn dải ảnh.

**Bản in A4 Portfolio (CR-031, as-built):** `portfolio-document.tsx` dựng tài liệu thành các tờ `.portfolio-sheet` `210×297 mm` theo mẫu `docs/design-preview/codex-portfolio-print.html`: bìa hero xanh đậm full-bleed + 3 ô thông tin + phân bổ lĩnh vực (thanh tỉ lệ `count/max`), tờ mục lục giữ đúng thứ tự chọn (STT 2 chữ số) + bảng tổng hợp 7 cột, rồi mỗi giải pháp một `article` tờ riêng với masthead/footer, số thứ tự, dải thông tin, khối Hiệu quả/Chỉ số, dải ảnh thật, Phần cứng/Phần mềm, Lý do, Quy trình vận hành, Ghi chú nội bộ (nếu bật) và Nguồn. Preview trên màn (`portfolio-screen.tsx` → `.portfolio-preview`) giả lập tờ A4 có bóng trên nền canvas; khung preview tự thu nhỏ tờ cho vừa bề rộng (`--pf-scale` đặt bởi `use-fit-scale.ts`, `zoom` tối đa 1, in thì `zoom: 1`), cuộn ngang chỉ còn là dự phòng. Khi in, `globals.css` đặt `@page { size: A4; margin: 0 }`, mỗi tờ tự padding `14mm 15mm 13mm` (bìa tràn viền), `break-after: page`, `print-color-adjust: exact`; tờ dài được phép trải trang, tiêu đề mục `break-after: avoid`. Font Be Vietnam Pro, bảng màu in xanh đậm `#10283f` / xanh `#174f9a` / xanh chanh `#dcf58d`. Không đổi API/DB/`portfolio_exports`; toggle Ảnh · Bảng tổng hợp · Ghi chú nội bộ giữ nguyên.

## 6. Engineering Gates

- TDD trước implementation; verify bằng commands trong `.context/project-config.md`.
- Versioned Drizzle migrations; không `db push`/`migrate reset` trên staging/prod.
- STRICT review cho auth, schema, sync, API contract, cron, export và file access.
- Responsive checks 375/768/1280; accessibility và frontend security gate cho UI.
- Không lấy nội dung generic từ template cũ làm requirement.
- Mỗi layer/phase cần spec/reviewer PASS và human checkpoint trước khi mở layer kế tiếp.

## 7. Visual/UI Design - Confirmed Prototype Reference

Nguồn thị giác **đã được cung cấp và trích từ mẫu chạy được** `AI-Solutions-Hub.html`, không phải template cũ:

- SHA-256: `dc41b6489180238c515c7b2484c8504777bbfb8d21975f08f4ed28bcda2d1476`;
- brand/visual direction + source prototype references;
- color/typography/spacing/radius/shadow tokens;
- detailed layouts + component variants;
- responsive behavior từng screen ở breakpoint `375` / `768` / `1280`, mobile-first, không h-scroll;
- policy **light-only**; `color-scheme: light`, không dark mode Phase 1-3; `OPEN-D1` có thể mở sau Phase 3 không chặn `PENDING-UI-01`;
- final Portfolio visual theme theo screen Portfolio trong prototype; Portfolio output format runtime không đổi intent.

Design artifacts canonical:

- `skills/react-nodejs/design-tokens.md`;
- `.context/design-spec.md`;
- screen/component diagrams trong `docs/diagrams/` nếu cần;
- journal `.context/runs/start-ai-solutions-hub-design.md`: `design_tokens` + `layer_plan` approved.

**Scope confirmation:** `/design` `design_tokens` đã `ok`; screen/component/responsive specs đã sinh + user confirm. `PENDING-UI-01` (visual reference) có nguồn thay thế là `AI-Solutions-Hub.html`, nhưng **đóng chính thức `PENDING-UI-01` trong `SPECIFICATIONS.md` chỉ qua `/change` / `change-request` + Product Owner duyệt**, không silently edit trong reconcile.

**Gate:** design tokens + screen specs + responsive scope đã confirm; không viết UI production code ngoài scope. `SPECIFICATIONS.md` `PENDING-UI-01` vẫn phải reconcile riêng nếu cần đóng gate.
