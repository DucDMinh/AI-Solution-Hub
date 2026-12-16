# Design: AI Solutions Hub

- **Date:** 2026-12-07
- **Status:** Architecture Baseline Approved; Visual/UI Design Pending External Reference
- **Canonical requirements:** `SPECIFICATIONS.md` v1.0.1, R-01..R-42; `docs/BRD.md` v1.1
- **Project config:** `.context/project-config.md`
- **Architecture diagram:** `docs/diagrams/ai-solutions-hub-architecture.html`
- **Diagram source:** `.context/arch/ai-solutions-hub.architecture.json`

> **CR-004 (2026-12-08): đã bỏ hoàn toàn đăng nhập.** Các phần đánh dấu `[ĐÃ BỎ — CR-004]` chỉ giữ để truy vết, không còn mô tả hệ thống. Hiện tại: không có `/api/auth/*`, cookie hay phiên; web và API công khai; `/login`, `/account` redirect 307 về `/`. Rủi ro: `SPECIFICATIONS.md` §13 mục 14, `docs/PERMISSION.md`. Diagram có thể còn vẽ phần auth.

## 1. Overview

AI Solutions Hub là web app nội bộ (truy cập mở, không tài khoản, CR-004), tập trung dữ liệu giải pháp AI từ Google Sheets vào PostgreSQL, hỗ trợ tra cứu, đánh giá khả thi, so sánh và xuất Portfolio. Hệ thống giữ dữ liệu nội bộ khi sync, đồng bộ `status` hai chiều bằng Transactional Outbox + LWW và gửi thông báo bài mới qua Telegram sau mỗi đợt đồng bộ (CR-059; Email hoãn).

Thiết kế chọn **modular monorepo** để dùng chung contracts/domain logic giữa Next.js frontend, Fastify API và Node Worker, nhưng vẫn tách runtime web/API/background jobs rõ ràng.

## 2. Problem Statement

Dữ liệu giải pháp trên Sheet khó tra cứu đa chiều và dễ làm mất đánh giá nội bộ nếu đồng bộ trực tiếp không có quy tắc. Hệ thống cần:

- UPSERT theo `id`, chịu được row lỗi và bản ghi mất/xuất hiện lại.
- Đồng bộ `status` hai chiều không vòng lặp, không mất thay đổi khi API lỗi hoặc có concurrent writes.
- Bảo toàn `feasibility`, `internal_note`, `is_shortlisted`, `custom_tags`.
- Hỗ trợ search/filter/sort nhất quán và deep-link chi tiết.
- Export file bất biến, notification không gửi trùng khi chỉ một channel lỗi.
- Vận hành đơn giản, không tự thêm RBAC, SLA/KPI hoặc microservices.

## 3. Approach và Trade-offs

### Chọn: Modular monorepo

- `apps/web`: Next.js trên Vercel.
- `apps/api`: Fastify API trên Render.
- `apps/worker`: Node Worker trên Render.
- `packages/db`: Drizzle schema, migrations, transaction helpers.
- `packages/contracts`: shared TypeScript types + runtime schemas.
- `packages/core`: parser, sync, filter/search, evaluation, Portfolio và notification rules.

**Lý do:** phù hợp quyết định API + Worker trên Render; chia sẻ types/domain logic; giảm contract drift; vẫn tách process cho long-running jobs.

**Trade-off:** cần vận hành Vercel + hai Render services và giữ CI monorepo có thứ tự. Không chọn Next.js fullstack vì khác topology API Render đã duyệt; không chọn ba repo vì tăng coordination không cần thiết.

## 4. Quyết định đã chốt

| Nhóm | Quyết định |
|---|---|
| Git | `staging`; cấm push `main`; commit sau PASS, không auto-push |
| Stack | pnpm monorepo, `source_roots=[apps, packages]` |
| DB | Supabase PostgreSQL + Drizzle; versioned migrations; staging/prod env khác nhau |
| API/Worker | Fastify + Node Worker trên Render; Playwright cho PDF |
| Frontend | Next.js + Tailwind + shadcn/ui; thêm dependency chỉ khi có lý do |
| Auth | Web và API nghiệp vụ mở (CR-004). Cron và webhook Telegram xác thực qua header riêng. |
| API contract | Typed JSON `{data}` / `{error}`; pagination thống nhất; Vercel proxy `/api/*` |
| Search | Full-text 6 trường BRD OR tag `slug`/`display_label` predicate |
| Outbox | Chỉ enum `cancelled`; timestamp naive theo UTC+7, normalize UTC; hòa giữ DB |
| Cron | Advisory lock; catch-up một slot gần nhất trong 24h |
| Notification | Telegram Bot API; hàng chờ và retry theo chat đăng ký |
| Monitoring | Bật OTel, service `ai-solutions-hub`, env `production` |
| Scalability | Off; không tự thêm SLA/KPI |

