# Brainstorm Log — AI Solutions Hub

## 2026-12-07 — `/start` / Phase 0

### Scan tự động

- `node scripts/detect-profile.mjs`: `has_app=false`, `package_manager=null`, `source_roots=[]`, mọi verify command `null`, `db_tool=none` (trạng thái repo hiện tại, chưa phải quyết định stack mục tiêu).
- `SPECIFICATIONS.md` v1.0.0 R-01..R-42 đã PASS spec-validator restoration round 1.
- Nguồn canonical hiện có: `docs/BRD.md` v1.1. `BRIEF.md` trống; DESIGN/API_SPEC/ERD/PERMISSION là template placeholder.

### Q&A — phân loại docs

**Q:** Có xác nhận chỉ `docs/BRD.md` là canonical; BRIEF là template trống; DESIGN/API_SPEC/ERD/PERMISSION là placeholder non-canonical; diagrams chỉ tham khảo?  
**A:** **Xác nhận phân loại.** Không lấy nội dung template làm intent.

**Hành động:** giữ `.context/doc-index.json`; reconcile `docs/INDEX.md` và thêm cảnh báo non-canonical vào các template docs trước khi graph/code.

## 2026-12-07 — Phase 0.5 / Chọn nhóm và giá trị draft

**Q:** Nhóm config cần chốt?  
**A:** Tất cả 7 nhóm.

### 1. Git & branch
- `target_branch=staging`
- `forbidden_branch=main`
- `auto_push_after_pass=false`

### 2. Stack & source
- `package_manager=pnpm`
- `source_roots=[apps, packages]` (monorepo dự kiến)

### 3. Verify commands
- `install=pnpm install`
- `lint=pnpm run lint`
- `typecheck=pnpm run typecheck`
- `test=pnpm run test`
- `build=pnpm run build`
- Dùng root scripts; chưa tách web/API commands.

### 4. Database & migration
- `db_tool=drizzle`
- `migration_required=true`
- `staging_db=DATABASE_URL_STAGING`
- `prod_db=DATABASE_URL_PROD`
- `migration_command=pnpm run db:migrate`

### 5. Models per role
**A:** Reviewer và builder-strong dùng `kimi-k3.1-pro`; các vai còn lại dùng model free.

Draft ánh xạ đúng ràng buộc provider:
- `builder=opencode/nemotron-3.5-super-vl-free` (free, khác provider reviewer)
- `builder_strong=opencode-go/kimi-k3.1-pro` (chỉ dùng khi user yêu cầu rõ)
- `reviewer=opencode-go/kimi-k3.1-pro`
- `spec_validator=opencode/big-pickle` (free; thay `opencode-go/beam-contributor` vì endpoint yêu cầu bật privacy training)
- `change_request=opencode/deepseek-v4.1-flash-free` (free)

### 6. Deploy & CI-CD
**A:** Frontend Vercel, backend Render, GitHub Actions.

- `ci_cd=github-actions`
- Cần clarify: “backend Render” gồm API + Worker hay chỉ Worker/Background Service; chưa ghi `deploy_platform` cuối cùng.

**Q:** Backend trên Render gồm những thành phần nào?  
**A:** **API + Worker trên Render.** Next.js frontend trên Vercel; API backend và Worker/Background Service (Cron, Sync, Outbox, PDF, Backup) trên Render.

Draft bổ sung:
- `deploy_platform=other` (topology hai nền tảng)
- `frontend_deploy_platform=vercel`
- `backend_deploy_platform=render`
- `vercel_project=ai-solutions-hub` (tên dự kiến)
- `render_service=ai-solutions-hub-api` (tên dự kiến)

### 7. Monitoring & UI
- `monitor_enabled=true`
- `otel_service_name=ai-solutions-hub`
- `otel_env=production`
- `responsive_breakpoints=[375,768,1280]`
- `max_file_lines=300`, `max_function_lines=50`
- Secrets nền: `DATABASE_URL`, `GOOGLE_SERVICE_ACCOUNT_JSON`; bổ sung secrets auth/notification/OTLP sau khi chốt provider. Không nhận/ghi secret values trong config log.

**Trạng thái:** ĐÃ GHI — user chọn `Xong — ghi file & tiếp tục`.

