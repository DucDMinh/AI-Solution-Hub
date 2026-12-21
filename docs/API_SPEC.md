# AI Solutions Hub — API Specification

- **Status:** As-built MVP baseline (through lot2); deferred design items are marked explicitly
- **Version:** 2.1.0
- **Updated:** 2026-12-09
- **Requirements:** `SPECIFICATIONS.md` R-02, R-16, R-20..R-45
- **Design:** `docs/specs/2026-12-07-ai-solutions-hub-design.md`

> Đây là overview contract đã được reconcile với implementation MVP hiện có. Source of truth cho hành vi thật là routes + runtime schemas trong `apps/api` và `packages/contracts`; khi code thay đổi, file này phải được reconcile cùng task.
> Các phần chưa triển khai theo CR-002 được ghi rõ là deferred; không tự sửa intent để hợp pháp hóa implementation sai.

## 1. Topology và Base URL

- Browser chỉ gọi same-origin `/api/*` trên Next.js/Vercel.
- Vercel rewrite `/api/*` tới Fastify API trên Render bằng `API_BASE_URL`.
- Local development cũng đi qua Next.js rewrite để giữ same-origin như production.
- Worker không có public business API; Cron/jobs chạy nội bộ trên Render.

## 2. Truy cập và bảo vệ request

**Truy cập công khai (CR-004, R-02).** Web và API nghiệp vụ gọi được ngay, kể cả trên bản deploy. `POST /api/sync/cron` và `POST /api/telegram/webhook` dùng header xác thực riêng. Hệ thống không có tài khoản, cookie phiên, quản lý người dùng, RBAC hay JWT.

> **Rủi ro đã được chấp nhận:** API công khai trên internet. Ai gọi thẳng đều đọc được mọi giải pháp, đánh giá, ghi chú nội bộ, shortlist và nhật ký đồng bộ; ghi đè được đánh giá (không biết ai sửa, không khôi phục được từ app); chạy được `POST /api/sync`, gồm cả việc archive. Không endpoint nào giới hạn tần suất gọi. Chi tiết: `SPECIFICATIONS.md` §13 mục 14, `docs/PERMISSION.md`.

### Origin check cho mutation

- `onRequest` hook trong `apps/api/src/plugins/request-context.ts`: mutation `/api/*` có `Origin` không thuộc allowlist (`NEXT_PUBLIC_APP_URL`, `APP_ORIGIN`, `CORS_ORIGIN` + same-origin) → `403 ORIGIN_DENIED`.
- Request không có header `Origin` (curl, script) vẫn được chấp nhận.
- Đây **không phải** kiểm soát truy cập.

## 3. Common Contract

### 3.1 Success

```json
{
  "data": {}
}
```