**Quyết định mở duy nhất:** Email provider, recipients và secrets phải được chốt trước Phase 3. Không block thiết kế Phase 1–2 nhưng block implementation notification Email ở Phase 3.

## 5. Architecture

[Architecture diagram](../diagrams/ai-solutions-hub-architecture.html)

### 5.1 Runtime topology

1. **Vercel / Next.js**
   - Frontend gọi same-origin `/api/*`.
   - Vercel rewrite tới Fastify trên Render để giữ same-origin; không dùng cookie.
   - Không gọi trực tiếp DB, Storage hoặc Google Sheets từ browser.

2. **Render / Fastify API**
   - Stateless request handlers.
   - Origin check cho mutation → runtime validation → domain service → typed response.
   - Enqueue long-running jobs vào DB; không render PDF/backup trong request.

3. **Render / Node Worker**
   - Cron 08:15/14:15/20:15 `Asia/Ho_Chi_Minh`.
   - Manual sync, Outbox, notification, export, URL check, backup/restore.
   - Advisory lock và persistent job state để idempotent sau restart.

4. **Supabase**
   - PostgreSQL là system of record cho business data, jobs và deliveries.
   - Storage giữ Portfolio exports và backup artifacts; không overwrite export cũ.

### 5.2 Diagram receipt

- Archify validation: **9/9 checks PASS**, showcase composition **0 errors / 0 warnings**.
- Automated browser visual-check: PASS các viewport/theme đã chạy.
- Candidate SHA-256: `d1115aa58984c264b5e60276e8c57df5bbffad28776c4440698e3b3f1764a79f`.
- HTML SHA-256: `47a1481a9a9452b84a193c1df9fb3b440f2aa41b677826a1d88b1a04fe14ccec`.
- Human visual review: đã mở ảnh render 1440×900 light và xác nhận topology/nhãn.

## 6. Components

### 6.1 `apps/web`

- **[ĐÃ BỎ — CR-004]** Login và account/password settings.
- Solution List/Grid, filters, selected-filter chips, search và sort.
- Solution Detail `/solutions/:id`, media, evaluation, shortlist, tags, previous/next.
- Compare 2–3 solutions, kể cả archived.
- Portfolio Builder và Export History.
- Tag Manager, Sync History, Dashboard và các tiện ích theo phase.
- Mọi màn có loading/empty/error states và responsive 375/768/1280.

### 6.2 `apps/api`

- **[ĐÃ BỎ — CR-004]** `auth`: login/logout/session/change-password.
- `solutions`: list/detail/evaluation/status.
- `sync`: Sync Now và 10 logs gần nhất.
- `tags`: CRUD metadata, merge cùng nhóm + alias.
- `compare`: dữ liệu Compare và export jobs.
- `portfolio`: validate eligibility, tạo export, history/download/delete.
- `dashboard` và add-on endpoints ở Phase 4 theo spec.

### 6.3 `apps/worker`

- `sheet-sync`: parse, validate, UPSERT, archive/restore, sync logs.
- `status-outbox`: push E/V/W, retry, optimistic version, history.
- Thông báo Telegram (module `notifications/`, sửa bởi CR-059 và CR-060): chạy trong API sau mỗi đợt đồng bộ, không phải job worker.
- `export-runner`: PDF/HTML/MD/Excel; Playwright cho PDF.
- `source-url-check`: Phase 4, chỉ cảnh báo.
- `backup-restore`: Phase 4, toàn DB + managed files, retention ≥30 ngày.

### 6.4 Shared packages

- `packages/core` không phụ thuộc framework UI/API.
- `packages/contracts` là source of truth cho request/response types và runtime schemas.
- `packages/db` là source of truth cho schema/migrations; không sửa migration đã apply.

