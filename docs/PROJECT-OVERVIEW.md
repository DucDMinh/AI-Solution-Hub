# AI Solutions Hub — Tổng quan dự án

> Tài liệu tổng hợp trạng thái **as-built** của dự án tại thời điểm lập.
> Đây là tài liệu tra cứu nhanh, **không phải nguồn canonical**. Khi có mâu thuẫn, thứ tự ưu tiên là:
> `docs/BRD.md` + business rules trong `SPECIFICATIONS.md` → design đã chốt (`docs/API_SPEC.md`, `docs/ERD.md`,
> `docs/PERMISSION.md`) → code/migration thực tế.

| Thuộc tính | Giá trị |
|---|---|
| Tên dự án | AI Solutions Hub |
| Ngày lập tài liệu | 09/12/2026 |
| Spec version | 6.1.0 |
| Scope version | 24 |
| Chế độ workflow | `maintenance` |
| Commit tham chiếu | `9972608` |
| Ngôn ngữ | Tiếng Việt |

---

## 1. Dự án là gì

**AI Solutions Hub** là hệ thống web nội bộ để **tập hợp, tra cứu, đánh giá và đóng gói** các giải pháp AI
đã triển khai thực tế trong 3 lĩnh vực:

- Tourism & Hospitality
- F&B
- Museums / Heritage / Temples

Dữ liệu chính lấy từ **Google Sheet** (`Solutions!A:U`, 21 cột), đồng bộ vào **PostgreSQL** để tra cứu,
lọc, xem chi tiết, đánh giá khả thi và xuất Portfolio.

Điểm quan trọng: **không có đăng nhập** (CR-004). Web và API nghiệp vụ mở công khai, ai có link đều xem và sửa được; chỉ cron (`POST /api/sync/cron`) và webhook Telegram (`POST /api/telegram/webhook`) kiểm header xác thực riêng.
Đây là rủi ro đã được chấp nhận, ghi rõ trong `docs/PERMISSION.md` và `SPECIFICATIONS.md` §13 mục 14.

---

## 2. Trạng thái hiện tại

- Spec hiện tại: **v6.1.0**, scope **24**, cập nhật 09/12/2026 (`SPECIFICATIONS.md`).
- Mode vận hành: **maintenance**. Đã build xong các layer ban đầu; mọi thay đổi mới đi qua `/change`.
- Đã có application code thật trong `apps/web`, `apps/api`, `apps/worker`, `packages/*`.
- Có 5 migration Drizzle (`0001`–`0005`) và seed 8 giải pháp mẫu.
- Các đợt change request đã hoàn tất: CR-001 → CR-024.
- Đang mở: CR-025, CR-026, CR-027 (xem §9).
- **Lưu ý:** `README.md` và dòng đầu `SPECIFICATIONS.md` vẫn ghi "chưa có application code".
  Thông tin đó đã lỗi thời so với thực tế repo; dùng tài liệu này và code làm chuẩn tra cứu.

---

## 3. Kiến trúc và công nghệ

| Thành phần | Công nghệ | Vai trò |
|---|---|---|
| `apps/web` | Next.js 15, React 19, Tailwind CSS v4, shadcn/ui | Giao diện; proxy same-origin `/api/*` sang API |
| `apps/api` | Fastify 5, `pg`, Drizzle | API nghiệp vụ, transaction, đồng bộ Google Sheet |
| `apps/worker` | Node.js | **Mới là placeholder**, chưa có cron/worker thật |
| `packages/contracts` | zod | Schema request/response, shared types (source of truth) |
| `packages/core` | TypeScript thuần | Parse Sheet, sort, status transition, timezone |
| `packages/db` | Drizzle ORM + Postgres | Schema, migration, seed, client |
| Database | Supabase PostgreSQL | Solutions, tags, sync logs, news |
| Deploy | Vercel (web) + Render (API) | `render.yaml` cấu hình blueprint demo |

