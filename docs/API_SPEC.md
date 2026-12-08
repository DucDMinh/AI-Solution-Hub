# AI Solutions Hub — API Specification

- **Status:** As-built MVP baseline (through lot2); deferred design items are marked explicitly
- **Version:** 1.0.2
- **Updated:** 2026-12-08
- **Requirements:** `SPECIFICATIONS.md` R-04..R-05, R-16, R-20..R-40
- **Design:** `docs/specs/2026-12-07-ai-solutions-hub-design.md`

> Đây là overview contract đã được reconcile với implementation MVP hiện có. Source of truth cho hành vi thật là routes + runtime schemas trong `apps/api` và `packages/contracts`; khi code thay đổi, file này phải được reconcile cùng task.
> Các phần chưa triển khai theo CR-002 được ghi rõ là deferred; không tự sửa intent để hợp pháp hóa implementation sai.

## 1. Topology và Base URL

- Browser chỉ gọi same-origin `/api/*` trên Next.js/Vercel.
- Vercel rewrite `/api/*` tới Fastify API trên Render bằng `API_INTERNAL_ORIGIN`.
- Local development cũng đi qua Next.js rewrite để giữ cùng cookie behavior với production.
- Worker không có public business API; Cron/jobs chạy nội bộ trên Render.

## 2. Authentication

> **CR-004 (2026-12-08): đã duyệt, CHƯA implement.** Spec 2.0.0 bỏ session và toàn bộ `/api/auth/*`; mọi endpoint nghiệp vụ sẽ gọi được không cần xác thực (không còn `401 UNAUTHENTICATED`, `429 RATE_LIMITED` của login). Các dòng "Protected" trong file này mô tả code hiện tại cho tới khi task close-out reconcile.
>
> **Rủi ro sau khi implement:** API công khai trên internet; ai gọi thẳng đều đọc được dữ liệu kèm ghi chú nội bộ, ghi đè đánh giá và chạy `POST /api/sync`. Kiểm tra Origin được giữ nhưng không chặn client không gửi `Origin`. Chi tiết: `SPECIFICATIONS.md` §13 mục 14.

- Database-backed opaque session token trong cookie:
  - `HttpOnly`
  - `Secure` ngoài local HTTP được cấu hình riêng
  - `SameSite=Lax`
  - session hết hạn sau 7 ngày
- Browser dùng cookie; **không dùng Bearer JWT** cho contract hiện tại.
- Mutation phải qua Origin/CSRF checks.
  - As-built (layer-0/task-04): `onRequest` hook trong `apps/api/src/plugins/request-context.ts` — mutation `/api/*` có `Origin` không thuộc allowlist (`NEXT_PUBLIC_APP_URL`, `APP_ORIGIN`, `CORS_ORIGIN` + same-origin) → `403 ORIGIN_DENIED`; không có `Origin` (non-browser client) được phép, cookie vẫn `SameSite=Lax`.
- Chỉ login và session probe được phép unauthenticated. Mọi business endpoint khác bắt buộc session hợp lệ.
- Không có register, user management, RBAC hoặc JWT refresh endpoint.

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
- `204`: logout/change-password/delete thành công, không response body.
- `400`: input/validation không hợp lệ.
- `401`: chưa đăng nhập hoặc session không hợp lệ.
- `404`: resource không tồn tại.
- `409`: sync đang chạy, optimistic version conflict hoặc business conflict.
- `5xx`: lỗi hệ thống đã sanitize.

Common error codes: `UNAUTHENTICATED`, `VALIDATION_ERROR`, `NOT_FOUND`, `SYNC_RUNNING`, `SYNC_NOT_CONFIGURED`, `STATUS_VERSION_CONFLICT`, `ARCHIVED_STATUS_LOCKED`, `PORTFOLIO_INELIGIBLE`, `COMPARE_SIZE_INVALID`, `TAG_GROUP_MISMATCH`, `JOB_FAILED`, `INTERNAL_ERROR`.

Đã implement (layer-0/task-04): `SOLUTION_NOT_FOUND` (404 detail), `ORIGIN_DENIED` (403 CSRF guard), `READY_CHECK_FAILED` (503 `/ready`). Production runtime của API là `tsx` chạy source (`pnpm --filter @aih/api start`, `tsx` là runtime dependency); `@fastify/autoload` nạp `routes.ts|routes.js` và fail-fast khi 0 module.

## 4. Auth Endpoints

### POST `/api/auth/login`

Public. Body:

```json
{
  "username": "admin",
  "password": "<secret>"
}
```