## 7. Data Model Design

Giữ toàn bộ business model tại SPEC R-17..R-19. Bổ sung các bảng implementation cần cho quyết định đã duyệt:

### 7.1 `app_users`

**[ĐÃ BỎ — CR-004]** Bảng còn trong DB nhưng không dùng. Mô tả cũ:

- `id`, `username` unique, `password_hash`, `password_updated_at`, `created_at`.
- Chỉ bootstrap một tài khoản cố định từ env; không có register/user-management API.
- Password chỉ tồn tại dưới Argon2id hash; plaintext bootstrap secret không được persist.

### 7.2 `auth_sessions`

**[ĐÃ BỎ — CR-004]** Bảng còn trong DB nhưng không dùng. Mô tả cũ:

- `id`, `user_id`, `token_hash` unique, `created_at`, `expires_at`, `last_seen_at`, `revoked_at`.
- Cookie chứa opaque random token đủ entropy; DB chỉ lưu hash.
- Logout revoke phiên hiện tại; đổi password revoke toàn bộ phiên của account.

### 7.3 `export_jobs`

- `id`, `kind`, `payload_json`, `state=queued|running|success|failed`, `retry_count`, `error_message`, `created_at`, `started_at`, `finished_at`.
- Dùng cho Compare/Portfolio/Excel export; job retry không overwrite export thành công trước đó.

### 7.4 Hàng chờ Telegram

- CR-060 sử dụng `telegram_subscribers`, `telegram_subscriber_domains` và `telegram_deliveries`. Xem cấu trúc hiện hành ở `docs/ERD.md` §14.
- Unique (`chat_id`, `solution_id`) chống trùng hàng chờ cùng chat. `notified_at` được ghi khi còn ít nhất một dòng `sent` và không còn lượt gửi `pending`, `sending` hoặc `failed`.

### 7.5 Business invariants

- `status_outbox.state`: `pending|completed|failed|cancelled`; không có enum `skipped`.
- `tag_definitions` và dynamic-tag sync/filter nền thuộc Phase 1; Tag Manager UI thuộc Phase 3.
- `group_key` dùng taxonomy theo BRD: `domain`, `tech_type`, `device_tag`, `scale_tier`, `custom_tag`.
- `portfolio_exports.include_notes=false` ở DB/API/UI.
- Archived: xem/sửa evaluation/shortlist/tag và Compare được; khóa status, cấm Portfolio mới.

## 8. API Design

### 8.1 Contract chung

Success:

```json
{ "data": {} }
```

