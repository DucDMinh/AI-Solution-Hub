# AI Solutions Hub — Logical ERD

- **Status:** Design baseline for initial build
- **Version:** 1.0.4
- **Updated:** 2026-12-09
- **Database target:** Supabase PostgreSQL + Drizzle ORM
- **Requirements:** `SPECIFICATIONS.md` R-08..R-19, R-32..R-36, R-41, R-43

> Đây là logical schema đã chốt, chưa phải DDL as-built. Source of truth sau implementation là versioned migrations + Drizzle schema trong `packages/db`; file này phải được reconcile khi schema thật thay đổi. Không sửa migration đã apply và không dùng `db push`/`migrate reset` cho staging/production.

## 1. Entity Overview

| Entity | Mục đích | Quan hệ chính |
|---|---|---|
| `app_users` | Còn trong DB, không dùng (CR-004) | 1 — N `auth_sessions` |
| `auth_sessions` | Còn trong DB, không dùng (CR-004) | N — 1 `app_users` |
| `ai_solutions` | Solution từ Sheet + dữ liệu nội bộ | 1 — N status history/outbox/deliveries |
| `tag_definitions` | Dynamic tag metadata + aliases | Gắn gián tiếp qua slug arrays |
| `sync_logs` | Lịch sử từng lần sync | Độc lập; row details ở Phase 4 |
| `news_pricing_rows` | Bảng giá/deal của mục Tin tức (CR-023) | Độc lập; thay thế toàn bộ mỗi lần sync |
| `news_sync_results` | Kết quả đồng bộ Tin tức theo từng lượt (CR-023) | 1 — 1 `sync_logs` (cascade) |
| `news_clusters` | Cụm tin của Tin tức, tab `Cum Tin Tong Hop` (CR-035) | Độc lập; thay thế toàn bộ mỗi lần sync |
| `news_deals` | Deal chi tiết của Tin tức, tab `Deal Giam Gia Chi Tiet` (CR-035) | N — 1 `news_clusters` (cascade) |
| `status_outbox` | App-originated status changes | N — 1 `ai_solutions` |
| `status_history` | Lịch sử status từ App/Sheet | N — 1 `ai_solutions` |
| `export_jobs` | Background export jobs | Có thể tạo `portfolio_exports` |
| `portfolio_exports` | Config + metadata export bất biến | Tham chiếu ordered solution IDs |
| `notification_deliveries` | Hàng chờ lịch sử CR-059 (migration 0008) | N — 1 `ai_solutions` |
| `telegram_subscribers` | Người đăng ký bot Telegram | 1 — N lĩnh vực và lượt gửi |
| `telegram_subscriber_domains` | Lĩnh vực mỗi người đăng ký chọn | N — 1 `telegram_subscribers` |
| `telegram_deliveries` | Lượt gửi theo chat và giải pháp | N — 1 `telegram_subscribers`, N — 1 `ai_solutions` |

Không có bảng roles/permissions hoặc user ownership: hệ thống không có tài khoản hay xác thực.

## 2. `app_users`

> **Không dùng (CR-004).** Bảng còn trong DB (migration `0001_auth`) cùng dữ liệu cũ, nhưng app không đọc/ghi. Không xoá schema, vì `db:generate` sẽ sinh `DROP TABLE`. Mô tả dưới đây giữ để truy vết.

| Field | Type đề xuất | Rules |
|---|---|---|
| `id` | UUID/identity PK | Một fixed account |
| `username` | VARCHAR unique | Không public register |
| `password_hash` | TEXT | Argon2id, không plaintext |
| `password_updated_at` | TIMESTAMPTZ | Cập nhật khi đổi password |
| `created_at` | TIMESTAMPTZ | Required |

Trước CR-004 record được bootstrap từ `ADMIN_USERNAME`/`ADMIN_PASSWORD`; hiện không còn bootstrap.

## 3. `auth_sessions`

> **Không dùng (CR-004).** Bảng còn trong DB (migration `0001_auth`) cùng dữ liệu cũ, nhưng app không đọc/ghi. Không xoá schema, vì `db:generate` sẽ sinh `DROP TABLE`. Mô tả dưới đây giữ để truy vết.

