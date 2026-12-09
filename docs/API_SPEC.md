# AI Solutions Hub — API Specification

- **Status:** As-built MVP baseline (through lot2); deferred design items are marked explicitly
- **Version:** 2.0.0
- **Updated:** 2026-12-08
- **Requirements:** `SPECIFICATIONS.md` R-02, R-16, R-20..R-40
- **Design:** `docs/specs/2026-12-07-ai-solutions-hub-design.md`

> Đây là overview contract đã được reconcile với implementation MVP hiện có. Source of truth cho hành vi thật là routes + runtime schemas trong `apps/api` và `packages/contracts`; khi code thay đổi, file này phải được reconcile cùng task.
> Các phần chưa triển khai theo CR-002 được ghi rõ là deferred; không tự sửa intent để hợp pháp hóa implementation sai.

## 1. Topology và Base URL

- Browser chỉ gọi same-origin `/api/*` trên Next.js/Vercel.
- Vercel rewrite `/api/*` tới Fastify API trên Render bằng `API_BASE_URL`.
- Local development cũng đi qua Next.js rewrite để giữ same-origin như production.
- Worker không có public business API; Cron/jobs chạy nội bộ trên Render.

## 2. Truy cập và bảo vệ request

**Không xác thực (CR-004, R-02).** Không có cookie, phiên, token hay tài khoản. Mọi endpoint gọi được ngay, kể cả trên bản deploy. Không có register, user management, RBAC hoặc JWT.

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

Common error codes: `VALIDATION_ERROR`, `NOT_FOUND`, `SYNC_RUNNING`, `SYNC_NOT_CONFIGURED`, `STATUS_VERSION_CONFLICT`, `ARCHIVED_STATUS_LOCKED`, `PORTFOLIO_INELIGIBLE`, `COMPARE_SIZE_INVALID`, `TAG_GROUP_MISMATCH`, `JOB_FAILED`, `INTERNAL_ERROR`.

Đã implement (layer-0/task-04): `SOLUTION_NOT_FOUND` (404 detail), `ORIGIN_DENIED` (403 CSRF guard), `READY_CHECK_FAILED` (503 `/ready`). Production runtime của API là `tsx` chạy source (`pnpm --filter @aih/api start`, `tsx` là runtime dependency); `@fastify/autoload` nạp `routes.ts|routes.js` và fail-fast khi 0 module.

## 4. Auth Endpoints (đã bỏ)

Không có endpoint xác thực. Mọi path `/api/auth/*` trả `404` (CR-004). Số mục được giữ để các tham chiếu khác không lệch.

## 5. Solution Endpoints

CR-008 áp dụng cho payload `Solution` của danh sách, chi tiết và phản hồi lưu đánh giá. `deployYear` có kiểu `string | null`. API trả giá trị hiển thị trên Sheet như `"2025"`, `"2023-2025"`, `"2024 - nay"` hoặc `"Q3/2024"`, giữ khoảng trắng đầu cuối và trả `null` khi ô rỗng. `metrics` là chuỗi tùy chọn gồm các mục phân cách bằng `|`, lấy từ `metrics_json`. Contract và serializer nằm tại `packages/contracts/src/solution.ts` và `apps/api/src/modules/solutions/serialize.ts`.

### GET `/api/solutions`

Không xác thực. Trả danh sách `ai_solutions` theo filter/search/sort/pagination.

Query parameters:

| Nhóm | Parameters | Quy tắc |
|---|---|---|
| Domain | `domain` | Mã slug (`tourism`, `fnb`, `heritage`…), giá trị động; repeatable/comma-separated theo runtime schema |
| Tech | `techType` | `hybrid`, `software`; một hoặc nhiều giá trị phân tách dấu phẩy |
| Tags | `tags` | Slug từ Sheet/custom tags |
| Status | `status` | `new`, `archive`; một hoặc nhiều giá trị phân tách dấu phẩy |
| Feasibility | `feasibility` | `pending`, `feasible`, `not_feasible`; một hoặc nhiều giá trị phân tách dấu phẩy |
| Scale | `scaleTier` | `small`, `medium`, `large`; một hoặc nhiều giá trị phân tách dấu phẩy |
| Shortlist | `shortlisted` | `true` hoặc `false` |
| Search | `search` | Full-text 6 trường OR tag predicate |
| Sort | `sort` | `newest`, `oldest`, `feasible_first` |