Error:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message",
    "details": {}
  }
}
```

List:

```json
{
  "data": [],
  "pagination": { "page": 1, "pageSize": 20, "total": 0, "totalPages": 0 }
}
```

- Default `page=1`, `pageSize=20`, max `pageSize=100`.
- `details` optional; không trả secrets, stack trace hoặc Sheet service-account payload.
- Shared schemas validate cả input và output ở API boundary.

### 8.2 Endpoint inventory

| Method | Endpoint | Ghi chú |
|---|---|---|
| POST | `/api/auth/login` | **[ĐÃ BỎ — CR-004]** Tạo DB session cookie |
| POST | `/api/auth/logout` | **[ĐÃ BỎ — CR-004]** Revoke phiên hiện tại |
| GET | `/api/auth/session` | **[ĐÃ BỎ — CR-004]** Trạng thái phiên/account an toàn |
| POST | `/api/auth/change-password` | **[ĐÃ BỎ — CR-004]** Yêu cầu password hiện tại; revoke mọi phiên |
| GET | `/api/solutions` | Filter/search/sort/pagination |
| GET | `/api/solutions/:id` | Detail, archived vẫn xem được |
| PATCH | `/api/solutions/:id/evaluation` | Feasibility/note/shortlist/status; status kèm `status_version` |
| POST | `/api/sync` | Manual sync, trả 409 nếu đang chạy |
| GET | `/api/sync/status` | Trạng thái + 10 logs gần nhất |
| GET | `/api/tags` | Tag definitions + tag chỉ có trong dữ liệu, kèm counts theo nhóm (CR-001) |
| POST | `/api/tags` | Tạo custom tag |
| PATCH | `/api/tags/:id` | Label/color/order/visibility |
| POST | `/api/tags/merge` | Chỉ cùng nhóm; giữ alias |
| POST | `/api/compare` | 2–3 solutions; archived được |
| POST | `/api/compare/export` | PDF/Excel job |
| POST | `/api/portfolio/export` | Chỉ feasible + active; `include_notes=false` mặc định |
| GET | `/api/portfolio/exports` | Export history |
| GET | `/api/portfolio/exports/:id` | Export metadata |
| GET | `/api/portfolio/exports/:id/download` | Download file |
| DELETE | `/api/portfolio/exports/:id` | Xóa export, không xóa solution |

Không tồn tại `/auth/register`, `/users`, RBAC hoặc JWT refresh flow trong contract này.

## 9. Query, Search và Sort Semantics

- Filter: AND giữa nhóm, OR trong cùng nhóm; không `tagMode`.
- Global search: `(full-text trên title, location, hardware, software, impact, internal_note) OR (tag slug/display_label match)`.
- Mới nhất: `sheet_updated_at DESC`, tie `added_date DESC`, `id ASC`.
- Cũ nhất: `sheet_updated_at ASC`, tie `added_date ASC`, `id ASC`.
- Khả thi trước: `feasible → pending → not_feasible`, sau đó Mới nhất.
- Previous/next dùng cùng filter/search/sort context với danh sách.

## 10. Data Flow

### 10.1 Auth

**[ĐÃ BỎ — CR-004]** Không còn luồng đăng nhập hay session guard. Web → Vercel rewrite → Fastify; mutation vẫn qua Origin check (không phải kiểm soát truy cập).

### 10.2 Sheet sync

Worker lấy advisory lock → đọc A:W → validate từng row → UPSERT nội dung → archive/restore → LWW/status history/Outbox → sync log. Row invalid không chặn row hợp lệ. Chỉ ghi Sheet E/V/W.

Timestamp không offset được hiểu `Asia/Ho_Chi_Minh`, normalize UTC. Timestamp mới hơn thắng; hòa giữ DB và ghi conflict. Outbox app pending không bị Cron ghi đè ngược.

### 10.3 App mutations

- Lưu đánh giá: feasibility + note trong một transaction; `not_feasible` bắt buộc lý do.
- Đổi status: solution + history + Outbox cùng transaction; Worker retry khi Sheets lỗi.
- Archived được evaluation/shortlist/tag/Compare nhưng không đổi status hoặc vào Portfolio mới.

### 10.4 Export

API validate input/eligibility → tạo export job → Worker render file mới → Storage → `portfolio_exports`/job result. Export cũ bất biến; delete export không xóa solution.

### 10.5 Notification

Từ CR-060, đợt đồng bộ ghi hàng chờ theo lĩnh vực đã đăng ký rồi gửi tin Telegram tổng hợp riêng cho mỗi chat sau khi ghi `sync_logs`. Hệ thống thử lại phần tồn ở đợt tiếp theo. Email hoãn.

## 11. Error Handling

- 400 validation; 404 missing; 409 sync/version conflict; 5xx sanitized.
- **[ĐÃ BỎ — CR-004]** Login có IP throttle nhưng không khóa tài khoản. Hiện không endpoint nghiệp vụ nào giới hạn tần suất; riêng webhook Telegram có bộ đếm trong bộ nhớ giới hạn tin trả lời của bot (R-36, CR-060).
- Google/Sheets lỗi giữ DB + Outbox, retry backoff và ghi log.
- Optimistic-lock mismatch yêu cầu reload, không silent overwrite.
- Worker restart chỉ catch-up một slot gần nhất trong 24h; không chồng catch-up.
- Export lỗi không tạo metadata “success” giả; retry tạo file mới.
- CR-060 ghi `notified_at` khi còn ít nhất một lượt gửi thành công và không còn lượt chờ, đang gửi hoặc lỗi cần thử lại.
- Mutation lỗi trên UI giữ dữ liệu đang nhập.

## 12. Security & Secrets

- **[ĐÃ BỎ — CR-004]** Argon2id, opaque session token, cookie và revoke phiên.
- Web và API nghiệp vụ mở. Cron và webhook Telegram yêu cầu header xác thực riêng. Origin check cho mutation được giữ với request có `Origin`.
- Service Account chỉ dùng server-side; App/Worker chỉ ghi Sheet E/V/W.
- Secrets chỉ từ env, không log/commit. **[ĐÃ BỎ — CR-004]** `SESSION_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` không còn dùng.
- Runtime env dự kiến bổ sung vào config sau design approval: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`, `APP_BASE_URL`, `API_BASE_URL`, `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_HEADERS`.
- CR-060 dùng `TELEGRAM_BOT_TOKEN` và `WEB_BASE_URL` cho gửi thông báo, và `TELEGRAM_BOT_TOKEN` cùng `TELEGRAM_WEBHOOK_SECRET` cho nhận lệnh.
- Email secrets bổ sung sau OPEN-01.
- External media/URL chỉ chấp nhận scheme an toàn; URL-check Phase 4 phải chống SSRF, không tự xóa nguồn.