| Field | Type đề xuất | Rules |
|---|---|---|
| `id` | UUID/identity PK | |
| `user_id` | FK → `app_users.id` | Required |
| `token_hash` | VARCHAR/TEXT unique | Hash của opaque token, không lưu raw token |
| `created_at` | TIMESTAMPTZ | Required |
| `expires_at` | TIMESTAMPTZ | 7 ngày theo design |
| `last_seen_at` | TIMESTAMPTZ nullable | Cập nhật theo chính sách request |
| `revoked_at` | TIMESTAMPTZ nullable | Logout/change-password |

Indexes: unique `token_hash`; (`user_id`, `revoked_at`, `expires_at`) cho revocation/session lookup.

## 4. `ai_solutions`

| Field | Type đề xuất | Nguồn/rules |
|---|---|---|
| `id` | VARCHAR(120) PK | Google Sheet A; unique slug |
| `title` | TEXT NOT NULL | Giá trị hiển thị của ô Sheet B |
| `domain` | VARCHAR(64) | Sheet C; lưu mã slug, label ở `tag_definitions` nhóm `domain` |
| `tech_type` | VARCHAR(32) | `hybrid|software` |
| `status` | VARCHAR(16) | `new|archive`, sync hai chiều |
| `scrolled_at` | TIMESTAMPTZ nullable | Không còn dùng từ CR-067 (trước đó là dấu đã lướt qua của CR-064). Giữ cột và dữ liệu cũ; ứng dụng không đọc, không ghi. |
| `status_updated_at` | TIMESTAMPTZ nullable | Chuẩn hóa UTC cho LWW |
| `status_updated_by` | VARCHAR(16) nullable | `app|sheet` |
| `status_version` | INTEGER default 1 | Optimistic lock, tăng khi App đổi status |
| `added_date` | DATE | Sheet F |
| `deploy_year` | TEXT nullable | Giá trị hiển thị của ô Sheet G, ô rỗng lưu NULL |
| `location` | TEXT NOT NULL | Giá trị hiển thị của ô Sheet H |
| `summary` | TEXT | Sheet I |
| `hardware` | TEXT nullable | Required trên Sheet chỉ với hybrid |
| `software` | TEXT | Sheet K |
| `reason` | TEXT | Sheet L |
| `impact` | TEXT | Sheet M |
| `metrics_raw` | TEXT nullable | Giá trị hiển thị của ô Sheet N, có thể là chuỗi rỗng |
| `metrics_json` | JSONB NOT NULL DEFAULT `[]` | Danh sách từ Sheet N, tách theo dấu gạch đứng, cắt khoảng trắng và bỏ mục rỗng |
| `sources_json` | JSONB | Parsed `{name,url}` từ Sheet O |
| `operation_details` | TEXT | Sheet P |
| `images_json` | JSONB | URL array từ Sheet Q |
| `auto_cover_url` | TEXT nullable | URL ảnh bìa tự lấy từ metadata nguồn (CR-069 Phase 2, migration 0012); không ghi đè `images_json`, không ghi ngược Sheet; chỉ đọc ở truy vấn dữ liệu đầy đủ, ngoài `LIST_INDEX_COLUMNS`; ảnh Sheet luôn thắng khi hiển thị |
| `auto_cover_attempted_at` | TIMESTAMPTZ nullable | Mốc thử nguồn gần nhất (claim nguyên tử, khoảng nghỉ tối thiểu 24 giờ); không backfill |
| `auto_cover_cursor` | INTEGER nullable | Vị trí nguồn tiếp theo khi hết ngân sách giữa danh sách; reset khi `sources_json` đổi |
| `auto_cover_sources_key` | TEXT nullable | Fingerprint `md5(sources_json::text)` để phát hiện nguồn đổi và không nhận kết quả cũ |
| `videos_json` | JSONB | URL array từ Sheet R |
| `tags_json` | JSONB | Sheet tag slug array |
| `scale_tier` | VARCHAR(16) nullable | `small|medium|large` |
| `sheet_updated_at` | TIMESTAMPTZ/VARCHAR | Normalize nếu parse ổn định; giữ raw khi cần |
| `feasibility` | VARCHAR(20) | Internal: `pending|feasible|not_feasible` |
| `internal_note` | TEXT | Internal; bắt buộc lý do khi not_feasible |
| `is_shortlisted` | BOOLEAN default false | Internal, bảo toàn khi sync |
| `is_liked` | BOOLEAN NOT NULL DEFAULT false | Trạng thái Thích dùng chung, bảo toàn khi sync |
| `is_read` | BOOLEAN NOT NULL DEFAULT false | Trạng thái Đã đọc dùng chung, bảo toàn khi sync |
| `read_at` | TIMESTAMPTZ nullable, không default | Thời điểm chuyển sang Đã đọc (CR-061), ghi bởi PATCH evaluation; bỏ đọc thì NULL; bảo toàn khi sync; bài đọc trước migration 0010 giữ NULL (không backfill) |
| `custom_tags` | JSONB | Custom tag slug array |
| `evaluated_at` | TIMESTAMPTZ nullable | Lần lưu evaluation gần nhất |
| `synced_at` | TIMESTAMPTZ | Lần sync gần nhất |
| `notified_at` | TIMESTAMPTZ nullable | Với CR-060, được ghi khi còn ít nhất một lượt gửi `sent` và không còn lượt `pending`, `sending` hoặc `failed`. |
| `is_archived` | BOOLEAN default false | Technical archive khi mất khỏi Sheet |