- Verify Argon2id password hash.
- Tạo opaque session, DB chỉ lưu token hash.
- IP throttle được phép; không khóa tài khoản sau nhiều lần sai.
- As-built (CR-002): tối đa 10 lần sai / 15 phút / IP; lần đúng không bị tính. Tối đa 2 lần xác thực chạy đồng thời. Vượt ngưỡng: `429 RATE_LIMITED` + header `Retry-After` (giây).
- IP lấy từ phần tử đầu của `X-Forwarded-For`, không có thì dùng IP kết nối. Giới hạn: bộ đếm trong bộ nhớ (mất khi restart, không chia sẻ giữa instance); gọi thẳng vào API không qua Vercel thì header giả mạo được.
- `200`: trả thông tin an toàn của fixed account; Set-Cookie session.
- `401`: thông tin đăng nhập không hợp lệ, message không tiết lộ username tồn tại hay không.

### POST `/api/auth/logout`

Protected. Revoke session hiện tại và xóa cookie. Trả `204`.

### GET `/api/auth/session`

Public session probe:

- Session hợp lệ: `{data:{authenticated:true,user:{username}}}`.
- Không có/không hợp lệ: `{data:{authenticated:false,user:null}}`, không coi là business authorization success.

### POST `/api/auth/change-password`

Protected. Body:

```json
{
  "currentPassword": "<secret>",
  "newPassword": "<secret>"
}
```

- Bắt buộc `currentPassword` đúng.
- Hash password mới bằng Argon2id.
- Cập nhật hash + revoke toàn bộ sessions trong cùng transaction.
- Trả `204`; client phải login lại.

## 5. Solution Endpoints

### GET `/api/solutions`

Protected. Trả danh sách `ai_solutions` theo filter/search/sort/pagination.

Query parameters:

| Nhóm | Parameters | Quy tắc |
|---|---|---|
| Domain | `domain` | Mã slug (`tourism`, `fnb`, `heritage`…), giá trị động; repeatable/comma-separated theo runtime schema |
| Tech | `techType` | `hybrid` hoặc `software` |
| Tags | `tags` | Slug từ Sheet/custom tags |
| Status | `status` | `new` hoặc `archive` |
| Feasibility | `feasibility` | `pending`, `feasible`, `not_feasible` |
| Scale | `scaleTier` | `small`, `medium`, `large` |
| Shortlist | `shortlisted` | `true` hoặc `false` |
| Search | `search` | Full-text 6 trường OR tag predicate |
| Sort | `sort` | `newest`, `oldest`, `feasible_first` |

- AND giữa các nhóm filter; OR trong cùng nhóm; không có `tagMode`.
- Trường `domain` trong response (list/detail) là mã slug; tên hiển thị lấy từ `GET /api/tags` nhóm `domain` (`SPECIFICATIONS.md` §13 mục 10).
- **As-built (2026-12-08):** slug hoá domain (slug/display_label/alias → slug) diễn ra **lúc ingest** ở `packages/core/src/sheet/parse.ts`; filter list chỉ so **slug** trên cột `domain` (`apps/api/src/modules/solutions/list-query.ts`). `shortlisted=true` lọc theo `is_shortlisted`.
- Danh sách luôn loại `is_archived=true`; không có `includeArchived` và không có chế độ quản trị riêng. Archived chỉ truy cập qua `GET /api/solutions/:id` từ deep-link/Compare.
- Search full-text: `title`, `location`, `hardware`, `software`, `impact`, `internal_note`; tag predicate match `slug`/`display_label`.
- Sort tie-break bắt buộc theo Design §9 để previous/next ổn định.
- Status `new` luôn đứng trước `archive`; `sort` áp dụng trong từng nhóm. `previousId`/`nextId` dùng cùng thứ tự.

### GET `/api/solutions/:id`

Protected. Trả toàn bộ solution detail, sources/images/videos/tags và navigation context.

- Archived vẫn trả detail để deep-link/read/evaluation/Compare.
- Optional query context giữ filter/search/sort cho `previousId`/`nextId`.
- `404` nếu `id` không tồn tại.

### PATCH `/api/solutions/:id/evaluation`

Protected. As-built (CR-002):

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

Bản rút gọn CR-002: đồng bộ một chiều Sheet → DB, chạy ngay trong request, không có worker/cron/outbox/ghi ngược.

### POST `/api/sync`

Protected. Không cần body (nếu gửi `content-type: application/json` thì body không được rỗng).

- `200`: `{data:{syncId,status:"success"|"failed",totalRows,newAdded,updatedRows,restoredRows,errorMessage|null}}`. Đợt thất bại vẫn trả `200` với `status:"failed"`; `success` có thể kèm `errorMessage` liệt kê dòng lỗi (tối đa 20 dòng).
- `401 UNAUTHENTICATED`.
- `409 SYNC_RUNNING`: đã có đợt đang chạy (bản ghi `running` chưa quá 5 phút).
- `503 SYNC_NOT_CONFIGURED`: thiếu `GOOGLE_SERVICE_ACCOUNT_JSON` hoặc `GOOGLE_SHEET_ID`.