- AND giữa các nhóm filter; OR trong cùng nhóm; không có `tagMode`.
- `techType`, `status`, `feasibility`, `scaleTier` (CR-012): ví dụ `feasibility=feasible,pending`. Một giá trị lạ hoặc phần tử rỗng trong danh sách, tham số rỗng, hoặc lặp lại tên tham số đều trả `400 VALIDATION_ERROR` (`packages/contracts/src/filters.ts`).
- Solution chưa từng đánh giá (cột `feasibility` NULL) được coi là `pending`, giống payload trả về: khớp `feasibility=pending` và khi `sort=feasible_first` đứng cùng hạng `pending`, trước `not_feasible`.
- Trường `domain` trong response (list/detail) là mã slug; tên hiển thị lấy từ `GET /api/tags` nhóm `domain` (`SPECIFICATIONS.md` §13 mục 10).
- **As-built (2026-12-08):** slug hoá domain (slug/display_label/alias → slug) diễn ra **lúc ingest** ở `packages/core/src/sheet/parse.ts`; filter list chỉ so **slug** trên cột `domain` (`apps/api/src/modules/solutions/list-query.ts`). `shortlisted=true` lọc theo `is_shortlisted`.
- Danh sách luôn loại `is_archived=true`; không có `includeArchived` và không có chế độ quản trị riêng. Archived chỉ truy cập qua `GET /api/solutions/:id` từ deep-link/Compare.
- Search full-text: `title`, `location`, `hardware`, `software`, `impact`, `internal_note`; tag predicate match `slug`/`display_label`.
- Sort tie-break bắt buộc theo Design §9 để previous/next ổn định.
- Status `new` luôn đứng trước `archive`; `sort` áp dụng trong từng nhóm. `previousId`/`nextId` dùng cùng thứ tự.

### GET `/api/solutions/:id`

Không xác thực. Trả toàn bộ solution detail, sources/images/videos/tags và navigation context.

- Archived vẫn trả detail để deep-link/read/evaluation/Compare.
- Optional query context giữ filter/search/sort cho `previousId`/`nextId`.
- `404` nếu `id` không tồn tại.

### PATCH `/api/solutions/:id/evaluation`

Không xác thực. As-built (CR-002):

- Body là subset (ít nhất một trường) của `feasibility`, `internal_note` (string tối đa 10000 hoặc null; rỗng lưu null), `is_shortlisted`. Trường khác, kể cả `status`/`status_version`, trả `400 VALIDATION_ERROR`.
- `not_feasible` mà ghi chú sau cập nhật (body, hoặc đang lưu nếu body không gửi) rỗng: `400 NOTE_REQUIRED`.
- `evaluated_at` chỉ đổi khi giá trị feasibility/note thay đổi. Archived vẫn đánh giá/shortlist được.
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

Đồng bộ một chiều Sheet → DB. Từ CR-010, Render Cron Job chạy cùng luồng đồng bộ với request thủ công và ghi `triggerType: "cron"` trong nhật ký. Request `POST /api/sync` ghi `triggerType: "manual"`.

### POST `/api/sync`

Không xác thực. Không cần body (nếu gửi `content-type: application/json` thì body không được rỗng).

- `200`: `{data:{syncId,status:"success"|"failed",totalRows,newAdded,updatedRows,restoredRows,errorMessage|null}}`. Đợt thất bại vẫn trả `200` với `status:"failed"`; `success` có thể kèm `errorMessage` liệt kê dòng lỗi (tối đa 20 dòng).
- `409 SYNC_RUNNING`: đã có đợt đang chạy (bản ghi `running` chưa quá 5 phút).
- `503 SYNC_NOT_CONFIGURED`: thiếu `GOOGLE_SERVICE_ACCOUNT_JSON` hoặc `GOOGLE_SHEET_ID`.

Quy tắc: đọc `Solutions!A:W` (scope `spreadsheets.readonly`), dòng 1 là header 23 cột (mẫu: `docs/sheet-template.csv`). UPSERT theo `id`, không ghi `feasibility`, `internal_note`, `is_shortlisted`, `custom_tags`, `evaluated_at`. Bản ghi không còn trong tập hợp lệ được đặt `is_archived=true`. Fetch lỗi, header sai hoặc 0 dòng hợp lệ: `failed`, không ghi/archive. Guard fail-closed (R-14, CR-003): sau khi đã qua kiểm tra 0 dòng hợp lệ, nếu `số dòng lỗi / totalRows` > 30% (`totalRows` không tính header và dòng trống) thì cả đợt `failed`, không UPSERT/archive dòng nào; đúng 30% vẫn chạy bình thường. Đợt bị guard chặn vẫn trả `200` với `status:"failed"`, `errorMessage` nêu tỷ lệ % và tóm tắt dòng lỗi. Dữ liệu được ghi trong một transaction.

CR-008 lưu giá trị hiển thị của các ô mô tả, giữ khoảng trắng đầu cuối và loại ký tự NUL mà PostgreSQL không lưu được. Ô bắt buộc chỉ chứa khoảng trắng vẫn được tính là thiếu. ID, liên kết và các trường dùng để lọc hoặc sắp xếp giữ quy tắc kiểm tra hiện hành. Đồng bộ ghi cả `metrics_raw` nguyên văn và `metrics_json` đã tách theo `|`, cắt khoảng trắng từng mục và bỏ mục rỗng. Khi Sheet xóa nội dung ô `metrics`, hai cột lần lượt nhận chuỗi rỗng và danh sách rỗng. Xem `packages/core/src/sheet/parse.ts` và `apps/api/src/modules/sync/service.ts`.

### GET `/api/sync/status`

Không xác thực. `200`:

