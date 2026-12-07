# AI Solutions Hub — Technical Design Index

- **Status:** Architecture baseline approved; visual/UI design pending external reference
- **Updated:** 2026-12-07
- **Main design doc:** `docs/specs/2026-12-07-ai-solutions-hub-design.md`
- **Architecture diagram:** `docs/diagrams/ai-solutions-hub-architecture.html`

> File này là entry point cho thiết kế kỹ thuật hiện tại. Nó không còn là template placeholder. Design tokens, visual language và detailed screen specs sẽ được bổ sung sau khi Product Owner cung cấp mẫu bên ngoài.

## 1. Product Scope

AI Solutions Hub là hệ thống nội bộ cho một tài khoản cố định, quản lý giải pháp AI từ Google Sheets, đánh giá khả thi, Compare và xuất Portfolio. Không có register, multi-user, RBAC, public portal, Portfolio V2/V3 hoặc KPI/SLA tự đặt.

Canonical requirements: `SPECIFICATIONS.md` v1.0.1 R-01..R-42 và `docs/BRD.md` v1.1.

## 2. Architecture Baseline

### Runtime

| Runtime | Responsibility |
|---|---|
| Next.js / Vercel | Frontend và same-origin `/api/*` rewrite |
| Fastify / Render | Typed business API, session guard, transactions |
| Node Worker / Render | Cron, Sheet sync, Outbox, notifications, PDF/Excel, backup |
| Supabase PostgreSQL | Business data, sessions, jobs, Outbox/history, deliveries |
| Supabase Storage | Immutable Portfolio exports và managed backups |

### Monorepo

```text
apps/
  web/        Next.js + Tailwind + shadcn/ui
  api/        Fastify API
  worker/     Node Worker + Playwright
packages/
  core/       Domain/sync/filter/export rules
  contracts/  Shared types + runtime schemas
  db/         Drizzle schema + versioned migrations
```

Vercel proxy giữ database session cookie `SameSite=Lax` same-origin. API không thực hiện long-running PDF/backup trong request.

## 3. Key Design Decisions

| Area | Decision |
|---|---|
| Auth | Opaque DB session, Argon2id, 7-day expiry; change password revokes all sessions |
| Sync | UPSERT theo ID; preserve internal fields; row lỗi không chặn row hợp lệ |
| Status | Transactional Outbox + LWW + optimistic version + status history |
| Outbox | `cancelled` duy nhất; không persist `skipped` |
| Timestamp | Naive timestamp theo Asia/Ho_Chi_Minh → UTC; hòa giữ DB |
| Search | Full-text 6 trường BRD OR tag slug/display_label predicate |
| Filter | AND giữa nhóm, OR trong nhóm; không `tagMode` |
| Sort | `sheet_updated_at` → `added_date` → `id`; feasibility rank khi chọn Khả thi trước |
| Archived | Xem/evaluate/shortlist/tag/Compare được; khóa status, cấm Portfolio mới |
| Cron | Advisory lock; catch-up một slot gần nhất trong 24h |
| Notification | Telegram + Email delivery riêng; retry chỉ channel lỗi |
| Export | Background jobs; file mới bất biến; delete export không xóa solution |
| UI stack | shadcn/ui + Tailwind; dependency bổ sung phải có lý do rõ |

Email provider/recipients/secrets là quyết định mở duy nhất, phải chốt trước Phase 3.

## 4. Documentation Map

| Document | Vai trò |
|---|---|
| `docs/BRD.md` | Canonical business intent |
| `SPECIFICATIONS.md` | R-01..R-42 và business rules |
| `docs/specs/2026-12-07-ai-solutions-hub-design.md` | Architecture/components/data flow/errors/testing đã review |
| `docs/API_SPEC.md` | API design baseline |
| `docs/ERD.md` | Logical database design baseline |
| `docs/PERMISSION.md` | Fixed-account session + business guards |
| `.context/project-config.md` | Git/package/verify/DB/models/deploy/monitoring config |
| `.context/brainstorm-log.md` | Q&A và lý do các quyết định |
| `.context/arch/ai-solutions-hub.architecture.json` | Archify source đã validate |

## 5. Data Flow Summary

1. **Auth:** Web → Vercel rewrite → Fastify → DB session cookie.
2. **Sync:** Worker lock → read A:W → validate → UPSERT/archive/restore → LWW/Outbox/history → sync logs.
3. **Evaluation:** API validate → single transaction; not_feasible bắt buộc lý do.
4. **Status:** solution + history + Outbox cùng transaction → Worker ghi E/V/W và retry.
5. **Compare:** 2–3 solutions, archived được; PDF/Excel qua background job.
6. **Portfolio:** chỉ feasible + active → Worker tạo file mới → Storage + metadata; export bất biến.
7. **Notification:** Cron 08:15 tạo per-channel deliveries; `notified_at` chỉ set khi cả hai channel sent.

## 6. Engineering Gates

- TDD trước implementation; verify bằng commands trong `.context/project-config.md`.
- Versioned Drizzle migrations; không `db push`/`migrate reset` trên staging/prod.
- STRICT review cho auth, schema, sync, API contract, cron, export và file access.
- Responsive checks 375/768/1280; accessibility và frontend security gate cho UI.
- Không lấy nội dung generic từ template cũ làm requirement.
- Mỗi layer/phase cần spec/reviewer PASS và human checkpoint trước khi mở layer kế tiếp.

## 7. Visual/UI Design — Pending External Reference

Phần sau **chưa được chốt và chưa được phép suy ra từ template cũ**:

- brand/visual direction và design references;
- color/typography/spacing/radius/shadow tokens;
- detailed layouts và component variants;
- responsive behavior từng screen;
- light/dark theme policy;
- final Portfolio visual theme.

Khi Product Owner cung cấp mẫu bên ngoài, bước Design sẽ tạo/cập nhật:

- `skills/react-nodejs/design-tokens.md`;
- `.context/design-spec.md`;
- screen/component diagrams trong `docs/diagrams/` nếu cần;
- phần visual design của tài liệu này hoặc design spec mới có liên kết.

**Gate:** không chia UI implementation task theo visual design và không viết UI production code trước khi design tokens + screen specs được Product Owner xác nhận.