## 13. Testing Strategy

TDD trước implementation:

- **Unit:** parser A:W, required/conditional fields, filter/search/tag/sort, evaluation, LWW/tie/timestamp, archive/restore, Portfolio guard, tag alias/merge, notification eligibility.
- **Integration:** test Postgres riêng cho transaction Outbox, optimistic lock, advisory lock, retry/catch-up idempotency, Sheet mocks, Storage fakes, per-channel delivery. **[ĐÃ BỎ — CR-004]** session revocation.
- **API contract:** success/error/pagination, truy cập công khai cho API nghiệp vụ và xác thực header cho cron, webhook Telegram. Web không có register/users/RBAC.
- **E2E Playwright:** catalog/filter/search/detail/navigation; evaluation; archived Compare; Portfolio; tags; Sync Now. Responsive 375/768/1280 và accessibility.
- **Migration/security:** fresh + upgrade trên DB riêng, inspect destructive operations; Origin check, injection/XSS, secrets và external URL safety.
- **Verify:** `pnpm run lint`, `pnpm run typecheck`, `pnpm run test`, `pnpm run build`; migration chỉ qua `pnpm run db:migrate` trên môi trường được phép.

## 14. Roadmap Mapping

1. **Phase 1:** foundation, schema/tag nền, Sheet sync + Outbox/history, catalog/search/detail/evaluation/shortlist.
2. **Phase 2:** Compare + Portfolio Builder, exports, Storage, export history.
3. **Phase 3:** Tag Manager UI và Telegram/Email notification. OPEN-01 phải đóng trước implementation Email.
4. **Phase 4:** evaluation history, detailed sync logs, URL checks, filtered Excel, dashboard, backup/restore, optional Gemini chỉ khi được xác nhận.

Mỗi layer/phase vẫn cần review và human checkpoint theo `AGENTS.md`; design approval không tự unlock code toàn bộ roadmap.

## 15. Out of Scope

- Register, multi-user, RBAC, cổng khách/đối tác, approval workflow.
- Portfolio V2/V3 version management.
- Auto-delete solution/source khi URL lỗi.
- Notification cho restored/update/lỗi lẻ.
- KPI/SLA chưa được Product Owner xác nhận.
- Gemini trước Phase 4 hoặc khi chưa có API key + xác nhận.

## 16. Open Questions

### OPEN-01 — Email provider cho Phase 3

Chốt provider (Resend/SMTP/khác), sender/recipients và tên secrets trước khi chia hoặc build notification Email task ở Phase 3.

### PENDING-UI-01 — External visual reference

Product Owner đang lấy mẫu bên ngoài. Design tokens, visual language và detailed screen specs phải chờ mẫu này; không sử dụng template cũ làm visual intent.

## 17. Self-Review

- **Placeholder:** không còn TBD/TODO hoặc placeholder ngoài OPEN-01 và PENDING-UI-01 được chủ động defer có checkpoint.
- **Consistency:** topology Vercel + API/Worker Render và Vercel proxy nhất quán; Outbox/search/sort/archived khớp Q&A.
- **Scope:** giữ R-01..R-42; không thêm register/RBAC/microservices/KPI; các bảng bổ sung là implementation support cho quyết định đã duyệt.
- **Ambiguity:** tag search, timestamp ties, sort, archived behavior, catch-up và partial notification failure đã có quy tắc cụ thể.
- **Commit:** chưa commit vì workspace chưa phải git repo và Brainstorm không commit/push. Design doc + diagram phải được đưa vào commit nền ở DevOps Layer 0 trước application code.