### Invariants

- Migration `packages/db/drizzle/0004_descriptive_sheet_text.sql` nới kiểu của `title`, `deploy_year` và `location` lên TEXT, rồi thêm `metrics_raw`. Bản ghi cũ có `metrics_raw` là NULL. API tiếp tục đọc danh sách từ `metrics_json` cho cả bản ghi cũ và mới. Schema Drizzle nằm tại `packages/db/src/schema/solutions.ts`.

- Sync không ghi đè `feasibility`, `internal_note`, `is_shortlisted`, `is_liked`, `is_read`, `read_at`, `custom_tags`.
- Migration `packages/db/drizzle/0010_solution_read_at.sql` chỉ `ADD COLUMN read_at` (không DEFAULT, không backfill, không DROP). Bài đã `is_read=true` trước đó có `read_at IS NULL`.
- Migration `packages/db/drizzle/0012_auto_cover_source_image.sql` (CR-069 Phase 2) chỉ `ADD COLUMN` 4 cột `auto_cover_*` trên `ai_solutions` và `auto_cover_warnings` trên `sync_logs`; không DROP, không backfill, không sửa migration cũ. Sync UPSERT vẫn chỉ cập nhật `SOURCE_COLUMNS`, nên không ghi đè `auto_cover_*`; `auto_cover_url` và các cột hỗ trợ nằm ngoài chỉ mục nhẹ.
- `is_archived=true`: ẩn khỏi main list, khóa status, vẫn xem/evaluate/shortlist/tag; cấm Portfolio mới.
- `status` và `is_archived` là hai khái niệm độc lập.
- CR-060 gửi các bài có hàng chờ đến hạn trong `telegram_deliveries`. Hàng chờ được tạo cho `id` mới của đợt đồng bộ và người đăng ký có lĩnh vực phù hợp.

### Query indexes tối thiểu

- (`is_archived`, `status`) cho main groups.
- `feasibility`, `scale_tier`, `is_shortlisted`, `tech_type`, `domain` cho filters.
- (`is_archived`, `feasibility`) cho Portfolio eligibility.
- `sheet_updated_at`, `added_date`, `id` hỗ trợ sort/tie-break.
- Index (`notified_at`, `is_archived`) có từ migration 0002; CR-059 không chọn bài theo index này.
- Full-text/trigram index strategy cho 6 trường + tag predicate được quyết trong migration task, phải test query plan trên dữ liệu thật.

## 5. `tag_definitions`

| Field | Type đề xuất | Rules |
|---|---|---|
| `id` | UUID/identity PK | |
| `group_key` | VARCHAR(64) | `domain`, `tech_type`, `device_tag`, `scale_tier`, `custom_tag` |
| `slug` | VARCHAR(120) | Stable identifier |
| `display_label` | VARCHAR(255) | Đổi label không đổi slug |
| `color_hex` | VARCHAR(7) nullable | Badge color |
| `sort_order` | INTEGER default 0 | UI ordering |
| `is_active` | BOOLEAN default true | false chỉ ẩn khỏi filter picker |
| `aliases` | JSONB default `[]` | Old slugs sau merge |

Constraints/indexes:

- Unique (`group_key`,`slug`).
- Index `group_key`,`sort_order`,`is_active` cho picker/counts.
- Merge chỉ trong cùng `group_key`; aliases phải được kiểm khi sync để không tái tạo duplicate tag.
- `tags_json` và `custom_tags` trên solutions lưu slug arrays; không tạo implicit cross-group merge.