Monorepo dùng **pnpm workspace**. Lệnh kiểm chứng tại root:

| Lệnh | Ý nghĩa |
|---|---|
| `pnpm install` | Cài dependencies toàn workspace |
| `pnpm dev` | Chạy song song web + api |
| `pnpm build` | Build tất cả package |
| `pnpm lint` | ESLint toàn repo |
| `pnpm typecheck` | TypeScript `--noEmit` |
| `pnpm test` | Vitest |
| `pnpm db:migrate` | Chạy migration |
| `pnpm seed` | Nạp dữ liệu mẫu |

---

## 4. Nguồn dữ liệu và đồng bộ

### 4.1. Nguồn Solutions

- Spreadsheet `AI Solutions Hub - Database`, tab `Solutions`, range `A:U`.
- Kết nối bằng Service Account, scope chỉ đọc.
- UPSERT theo `id`, không tạo bản ghi trùng.
- **Bảo toàn dữ liệu nội bộ**: không ghi đè `feasibility`, `internal_note`, `is_shortlisted`,
  `custom_tags`, `evaluated_at`, `status_updated_at`, `status_updated_by`.
- Bản ghi mất khỏi Sheet → `is_archived = true`, ẩn khỏi danh sách chính, không xóa dữ liệu.
- Bản ghi xuất hiện lại → khôi phục, đếm `restored_rows`, bảo toàn dữ liệu nội bộ.
- **Guard fail-closed**: nếu tỷ lệ dòng lỗi > 30% thì hủy cả đợt, không ghi/archive gì.
- Dòng lỗi không chặn dòng hợp lệ; lỗi được báo trong `errorMessage`.

### 4.2. Nguồn Tin tức (CR-023, CR-035)

- Spreadsheet riêng, ID qua `GOOGLE_NEWS_SHEET_ID`, dùng chung service account.
- Bảng giá đọc `Model Anh (API)` (A–I) và `Model Chat & Sub` (A–J). Phần Cụm tin đọc `Cum Tin Tong Hop` (A–G) và `Deal Giam Gia Chi Tiet` (A–K), có thể đổi tên qua `GOOGLE_NEWS_CLUSTER_TAB` và `GOOGLE_NEWS_DEAL_TAB`.
- API đọc dữ liệu lưới qua `spreadsheets.get` để lấy giá trị và URL trong ô, gồm link deal và cột Nguồn.
- Mỗi phần kiểm header, bỏ dòng trống và dòng `Tổng cộng`, rồi thay thế dữ liệu của phần đó trong một giao dịch. Header sai, 0 dòng hợp lệ hoặc trên 30% dòng lỗi theo tab khiến phần tương ứng giữ dữ liệu cũ.
- Cụm tin, Bảng giá và Solutions ghi độc lập. Khi một phần Tin tức thất bại, trạng thái Tin tức chung là `failed` và số dòng nhập vẫn tính phần đã ghi thành công.

### 4.3. Cơ chế đồng bộ hiện tại

- **Chỉ đồng bộ một chiều Sheet → DB**, chạy ngay trong request `POST /api/sync`.
- Khóa chống chạy song song: `409 SYNC_RUNNING` (bản ghi `running` quá 5 phút coi như hết hạn).
- Nút "Đồng bộ ngay" ở màn `/sync` và "Cập nhật ngay" trên Header mọi màn.
- **Chưa có cron tự động**: CR-010/CR-011 đã build rồi rollback vì tốn phí;
  CR-027 (Supabase pg_cron miễn phí) đang **pending**.

---

## 5. Danh sách tính năng đã triển khai

### 5.1. Thư viện giải pháp (`/`)