### 3.2 Error

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message",
    "details": {}
  }
}
```

- `details` optional; không chứa secret, stack trace hoặc connection string.
- Runtime schemas trong `packages/contracts` validate request và response.

### 3.3 Pagination

Query:

| Field | Default | Rule |
|---|---:|---|
| `page` | 1 | Integer ≥1 |
| `pageSize` | 20 | Integer 1–100 |

Response:

```json
{
  "data": [],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "total": 0,
    "totalPages": 0
  }
}
```

### 3.4 HTTP semantics

- `200`: read/update thành công.
- `201`: tạo resource đồng bộ thành công.
- `202`: job được chấp nhận để xử lý nền.
- `204`: delete thành công, không response body.
- `400`: input/validation không hợp lệ.
- `404`: resource không tồn tại.
- `409`: sync đang chạy, optimistic version conflict hoặc business conflict.
- `5xx`: lỗi hệ thống đã sanitize.

Common error codes: `VALIDATION_ERROR`, `NOT_FOUND`, `SYNC_RUNNING`, `SYNC_NOT_CONFIGURED`, `SYNC_CRON_UNAUTHORIZED`, `SYNC_CRON_FORBIDDEN`, `SYNC_CRON_NOT_CONFIGURED`, `SYNC_SCHEDULE_MISSING`, `SYNC_SCHEDULE_FORBIDDEN_DB`, `SYNC_SCHEDULE_VERIFY_MISMATCH`, `STATUS_VERSION_CONFLICT`, `ARCHIVED_STATUS_LOCKED`, `PORTFOLIO_INELIGIBLE`, `TAG_GROUP_MISMATCH`, `TAG_COLOR_CONFLICT`, `JOB_FAILED`, `INTERNAL_ERROR`.

Đã implement (layer-0/task-04): `SOLUTION_NOT_FOUND` (404 detail), `ORIGIN_DENIED` (403 CSRF guard), `READY_CHECK_FAILED` (503 `/ready`). Production runtime của API là `tsx` chạy source (`pnpm --filter @aih/api start`, `tsx` là runtime dependency); `@fastify/autoload` nạp `routes.ts|routes.js` và fail-fast khi 0 module.

## 4. Auth Endpoints (đã bỏ)

Không có endpoint xác thực. Mọi path `/api/auth/*` trả `404` (CR-004). Số mục được giữ để các tham chiếu khác không lệch.

## 5. Solution Endpoints

CR-008 áp dụng cho payload `Solution` của danh sách, chi tiết và phản hồi lưu đánh giá. `deployYear` có kiểu `string | null`. API trả giá trị hiển thị trên Sheet như `"2025"`, `"2023-2025"`, `"2024 - nay"` hoặc `"Q3/2024"`, giữ khoảng trắng đầu cuối và trả `null` khi ô rỗng. `metrics` là chuỗi tùy chọn gồm các mục phân cách bằng `|`, lấy từ `metrics_json`. Contract và serializer nằm tại `packages/contracts/src/solution.ts` và `apps/api/src/modules/solutions/serialize.ts`. As-built: serializer lọc các field danh sách (`metrics`, `imageUrl`, `videoUrl`, `tags`, `customTags`) đúng bằng literal lỗi công thức Google Sheets (`#ERROR!`, `#DIV/0!`, `#N/A`, … — xem `SHEET_ERROR_LITERALS` trong `packages/core/src/sheet/parse.ts`) khỏi dữ liệu cũ còn trong DB; toàn bộ mục là literal lỗi → trường `undefined` như hành vi mảng rỗng. Không đổi shape/contract.

### GET `/api/solutions`

Không xác thực. Trả danh sách `ai_solutions` theo filter/search/sort/pagination.
Payload `Solution` của danh sách, Chi tiết và phản hồi PATCH có hai cờ boolean `isLiked` và `isRead`, mặc định `false` (CR-044). CR-069 Phase 2 thêm trường tùy chọn `autoCoverUrl` (chỉ có khi URL http/https hợp lệ): `imageUrl` vẫn là ảnh Sheet, `autoCoverUrl` là ảnh tự lấy từ trang nguồn; client cũ bỏ qua trường tùy chọn. Thứ tự hiển thị: ảnh Sheet → `autoCoverUrl` khi Sheet thiếu → placeholder; Hồ sơ chỉ dùng ảnh Sheet hoặc placeholder. `auto_cover_url` nằm ngoài chỉ mục nhẹ và chỉ đọc ở truy vấn dữ liệu đầy đủ.

Query parameters:

| Nhóm | Parameters | Quy tắc |
|---|---|---|
| Domain | `domain` | Mã slug (`tourism`, `fnb`, `heritage`…), giá trị động; repeatable/comma-separated theo runtime schema |
| Tech | `techType` | `hybrid`, `software`; một hoặc nhiều giá trị phân tách dấu phẩy |
| Tags | `tags` | Các mã thẻ phân cách bằng dấu phẩy. Giải pháp phải có đủ tất cả mã đã chọn trong tập thẻ thiết bị và thẻ tùy chỉnh gộp chung (CR-024). |
| Status | `status` | `new`, `archive`; một hoặc nhiều giá trị phân tách dấu phẩy |
| Trang chủ | `home` | Web Trang chủ vẫn gửi `1`; API chấp nhận và bỏ qua (CR-067). Tab Mới/Lưu trữ chỉ phân theo `status` của Sheet. |
| Feasibility | `feasibility` | `pending`, `feasible`, `not_feasible`; một hoặc nhiều giá trị phân tách dấu phẩy |
| Scale | `scaleTier` | `small`, `medium`, `large`; một hoặc nhiều giá trị phân tách dấu phẩy |
| Shortlist | `shortlisted` | `true` hoặc `false` |
| Thích | `liked` | `true` hoặc `false`; bỏ qua thì trả cả hai nhóm |
| Đã đọc | `read` | `true` hoặc `false`; bỏ qua thì trả cả hai nhóm |
| Search | `search` | Full-text 6 trường OR tag predicate |
| Updated range | `updatedFrom`, `updatedTo` | Khoảng ngày `YYYY-MM-DD` (ngày lịch thật) trên `sheet_updated_at`, tính theo ngày lịch giờ Việt Nam (UTC+7), bao gồm hai đầu |
| Sort | `sort` | `newest`, `oldest`, `feasible_first` |

- Library gửi `read=false` ở trang chủ và `read=true` ở mục **Đã đọc**. **Đã thích** và **Danh sách rút gọn** bỏ tham số này, trừ khi kết hợp với điều kiện **Đã đọc**. Portfolio và Phân tích lấy cả hai nhóm.
- Các nhóm lọc kết hợp AND. Các giá trị trong nhóm Thẻ kết hợp AND. Các giá trị trong từng nhóm còn lại kết hợp OR. API không có tham số `tagMode`.
- `techType`, `status`, `feasibility`, `scaleTier` (CR-012): ví dụ `feasibility=feasible,pending`. Một giá trị lạ hoặc phần tử rỗng trong danh sách, tham số rỗng, hoặc lặp lại tên tham số đều trả `400 VALIDATION_ERROR` (`packages/contracts/src/filters.ts`).
- Solution chưa từng đánh giá (cột `feasibility` NULL) được coi là `pending`, giống payload trả về: khớp `feasibility=pending` và khi `sort=feasible_first` đứng cùng hạng `pending`, trước `not_feasible`.
- **CR-061 — sắp theo đọc khi `read=true`:** `sort` không đổi giá trị, chỉ đổi khóa so sánh. `newest`: `read_at` giảm dần, rồi tie-break chung. `oldest`: `read_at` tăng dần, rồi tie-break của `oldest`. `feasible_first`: hạng khả thi trước, trong cùng hạng `read_at` giảm dần, rồi tie-break chung. Solution có `read_at` NULL (chưa đọc hoặc đọc trước migration 0010) luôn xếp sau cùng ở cả hai chiều. `read` không truyền hoặc `read=false` giữ thứ tự cũ. `previousId`/`nextId` của `GET /api/solutions/:id` dùng cùng thứ tự này.
- Lọc ngày cập nhật (CR-016): `updatedFrom`/`updatedTo` nhận `YYYY-MM-DD` là ngày lịch thật (`2026-02-31`, `2026-13-01`, `abc` → `400 VALIDATION_ERROR`), chuỗi rỗng = không truyền. Khoảng lọc trên `sheet_updated_at` theo ngày lịch giờ Việt Nam (UTC+7), bao gồm hai đầu (từ 00:00 `updatedFrom` đến 23:59:59.999 `updatedTo`); một đầu vẫn lọc được; bản ghi `sheet_updated_at` NULL bị loại khi bật lọc; `updatedFrom` sau `updatedTo` trả `200` với danh sách rỗng. AND với search và các nhóm filter khác (`apps/api/src/modules/solutions/list-query.ts`).
- Trường `domain` trong response (list/detail) là mã slug; tên hiển thị lấy từ `GET /api/tags` nhóm `domain` (`SPECIFICATIONS.md` §13 mục 10).
- **As-built (2026-12-08):** slug hoá domain (slug/display_label/alias → slug) diễn ra **lúc ingest** ở `packages/core/src/sheet/parse.ts`; filter list chỉ so **slug** trên cột `domain` (`apps/api/src/modules/solutions/list-query.ts`). `shortlisted=true` lọc theo `is_shortlisted`.
- Danh sách luôn loại `is_archived=true`; không có `includeArchived` và không có chế độ quản trị riêng. Archived chỉ truy cập qua `GET /api/solutions/:id` từ deep-link.
- Search full-text: `title`, `location`, `hardware`, `software`, `impact`, `internal_note`; tag predicate match `slug`/`display_label`.
- Sort tie-break bắt buộc theo Design §9 để previous/next ổn định.
- **CR-050:** danh sách chỉ sắp theo `sort` đang chọn, kèm tie-break ở trên; bỏ quy tắc `status=new` luôn đứng trước `archive`. `previousId`/`nextId` dùng cùng thứ tự. Trang chủ Library gửi `status=new` hoặc `status=archive` theo tab nên mỗi tab chỉ có một trạng thái.

- **CR-062 (đọc hai pha) và CR-063 (cache đọc), as-built:** `GET /api/solutions` và phần điều hướng (`previousId`/`nextId`) của `GET /api/solutions/:id` không truy vấn lại cả bảng ở mỗi request. Ảnh chụp trong bộ nhớ API gồm chỉ mục nhẹ của `ai_solutions` (`LIST_INDEX_SQL`, không có `summary`, `reason`, `operation_details`, `metrics_json`, `metrics_raw`, `sources_json`, `images_json`, `videos_json`) và toàn bộ `tag_definitions` theo thứ tự `GET /api/tags`. Pha 1 lọc, sắp xếp, đếm và phân trang trên ảnh chụp. Pha 2 đọc đầy đủ cột (`SELECT * ... WHERE id = ANY($1::text[])`) chỉ cho các id của trang hiện tại. Bài bị xoá giữa hai pha bị bỏ khỏi trang mà không báo lỗi. Contract, thứ tự và kết quả không đổi. Nhiều request đồng thời lúc cache lạnh chỉ sinh một lần đọc mỗi bảng.
  - Cần migration `0010` (`read_at`) trên DB đích trước khi chạy bản này. Cột `scrolled_at` (migration `0011`) không còn được đọc (CR-067).
  - TTL: `SOLUTION_INDEX_TTL_MS` (mặc định `300000` ms). `0` tắt cache và mỗi request đọc lại. Giá trị không hợp lệ về mặc định. Một lượt tải treo quá 30 giây không còn chặn các request sau.
  - Điểm vô hiệu, ảnh chụp bị bỏ ngay: `PATCH /api/solutions/:id/evaluation` (kể cả khi `updateEvaluation` trả lỗi như `NOTE_REQUIRED` hoặc `404`; lỗi kiểm tra body trước khi vào đường ghi không vô hiệu); đồng bộ Sheet, một lần sau khi Solutions commit và một lần sau khi gửi thông báo (kể cả lượt thất bại; `409 SYNC_RUNNING` và `503 SYNC_NOT_CONFIGURED` không vô hiệu); `POST /api/tags`, `PATCH /api/tags/:id`, `POST /api/tags/merge`; backfill màu thẻ lúc khởi động, khi kết thúc (thành công hay lỗi).
  - Giới hạn đã biết: (a) ghi ngoài API (SQL tay, migration, instance khác) chỉ hiện sau tối đa TTL. Pha 1 có thể cũ trong khoảng đó, còn pha 2 đọc tươi nên một trang có thể chứa bài vừa đổi trạng thái và không còn khớp bộ lọc cho tới khi hết TTL. (b) `GET /api/tags` cũng cũ tối đa TTL với ghi ngoài API. Mỗi môi trường chạy một instance (`render.yaml: plan: free`), nên không có ảnh chụp dùng chung giữa các instance.
  - Dòng solution trả ra luôn đọc tươi từ DB; chỉ thứ tự, bộ lọc, số đếm, phân trang và điều hướng lấy từ ảnh chụp. Môi trường chạy test ghi thẳng DB rồi đọc qua API nên đặt `SOLUTION_INDEX_TTL_MS=0`.
  - Mỗi lượt tải ghi một dòng log `solution_cache_load` (số dòng, thời gian, lý do), không chứa dữ liệu dòng. Mã nguồn: `apps/api/src/modules/solutions/solution-cache.ts`; cột chỉ mục: `apps/api/src/modules/solutions/solution-columns.ts`.

### GET `/api/solutions/:id`

Không xác thực. Trả toàn bộ solution detail, sources/images/videos/tags và navigation context.

- Dòng solution trả ra luôn đọc tươi từ DB (một truy vấn theo `id`); chỉ `previousId`/`nextId` lấy từ ảnh chụp cache (CR-063).
- Archived vẫn trả detail để deep-link/read/evaluation.
- Optional query context giữ filter/search/sort cho `previousId`/`nextId`.
- Nếu giải pháp không nằm trong danh sách theo ngữ cảnh lọc (ví dụ bài đã đọc với `read=false`), cả `previousId` và `nextId` là `null`.
- `404` nếu `id` không tồn tại.

### PATCH `/api/solutions/:id/evaluation`

Không xác thực. As-built (CR-002):

- Body chứa ít nhất một trường trong `feasibility`, `internal_note` (string tối đa 10000 hoặc null; rỗng lưu null) và các cờ boolean `is_shortlisted`, `is_liked`, `is_read`. Trường khác, kể cả `status`/`status_version`, trả `400 VALIDATION_ERROR`.
- Khi gửi `feasibility` hoặc `internal_note`, trạng thái `not_feasible` cần ghi chú sau cập nhật (body, hoặc đang lưu nếu body không gửi). Ghi chú rỗng trả `400 NOTE_REQUIRED`.
- `evaluated_at` chỉ đổi khi giá trị feasibility/note thay đổi. Archived vẫn đánh giá/shortlist được.
- **CR-061 — `read_at`:** ghi trong cùng transaction. `is_read: true` trên bài chưa đọc đặt `read_at = NOW()`; bài đã đọc sẵn giữ `read_at`; `is_read: false` đặt `read_at = NULL`. PATCH không gửi `is_read` thì `read_at` không đổi. `read_at` không có trong payload `Solution` (DTO không đổi).
- Có thể gửi cùng `is_shortlisted: true` và `feasibility: "feasible"` để đưa bài vào shortlist và đặt Khả thi trong một transaction. Ghi chú hiện có được giữ nếu không gửi `internal_note`.
- CR-056: form đánh giá ở Chi tiết gửi kèm `is_shortlisted` khi đổi khả thi. Đây là hành vi của web; API không tự suy `is_shortlisted` từ `feasibility`.
- `200 {data: Solution}`; `404 SOLUTION_NOT_FOUND`.

Thiết kế đầy đủ (phần `status` đang hoãn, CR-002). Body là subset của:

```json
{
  "feasibility": "feasible",
  "internal_note": "Internal note",
  "is_shortlisted": true,
  "status": "archive",
  "status_version": 3
}
```

Rules:

- Feasibility + note phải cập nhật nguyên tử khi người dùng bấm **Lưu đánh giá**; không autosave.
- `not_feasible` bắt buộc `internal_note` nêu lý do không rỗng.
- Nếu đổi `status`, bắt buộc `status_version` hiện tại; solution + history + Outbox ghi cùng transaction.
- `is_archived=true`: được evaluation/shortlist/tag nhưng đổi status trả `ARCHIVED_STATUS_LOCKED`.
- Version mismatch trả `STATUS_VERSION_CONFLICT`; client reload trước khi thử lại.

## 6. Sync Endpoints

Bản rút gọn CR-002: đồng bộ một chiều Sheet → DB, chạy ngay trong request, không có worker/cron/outbox/ghi ngược.

### POST `/api/sync`

Không xác thực. Không cần body (nếu gửi `content-type: application/json` thì body không được rỗng).

- `200`: `{data:{syncId,status:"success"|"failed",totalRows,newAdded,updatedRows,restoredRows,errorMessage|null,news?}}`. Đợt thất bại vẫn trả `200` với `status:"failed"`; `success` có thể kèm `errorMessage` liệt kê dòng lỗi (tối đa 20 dòng). `status`, `totalRows`, `errorMessage` và ba bộ đếm chỉ nói về Solutions. `news` (CR-023) chỉ xuất hiện khi Tin tức đã chạy, dạng `{status:"success"|"failed",totalRows,importedRows,errorMessage|null}`; khi Tin tức bị bỏ qua (chưa cấu hình) thì không có trường này.
- `409 SYNC_RUNNING`: đã có đợt đang chạy (bản ghi `running` chưa quá 5 phút).
- `503 SYNC_NOT_CONFIGURED`: thiếu `GOOGLE_SERVICE_ACCOUNT_JSON` hoặc `GOOGLE_SHEET_ID` (cấu hình Solutions). Chỉ có `GOOGLE_NEWS_SHEET_ID` mà thiếu cấu hình Solutions vẫn trả `503`; Tin tức không đồng bộ riêng lẻ.

**Ảnh bìa tự lấy sau đồng bộ (CR-069 Phase 2, as-built).** Sau khi đồng bộ Solutions thành công, API khởi chạy tác vụ nền hữu hạn, không được `await` bởi response và không giữ khóa sync; lỗi/độ trễ của tác vụ không đổi `status`, `errorMessage`, `syncId` hay `news` của lượt đồng bộ. Tác vụ chỉ xét giải pháp `is_archived=false`, `images_json` không có ảnh http(s), có nguồn hợp lệ trong `sources_json` và chưa có `auto_cover_url`; duyệt nguồn theo thứ tự, lấy `og:image` rồi `twitter:image` hợp lệ đầu tiên, lưu URL gốc vào `auto_cover_url`, giữ nguyên `images_json`. Giới hạn: tối đa 8 lượt thử nguồn mỗi đợt, 2 nguồn đồng thời, 8 giây cho tác vụ, 3 giây mỗi nguồn (gồm DNS/chuyển hướng), tối đa 2 chuyển hướng, 256 KiB HTML đầu sau giải nén (trang lớn hơn chỉ bị cắt tới giới hạn, không coi là lỗi), khoảng nghỉ tối thiểu 24 giờ giữa hai lần thử thực tế cùng bài; claim nguyên tử trong DB, tiếp tục cursor nguồn nếu hết ngân sách và reset khi nguồn đổi. Chỉ kết nối HTTP(S) tới IP công khai đã kiểm tra tại thời điểm kết nối (kể cả đích chuyển hướng), từ chối IP nội bộ/loopback/link-local, credentials và scheme khác; ghim IP đã kiểm tra nhưng giữ xác minh TLS theo hostname. Lỗi nguồn/không có ảnh/bị chặn chỉ tăng bộ đếm cảnh báo nội bộ `sync_logs.auto_cover_warnings`, không ghi vào `error_message` hay DTO. Sau khi ghi ảnh, cache đọc giải pháp được vô hiệu. UPSERT đồng bộ không ghi đè `auto_cover_*` và không ghi ngược Google Sheet (vẫn chỉ đọc A–U, mọi ghi ngược nếu có chỉ ở cột E theo thiết kế cũ).

Quy tắc: đọc `Solutions!A:U` (scope `spreadsheets.readonly`), dòng 1 là header 21 cột. UPSERT theo `id`, không ghi `feasibility`, `internal_note`, `is_shortlisted`, `is_liked`, `is_read`, `custom_tags`, `evaluated_at`, `status_updated_at`, `status_updated_by` — bản ghi mới để hai cột `status_*` là `NULL` theo default DB, bản ghi đã có (kể cả khôi phục từ archive) giữ nguyên giá trị hiện tại vì nhánh `ON CONFLICT DO UPDATE` không đụng hai cột. Dòng/header cũ còn 23 ô (V/W) vẫn đọc được: ngoài A–U không đọc, không validate. Bản ghi không còn trong tập hợp lệ được đặt `is_archived=true`. Fetch lỗi, header sai hoặc 0 dòng hợp lệ: `failed`, không ghi/archive. Guard fail-closed (R-14, CR-003): sau khi đã qua kiểm tra 0 dòng hợp lệ, nếu `số dòng lỗi / totalRows` > 30% (`totalRows` không tính header và dòng trống) thì cả đợt `failed`, không UPSERT/archive dòng nào; đúng 30% vẫn chạy bình thường. Đợt bị guard chặn vẫn trả `200` với `status:"failed"`, `errorMessage` nêu tỷ lệ % và tóm tắt dòng lỗi. Dữ liệu được ghi trong một transaction.

CR-008 lưu giá trị hiển thị của các ô mô tả, giữ khoảng trắng đầu cuối và loại ký tự NUL mà PostgreSQL không lưu được. Ô bắt buộc chỉ chứa khoảng trắng vẫn được tính là thiếu. ID, liên kết và các trường dùng để lọc hoặc sắp xếp giữ quy tắc kiểm tra hiện hành. Đồng bộ ghi cả `metrics_raw` nguyên văn và `metrics_json` đã tách theo `|`, cắt khoảng trắng từng mục và bỏ mục rỗng. Khi Sheet xóa nội dung ô `metrics`, hai cột lần lượt nhận chuỗi rỗng và danh sách rỗng. As-built: cột danh sách (`metrics`, `imageUrl`, `videoUrl`, `tags`) cũng bỏ mục đúng bằng literal lỗi công thức Sheets (`SHEET_ERROR_LITERALS`) sau khi trim — chỉ loại khi cả mục bằng literal, không cắt chuỗi hợp lệ có chứa chuỗi đó; `metrics_raw` vẫn giữ nguyên văn bản gốc cho audit. Xem `packages/core/src/sheet/parse.ts` và `apps/api/src/modules/sync/service.ts`.

**Tin tức trong cùng lượt (CR-023, R-43; as-built `apps/api/src/modules/sync/news-sync.ts`, `service.ts`, `news-sheets-client.ts`).**

- **Một lượt, hai nguồn.** Một claim, một advisory lock, một dòng `sync_logs`. Thứ tự: Solutions (transaction riêng), rồi Tin tức (chỉ khi có `GOOGLE_NEWS_SHEET_ID` cùng `GOOGLE_SERVICE_ACCOUNT_JSON`), rồi `finishRun` đúng một lần ở cuối. Dòng log còn `running` suốt cả lượt nên `POST` thứ hai trong lúc Tin tức đang chạy nhận `409 SYNC_RUNNING`. Hai nguồn độc lập: Solutions lỗi không chặn Tin tức và ngược lại; không bên nào rollback hay archive dữ liệu của bên kia.
- **Đọc nguồn.** Mọi tab đọc bằng `spreadsheets.get` với `includeGridData=true` và `fields` giới hạn (`formattedValue`, `effectiveValue`, `userEnteredValue.formulaValue`, `hyperlink`, `textFormatRuns`, `chipRuns`), với một access token (scope `spreadsheets.readonly`). Bảng giá: mỗi tab một `GET` (Model Ảnh `A:I`, mặc định `Model Anh (API)`; Chat & Sub `A:J`, mặc định `Model Chat & Sub`). Ô số lấy `effectiveValue.numberValue` (ngày là số serial, giá là số, `N/A` vẫn là chuỗi). Tên tab đổi bằng `GOOGLE_NEWS_IMAGE_TAB` / `GOOGLE_NEWS_CHAT_TAB` / `GOOGLE_NEWS_CLUSTER_TAB` / `GOOGLE_NEWS_DEAL_TAB` (trim, rỗng = mặc định). Lý do dùng lưới thay `values.get`: `values.get` với `FORMULA` không thấy link rich-text và `hyperlink` của ô. Spreadsheet phải được chia sẻ cho email service account; chưa chia sẻ trả HTTP 403, sai tên tab trả 400 và Tin tức `failed`, Solutions không bị ảnh hưởng.
- **Parse.** Dòng 1 là header, kiểm theo từ khóa neo ở đúng vị trí cột, không phân biệt dấu/hoa thường (Model Ảnh 9 cột, Chat & Sub 10 cột). Dòng trống và dòng `Tổng cộng` (cột A) bỏ qua, không tính vào `totalRows`. Bắt buộc: ngày, nhà cung cấp, model, loại, giá chính. Ngày nhận số serial, `YYYY-MM-DD`, `D/M/YYYY`. Giá lưu text (số chuẩn hóa như `0.0011`, hoặc `N/A`). Dòng sai bị bỏ, báo trong `errorMessage` (tối đa 20 dòng, kèm tên nhóm; phần còn lại gộp thành "và N dòng khác").
- **Guard bảng giá (như R-14).** Header sai, một nhóm có 0 dòng hợp lệ hoặc hơn 30% dòng lỗi khiến phần Bảng giá `failed` và giữ dữ liệu cũ của cả hai nhóm giá. Kết quả đã ghi của phần Cụm tin vẫn có hiệu lực.
- **Ghi bảng giá.** Một transaction khóa dòng `sync_logs` của lượt (`FOR UPDATE`, phải còn `running`, nếu không báo `Quá 5 phút không hoàn tất.`), rồi với từng nhóm chạy `DELETE FROM news_pricing_rows WHERE group_key = $1` và `INSERT` từng dòng theo `position` (số dòng thật trên Sheet). Lỗi DB giữa chừng rollback phần Bảng giá và trả thông báo chung có tiền tố `Bảng giá:`.
- **Chưa áp migration.** Bảng `news_*` chưa có (mã pg `42P01`) → Tin tức `failed`, Solutions vẫn `success`, `POST` vẫn `200`. Hợp đồng lỗi của client Tin tức: `SheetsError` với thông điệp cố định như `Đọc tab "…" thất bại (HTTP 403).`, không chứa body, token, key hay ID spreadsheet.

**Cụm tin và deal (CR-035, R-47, as-built `apps/api/src/modules/sync/news-sync.ts`, `news-digest-write.ts`).** Tin tức chạy hai phần theo thứ tự Cụm tin và deal, rồi Bảng giá. Mỗi phần có giao dịch riêng. Một `spreadsheets.get` chung đọc `Cum Tin Tong Hop` (`A:G`, mặc định) và `Deal Giam Gia Chi Tiet` (`A:K`, mặc định). Phần gặp lỗi giữ dữ liệu cũ, phần thành công vẫn ghi dữ liệu.

Sau khi cả hai phần kết thúc, API ghi một dòng tổng hợp vào `news_sync_results`. Nếu một phần thất bại, trạng thái chung là `failed` và `importedRows` vẫn tính phần đã ghi thành công. `errorMessage` có tiền tố `Cụm tin:` hoặc `Bảng giá:` và lưu tối đa 1.000 ký tự. Nếu chỉ thao tác ghi kết quả tổng hợp gặp lỗi, API ghi log.

- Header cụm và deal kiểm theo từ khóa. Sai → phần cụm `failed` (ví dụ `Cụm tin: Dòng header của tab Deal không đúng (A:K).`), không `DELETE` nào được commit.
- Deal có mã cụm không khớp cụm nào: bỏ dòng, báo `Deal dòng N: không tìm thấy cụm <mã>`, không tính vào mẫu số ngưỡng 30%. Mẫu số là dòng dữ liệu (không trống, không `Tổng cộng`, không tính deal mồ côi), tính riêng từng tab. Dòng trùng mã cụm là lỗi, giữ dòng đầu. Guard fail-closed như R-14.
- Ghi: `DELETE news_clusters` (kéo theo deal, `ON DELETE CASCADE`), `INSERT` từng cụm lấy `id`, rồi `INSERT` deal theo `cluster_id`. Cả hai nằm trong một transaction có khóa `sync_logs` như bảng giá.
- Cùng ngày thì cụm ở dòng dưới của Sheet mới hơn; deal giữ thứ tự dòng. Số deal hiển thị là số deal thực nhập, không đọc cột `Số deal trong cụm`.
- Link `Link Deal` và cột `Nguồn` đọc theo thứ tự: URL trong `=HYPERLINK` → `hyperlink` của ô → link trong `textFormatRuns` → smart chip → URL `http(s)` viết thẳng trong chữ. Chỉ nhận `http`/`https`. Giá và `%` của deal lưu đúng chữ hiển thị (`formattedValue`).
- **Migration:** `0006_news_clusters_deals` chỉ thêm bảng, index, FK và cột `source_url` nullable; không `DROP`/`ALTER` bảng cũ, `HIGH_RISK_MIGRATION: không`. **Áp lên DB đích trước khi push `staging`**: push tự deploy web (Vercel) và API (Render, `branch: staging`). API mới đọc `source_url`, nên chạy trước migration thì `GET /api/news` trả `500`.

**Giới hạn đã biết của một lượt hai nguồn.**

- Solutions commit trước, `finishRun` chạy cuối. Nếu `finishRun` cuối lỗi, dữ liệu đã ghi vẫn đúng và `POST` vẫn trả kết quả thật, nhưng dòng log kẹt `running` tới 5 phút (các `POST` trong khoảng đó nhận `409`), rồi hiển thị `failed` (quá hạn).
- Nếu Solutions đã commit mà tiến trình chết trước `finishRun`, log quá hạn thành `failed` dù dữ liệu Solutions đã ghi (trước CR-023 Solutions và log cập nhật cùng một transaction).
- `finishRun` cuối không có điều kiện `AND status = 'running'`. Một lượt chạy quá 5 phút bị `POST` sau đánh dấu quá hạn thì khi kết thúc vẫn ghi đè nhãn quá hạn bằng kết quả của nó. Tin tức thêm một lần xác thực và hai lần đọc Google (timeout 20 giây mỗi lần), nên một lượt vẫn nằm trong ngưỡng 5 phút ở điều kiện bình thường.

### POST `/api/sync/cron` (CR-027, R-44)

Đường vận hành tự động cho cron nằm trong database Supabase và dùng token riêng (R-02). Gọi bằng `net.http_post` với body `{}` và `Content-Type: application/json`. `POST /api/sync` (gọi tay) vẫn công khai.

- **Xác thực:** header `x-sync-token` phải khớp env `SYNC_CRON_TOKEN` của API (cùng giá trị với Vault secret `sync_cron_token`). So sánh theo thời gian hằng (`crypto.timingSafeEqual` sau khi kiểm độ dài); không log giá trị token; token không nằm trong bundle web và không nằm trong `cron.job.command`.
- `401 SYNC_CRON_UNAUTHORIZED`: thiếu (hoặc rỗng) header `x-sync-token`.
- `403 SYNC_CRON_FORBIDDEN`: token sai. Cả 401/403 đều **không chạy sync** — kiểm token trước mọi bước khác.
- `503 SYNC_CRON_NOT_CONFIGURED`: API chưa cấu hình `SYNC_CRON_TOKEN` (fail-closed, không chạy sync).
- `200`: cùng contract `POST /api/sync` (`{data:{syncId,status,totalRows,newAdded,updatedRows,restoredRows,errorMessage|null,news?}}`); lượt ghi `sync_logs.trigger_type='cron'` — chung bảng, chung advisory lock, chung `409 SYNC_RUNNING` và chung guard 30% dòng lỗi (R-14) với lượt gọi tay.
- `409 SYNC_RUNNING`: đã có đợt đang chạy (bản ghi `running` chưa quá 5 phút) — như `POST /api/sync`.
- `503 SYNC_NOT_CONFIGURED`: thiếu cấu hình Solutions — như `POST /api/sync`.

**Gọi từ pg_net (async):** `net.http_post` trả `request_id` ngay và gửi request sau khi transaction commit; `timeout_milliseconds := 120000` (120 giây) để chịu cold start của Render free (timeout mặc định của pg_net chỉ 2000 ms). **pg_net không retry**: lượt hỏng chờ mốc kế tiếp hoặc chạy tay bằng `POST /api/sync`. Response lưu ở `net._http_response`, **giữ ~6 giờ rồi tự xoá**. Nếu phía database timeout trong khi API đã nhận request thì lượt vẫn chạy trong API và kết quả vẫn xem được ở `sync_logs`/`GET /api/sync/status`. Lịch (`15 1,7,13 * * *` UTC = 08:15/14:15/20:15 giờ VN) nằm trong script versioned `packages/db/sql/supabase-cron-sync.sql`.

### GET `/api/sync/schedule` (CR-028, R-45)

Công khai. Chỉ đọc, trả `200`:

`{data:{times:["HH:mm", …],cron:string|null,jobExists:boolean,readable:boolean,editable:boolean}}`

- Đọc từ `cron.job` theo `jobname='sheet-sync-3x'`. `GET` dùng **pool chính** (`DATABASE_URL`) vì chỉ là `SELECT`, chạy được qua pooler; `times` là các mốc giờ Việt Nam, `cron` là biểu thức UTC nguyên văn; chưa có job thì `jobExists:false`, `cron:null`, `times:[]`.
- `readable=false` khi thiếu schema `cron` (mã pg `42P01`, kèm `jobExists:false`) — `times`/`cron` rỗng, UI chỉ đọc. Thiếu quyền `cron.*` (`42501`) → `503 SYNC_SCHEDULE_FORBIDDEN_DB` (không trả `readable=false`).
- `editable=false` khi lịch hiện tại không đúng dạng do app sinh (không đoán): UI cảnh báo và hướng dẫn sửa bằng SQL.

### POST `/api/sync/schedule` (CR-028, R-45)

Công khai, **không token**. Body `{times:["HH:mm", …]}` — 1–3 mốc giờ Việt Nam. **Rủi ro đã chấp nhận (CR-004):** ai biết URL cũng đổi được giờ sync; sync một chiều Sheets → DB, có guard chống chạy trùng + guard 30% dòng lỗi nên hỏng lịch chỉ làm lượt chạy sai giờ (sửa lại được), không mất dữ liệu.

- `200`: áp dụng xong, response cùng dạng `GET` sau khi đọc lại `cron.job` xác nhận.
- `400 VALIDATION_ERROR`: sai định dạng `HH:mm`, ngoài 1–3 mốc, các mốc khác phút, trùng mốc hoặc không sắp tăng — nêu lý do, không ghi DB.
- `409 SYNC_SCHEDULE_MISSING`: chưa có job `sheet-sync-3x` — không tự tạo job.
- `503 SYNC_SCHEDULE_FORBIDDEN_DB`: thiếu env `DATABASE_URL_SESSION` hoặc thiếu quyền `cron.*` — không tự dùng `DATABASE_URL`.
- `500 SYNC_SCHEDULE_VERIFY_MISMATCH`: sau `cron.alter_job`, đọc lại `cron.job` thấy lịch khác biểu thức vừa áp (hoặc không đọc lại được dòng job) — không báo thành công giả; người vận hành kiểm tra `cron.job` bằng SQL rồi thử lại.

**Áp dụng:** dựng biểu thức `M H1[,H2,H3] * * *` UTC (giờ VN = UTC+7, không DST) rồi `select cron.alter_job(jobid, schedule := …)` và đọc lại `cron.job` so sánh; lệch → `500 SYNC_SCHEDULE_VERIFY_MISMATCH`, không báo thành công. `alter_job` khi job đang chạy chỉ đổi metadata, áp dụng ở lần chạy kế tiếp; đổi giờ không ảnh hưởng dữ liệu đã sync. Chỉ `POST /api/sync/cron` cần `x-sync-token`; `POST /api/sync` và hai route schedule gọi được không cần token.

### GET `/api/sync/status`

Không xác thực. `200`:

`{data:{status:"idle"|"running"|"success"|"failed", lastSyncAt|null, newAdded, logs:[{id,triggerType,startedAt,finishedAt,status,totalRows,newAdded,updatedRows,restoredRows,errorMessage,news}]}}`

`status`/`newAdded` lấy từ đợt gần nhất; `lastSyncAt` là `finishedAt` gần nhất; `logs` tối đa 10, mới nhất trước. Bản ghi `running` quá 5 phút hiển thị `failed`.

`news` (CR-023) có ở từng log: `{status:"success"|"failed",totalRows,importedRows,errorMessage|null}` hoặc `null` khi lượt đó không có kết quả Tin tức (chưa cấu hình, lượt cũ trước CR-023, hoặc bảng `news_sync_results` chưa tồn tại). Kết quả lấy bằng query riêng từ `news_sync_results` (không JOIN vào `sync_logs`), nên code chạy trước migration 0005 vẫn đọc được nhật ký Solutions. `status` của log vẫn là kết quả Solutions; Tin tức lỗi hiển thị riêng.

### GET `/api/news`

Không xác thực (như các API đọc khác, `SPECIFICATIONS.md` §13 mục 14). Chỉ đọc. `200`:

`{data:{groups:{image:NewsRow[],chat:NewsRow[]},lastSyncedAt:string|null}}`

`NewsRow = {position,updatedOn,provider,model,kind,priceMain,priceSecondary|null,costEstimate|null,offer,note,source,sourceUrl|null}`. `sourceUrl` (CR-035) là URL `http(s)` lấy từ ô Nguồn (cột I ở Model Ảnh, J ở Chat & Sub), `null` khi ô không có link hợp lệ hoặc dòng được ghi trước migration 0006. Mỗi nhóm sắp theo `position` (số dòng thật trên Sheet). `updatedOn` là `YYYY-MM-DD` (đổi bằng `to_char` trong SQL, không lệch múi giờ). Ba trường giá là text nguyên văn như đã lưu (`"0.0011"`, `"1000"`, `"N/A"`); định dạng USD do web đảm nhiệm. `lastSyncedAt` là `synced_at` mới nhất (ISO), `null` khi bảng rỗng; hai nhóm rỗng thì trả hai mảng rỗng. Bảng `news_pricing_rows` chưa tồn tại (migration 0005 chưa áp) hoặc chưa có cột `source_url` (migration 0006 chưa áp) trả `500 INTERNAL_ERROR` chuẩn, không che bằng dữ liệu rỗng. Ánh xạ cột nguồn → trường: Model Ảnh E→`priceMain`, F→`costEstimate`, G→`offer`, H→`note`, I→`source`, `priceSecondary` luôn `null`; Chat & Sub E→`priceMain`, F→`priceSecondary`, G→`costEstimate`, H→`offer`, I→`note`, J→`source`. Hợp đồng: `packages/contracts/src/news.ts`; truy vấn: `apps/api/src/modules/news/read.ts`.

### GET `/api/news/clusters` (CR-035, R-48)

Không xác thực. Chỉ đọc, phân trang. Query: `page` (mặc định `1`, từ `1` đến `100000`), `pageSize` (mặc định `5`, từ `1` đến `100`). Tham số sai → `400 VALIDATION_ERROR`.

`200`: `{data:NewsCluster[], pagination:{page,pageSize,total,totalPages}, lastSyncedAt:string|null}`. Khác `GET /api/news`, body không bọc trong `data`. Hợp đồng: `NewsClustersResponseSchema` trong `packages/contracts/src/news.ts`.

- `NewsCluster = {code,updatedOn,title,imageSummary,chatSummary,digest,deals:NewsDeal[]}`; `NewsDeal = {position,updatedOn,group:"image"|"chat",provider,name,originalPrice,dealPrice,saving,howTo,conditions,linkLabel,linkUrl|null}`.
- Thứ tự cụm: `updated_on` giảm dần, rồi `position` giảm dần (cùng ngày thì dòng dưới của Sheet mới hơn). Deal theo `position` tăng dần (thứ tự dòng Sheet).
- Cụm và deal lấy trong một câu SQL (một snapshot) qua `json_agg`. `total` là số cụm toàn bảng, vẫn đúng khi trang vượt quá (`data` rỗng). `totalPages` là `0` khi `total` là `0`.
- `lastSyncedAt` là `synced_at` mới nhất của cụm (ISO). `null` khi chưa có cụm (chưa từng đồng bộ được hoặc chưa cấu hình).
- Giá, `saving` và các ô mô tả là chữ hiển thị nguyên văn trên Sheet; web định dạng khi hiển thị. `linkUrl` chỉ là `http(s)`, `null` khi không có link hợp lệ.
- Migration 0006 chưa áp → `500 INTERNAL_ERROR` (không che bằng dữ liệu rỗng). Truy vấn: `apps/api/src/modules/news/read-clusters.ts`; route: `apps/api/src/modules/news/routes.ts`.

### GET `/api/news/cluster-options` (CR-049)

Endpoint công khai cấp danh sách chọn cụm. Query dùng cùng phân trang với `/api/news/clusters` (trang mặc định 1, 5 mục/trang, tối đa 100 mục/trang). Response `{data:[{code,title,updatedOn}], pagination:{page,pageSize,total,totalPages}}`. Thứ tự theo ngày giảm dần, rồi vị trí dòng giảm dần. Trang vượt phạm vi trả danh sách rỗng và tổng số cụm. Payload chỉ gồm metadata của cụm.

### GET `/api/news/deals` (CR-036, CR-047, CR-049, R-48)

Đọc danh sách từ `news_deals` và `news_clusters`, phân trang theo thứ tự dòng trên Sheet. Endpoint công khai. Tham số truy vấn gồm:

| Tham số | Giá trị |
| --- | --- |
| `page` | Số nguyên 1–100000, mặc định 1 |
| `pageSize` | Số nguyên 1–100, mặc định 20 |
| `clusterCode` | Tùy chọn, mã cụm. So khớp bằng cùng khóa chuẩn hóa mã khi đồng bộ theo R-47 |
| `position` | Tùy chọn, số dòng trên Sheet — số nguyên 1–2147483647 (CR-047). `position` duy nhất toàn bảng `news_deals` nên lọc theo `position` trả đúng một deal |
| group | Tùy chọn, image hoặc chat |
| `q` | Tùy chọn, tối đa 200 ký tự sau khi trim. Chuỗi rỗng tương đương không lọc. Tất cả từ phải khớp trên tên, nhà cung cấp, cách nhận hoặc điều kiện. So khớp không phân biệt hoa thường và dấu tiếng Việt. |

`clusterCode`, `group` và `q` kết hợp AND, ví dụ `?clusterCode=Cụm%20tin%20%232&group=chat&q=sinh%20vien`. Gửi đồng thời `position` và `group` trả `400 VALIDATION_ERROR`. `position` kết hợp AND với `clusterCode` (ví dụ `?clusterCode=Cụm%20Tin%20%232&position=4`): khớp cả hai mới trả deal, lệch cụm trả `data:[]`, `total:0` (vẫn `200`). `position` sai định dạng hoặc vượt trần (0, số âm, chữ, thập phân như `1.5`, `2147483648`, `1e20`) cũng trả `400 VALIDATION_ERROR`. Bỏ hết bộ lọc để xem mọi deal đã đồng bộ.

- `200` trả `{data:NewsDealDetail[], pagination:{page,pageSize,total,totalPages}, lastSyncedAt:string|null}`. `NewsDealDetail` có các trường của `NewsDeal` cộng thêm `clusterCode` (mã hiển thị của cụm). Hợp đồng là `NewsDealsResponseSchema` trong `packages/contracts/src/news.ts`.
- Lọc trước khi phân trang. Deal sắp theo `position` tăng dần. Tổng số dòng đã lọc và dữ liệu trang lấy trong một câu SQL. Mã không khớp trả `data:[]`, `total:0` và `totalPages:0`. Trang vượt phạm vi trả `data:[]` với tổng của bộ lọc hiện tại.
- `lastSyncedAt` là mốc mới nhất của bảng cụm, dạng ISO hoặc `null` khi bảng rỗng. Migration `0006` cung cấp các bảng được truy vấn bởi `apps/api/src/modules/news/read-deals.ts`.

## 7. Tag Endpoints

### GET `/api/tags`

Không xác thực. Trả tag definitions và solution counts, nhóm theo `group_key`.

Tham số tùy chọn `read=true|false` giới hạn `count` theo trạng thái đọc. Các nhóm và thẻ vẫn lấy từ định nghĩa thẻ và toàn bộ giải pháp chưa archived, kể cả thẻ có số đếm bằng 0 trong phạm vi đã lọc.

As-built CR-062: số đếm lấy từ cùng ảnh chụp cache với `GET /api/solutions` (§5, CR-063). Trong TTL endpoint không đọc lại `ai_solutions` hoặc `tag_definitions`; ghi ngoài API chỉ hiện sau tối đa TTL.

**CR-050:** tham số tùy chọn `status` giới hạn `count` theo trạng thái giải pháp, cùng quy tắc kiểm tra với `GET /api/solutions`: `new`, `archive`, một hoặc nhiều giá trị phân tách dấu phẩy; giá trị lạ, phần tử rỗng, tham số rỗng hoặc lặp tên tham số trả `400 VALIDATION_ERROR`. `status` kết hợp AND với `read`, chỉ đổi `count`, không đổi danh sách nhóm/thẻ trả về. Không truyền thì đếm cả hai trạng thái như trước. Trang chủ Library gửi `read=false&status=new|archive`.

**CR-055:** `shortlisted=true|false` và `liked=true|false` là tham số tùy chọn. Mỗi cờ được kết hợp theo AND với cờ còn lại, `read` và `status` khi được truyền. Các cờ chỉ giới hạn trường `count`. Mỗi tham số nhận đúng một giá trị boolean; giá trị rỗng, ngoài `true|false` hoặc lặp tên tham số trả `400 VALIDATION_ERROR`.

Cách đếm bỏ qua solution đã archive. Nhóm `domain`, `tech_type`, `scale_tier` dùng cột tương ứng và so khớp slug, nhãn hoặc alias. Các nhóm thẻ tự do dùng cùng quy tắc với bộ lọc Library. Slug khớp trực tiếp trên cả `tags_json` và `custom_tags`. Nhãn và alias của `device_tag` hoặc `custom_tag` chỉ mở rộng giá trị từ mảng tương ứng. So khớp không phân biệt hoa thường. **CR-058:** số đếm của `GET /api/tags` còn bỏ khoảng trắng đầu/cuối và chuẩn hóa Unicode NFC, còn bộ lọc của `GET /api/solutions` thì chưa; hai số chỉ lệch khi database có giá trị cũ chưa chuẩn hóa (không đường ghi hiện tại nào tạo ra).

Tag ngoài danh mục (`SPECIFICATIONS.md` §13 mục 11): tag có trong `tags_json`/`custom_tags` của solution chưa archived nhưng không khớp definition nào (mọi nhóm) vẫn được trả. Tag từ `tags_json` vào nhóm `device_tag`, từ `custom_tags` vào `custom_tag`. Mục có dạng `{id:null, groupKey, slug, displayLabel:slug, colorHex:null, sortOrder, isActive:true, aliases:[], count}`; `sortOrder` nối sau definition cuối của nhóm.

**CR-058:** API gán màu khi khởi động, trong giao dịch đồng bộ Solutions và sau mỗi lần tạo, sửa, gộp thẻ. Lượt gán tạo definition cho tag ngoài danh mục (ưu tiên `device_tag`, bỏ qua giá trị dài quá 120 ký tự) và gán màu cho ô trống hoặc trùng, nên mục `id:null` chỉ còn khi dữ liệu đổi mà chưa tới lượt gán kế tiếp. `GET /api/tags` không ghi dữ liệu.

### POST `/api/tags`

Không xác thực. Nhận `group_key` (`device_tag`, `custom_tag` hoặc `domain`) và `display_label`. Các trường tùy chọn gồm `slug`, `color_hex`, `sort_order`, `is_active`. Khi không gửi slug, API sinh từ nhãn hiển thị. Tên hoặc slug trùng với định nghĩa hay alias đã có trong cùng nhóm trả `409 TAG_NAME_CONFLICT`.

- Gửi `solution_id` cùng nhóm `custom_tag` để tạo và gắn thẻ vào giải pháp trong một giao dịch. Giải pháp không tồn tại trả `404 SOLUTION_NOT_FOUND`.
- Gửi `existing_value` với nhóm `device_tag` hoặc `custom_tag` để tạo định nghĩa từ thẻ đang có trong dữ liệu. Giá trị đó trở thành slug. API trả `404 TAG_NOT_FOUND` nếu không còn tìm thấy giá trị.
- **CR-058:** không gửi `color_hex` hoặc gửi `null` thì API tự gán một màu chưa thẻ nào dùng. Gửi màu đang thuộc thẻ khác (không phân biệt hoa thường) trả `409 TAG_COLOR_CONFLICT`, thông báo nêu tên thẻ đang giữ màu.
- Thành công trả `201` với `{ data: { id, slug } }`.

### PATCH `/api/tags/:id`

Không xác thực. Cập nhật `display_label`, `color_hex`, `sort_order`, `is_active`.

- Không đổi `slug` khi đổi label.
- `is_active=false` chỉ ẩn khỏi filter picker, không xóa tag khỏi solutions.
- Các nhóm phân loại cố định như `tech_type` và `scale_tier` hỗ trợ chỉnh sửa thông tin hiển thị.
- **CR-058:** không gửi `color_hex` thì giữ màu; `null` nghĩa là gán một màu tự động khác; màu đang thuộc thẻ khác trả `409 TAG_COLOR_CONFLICT`.
- Thành công trả `200` với `{ data: { id, slug } }`.

### POST `/api/tags/merge`

Không xác thực. Body:

```json
{
  "sourceTagIds": [12],
  "targetTagId": 27
}
```

- ID nhận số nguyên dương hoặc chuỗi số tương ứng. Mọi thẻ phải cùng `group_key`. Khác nhóm trả `409 TAG_GROUP_MISMATCH`. Nhóm ngoài `device_tag`, `custom_tag` và `domain` trả `409 TAG_GROUP_FIXED`.
- Trong cùng giao dịch, API chuyển liên kết ở mảng tương ứng hoặc cột `domain` sang slug đích, loại trùng trong mảng, giữ tên cũ ở alias và xóa định nghĩa nguồn. Đồng bộ Sheet dùng cùng khóa giao dịch khi đọc định nghĩa và ghi giải pháp.
- Thành công trả `200` với `{ data: { id, slug } }` của thẻ đích.

## 8. Compare Endpoints [ĐÃ BỎ — CR-017]

Đã bỏ hoàn toàn theo CR-017 (2026-12-09): không còn `POST /api/compare` và `POST /api/compare/export`. Chi tiết: `spec/updates/2026-12-09-remove-compare.md`.

## 9. Portfolio Endpoints

### POST `/api/portfolio/export`

Không xác thực. Body:

```json
{
  "portfolio_title": "AI Solutions Portfolio",
  "creator_info": "Internal Team",
  "introduction": "Introduction",
  "solution_ids": ["solution-a", "solution-b"],
  "format": "pdf",
  "include_images": true,
  "include_summary_table": true,
  "include_notes": false
}
```

- `solution_ids` là thứ tự export, không giới hạn số lượng.
- Mọi solution phải `feasibility=feasible` và `is_archived=false`; vi phạm trả `PORTFOLIO_INELIGIBLE`.
- `format=pdf|html|md`; `include_notes` default `false`.
- `202`: tạo export job. Worker lưu file mới vào Storage + metadata vào `portfolio_exports`.
- File export bất biến khi source/evaluation thay đổi sau đó.

### GET `/api/portfolio/exports`

Không xác thực. Trả export history, hỗ trợ pagination.

### GET `/api/portfolio/exports/:id`

Không xác thực. Trả metadata và trạng thái file/export job liên quan nếu có.

### GET `/api/portfolio/exports/:id/download`

Không xác thực. Tải file từ Storage hoặc chuyển hướng tới signed URL có thời hạn; không lộ service-role credentials.

### DELETE `/api/portfolio/exports/:id`

Không xác thực. Xóa file export + metadata theo transaction/compensation phù hợp; không xóa solution gốc. Trả `204`.

## 10. Phase 4 Contract Boundary

Các add-ons ở R-41 (evaluation history, detailed sync logs, URL checks, filtered Excel, dashboard, backup/restore, optional Gemini) phải được bổ sung contract tại checkpoint Phase 4 trước implementation tương ứng. Không suy ra endpoint từ template generic.

## 11. Security và External Integrations

- API công khai theo §2. Cron và webhook Telegram xác thực bằng header riêng. Origin check áp dụng cho mutation có header `Origin`.
- Google Service Account và Supabase service-role key chỉ tồn tại server-side.
- App/Worker chỉ ghi Google Sheet columns E/V/W.
- External media/source URLs được validate scheme; URL-check Phase 4 phải chống SSRF và không tự xóa nguồn.
- Notification (CR-060). Sau khi ghi kết quả đồng bộ, `POST /api/sync` và `POST /api/sync/cron` gửi tin theo hàng chờ `(chat_id, solution_id)`. Hàng chờ chỉ có người đăng ký phù hợp tại thời điểm ghi bài mới. Gửi Telegram dùng ngân sách khoảng 30 giây mỗi lượt. Kết quả và response đồng bộ giữ nguyên khi gặp lỗi gửi hoặc ghi hàng chờ. Lượt gọi tiếp theo có thể xử lý phần tồn. Xem `docs/ERD.md` §14.
- Logs/telemetry không chứa password, Service Account JSON, database URL hoặc notification secrets.

### POST `/api/telegram/webhook` (CR-060, R-36)

Telegram gửi JSON với header `X-Telegram-Bot-Api-Secret-Token`; giá trị phải khớp biến `TELEGRAM_WEBHOOK_SECRET` của API. Địa chỉ webhook và danh sách lệnh bot được đặt bằng script `telegram:webhook` của `@aih/api` (`set`, `info`, `delete`). API xác thực header trước khi đọc body, giới hạn body 64 KiB và xử lý tin nhắn riêng, callback từ chat riêng và sự kiện bot bị chặn trong chat riêng.

| HTTP | Response |
|---|---|
| 200 | `{ "data": true }` sau xử lý hoặc khi bỏ qua cập nhật lạ, body sai dạng hay không thuộc chat riêng. Lỗi trả lời từ Telegram vẫn trả 200. |
| 401 | `TELEGRAM_WEBHOOK_UNAUTHORIZED` nếu thiếu header. |
| 403 | `TELEGRAM_WEBHOOK_FORBIDDEN` nếu secret sai. |
| 413 | `VALIDATION_ERROR` nếu body vượt 64 KiB. |
| 500 | `INTERNAL_ERROR` nếu lỗi database. |
| 503 | `TELEGRAM_WEBHOOK_NOT_CONFIGURED` nếu thiếu cấu hình nhận lệnh. |

Tin nhắn trả lời chịu giới hạn theo chat và toàn bot. Hệ thống vẫn lưu thao tác khi đạt giới hạn. Callback cập nhật bàn phím và gửi xác nhận riêng.