## 6. `sync_logs`

| Field | Type đề xuất | Rules |
|---|---|---|
| `id` | UUID/identity PK | |
| `trigger_type` | VARCHAR(16) | `cron|manual` |
| `started_at` | TIMESTAMPTZ | Required |
| `finished_at` | TIMESTAMPTZ nullable | |
| `status` | VARCHAR(16) | `running|success|failed` |
| `total_rows` | INTEGER default 0 | |
| `new_added` | INTEGER default 0 | |
| `updated_rows` | INTEGER default 0 | |
| `restored_rows` | INTEGER default 0 | |
| `error_message` | TEXT nullable | Sanitized aggregate error |
| `auto_cover_warnings` | INTEGER NOT NULL DEFAULT 0 | Tổng số cảnh báo nội bộ của tác vụ lấy ảnh nguồn (CR-069 Phase 2); không đưa vào `error_message` hay DTO trạng thái sync |

Index (`started_at DESC`) cho 10 logs gần nhất. Row-level validation details thuộc Phase 4.

Đã implement: migration `0003_sync_logs` (`id` serial). Bản rút gọn CR-002 chỉ ghi `trigger_type=manual`; bản ghi `running` quá 5 phút bị coi là `failed`; dòng lỗi được tóm tắt trong `error_message`. `status_outbox` và `status_history` chưa tạo.

## 6.1 `news_pricing_rows` (CR-023, R-43)

Dữ liệu mục Tin tức lấy từ spreadsheet riêng. Sheet không có ID ổn định nên không UPSERT/archive: mỗi lần đồng bộ thay thế toàn bộ theo nhóm (`DELETE` theo `group_key` rồi `INSERT` lần lượt) cho cả hai nhóm trong một transaction. Migration `0005_news_pricing` (chỉ `CREATE TABLE`, không `DROP/ALTER` bảng cũ, không backfill nên không thuộc `HIGH_RISK_MIGRATION`); schema Drizzle: `packages/db/src/schema/news.ts`.

| Field | Type | Rules |
|---|---|---|
| `id` | SERIAL PK | |
| `group_key` | VARCHAR(16) | `image|chat` (CHECK `news_pricing_rows_group_key_check`) |
| `position` | INTEGER | Số dòng thật trên Sheet (dòng 1 là header); giữ thứ tự Sheet |
| `updated_on` | DATE | Ngày cập nhật của dòng (đọc ra bằng `to_char` để không lệch múi giờ) |
| `provider` | TEXT | Nhà cung cấp / Nền tảng / Gói |
| `model` | TEXT | Model / Phạm vi |
| `kind` | TEXT | Loại |
| `price_main` | TEXT | Giá chính, text nguyên văn (số chuẩn hóa hoặc `N/A`) |
| `price_secondary` | TEXT nullable | Giá Output (chỉ nhóm `chat`); `null` ở nhóm `image` |
| `cost_estimate` | TEXT nullable | Chi phí dự tính |
| `offer` | TEXT default `''` | Ưu đãi / Giảm giá |
| `note` | TEXT default `''` | Điều kiện, lưu ý, rủi ro |
| `source` | TEXT default `''` | Nguồn |
| `source_url` | TEXT nullable | URL `http(s)` của ô Nguồn (migration `0006_news_clusters_deals`, CR-035); `null` khi không có link. Dòng cũ trước 0006 là `null` |
| `synced_at` | TIMESTAMPTZ default `now()` | Mốc ghi |

`UNIQUE(group_key, position)` (`news_pricing_rows_group_position_unique`). Giá lưu text để giữ `N/A` và không sai số; web định dạng khi hiển thị.

## 6.2 `news_sync_results` (CR-023)

| Field | Type | Rules |
|---|---|---|
| `sync_id` | INTEGER PK, FK → `sync_logs.id` | `ON DELETE CASCADE`; ghi bằng UPSERT theo `sync_id` |
| `status` | VARCHAR(16) | `success|failed` |
| `total_rows` | INTEGER default 0 | Số dòng dữ liệu (không tính header, dòng trống, dòng `Tổng cộng`) |
| `imported_rows` | INTEGER default 0 | Số dòng đã ghi; `0` khi `failed` |
| `error_message` | TEXT nullable | Tóm tắt dòng lỗi hoặc lý do `failed` (lý do `failed` được cắt tối đa 1000 ký tự) |

