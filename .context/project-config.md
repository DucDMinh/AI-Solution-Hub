# project-config.md — Cấu hình dự án (canonical)

> **File này do brainstorm quản lý** (`.agent/brainstorm.md` / lệnh `/brainstorm`) — không điền tay,
> không có lệnh setup riêng. Mọi workflow/subagent **đọc giá trị ở đây**, KHÔNG hardcode trong generic docs.
> Nếu field còn placeholder (`<...>`) hoặc `null` → coi như chưa cấu hình, phải **hỏi user**, không bịa.
>
> 💡 Chạy `/brainstorm` để điền/cập nhật. `/brainstorm <nhóm>` chỉ sửa 1 nhóm (vd `git`, `models`).

## Config

```yaml
project: AI Solutions Hub
output_language: vi            # vi | en — ngôn ngữ cho docs/summary

# ── Git ──
target_branch: staging         # default staging-direct: current branch phải là branch này khi commit/push PASS
forbidden_branch: main         # cấm push trực tiếp (opencode.jsonc hard-deny main/ref main)
branch_pattern: "staging"      # default staging-direct; feature/<slug>|bug/<slug> chỉ khi user yêu cầu feature branch
auto_push_after_pass: false    # commit sau PASS bắt buộc; false = chỉ commit local, chờ user yêu cầu push

# ── Package / source ──
package_manager: pnpm          # none|pnpm|npm|yarn|bun
source_roots: [apps, packages] # monorepo dự kiến: Next.js frontend + API/Worker + shared packages

# ── Verify commands (null = skip, no app configured) ──
web_typecheck_command: null
web_lint_command: null
api_typecheck_command: null
api_lint_command: null
test_command: pnpm run test
install_command: pnpm install
lint_command: pnpm run lint
typecheck_command: pnpm run typecheck
build_command: pnpm run build
migration_command: pnpm run db:migrate # chỉ dùng khi db_tool != none và migration_required: true

# ── Database ──
db_tool: drizzle               # none | prisma | drizzle | other
migration_required: true
staging_db: DATABASE_URL_STAGING # TÊN ENV VAR, không phải connection string/secret
prod_db: DATABASE_URL_PROD       # TÊN ENV VAR; phải khác staging_db
destructive_migration_policy: HIGH_RISK_MIGRATION

# ── Deploy / CI-CD (từ brainstorm; secret nằm ở .env.local) ──
deploy_platform: other          # topology hai nền tảng: Vercel + Render
frontend_deploy_platform: vercel
backend_deploy_platform: render # API backend + Worker/Background Service
vercel_project: ai-solutions-hub
render_service: ai-solutions-hub-api
ci_cd: github-actions

# ── Monitoring ──
monitor_enabled: true
otel_service_name: ai-solutions-hub
otel_env: production           # production|staging

# ── Worktree hooks (optional — dùng cho parallel loop) ──
# Chạy bởi scripts/parallel-dispatch.mjs. Mục đích: mỗi worktree có DB/ENV RIÊNG để
# test song song không nối chung 1 DB (và không đè .env.local của nhau).
# Có sẵn env: $WORKTREE_PATH (đường dẫn tuyệt đối của worktree), $TASK_ID
# (vd layer-1/task-02), $WORKTREE_SLUG (vd layer-1__task-02). cwd = worktree.
# Rỗng = bỏ qua hook.
worktree_setup_cmd: ""         # chạy SAU khi tạo worktree (tạo DB riêng + ghi .env.local riêng)
worktree_teardown_cmd: ""      # chạy TRƯỚC khi xoá worktree (drop DB tạm, dọn file runtime)
```

### DB / migration

- **`db_tool: none`** → project không dùng DB/ORM: **bỏ qua toàn bộ migration safety rules**.
- `db_tool != none` **và** `migration_required: true` → áp dụng migration gate:
  migration phải versioned + committed, không sửa migration đã apply.
- Không hardcode Prisma/Drizzle: dùng đúng `db_tool` đã khai.
- Trước commit phải inspect migration artifact theo `db_tool`/`migration_command`. Nếu có `DROP TABLE/COLUMN`,
  đổi type, `SET NOT NULL`, `UNIQUE/FK` trên data cũ, enum phá hoại, bulk transform/backfill
  → gắn `HIGH_RISK_MIGRATION`, không promote production, báo destructive op/table/column ảnh hưởng,
  tương thích data, backfill, rollback, kết quả verify staging.
- Cấm `db push`, `migrate reset`, seed/reset, clone data giữa staging/prod.
- `staging_db` phải khác `prod_db`; data độc lập; không sync data staging→prod.

## Check commands (chạy trước khi báo xong)

### Worktree hooks (parallel loop)

