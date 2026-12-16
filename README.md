# AI Solutions Hub

Hệ thống web nội bộ để tập hợp, tra cứu và đánh giá các giải pháp AI đã triển khai thực tế trong Tourism & Hospitality, F&B và Museums/Heritage/Temples.

> **Cảnh báo: bản deploy là công khai.** Không có đăng nhập (CR-004). Ai có link web hoặc gọi thẳng API đều xem và sửa được dữ liệu, kể cả ghi chú nội bộ, và chạy được đồng bộ Google Sheet. "Nội bộ" chỉ mục đích sử dụng, không phải giới hạn truy cập. Chi tiết: [Bảo mật](#bảo-mật).

## Trạng thái dự án

Hiện tại là **initial design/documentation baseline**. Application code trong `apps/` và `packages/` sẽ được bổ sung theo các layer sau khi design và layer plan được duyệt.

- Business baseline: `docs/BRD.md` v1.1
- Canonical requirements: `SPECIFICATIONS.md` R-01..R-42
- Architecture: đã review và tạo diagram
- API/ERD/permission: design baseline; phần truy cập đã reconcile theo CR-004 (không xác thực)
- Visual/UI design: chờ mẫu bên ngoài từ Product Owner
- Application code: Layer 0 (thư viện, chi tiết)

## Chạy demo local (Layer 0)

Cần Node 22, pnpm và một PostgreSQL trống.

1. `pnpm install`
2. Tạo `.env.local` ở root (git-ignored) với `DATABASE_URL`, `APP_ORIGIN=http://localhost:3000`.
3. `pnpm db:migrate`
4. `pnpm seed` (8 giải pháp mẫu)
5. `pnpm dev`, mở `http://localhost:3000`; vào thẳng thư viện, không cần đăng nhập.

Web chạy ở cổng 3000 và proxy `/api/*` sang API ở cổng 4000 (đổi bằng biến môi trường `API_BASE_URL` của tiến trình web).

Postgres tạm bằng Docker (export `POSTGRES_PASSWORD` trong shell trước): `docker run -d --name aih-demo-pg -e POSTGRES_USER=aih -e POSTGRES_PASSWORD -e POSTGRES_DB=aih -p 127.0.0.1:5434:5432 postgres:16`.

## Kiến trúc dự kiến

- **Frontend:** Next.js, Tailwind CSS, shadcn/ui trên Vercel
- **API:** Fastify trên Render
- **Worker:** Node.js + Playwright trên Render
- **Database:** Supabase PostgreSQL + Drizzle ORM
- **Storage:** Supabase Storage
- **External:** Google Sheets API, Telegram Bot API, Email provider (chốt trước Phase 3)

Cấu trúc mục tiêu:

```text
apps/
  web/
  api/
  worker/
packages/
  core/
  contracts/
  db/
docs/
SPECIFICATIONS.md
```

## Tài liệu chính

| Tài liệu | Vai trò |
|---|---|
| `docs/INDEX.md` | Documentation index và precedence |
| `docs/BRD.md` | Business requirements canonical |
| `SPECIFICATIONS.md` | R-01..R-42 |
| `docs/specs/2026-12-07-ai-solutions-hub-design.md` | Architecture/components/data flow/errors/testing |
| `docs/API_SPEC.md` | API design baseline |
| `docs/ERD.md` | Logical database design baseline |
| `docs/PERMISSION.md` | Truy cập mở (không xác thực), rủi ro và business guards |
| `docs/DESIGN.md` | Technical design index và visual-design gate |
| `docs/diagrams/ai-solutions-hub-architecture.html` | Architecture diagram tự contained |
| `.context/project-config.md` | Project config không chứa secrets |
| `.context/brainstorm-log.md` | Quyết định đã chốt trong Brainstorm |

## Nghiệp vụ cốt lõi

- Không đăng nhập, tài khoản hay phiên; không register, multi-user hoặc RBAC.
- Đồng bộ Google Sheets A:U (21 cột A–U) bằng Service Account; chỉ ghi columns E/V/W (thiết kế hoãn R-13). UPSERT không ghi `status_updated_at`/`status_updated_by`: bản ghi mới để `NULL`, bản ghi đã có giữ nguyên.
- Mục Tin tức (`/news`, CR-023/CR-035/CR-036): **Cụm tin** mở mặc định và hiển thị **Bài tổng hợp chi tiết**. Nút **Xem deal chi tiết** mở tab **Deal Giam Gia Chi Tiet** với mã cụm đã chọn. Có thể lọc deal theo mã cụm hoặc nhóm. Hai tab bảng giá là **Mô hình ảnh** và **Chat & Gói thuê bao**. Nguồn dữ liệu dùng `GOOGLE_NEWS_SHEET_ID`. Áp migration `0005` và `0006` lên DB trước khi push `staging` (push tự deploy web và API). Xem `docs/API_SPEC.md` §6 và `docs/DESIGN.md`.
- UPSERT theo `id`, bảo toàn dữ liệu đánh giá nội bộ.
- Đồng bộ `status` hai chiều bằng Transactional Outbox + LWW + status history.
- List/Grid, filter AND/OR, full-text + tag search và trang chi tiết `/solutions/:id`.
- Evaluation/shortlist, Portfolio PDF/HTML/Markdown.
- Tag Manager và thông báo giải pháp mới qua Telegram ngay sau mỗi đợt đồng bộ (R-36, CR-060; không dồn tới 08:15). Người dùng nhắn `/start` với bot để đăng ký, `/linhvuc` để chọn lĩnh vực, `/stop` để dừng; bot nhận lệnh qua webhook (`TELEGRAM_WEBHOOK_SECRET`). Đặt webhook và lệnh bot bằng script `telegram:webhook` của `@aih/api` (`set --url <URL API https>`, `info`, `delete`). Script không tự đọc file `.env`: nạp biến bằng `pnpm --filter @aih/api exec tsx --env-file=../../<file env> src/scripts/telegram-webhook.ts <lệnh>` (xem `.devops/environments.md`); không cần lấy chat id. Email hoãn chờ OPEN-01.
- Phase 4: detailed history/logs, URL checks, Excel, dashboard và backup/restore.

## Tự động đồng bộ (Supabase pg_cron)

Lịch tự động chạy **trong database Supabase** bằng `pg_cron` + `pg_net` — miễn phí, **không** dùng Render Cron Job/Vercel Pro/GitHub Actions. Spec: `SPECIFICATIONS.md` R-10/R-44; contract API: `docs/API_SPEC.md` §6; luồng: `docs/DESIGN.md` §5.

### Cài đặt (chỉ staging/prod — KHÔNG chạy ở local/dev)

Yêu cầu: role **`postgres`** qua session mode (cổng 5432) — `cron.*` không chạy qua pooler pgbouncer.

1. Bật extension (một lần; script cũng có `create extension if not exists`):

   ```sql
   create extension if not exists pg_cron;
   create extension if not exists pg_net;
   ```

2. Tạo 2 Vault secret (chạy tay một lần; script **không** đụng giá trị thật):

   ```sql
   select vault.create_secret('<token ngẫu nhiên>', 'sync_cron_token');
   select vault.create_secret('https://<tên-render>.onrender.com', 'sync_api_base_url');
   ```

   - `sync_cron_token` phải **khớp** env `SYNC_CRON_TOKEN` của API (đặt trên Render); đổi secret thì đổi cả env rồi redeploy.
   - Base URL không có dấu `/` cuối.

3. Chạy script versioned **`packages/db/sql/supabase-cron-sync.sql`** — idempotent: tạo job **chỉ khi chưa có** job cùng tên, nên chạy lại **không ghi đè lịch đã sửa tay**.

4. Đặt `SYNC_CRON_TOKEN` cho API trên Render rồi redeploy (thiếu thì lượt cron nhận `503 SYNC_CRON_NOT_CONFIGURED`, fail-closed).

5. Đặt `DATABASE_URL_SESSION` cho API trên Render: Supabase pooler **cổng 5432**, role **`postgres`**, session mode — dùng cho lệnh `cron.alter_job` khi **lưu** lịch (không dùng `DATABASE_URL`). Thiếu env này thì khối "Lịch tự động" vẫn **đọc** được (GET chạy trên pool chính) nhưng bấm Lưu trả `503 SYNC_SCHEDULE_FORBIDDEN_DB`.

### Kiểm chứng

```sql
select jobname, schedule, command, active from cron.job;                          -- 2 job: sheet-sync-3x (15 1,7,13 * * *), trim-cron-history (0 20 * * *)
select jobid, status, return_message from cron.job_run_details order by start_time desc limit 5;
select status_code, content from net._http_response order by created desc limit 3; -- kỳ vọng 200
select trigger_type, status, started_at from sync_logs order by started_at desc limit 3;  -- kỳ vọng 'cron'
```

Ép chạy thử: `select public.cron_sync();` (hoặc `select cron.run('sheet-sync-3x');`) rồi xem lại 3 bảng trên. Lượt cron ghi vào `sync_logs` như lượt tay nên màn Đồng bộ và Header tự hiển thị đúng lần gần nhất.

### Đổi giờ

Sửa bằng `cron.alter_job` (script chỉ tạo job khi chưa có, không ghi đè lịch đã sửa tay):

```sql
select cron.alter_job('sheet-sync-3x', schedule := '30 2,8,14 * * *');  -- ví dụ 09:30 / 15:30 / 21:30 giờ VN
```

Lịch tính theo timezone của database (kiểm bằng `show timezone;` — Supabase mặc định UTC); giờ VN = UTC+7, không có DST. Muốn đổi vĩnh viễn thì sửa luôn script rồi chạy lại.

### Đổi giờ đồng bộ (qua màn Đồng bộ)

Màn Đồng bộ có khối **"Lịch tự động"** — đọc/ghi lịch trực tiếp từ `cron.job` qua `GET`/`POST /api/sync/schedule`. Cả hai route **công khai, không token** (chỉ `POST /api/sync/cron` cần `x-sync-token`):

- Nhập 1–3 mốc giờ VN **cùng một phút**, không trùng; API dựng biểu thức UTC rồi `cron.alter_job` và đọc lại `cron.job` xác nhận.
- Sai định dạng/khác phút/trùng mốc → `400 VALIDATION_ERROR` (không ghi DB); chưa có job → `409 SYNC_SCHEDULE_MISSING`; thiếu env hoặc thiếu quyền `cron.*` → `503 SYNC_SCHEDULE_FORBIDDEN_DB`; đọc lại thấy lịch khác biểu thức vừa áp (hoặc không đọc lại được dòng job) → `500 SYNC_SCHEDULE_VERIFY_MISMATCH` — kiểm tra `cron.job` bằng SQL rồi thử lại.
- Cần env `DATABASE_URL_SESSION` trên Render (pooler **cổng 5432**, role `postgres`, session mode); thiếu → khối chỉ đọc, không tự dùng `DATABASE_URL`.
- `alter_job` khi job đang chạy chỉ đổi metadata, áp dụng ở lần chạy kế tiếp; **đổi giờ không ảnh hưởng dữ liệu đã sync**.
- Rủi ro đã chấp nhận: ai biết URL cũng đổi được giờ sync; sync một chiều Sheets → DB + guard chống chạy trùng + guard 30% nên không mất dữ liệu.

### Bỏ nút đồng bộ thủ công

- Màn Đồng bộ không còn nút **"Đồng bộ ngay"**, Header không còn **"Cập nhật ngay"**; web không còn gọi `POST /api/sync`.
- Vẫn hiển thị trạng thái, lần gần nhất, số mới và lỗi; tab đang mở tự làm mới sau lượt cron (poll status thưa + đọc lại khi tab được focus).
- Dự phòng chạy tay bằng curl (không cần token): `curl -X POST https://<tên-render>.onrender.com/api/sync`

### Pinger ngoài miễn phí (chống Supabase pause)

Supabase free **pause sau ~7 ngày ít hoạt động** → pg_cron không chạy và **không chạy bù**. Tạo 1 monitor free (cron-job.org hoặc UptimeRobot) gọi `GET https://<tên-render>.onrender.com/health` **1 lần/ngày**. Đây là **bước vận hành, không phải cron trong DB**, không code app và không tốn phí. **Chưa cấu hình pinger → rủi ro pause còn đây: project pause, cron không chạy và không chạy bù.**

### Giới hạn đã biết

- **Render free cold start ~1 phút:** timeout của pg_net đặt `timeout_milliseconds := 120000` (120 giây) để vẫn kịp; vượt timeout thì lượt hỏng.
- **Không retry:** pg_cron/pg_net không tự chạy lại khi lỗi — lượt hỏng chờ mốc kế tiếp hoặc chạy tay bằng `POST /api/sync` (curl, không token, đường dự phòng).
- Response pg_net lưu ở `net._http_response`, **giữ ~6 giờ rồi tự xoá**; `cron.job_run_details` không tự xoá → job `trim-cron-history` dọn bản ghi cũ hơn 7 ngày (tổng 2 job).
- Token chỉ nằm ở Supabase Vault + env `SYNC_CRON_TOKEN` của API; `cron.job.command` chỉ chứa `select public.cron_sync();` (function `security definer`, `search_path` rỗng, đã revoke `public`/`anon`/`authenticated`).

## Kiểm chứng tài liệu

- Spec restoration validation: 42/42 requirements PASS.
- Architecture Archify: 9/9 artifact checks PASS, 0 composition errors/warnings.
- Automated browser visual-check: PASS; đã mở xem render 1440×900 light.

Chi tiết validation reports và Run Journals được giữ trong workflow local, không publish như application documentation.

## Bảo mật

### Bản deploy công khai (rủi ro đã được chấp nhận)

Web (Vercel) và API (Render) công khai trên internet, không có kiểm soát truy cập:

- Xem được mọi giải pháp, đánh giá, ghi chú nội bộ, shortlist và nhật ký đồng bộ.
- Sửa/ghi đè được feasibility, ghi chú, shortlist; không biết ai sửa và không khôi phục được từ app.
- Chạy được đồng bộ Google Sheet, gồm cả việc archive mục không còn trong Sheet.
- Không giới hạn tần suất gọi; kiểm tra Origin không phải kiểm soát truy cập; không có `robots.txt`/`noindex`.
- Ngoại lệ: lượt đồng bộ của cron và webhook Telegram xác thực bằng header bí mật (`SYNC_CRON_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`), không thuộc mô hình công khai này.

Không đưa dữ liệu nhạy cảm vào hệ thống. Chi tiết: `docs/PERMISSION.md`, `SPECIFICATIONS.md` §13 mục 14.

### Secrets

- Không commit `.env.local`, password, Service Account JSON, database URL hoặc provider secrets.
- Secrets chỉ đọc từ environment variables.
- `DATABASE_URL_STAGING` và `DATABASE_URL_PROD` phải khác nhau.
- Không dùng `db push`/`migrate reset` trên staging/production.

## Visual Design Gate

Design tokens và detailed screen specs đang chờ mẫu bên ngoài. Không triển khai UI production theo template cũ trước khi Product Owner xác nhận design.

## Cấu trúc monorepo (Layer 0 scaffold)

| Package | Vai trò | Công nghệ |
|---------|---------|-----------|
| `apps/web` | Frontend (App Router) | Next.js 15 + React 19 + Tailwind CSS v4 |
| `apps/api` | API (autoload modules) | Fastify 5 + Drizzle ORM + Postgres |
| `apps/worker` | Background worker + cron | Node.js (bắt đầu Layer 1) |
| `packages/contracts` | zod schemas + shared types (source of truth) | zod |
| `packages/core` | Domain logic thuần | zod |
| `packages/db` | Drizzle schema + migrations + client | drizzle-orm + pg |

### Lệnh kiểm chứng (root)

| Lệnh | Ý nghĩa |
|------|---------|
| `pnpm install` | Cài dependencies toàn workspace |
| `pnpm dev` | Chạy song song `web` + `api` |
| `pnpm run build` | Build tất cả package workspace |
| `pnpm run lint` | ESLint (flat config) toàn repo |
| `pnpm run typecheck` | TypeScript `--noEmit` tất cả package |
| `pnpm run test` | Vitest |
| `pnpm run db:migrate` | Migration — **chưa có migration ở Layer 0/task 0.01, bỏ qua (migration gate: none)** |
| `pnpm run seed` | Seed — **chưa có ở Layer 0, bỏ qua** |

### Biến môi trường

Xem `.env.example` (điền vào `.env.local`; `.env.local` **không được commit**, đã nằm trong `.gitignore`).