**Không thêm cột vào `sync_logs`** và `finishRun` không ghi gì về Tin tức. Lý do: Render không tự chạy migration; code chạy trước migration 0005 thì Solutions vẫn đồng bộ, chỉ phần Tin tức báo lỗi, và `readSyncStatus` bắt `42P01` (bảng chưa có) để coi như chưa có kết quả Tin tức. Áp migration `0005` lên DB trước khi deploy để `GET /api/news` không trả `500`.

## 6.3 `news_clusters` (CR-035, R-47)

Cụm tin từ tab `Cum Tin Tong Hop` (`A:G`). Migration `0006_news_clusters_deals` chỉ `CREATE TABLE` (không `DROP`/`ALTER` bảng cũ, không backfill), `HIGH_RISK_MIGRATION: không`. Thay thế toàn bộ mỗi lần sync: `DELETE` rồi `INSERT` cùng transaction với `news_deals`. Schema Drizzle: `packages/db/src/schema/news.ts`.

| Field | Type | Rules |
|---|---|---|
| `id` | SERIAL PK | Cấp khi ghi; deal trỏ tới bằng `cluster_id` |
| `cluster_key` | TEXT | Khóa khớp: mã đã bỏ dấu, chữ thường, gộp khoảng trắng (`clusterKeyOf`). UNIQUE (`news_clusters_cluster_key_unique`) |
| `code` | TEXT | Mã cụm nguyên văn, ví dụ `Cum tin #1` |
| `position` | INTEGER | Số dòng thật trên tab (dòng 1 là header). UNIQUE (`news_clusters_position_unique`) |
| `updated_on` | DATE | Ngày cập nhật (đọc ra bằng `to_char` trong SQL) |
| `title` | TEXT | Tiêu đề cụm |
| `image_summary` | TEXT default `''` | Tổng quan Anh API |
| `chat_summary` | TEXT default `''` | Tổng quan Chat & Sub |
| `digest` | TEXT default `''` | Bài tổng hợp chi tiết được đồng bộ từ Sheet. Tab Cụm tin ẩn trường này kể từ CR-048. |
| `synced_at` | TIMESTAMPTZ default `now()` | Mốc ghi; `GET /api/news/clusters` lấy `max(synced_at)` làm `lastSyncedAt` |

Không có cột đếm deal: số deal hiển thị là số deal thực có trong `news_deals`.

## 6.4 `news_deals` (CR-035, R-47)

Deal chi tiết từ tab `Deal Giam Gia Chi Tiet` (`A:K`), mỗi deal thuộc một cụm. Xóa cụm kéo theo deal (`ON DELETE CASCADE`). Deal có mã cụm không khớp cụm nào thì không ghi (báo trong `errorMessage`).

| Field | Type | Rules |
|---|---|---|
| `id` | SERIAL PK | |
| `cluster_id` | INTEGER NOT NULL | FK → `news_clusters.id`, `ON DELETE CASCADE`; index `news_deals_cluster_id_idx` |
| `position` | INTEGER | Số dòng thật trên tab. UNIQUE toàn bảng (`news_deals_position_unique`) vì mọi deal cùng một tab |
| `updated_on` | DATE | Ngày cập nhật của dòng |
| `group_key` | VARCHAR(16) | `image|chat` (CHECK `news_deals_group_key_check`); cột `Nhom` `Anh (API)` → `image`, `Chat & Sub` → `chat` |
| `provider` | TEXT | Nhà cung cấp |
| `name` | TEXT | Tên deal / chương trình |
| `original_price` | TEXT default `''` | Giá gốc, chữ hiển thị nguyên văn (`formattedValue`) |
| `deal_price` | TEXT default `''` | Giá sau giảm / ưu đãi, chữ hiển thị |
| `saving` | TEXT default `''` | % tiết kiệm, chữ hiển thị (ví dụ `50.0%`) |
| `how_to` | TEXT default `''` | Chi tiết giảm giá và cách nhận |
| `conditions` | TEXT default `''` | Điều kiện và hạn dùng |
| `link_label` | TEXT default `''` | Nhãn của `Link Deal` |
| `link_url` | TEXT nullable | URL `http(s)` của `Link Deal`; `null` khi không có link hợp lệ |
| `synced_at` | TIMESTAMPTZ default `now()` | |