Quy tắc: đọc `Solutions!A:W` (scope `spreadsheets.readonly`), dòng 1 là header 23 cột (mẫu: `docs/sheet-template.csv`). UPSERT theo `id`, không ghi `feasibility`, `internal_note`, `is_shortlisted`, `custom_tags`, `evaluated_at`. Bản ghi không còn trong tập hợp lệ được đặt `is_archived=true`. Fetch lỗi, header sai hoặc 0 dòng hợp lệ: `failed`, không ghi/archive. Guard fail-closed (R-14, CR-003): sau khi đã qua kiểm tra 0 dòng hợp lệ, nếu `số dòng lỗi / totalRows` > 30% (`totalRows` không tính header và dòng trống) thì cả đợt `failed`, không UPSERT/archive dòng nào; đúng 30% vẫn chạy bình thường. Đợt bị guard chặn vẫn trả `200` với `status:"failed"`, `errorMessage` nêu tỷ lệ % và tóm tắt dòng lỗi. Dữ liệu được ghi trong một transaction.

### GET `/api/sync/status`

Protected. `200`:

`{data:{status:"idle"|"running"|"success"|"failed", lastSyncAt|null, newAdded, logs:[{id,triggerType,startedAt,finishedAt,status,totalRows,newAdded,updatedRows,restoredRows,errorMessage}]}}`

`status`/`newAdded` lấy từ đợt gần nhất; `lastSyncAt` là `finishedAt` gần nhất; `logs` tối đa 10, mới nhất trước. Bản ghi `running` quá 5 phút hiển thị `failed`.

## 7. Tag Endpoints

### GET `/api/tags`

Protected. Trả tag definitions và solution counts, nhóm theo `group_key`.

Cách đếm (không tính solution archived): nhóm `domain`, `tech_type`, `scale_tier` đếm theo cột cùng tên của solution; nhóm khác đếm theo `tags_json` + `custom_tags`. So khớp slug, `display_label` hoặc alias, không phân biệt hoa thường.

Tag ngoài danh mục (`SPECIFICATIONS.md` §13 mục 11): tag có trong `tags_json`/`custom_tags` của solution chưa archived nhưng không khớp definition nào (mọi nhóm) vẫn được trả. Tag từ `tags_json` vào nhóm `device_tag`, từ `custom_tags` vào `custom_tag`. Mục có dạng `{id:null, groupKey, slug, displayLabel:slug, colorHex:null, sortOrder, isActive:true, aliases:[], count}`; `sortOrder` nối sau definition cuối của nhóm.

### POST `/api/tags`

Protected. Tạo custom tag với `group_key`, `slug`, `display_label`, optional `color_hex`, `sort_order`.

- Unique (`group_key`,`slug`).
- Không tạo tag Sheet/custom cùng nhóm trùng alias đã merge.

### PATCH `/api/tags/:id`

Protected. Cập nhật `display_label`, `color_hex`, `sort_order`, `is_active`.

- Không đổi `slug` khi đổi label.
- `is_active=false` chỉ ẩn khỏi filter picker, không xóa tag khỏi solutions.

### POST `/api/tags/merge`

Protected. Body:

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

Protected. Body:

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

Protected. Body gồm `solution_ids` 2–3 và `format=pdf|excel`.

- `202`: tạo `export_jobs` job.
- Archived được export Compare; job failure không tạo success result giả.

## 9. Portfolio Endpoints

### POST `/api/portfolio/export`

Protected. Body:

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

Protected. Trả export history, hỗ trợ pagination.

### GET `/api/portfolio/exports/:id`

Protected. Trả metadata và trạng thái file/export job liên quan nếu có.

### GET `/api/portfolio/exports/:id/download`

Protected. Tải file từ Storage hoặc chuyển hướng tới signed URL có thời hạn; không lộ service-role credentials.

### DELETE `/api/portfolio/exports/:id`

Protected. Xóa file export + metadata theo transaction/compensation phù hợp; không xóa solution gốc. Trả `204`.

## 10. Phase 4 Contract Boundary

Các add-ons ở R-41 (evaluation history, detailed sync logs, URL checks, filtered Excel, dashboard, backup/restore, optional Gemini) phải được bổ sung contract tại checkpoint Phase 4 trước implementation tương ứng. Không suy ra endpoint từ template generic.

## 11. Security và External Integrations

- Session cookie chỉ gửi qua channel đã cấu hình an toàn; không lưu token/password trong localStorage.
- Google Service Account và Supabase service-role key chỉ tồn tại server-side.
- App/Worker chỉ ghi Google Sheet columns E/V/W.
- External media/source URLs được validate scheme; URL-check Phase 4 phải chống SSRF và không tự xóa nguồn.
- Notification: mỗi `(digest_date, solution_id, channel)` có delivery row riêng; retry chỉ channel `failed|pending`; `ai_solutions.notified_at` chỉ set khi cả Telegram và Email đều `sent` (khớp `docs/ERD.md §11`).
- Logs/telemetry không chứa password, session token, Service Account JSON, database URL hoặc notification secrets.
