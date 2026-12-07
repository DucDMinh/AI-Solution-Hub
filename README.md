# AI Solutions Hub

Hệ thống web nội bộ để tập hợp, tra cứu và đánh giá các giải pháp AI đã triển khai thực tế trong Tourism & Hospitality, F&B và Museums/Heritage/Temples.

## Trạng thái dự án

Hiện tại là **initial design/documentation baseline**. Application code trong `apps/` và `packages/` sẽ được bổ sung theo các layer sau khi design và layer plan được duyệt.

- Business baseline: `docs/BRD.md` v1.1
- Canonical requirements: `SPECIFICATIONS.md` R-01..R-42
- Architecture: đã review và tạo diagram
- API/ERD/permission: design baseline, chưa as-built
- Visual/UI design: chờ mẫu bên ngoài từ Product Owner
- Application code: chưa khởi tạo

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
| `docs/PERMISSION.md` | Fixed-account authentication và business guards |
| `docs/DESIGN.md` | Technical design index và visual-design gate |
| `docs/diagrams/ai-solutions-hub-architecture.html` | Architecture diagram tự contained |
| `.context/project-config.md` | Project config không chứa secrets |
| `.context/brainstorm-log.md` | Quyết định đã chốt trong Brainstorm |

## Nghiệp vụ cốt lõi

- Một tài khoản cố định; không register, multi-user hoặc RBAC.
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

- Không commit `.env.local`, password, session token, Service Account JSON, database URL hoặc provider secrets.
- Secrets chỉ đọc từ environment variables.
- `DATABASE_URL_STAGING` và `DATABASE_URL_PROD` phải khác nhau.
- Không dùng `db push`/`migrate reset` trên staging/production.

## Visual Design Gate

Design tokens và detailed screen specs đang chờ mẫu bên ngoài. Không triển khai UI production theo template cũ trước khi Product Owner xác nhận design.