## 7. `status_outbox`

| Field | Type đề xuất | Rules |
|---|---|---|
| `id` | UUID/identity PK | |
| `solution_id` | FK → `ai_solutions.id` | Required |
| `new_status` | VARCHAR(16) | `new|archive` |
| `status_updated_at` | TIMESTAMPTZ | App write timestamp |
| `status_version` | INTEGER | Version được push |
| `retry_count` | INTEGER default 0 | Retry metadata |
| `state` | VARCHAR(16) | `pending|completed|failed|cancelled` |
| `last_error` | TEXT nullable | Sanitized Sheets error |
| `next_retry_at` | TIMESTAMPTZ nullable | Backoff scheduling |
| `created_at` / `updated_at` | TIMESTAMPTZ | Operational audit |

- Không có enum `skipped`; missing Sheet → `cancelled`.
- Index (`state`,`next_retry_at`) cho worker polling.
- Unique active event strategy cho (`solution_id`,`status_version`) được enforce trong implementation để tránh duplicate processing.
- Chỉ App-originated changes tạo Outbox; Sheet changes chỉ tạo history.

## 8. `status_history`

| Field | Type đề xuất | Rules |
|---|---|---|
| `id` | UUID/identity PK | |
| `solution_id` | FK → `ai_solutions.id` | Required |
| `old_status` | VARCHAR(16) nullable | Cho phép initial transition |
| `new_status` | VARCHAR(16) | `new|archive` |
| `changed_at` | TIMESTAMPTZ | Normalize UTC |
| `source` | VARCHAR(16) | `app|sheet` |

Index (`solution_id`,`changed_at DESC`). Chỉ ghi khi status thực sự thay đổi.

## 9. `export_jobs`

| Field | Type đề xuất | Rules |
|---|---|---|
| `id` | UUID/identity PK | |
| `kind` | VARCHAR(32) | `portfolio`, `solution_excel` |
| `payload_json` | JSONB | Validated export config |
| `state` | VARCHAR(16) | `queued|running|success|failed` |
| `retry_count` | INTEGER default 0 | |
| `error_message` | TEXT nullable | Sanitized |
| `result_export_id` | UUID nullable | Link `portfolio_exports` khi phù hợp |
| `created_at` | TIMESTAMPTZ | |
| `started_at` / `finished_at` | TIMESTAMPTZ nullable | |

Index (`state`,`created_at`) cho worker. Retry tạo file mới, không overwrite successful export.

## 10. `portfolio_exports`

| Field | Type đề xuất | Rules |
|---|---|---|
| `id` | UUID/identity PK | |
| `portfolio_title` | TEXT | Required |
| `creator_info` | TEXT | Required |
| `introduction` | TEXT | Optional/empty theo validation |
| `solution_ids` | JSONB | Ordered ID list, không giới hạn số lượng |
| `format` | VARCHAR(8) | `pdf|html|md` |
| `include_images` | BOOLEAN | User option |
| `include_summary_table` | BOOLEAN | User option |
| `include_notes` | BOOLEAN default false | Default false ở DB/API/UI |
| `storage_path` | TEXT | File trên Supabase Storage |
| `created_at` | TIMESTAMPTZ | Export timestamp |

- Backend kiểm tra tại export time: mọi solution `feasible` + active.
- Export file/config là snapshot bất biến; không update khi solution đổi.
- Delete export không cascade/delete `ai_solutions`.
- `solution_ids` là ordered snapshot references, không phải FK cascade; file đã xuất là bằng chứng nội dung tại thời điểm export.

## 11. `notification_deliveries`

Migration `0008_notification_deliveries` (CR-059) giữ cấu trúc dưới đây. Từ CR-060, luồng Telegram sử dụng `telegram_deliveries` ở §14.

| Field | Type | Rules |
|---|---|---|
| `id` | serial PK | Cũng là thứ tự gửi |
| `solution_id` | VARCHAR(120) FK → `ai_solutions.id` | Required, ON DELETE CASCADE |
| `channel` | VARCHAR(16) | `telegram` (Email hoãn, chờ OPEN-01) |
| `state` | VARCHAR(16) default `pending` | `pending|sending|sent|failed|cancelled` |
| `retry_count` | INTEGER default 0 | Không giới hạn |
| `last_error` | TEXT nullable | Đã lọc secret |
| `sync_log_id` | INTEGER nullable | Đợt đồng bộ đưa vào hàng chờ, không FK |
| `claimed_at` | TIMESTAMPTZ nullable | Quyền sở hữu của lượt gửi, hết hạn sau 5 phút |
| `sent_at` | TIMESTAMPTZ nullable | Per-channel success |
| `created_at` / `updated_at` | TIMESTAMPTZ | Operational audit |