`scripts/parallel-dispatch.mjs setup` và `cleanup` gọi 2 hook optional ở trên. Không khai = bỏ qua.
Hook chạy bằng `sh -c` với `cwd = worktree`, env `WORKTREE_PATH`, `TASK_ID`, `WORKTREE_SLUG`.
Hook fail → **cảnh báo rõ nhưng KHÔNG chặn** luồng build/merge (và KHÔNG xoá nhầm worktree).

```yaml
# Postgres: mỗi worktree 1 schema riêng
worktree_setup_cmd: |
  SCHEMA="wt_$(echo "$WORKTREE_SLUG" | tr '[/-]' '___')"
  createdb "$SCHEMA" 2>/dev/null || true
  echo "DATABASE_URL=postgres://localhost:5432/$SCHEMA" > .env.local

worktree_teardown_cmd: |
  SCHEMA="wt_$(echo "$WORKTREE_SLUG" | tr '[/-]' '___')"
  dropdb --if-exists "$SCHEMA"
```

```yaml
# SQLite: mỗi worktree 1 file DB riêng
worktree_setup_cmd: 'echo "DATABASE_URL=file:./.tmp-$WORKTREE_SLUG.db" > .env.local'
worktree_teardown_cmd: 'rm -f ".tmp-$WORKTREE_SLUG.db"'
```

> Mọi người (builder/reviewer) PHẢI dùng đúng lệnh đã cấu hình ở đây, filter theo package bị đụng nếu monorepo.
> Nếu command là `null`/placeholder hoặc repo chưa có app code (`source_roots: []`) → ghi `skip, no app configured`.
> KHÔNG tự suy ra `npm test`, `pnpm lint`, Prisma, package name, hay path `apps/` khi chưa cấu hình.

```yaml
check_commands:
  install: pnpm install
  web_typecheck: null
  web_lint: null
  api_typecheck: null
  api_lint: null
  test: pnpm run test
  build: pnpm run build
  lint: pnpm run lint
  typecheck: pnpm run typecheck
  migration: pnpm run db:migrate
  docs_inventory: null
```

## Models per role

> Model KHÔNG đọc từ `.env.local`. Khai ở đây rồi **bỏ comment + copy sang frontmatter** của từng file
> `.opencode/agent/*.md`, rồi **restart opencode** (config không hot-reload).
> Quy tắc: **builder ≠ reviewer** (khác họ provider) để lộ blind spot khác nhau.

```yaml
models:
  builder:        opencode-go/mimo-v2.6-flash        # đổi theo yêu cầu user 2026-12-08
  builder_strong: opencode-go/deepseek-v4.1-flash      # chỉ dùng khi user yêu cầu rõ (§7 gate); bỏ hậu tố -1017 vì id đó không tồn tại
  reviewer:       opencode/big-pickle                   # deepseek-v4-flash-1017 unavailable 2026-12-09 → free khác provider builder
  spec_validator: opencode-go/muse-ember-1.1-free   # deepseek-v4-flash-1017 unavailable 2026-12-09
  change_request: opencode-go/muse-ember-1.1-free   # deepseek-v4.1-flash-free hết quota 2026-12-09 → fallback free khác họ
  explore:        opencode-go/mimo-v2.6-flash
```

> `models:` ở trên chỉ dành cho opencode. Claude Code dùng block dưới (`sonnet` | `opus` | `haiku` | `inherit`),
> đổi xong chạy `node scripts/sync-claude.mjs`. Role không khai = `inherit`.

```yaml
claude_models:
  builder:        haiku         # theo yêu cầu user 2026-12-10
  builder_strong: opus          # chỉ dùng khi user yêu cầu rõ
  reviewer:       inherit       # nên khác builder; đặt opus nếu chấp nhận tốn hơn
  spec_validator: haiku         # theo yêu cầu user 2026-12-10
  spec_publisher: haiku         # theo yêu cầu user 2026-12-10
  change_request: inherit
```

> Effort riêng cho từng role (`low` | `medium` | `high` | `xhigh` | `max`). Role không khai = theo session.

```yaml
claude_efforts:
  builder:        high
  spec_validator: high
  spec_publisher: high
```

## UI rules (nếu project có UI)

```yaml
ui:
  responsive_breakpoints: [375, 768, 1280]
  max_file_lines: 300
  max_function_lines: 50
```

## Secrets

> Chỉ chứa TÊN env var, không chứa giá trị. Secrets auth/notification/OTLP sẽ được bổ sung sau khi chốt provider;
> giá trị thật chỉ nằm trong `.env.local` (git-ignored).

```yaml
secrets:
  source: env                    # chỉ đọc từ env; KHÔNG hardcode/commit
  required: [DATABASE_URL, GOOGLE_SERVICE_ACCOUNT_JSON]
```