- **List / Grid** chuyển đổi được, ghi nhớ lựa chọn view.
- **Thẻ giải pháp**:
  - Ảnh cover 16:9 hoặc placeholder.
  - 4 badge: Lĩnh vực, Công nghệ, Trạng thái, Khả thi.
  - Tên, địa điểm, summary, tối đa 3 metrics.
  - Toàn bộ thẻ thiết bị + thẻ tùy chỉnh, gộp theo mã, bấm để lọc.
  - Nút shortlist và nút thêm vào Portfolio.
  - **Nút "Đánh giá" mở dialog tại chỗ** (CR-020): 3 trạng thái + ghi chú, lưu không reload,
    badge đổi ngay, giữ trang và vị trí cuộn.
- **Tìm kiếm full-text** 6 trường: tiêu đề, địa điểm, hardware, software, hiệu quả, ghi chú nội bộ;
  kèm điều kiện tag.
- **Bộ lọc AND/OR**:
  - Lĩnh vực (động theo dữ liệu)
  - Công nghệ
  - Thẻ: **AND, phải có đủ tất cả thẻ đã chọn** (CR-024)
  - Khả thi
  - Quy mô
  - Shortlist
  - **Khoảng ngày cập nhật** `Từ ngày` - `Đến ngày` (CR-016)
- **Số đếm cạnh mỗi lựa chọn lọc**, tính trên giải pháp chưa archive trong phạm vi màn đang xem (trang chủ: theo tab đang mở), không phụ thuộc
  bộ lọc khác.
- **Sắp xếp**: Mới nhất / Cũ nhất / Khả thi trước.
- **Phân trang server-side 24 bài/trang** (CR-021): nút Trước/Sau, dòng "Trang X/Y", giữ `?page` trên URL.
- **Đồng bộ trạng thái với URL**: search, sort, filter, ngày, trang đều giữ khi reload/back/forward.
- Trang chủ có hai tab **Mới** và **Lưu trữ**; Đã đọc, Đã thích và Danh sách rút gọn hiện một danh sách (CR-050).
- Thẻ thống kê đầu trang.
- Đầy đủ trạng thái loading / empty / error / retry.
- Shortlist dùng filter `?shortlisted=1` trong chính Library, không có màn riêng.

### 5.2. Trang chi tiết (`/solutions/:id`)

- URL riêng, deep-link được từ Telegram/Email, reload được.
- Header: tiêu đề, badge khả thi/trạng thái, "Thiếu khỏi Sheet" nếu archived, summary, tag,
  metadata (lĩnh vực, công nghệ, địa điểm, năm triển khai, ngày cập nhật, nguồn).
- Gallery nhiều ảnh + lightbox.
- Nhúng video YouTube.
- Nội dung: summary, hardware, software/AI, lý do áp dụng, hiệu quả/metrics,
  `operationDetails` theo bước, nguồn chính thức (mở tab mới).
- **Bài trước / Bài tiếp** theo đúng filter + sort hiện tại.
- Panel **Đánh giá**: chọn khả thi + ghi chú, nút "Lưu đánh giá", không autosave,
  cảnh báo khi rời trang còn thay đổi chưa lưu.
- `not_feasible` bắt buộc ghi chú nêu lý do.
- Nút shortlist.
- Archived vẫn xem và đánh giá được, nhưng **chưa có đổi status trên App**.

### 5.3. Tin tức (`/news`)

- Sidebar nhóm "Khám phá".
- Bốn tab hỗ trợ phím mũi tên / Home / End. Hai tab bảng giá là **Mô hình ảnh** và **Chat & Gói thuê bao**.
- Bảng đúng cột nguồn, nhãn tiếng Việt có dấu.
- Định dạng ngày `DD/MM/YYYY`, giá USD.
- Hiển thị thời điểm đồng bộ gần nhất.
- Trạng thái loading / empty / error / retry.
- **Cụm tin** mở mặc định, với 5 cụm mỗi trang. Panel cụm đã chọn hiển thị hai ô tóm tắt Ảnh (API) và Chat & Sub, rồi card deal theo nhóm. Nút **Xem deal** mở đúng deal trong tab chi tiết.
- **Deal Giam Gia Chi Tiet** hiển thị danh sách deal phân trang. Từ khóa, cụm và nhóm kết hợp đồng thời trên toàn bộ dữ liệu đã đồng bộ. Bộ chọn cụm hiển thị mã và tiêu đề (CR-049).

