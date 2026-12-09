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

## Đồng bộ Google Sheets theo lịch

Lịch khởi tạo của Render Cron Job `ai-solutions-hub-demo-sheet-sync` là 08:15, 14:15 và 20:15 giờ Việt Nam. Biểu thức trong `render.yaml` là `15 1,7,13 * * *` theo UTC. Tác vụ dùng chung luồng xử lý và khóa PostgreSQL với nút **Đồng bộ**, và nhật ký API phân biệt `cron` với `manual`.

Khi triển khai bản demo, đồng bộ Blueprint trên Render và cấu hình `DATABASE_URL`, `GOOGLE_SERVICE_ACCOUNT_JSON` và `GOOGLE_SHEET_ID` cho Cron Job. Dùng cùng PostgreSQL demo và Google Sheet mà API demo đang sử dụng. Sau khi triển khai, dùng **Trigger Run** khi job đang rảnh và kiểm tra `GET /api/sync/status` có bản ghi `triggerType: "cron"`. [Tài liệu Render Cron Jobs](https://render.com/docs/cronjobs)

### Bật chỉnh lịch từ màn Đồng bộ

1. Tạo Cron Job CR-010 từ cấu hình khởi tạo nếu môi trường chưa có job. Nếu đã có, dùng lại ID của job đó.
2. Trước khi bật chỉnh lịch, bỏ mục Cron Job khỏi file YAML mà Blueprint đang đồng bộ và chạy một lần đồng bộ Blueprint. Render giữ job hiện có khi bỏ định nghĩa, nhưng các lần đồng bộ Blueprint còn định nghĩa job sẽ ghi đè lịch sửa từ app. Xác nhận job giữ nguyên ID và đã ra khỏi Blueprint. [Quản lý tài nguyên Blueprint](https://render.com/docs/infrastructure-as-code#managing-blueprint-resources)
3. Trên dịch vụ **API backend**, đặt `RENDER_SYNC_CRON_ID` bằng ID job đó và `RENDER_API_KEY` bằng khóa Render có quyền đọc và cập nhật job thuộc workspace tương ứng. Khởi động lại API để nạp cấu hình. Chỉ điền khóa trong môi trường backend.
4. Trên màn **Đồng bộ**, sửa ba giờ khác nhau có cùng phút và chọn **Lưu lịch**. Tải lại màn hình để đối chiếu lịch Render. Tại khung giờ mới, kiểm tra lịch sử Runs trên Render và bản ghi `cron` mới trong nhật ký ứng dụng.

Để thử một lượt theo lịch trên local, dùng cấu hình demo trong `.env.local` và chạy từ thư mục gốc:

```sh
pnpm --filter @aih/api sync:once
```

Lệnh cập nhật PostgreSQL theo dữ liệu trong Google Sheet. Khi có lượt khác đang đồng bộ, lệnh ghi thông báo bỏ qua và thoát với mã 0. Khi đồng bộ thất bại, lệnh thoát với mã 1.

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
- Đồng bộ Google Sheets A:W bằng Service Account; chỉ ghi columns E/V/W.
- UPSERT theo `id`, bảo toàn dữ liệu đánh giá nội bộ.
- Đồng bộ `status` hai chiều bằng Transactional Outbox + LWW + status history.
- List/Grid, filter AND/OR, full-text + tag search và trang chi tiết `/solutions/:id`.
- Evaluation/shortlist, Compare 2–3 solutions, Portfolio PDF/HTML/Markdown.
- Tag Manager và notification Telegram/Email lúc 08:15 `Asia/Ho_Chi_Minh`.
- Phase 4: detailed history/logs, URL checks, Excel, dashboard và backup/restore.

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