### Bước cuối Phase 0.5

- Đã ghi `.context/project-config.md` theo toàn bộ draft đã duyệt; không có secret values.
- Không tạo `.env.local` vì user chưa cung cấp secret/token/connection string.
- `node scripts/apply-verify-permissions.mjs` (dry-run): 5 allow rules, không có command bị bỏ qua.
- `node scripts/apply-verify-permissions.mjs --write`: đã sync 5 rules cho reviewer/spec-validator (`test`, `install`, `lint`, `typecheck`, `build`); không auto-allow migration.
- Đã điền model frontmatter cho builder, builder-strong, reviewer, spec-validator, change-request.
- **Cần restart opencode** để model/config mới có hiệu lực; config không hot-reload.

## 2026-12-07 — Phase 1 / Clear yêu cầu

### Q1 — Session và tài khoản cố định

**A:** **Database session cookie.**
- Opaque session token trong HttpOnly + Secure + SameSite=Lax cookie; hash token trong PostgreSQL.
- Password hash bằng Argon2id; không lưu plaintext.
- Phiên 7 ngày; logout xóa phiên hiện tại.
- Đổi password yêu cầu password hiện tại và thu hồi mọi phiên.
- Bootstrap tài khoản cố định từ env một lần, không lưu plaintext password.
- Không dùng JWT/Supabase Auth trong phiên bản hiện tại; không có RBAC/register.

### Q2 — Backend/Worker/PDF runtime

**A:** **Fastify + Node Worker.**
- TypeScript monorepo; Fastify API trên Render.
- Node.js Worker cùng stack cho Cron/Sync/Outbox/Backup.
- Playwright render PDF.
- Giữ Drizzle/Supabase PostgreSQL và ưu tiên implementation đơn giản cho một user nội bộ.

### Q3 — Notification providers

**A:** **Chốt Telegram Bot API; chốt Email provider sau, trước Phase 3.**
- Telegram secrets dự kiến: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (giá trị chỉ ở `.env.local`).
- Email provider, `EMAIL_FROM`/`EMAIL_TO` và API/SMTP secrets còn `[cần xác nhận]`; được defer có kiểm soát tới trước Phase 3, không để builder tự chọn.

### Q4 — Outbox enum và LWW

**A:** **`cancelled` là enum duy nhất; DB thắng khi timestamp hòa.**
- Không persist enum `skipped`; nếu cần, chỉ dùng từ này như mô tả/alias.
- Timestamp không offset được hiểu theo `Asia/Ho_Chi_Minh` rồi chuẩn hóa UTC.
- Khi timestamp bằng nhau: giữ giá trị DB, đặc biệt bảo vệ Outbox app pending; ghi nhận conflict để kiểm tra.

### Q5 — Tag search

**A:** **Text search + tag predicate.**
- Global search = full-text trên đúng 6 trường BRD **OR** match tag `slug`/`display_label`.
- Tag predicate tách khỏi full-text, không đổi FR-FILTER-009.
- Filter tag vẫn OR trong nhóm tag và AND với các nhóm filter khác.

### Q6 — UI library

**A:** **shadcn/ui + Tailwind CSS; cho phép dùng thêm thư viện khi cần.**
- Giữ nguyên tắc dependency có lý do rõ, tránh phình stack không cần thiết.
- Design tokens và screen specs được chốt riêng ở checkpoint Design.

### Q7 — API contract

**A:** **Typed JSON + Vercel proxy.**
- Success `{data}`; error `{error:{code,message,details?}}`.
- List `{data, pagination:{page,pageSize,total,totalPages}}`; default `page=1`, `pageSize=20`, max 100.
- Shared TypeScript types + runtime validation cho request/response.
- Auth bổ sung login/logout/change-password/session.
- Tag: `PATCH /api/tags/:id`; merge: `POST /api/tags/merge`.
- Bổ sung list/detail/download/delete cho Portfolio exports.
- Vercel rewrite `/api/*` tới Render để giữ cookie SameSite=Lax same-origin; không mở CORS/token Bearer làm phương án mặc định.

### Q8 — Sort và archived records