### 5.4. Hồ sơ giải pháp / Portfolio (`/portfolio`)

- Chọn giải pháp từ danh sách; chỉ nhận `feasibility=feasible` và chưa archive.
- **6 preset**: Tất cả lĩnh vực, Du lịch & Khách sạn, F&B, Bảo tàng/Di sản/Đền chùa,
  Theo quy mô, Tùy chỉnh.
- Chọn tất cả / bỏ chọn / thêm từng bài.
- Sắp xếp bằng nút lên/xuống.
- Cấu hình: tên Portfolio, đơn vị/người lập, lời mở đầu, bật/tắt ảnh, bảng tổng hợp,
  ghi chú nội bộ.
- Bố cục: bìa, ngày xuất, tổng số, phân bổ domain, mục lục/bảng tổng hợp, chi tiết từng giải pháp.
- **Xuất bằng in trình duyệt (Print → PDF)**, chờ ảnh tải xong trước khi in.
- Lựa chọn Portfolio **nhớ trên trình duyệt**, không lưu DB.
- Chưa có export PDF/HTML/Markdown phía server, chưa có Supabase Storage/history.

### 5.5. Phân tích (`/analytics`)

- Đọc dữ liệu và hiển thị phân bố theo 5 chiều:
  - Lĩnh vực
  - Công nghệ
  - Trạng thái
  - Khả thi
  - Quy mô
- Mỗi thanh bấm được để nhảy sang Library với bộ lọc tương ứng.
- Đây là phân tích đơn giản phía client, chưa phải dashboard Phase 4 đầy đủ.

### 5.6. Nhật ký đồng bộ (`/sync`)

- Trạng thái lần chạy gần nhất: `success / failed / running / idle`.
- Thời điểm, số bài mới, **nguyên văn lỗi gần nhất** của Solutions và Tin tức.
- Nút "Làm mới" và "Đồng bộ ngay".
- Thông báo kết quả, tự làm mới dữ liệu sau khi xong.
- Đã bỏ popup lịch sử và bảng log chi tiết (CR-019); `sync_logs` vẫn lưu nội bộ.
- Không còn màn `/sources`; kiểm tra nguồn gộp vào `/sync`.

### 5.7. Header và khung ứng dụng

- Sidebar + topbar cố định, responsive.
- Desktop sidebar; mobile drawer với scrim, `Esc`, focus trap.
- Skip link "Bỏ qua điều hướng".
- **Header hiển thị trạng thái đồng bộ + nút "Cập nhật ngay" trên mọi màn**;
  poll 5 giây khi đang chạy, xong thì refresh dữ liệu.
- Banner offline, toast, skeleton, error callout.
- Light-only theme theo design tokens đã confirm.

### 5.8. Quản lý thẻ

- API `GET /api/tags`: trả tag definitions + số lượng, gồm cả **tag chỉ có trong dữ liệu**
  nhưng chưa có definition.