- Unique (`solution_id`,`channel`).
- Index (`channel`,`state`).
- (Lịch sử CR-059, nay không còn được ghi) Gửi lại `pending`, `failed` và `sending` quá hạn; không resend channel đã `sent`. Bài bị archive trước khi gửi thì `cancelled`.
- (Lịch sử CR-059) `ai_solutions.notified_at` set khi mọi dòng của solution đều `sent`. Từ CR-060 quy tắc `notified_at` theo §14.

## 12. Phase 4 Logical Additions

Các bảng sau được tạo ở Phase 4 nếu implementation cần, với migration riêng và review tại checkpoint:

- `evaluation_history`: feasibility/note old/new + changed_at/source.
- `sync_row_errors`: sync_log_id, sheet row reference, field errors; không lưu secrets.
- `source_url_checks`: solution/source URL, checked_at, result/status, warning only.
- `backup_history`: DB + Storage artifact paths, started/finished, status, retention/expiry, restore verification metadata.

Không tạo Gemini-related persistence ngoài nhu cầu thực tế khi chưa được Product Owner xác nhận.

## 13. Migration và Data Safety

- Mọi schema change dùng versioned migration qua `pnpm run db:migrate` trên môi trường được phép.
- `DATABASE_URL_STAGING` và `DATABASE_URL_PROD` bắt buộc khác nhau; không sync data staging → production.
- Cấm `db push`, `migrate reset`, seed/reset hoặc clone data giữa môi trường cho staging/prod.
- Destructive changes (`DROP`, đổi type, `SET NOT NULL`, unique/FK trên data cũ, enum phá hoại, bulk backfill) phải gắn `HIGH_RISK_MIGRATION`, kiểm staging và có rollback plan trước khi xem xét production.
- Fresh migration test + upgrade migration test chạy trên DB riêng trước close-out schema tasks.

## 14. Đăng ký thông báo Telegram

Migration `0009_telegram_subscriptions` (CR-060) thêm ba bảng.

| Bảng | Cột | Ràng buộc |
|---|---|---|
| `telegram_subscribers` | `chat_id` BIGINT, `all_domains` BOOLEAN, `created_at` / `updated_at` TIMESTAMPTZ | `chat_id` là PK. `all_domains` mặc định `true`, hai mốc thời gian mặc định `now()`. Tất cả NOT NULL. |
| `telegram_subscriber_domains` | `chat_id` BIGINT, `domain_slug` VARCHAR(120) | PK (`chat_id`, `domain_slug`), FK `chat_id` → `telegram_subscribers.chat_id` với ON DELETE CASCADE. |
| `telegram_deliveries` | `id` SERIAL, `chat_id` BIGINT, `solution_id` VARCHAR(120), `state` VARCHAR(16), `retry_count` INTEGER, `created_at` / `updated_at` TIMESTAMPTZ | `id` là PK. `state` mặc định `pending`, `retry_count` mặc định `0`, hai mốc thời gian mặc định `now()`. Tất cả NOT NULL. |
| `telegram_deliveries` | `last_error` TEXT, `sync_log_id` INTEGER, `claimed_at` / `sent_at` TIMESTAMPTZ | Nullable. `sync_log_id` lưu mã đợt đồng bộ, không có FK. |

`telegram_deliveries` có FK `chat_id` → `telegram_subscribers.chat_id` và `solution_id` → `ai_solutions.id`, đều ON DELETE CASCADE. Unique (`chat_id`, `solution_id`), index (`state`, `chat_id`) và index (`solution_id`).

API claim các lượt chờ theo chat bằng `FOR NO KEY UPDATE SKIP LOCKED` trên đăng ký. `claimed_at` xác định lượt sở hữu trong 5 phút và được đối chiếu khi ghi kết quả. Hàng chờ chưa gửi hết hạn sau 7 ngày. Dòng `sent` và `cancelled` được dọn sau 30 ngày, sau bước cập nhật `notified_at`.