**A:** **Archived được Compare.**
- Mới nhất/Cũ nhất theo `sheet_updated_at`; tie theo `added_date`, rồi `id` để ổn định.
- Khả thi trước: `feasible → pending → not_feasible`, sau đó mới nhất.
- Archived vẫn xem chi tiết, Compare và cập nhật evaluation/shortlist/tag; chỉ khóa đổi status và cấm đưa vào Portfolio mới.
- Portfolio đã xuất vẫn bất biến.

### Q9 — Cron catch-up và notification failure

**A:** **Catch-up + per-channel retry.**
- Dùng PostgreSQL advisory lock để chặn sync song song.
- Worker catch-up một lần cho slot gần nhất bị lỡ trong 24h; không chạy bù chồng nhiều slot.
- Notification delivery tách theo solution + channel; retry chỉ kênh lỗi, tránh gửi trùng kênh đã thành công.
- `ai_solutions.notified_at` chỉ được set khi cả Telegram và Email thành công.
- Scalability Option giữ `off`; không thêm KPI/SLA ngoài BRD.
- BRD ghi FR-TAG-001..007 nhưng chỉ có 5 bullet nội dung: triển khai đúng 5 bullet đã viết, không giả định thêm 2 feature chưa có mô tả.

## 2026-12-07 — Phase 1 / Approach

**Q:** Chọn kiến trúc tổng thể?  
**A:** **Modular monorepo.**

- `apps/web`: Next.js frontend trên Vercel.
- `apps/api`: Fastify API trên Render.
- `apps/worker`: Node Worker trên Render.
- `packages/db`: Drizzle + migrations.
- `packages/contracts`: shared types/runtime schemas.
- `packages/core`: domain/sync logic dùng chung.
- Vercel proxy `/api` tới Render; PostgreSQL transaction Outbox + advisory lock.
- Không chọn microservices/3 repo vì tăng coordination không cần thiết cho một user nội bộ.

## 2026-12-07 — Phase 3 / Design sections

- Architecture: **OK + vẽ archify diagram**.
- Components: **OK**.
- Data Flow: **OK**.
- Error Handling: **OK**.
- Testing Strategy: **OK**.

### Archify receipt

- Candidate: `.context/arch/ai-solutions-hub.architecture.json`.
- HTML: `docs/diagrams/ai-solutions-hub-architecture.html`.
- Showcase validation: 9/9 PASS, 0 composition errors, 0 warnings.
- Candidate SHA-256: `d1115aa58984c264b5e60276e8c57df5bbffad28776c4440698e3b3f1764a79f`.
- HTML SHA-256: `47a1481a9a9452b84a193c1df9fb3b440f2aa41b677826a1d88b1a04fe14ccec`.
- Automated browser visual-check: PASS; primary visual review đã mở ảnh 1440×900 light và xác nhận topology/nhãn.

### Design doc

- `docs/specs/2026-12-07-ai-solutions-hub-design.md` — Pending User Approval.
- Self-review: không placeholder ngoài OPEN-01 Email provider defer trước Phase 3; không đổi scope BRD; không còn ambiguity trong các quyết định đã chốt.
- Chưa commit: workspace chưa phải git repo và Brainstorm không commit/push; đưa design artifacts vào commit nền tại DevOps Layer 0 trước app code.

**Next:** human checkpoint approve design; sau đó tự động sang Design tokens + screen specs.

## 2026-12-07 — User update: hoàn thiện docs, tạm hoãn visual Design

**A:** User yêu cầu hoàn thiện các file trong `docs/`; Design UI đợi mẫu bên ngoài.

- Hoàn thiện `docs/API_SPEC.md`, `docs/ERD.md`, `docs/PERMISSION.md`, `docs/DESIGN.md`, `docs/INDEX.md` từ architecture baseline đã review.
- Các file kỹ thuật được đánh dấu **design baseline**, không giả vờ as-built khi chưa có code/migrations.
- Không sửa BRD/business intent; không tạo design tokens hoặc detailed screen specs.
- `docs/specs/2026-12-07-ai-solutions-hub-design.md` chuyển thành `Architecture Baseline Approved; Visual/UI Design Pending External Reference`, thêm PENDING-UI-01.
- Chuỗi `/start` dừng trước bước Design UI cho tới khi user cung cấp mẫu bên ngoài.