`{data:{status:"idle"|"running"|"success"|"failed", lastSyncAt|null, newAdded, logs:[{id,triggerType,startedAt,finishedAt,status,totalRows,newAdded,updatedRows,restoredRows,errorMessage}]}}`

`status`/`newAdded` lấy từ đợt gần nhất; `lastSyncAt` là `finishedAt` gần nhất; `logs` tối đa 10, mới nhất trước. Bản ghi `running` quá 5 phút hiển thị `failed`.

### GET / PATCH `/api/sync/schedule`

- `GET` đọc lịch hiện hành của Cron Job đã định cấu hình trên Render. Phản hồi `200` trả `{data:{times:["08:15","14:15","20:15"]}}`, sắp xếp theo giờ Việt Nam và dùng `Cache-Control: no-store`.
- `PATCH` nhận `{times:string[]}` gồm đúng ba mốc định dạng `HH:mm`, khác giờ và cùng phút, theo giờ Việt Nam. Backend chuyển sang cron UTC, gửi duy nhất `serviceDetails.schedule` cho đúng job, rồi đọc lại. Phản hồi thành công có cùng định dạng với `GET`.
- Lỗi `400 VALIDATION_ERROR` khi sai dữ liệu. `PATCH` dùng kiểm tra Origin hiện có và có thể trả `403 ORIGIN_DENIED`. Thiếu cấu hình trả `503 SYNC_SCHEDULE_NOT_CONFIGURED`. Không đọc được lịch hoặc Render không xác nhận cập nhật trả `502` với `SYNC_SCHEDULE_UNAVAILABLE` hoặc `SYNC_SCHEDULE_UNCONFIRMED`.

## 7. Tag Endpoints

### GET `/api/tags`

Không xác thực. Trả tag definitions và solution counts, nhóm theo `group_key`.

Cách đếm (không tính solution archived): nhóm `domain`, `tech_type`, `scale_tier` đếm theo cột cùng tên của solution; nhóm khác đếm theo `tags_json` + `custom_tags`. So khớp slug, `display_label` hoặc alias, không phân biệt hoa thường.

Tag ngoài danh mục (`SPECIFICATIONS.md` §13 mục 11): tag có trong `tags_json`/`custom_tags` của solution chưa archived nhưng không khớp definition nào (mọi nhóm) vẫn được trả. Tag từ `tags_json` vào nhóm `device_tag`, từ `custom_tags` vào `custom_tag`. Mục có dạng `{id:null, groupKey, slug, displayLabel:slug, colorHex:null, sortOrder, isActive:true, aliases:[], count}`; `sortOrder` nối sau definition cuối của nhóm.

### POST `/api/tags`

Không xác thực. Tạo custom tag với `group_key`, `slug`, `display_label`, optional `color_hex`, `sort_order`.

- Unique (`group_key`,`slug`).
- Không tạo tag Sheet/custom cùng nhóm trùng alias đã merge.

### PATCH `/api/tags/:id`

Không xác thực. Cập nhật `display_label`, `color_hex`, `sort_order`, `is_active`.

- Không đổi `slug` khi đổi label.
- `is_active=false` chỉ ẩn khỏi filter picker, không xóa tag khỏi solutions.

### POST `/api/tags/merge`

Không xác thực. Body:

```json
{
  "sourceTagIds": ["tag-id-1"],
  "targetTagId": "tag-id-2"
}
```

- Tất cả tags phải cùng `group_key`; khác nhóm trả `TAG_GROUP_MISMATCH`.
- Cập nhật solution tag arrays, lưu source slugs vào `target.aliases` và giữ ánh xạ cho sync sau.

## 8. Compare Endpoints

### POST `/api/compare`

Không xác thực. Body:

```json
{
  "solution_ids": ["solution-a", "solution-b", "solution-c"]
}
```

- Bắt buộc 2–3 IDs duy nhất; ngoài khoảng trả `COMPARE_SIZE_INVALID`.
- Archived được Compare.
- Trả các cột: title, domain, hardware, software, location, impact, scaleTier, feasibility.
- Không lưu Compare history.

### POST `/api/compare/export`

Không xác thực. Body gồm `solution_ids` 2–3 và `format=pdf|excel`.

- `202`: tạo `export_jobs` job.
- Archived được export Compare; job failure không tạo success result giả.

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

- Không có xác thực hay giới hạn tần suất (§2); Origin check không phải kiểm soát truy cập.
- Google Service Account và Supabase service-role key chỉ tồn tại server-side.
- App/Worker chỉ ghi Google Sheet columns E/V/W.
- External media/source URLs được validate scheme; URL-check Phase 4 phải chống SSRF và không tự xóa nguồn.
- Notification: mỗi `(digest_date, solution_id, channel)` có delivery row riêng; retry chỉ channel `failed|pending`; `ai_solutions.notified_at` chỉ set khi cả Telegram và Email đều `sent` (khớp `docs/ERD.md §11`).
- Logs/telemetry không chứa password, Service Account JSON, database URL hoặc notification secrets.