- Mục **Quản lý thẻ** trên sidebar mở `/tags`, hỗ trợ tạo, sửa tên, màu, thứ tự và trạng thái hiển thị. Có thể tạo và gắn thẻ tùy chỉnh ngay từ chi tiết giải pháp.
- Gộp trong cùng nhóm chuyển liên kết sang thẻ đích và giữ alias để đồng bộ Google Sheets nhận diện tên cũ. `POST`, `PATCH` và merge được mô tả trong [API Spec](API_SPEC.md#7-tag-endpoints).

### 5.9. Bảo vệ request

- Không xác thực người dùng, không session, không RBAC. Ngoại lệ: `POST /api/sync/cron` (header `x-sync-token`) và `POST /api/telegram/webhook` (header `X-Telegram-Bot-Api-Secret-Token`) chỉ chấp nhận request có secret đúng.
- Ngoài hai header trên, chỉ có **Origin check cho mutation** (`403 ORIGIN_DENIED`), nhưng request không có `Origin`
  vẫn được chấp nhận.
- Đây không phải kiểm soát truy cập.

---

## 6. API as-built

| Endpoint | Trạng thái |
|---|---|
| `GET /health`, `GET /ready` | Có |
| `GET /api/solutions` | Có, đầy đủ filter/search/sort/pagination/ngày |
| `GET /api/solutions/:id` | Có, kèm `previousId`/`nextId` |
| `PATCH /api/solutions/:id/evaluation` | Có (feasibility, note, shortlist) |
| `GET /api/tags` | Có (chỉ đọc) |
| `POST /api/sync` | Có (Solutions + Tin tức) |
| `GET /api/sync/status` | Có |
| `GET /api/news` | Có |
| `GET /api/news/clusters` | Có (CR-035, phân trang) |
| `GET /api/news/deals` | Có (CR-036, lọc mã cụm hoặc nhóm trước khi phân trang) |
| `POST/PATCH /api/tags`, `/api/tags/merge` | **Chưa implement** (mới trong API_SPEC) |
| `/api/portfolio/*` | **Chưa implement** (thiết kế) |
| `/api/compare*` | Đã bỏ (CR-017) |
| `/api/auth/*` | Đã bỏ (CR-004) |

Quy ước chung: response envelope `{data}` / `{error:{code,message,details?}}`,
pagination `page=1`, `pageSize=20`, tối đa 100.

---

## 7. Mô hình dữ liệu

| Bảng | Vai trò |
|---|---|
| `ai_solutions` | Giải pháp + dữ liệu nội bộ (feasibility, note, shortlist, custom tags, archive...) |
| `tag_definitions` | Tag động, nhóm, màu, alias, active |
| `sync_logs` | Lịch sử lượt đồng bộ |
| `news_pricing_rows` | Dữ liệu bảng giá Tin tức, thay thế mỗi lần sync |
| `news_sync_results` | Kết quả đồng bộ Tin tức theo lượt |
| `news_clusters`, `news_deals` | Cụm tin và deal chi tiết của Tin tức, thay thế mỗi lần sync (CR-035) |
| `app_users`, `auth_sessions` | Còn trong DB nhưng **không dùng** (CR-004) |
| `notification_deliveries` | Hàng chờ Telegram lịch sử (CR-059, migration 0008) |
| `telegram_subscribers`, `telegram_subscriber_domains`, `telegram_deliveries` | Đăng ký, lĩnh vực đã chọn và hàng chờ theo chat (CR-060, migration 0009) |
| `status_outbox`, `status_history`, `portfolio_exports` | Có trong thiết kế ERD, **chưa triển khai** |

Migration thực tế: `0001_auth`, `0002_solutions`, `0003_sync_logs`,
`0004_descriptive_sheet_text`, `0005_news_pricing`, `0006_news_clusters_deals`, `0007_solution_like_read`, `0008_notification_deliveries`, `0009_telegram_subscriptions`.

---

## 8. Những gì đã bỏ hoặc chưa làm

### 8.1. Đã bỏ

| Hạng mục | Lý do |
|---|---|
| Đăng nhập / tài khoản / phân quyền | CR-004: mở hoàn toàn |
| So sánh 2-3 giải pháp, route `/compare`, API compare | CR-017 |
| Popup lịch sử đồng bộ và bảng log chi tiết | CR-019 |
| Màn `/sources`, màn shortlist riêng | CR-003 |
| Cron Render trả phí | CR-010/011 build rồi rollback |

### 8.2. Hoãn / chưa triển khai

- Cron/worker tự động (CR-027 đang chờ làm bằng Supabase pg_cron).
- Ghi ngược status về Sheet, Outbox, LWW, status history, đổi status trên App.
- Thông báo qua Email (Telegram gửi theo đăng ký sau mỗi đợt đồng bộ từ CR-060).
- Export Portfolio phía server (PDF/HTML/MD), lưu Storage, lịch sử/tải lại/xóa.
- Backup/restore DB + Storage.
- Kiểm tra URL nguồn, export Excel theo filter, dashboard Phase 4 đầy đủ, Gemini search.
- E2E Playwright đầy đủ (hiện chỉ có smoke CDP).

---

## 9. Backlog đang mở

| ID | Nội dung | Trạng thái |
|---|---|---|
| CR-025 | Test ngày xuất Portfolio chập chờn trên CI | pending |
| CR-026 | Đóng/mở sidebar trên desktop | in_progress |
| CR-027 | Tự động đồng bộ Sheet bằng Supabase pg_cron miễn phí | pending |

Nguồn theo dõi: `spec/changes/BACKLOG.md`.

---

## 10. Bảo mật và vận hành

- Web Vercel + API Render **công khai**, không rate limit, không `robots.txt`/`noindex`.
- Ai cũng đọc được ghi chú nội bộ, sửa đánh giá, chạy sync (kể cả archive).
- Secrets chỉ đọc từ env:
  `DATABASE_URL`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `GOOGLE_SHEET_ID`, `GOOGLE_NEWS_SHEET_ID`,
  `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `GEMINI_API_KEY`, Supabase keys.
- `DATABASE_URL_STAGING` và `DATABASE_URL_PROD` phải khác nhau.
- Cấm `db push`, `migrate reset`, seed/reset trên staging/prod.
- CI: `.github/workflows/ci.yml`.
- Deploy API: `render.yaml` (branch `staging`, health check `/health`).

---

## 11. Nhận xét nhanh

**Điểm mạnh hiện tại**

- Luồng **Library + Chi tiết + Đánh giá + Shortlist + Portfolio in** đã khá hoàn chỉnh và đúng spec.
- Đồng bộ Sheet chắc chắn: UPSERT, bảo toàn dữ liệu nội bộ, guard 30%, khóa chống chạy song song.
- UI có accessibility và responsive tốt (skip link, focus trap, trạng thái đầy đủ).
- Spec/change tracking rất kỹ, có test-scope và changelog.

**Điểm cần lưu ý**

- `README.md` và phần đầu `SPECIFICATIONS.md` đang mô tả trạng thái cũ ("chưa có app code"),
  nên đọc kèm `docs/generated/inventory.md` và code thực tế.
- Sync hiện **thủ công**, chưa tự động; nếu cần vận hành thật nên ưu tiên CR-027.
- `apps/worker` chưa có gì, nên các phần cron/PDF server chạy trong worker chưa thể chạy (thông báo Telegram chạy trong API).
- Thông báo vẫn là mục "Sắp có" trên sidebar.
- Rủi ro bảo mật là lớn nhưng đã được chấp nhận có chủ đích; không nên đưa dữ liệu nhạy cảm vào hệ thống.

---

## 12. Bảng tra cứu file

| File | Nội dung |
|---|---|
| `SPECIFICATIONS.md` | Requirements canonical R-01..R-43 |
| `docs/BRD.md` | Business requirements |
| `docs/API_SPEC.md` | API contract (as-built + phần deferred) |
| `docs/ERD.md` | Logical schema |
| `docs/DESIGN.md` | Technical design index |
| `docs/PERMISSION.md` | Truy cập mở và rủi ro |
| `.context/design-spec.md` | Screen specs, design tokens |
| `spec/CHANGELOG.md` | Lịch sử thay đổi spec |
| `spec/changes/BACKLOG.md` | Backlog change request |
| `spec/test-scope/current.json` | Phạm vi test hiện tại |
| `docs/generated/inventory.md` | Inventory source code (auto-generated) |
| `.context/progress.json` | Trạng thái feature/task hiện tại |
| `.context/project-config.md` | Cấu hình runtime dự án |
