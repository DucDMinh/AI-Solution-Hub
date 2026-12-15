# Generated Inventory

> ⚠️ AUTO-GENERATED — **không sửa tay**. Chạy lại:
> `pnpm docs:inventory` hoặc `node scripts/generate-inventory.mjs`.

- Git: `8cf96ed`
- Source roots: `apps`, `packages`
- Total files: 309

## By extension

| Ext | Count |
|-----|-------|
| `.ts` | 156 |
| `.tsx` | 115 |
| `.json` | 24 |
| `.sql` | 10 |
| `.css` | 1 |
| `.md` | 1 |
| `.mjs` | 1 |
| `.tsbuildinfo` | 1 |

## Files

### apps/api

- `apps\api\package.json`
- `apps\api\tsconfig.build.json`
- `apps\api\tsconfig.json`

### apps/api/src

- `apps\api\src\app.ts`
- `apps\api\src\env.ts`
- `apps\api\src\index.ts`
- `apps\api\src\server.ts`

### apps/api/src/__tests__

- `apps\api\src\__tests__\api-acceptance.test.ts`
- `apps\api\src\__tests__\api-domain-filter.test.ts`
- `apps\api\src\__tests__\api-foundation.test.ts`
- `apps\api\src\__tests__\api-multi-filter.test.ts`
- `apps\api\src\__tests__\api-mvp.test.ts`
- `apps\api\src\__tests__\api-news-acceptance.test.ts`
- `apps\api\src\__tests__\api-news-client.test.ts`
- `apps\api\src\__tests__\api-news-clusters.test.ts`
- `apps\api\src\__tests__\api-news-deals.test.ts`
- `apps\api\src\__tests__\api-news.test.ts`
- `apps\api\src\__tests__\api-sync-cron.test.ts`
- `apps\api\src\__tests__\api-sync-news-digest.test.ts`
- `apps\api\src\__tests__\api-sync-news.test.ts`
- `apps\api\src\__tests__\api-sync-notify.test.ts`
- `apps\api\src\__tests__\api-sync-schedule.test.ts`
- `apps\api\src\__tests__\api-sync.test.ts`
- `apps\api\src\__tests__\api-telegram-webhook.test.ts`
- `apps\api\src\__tests__\api-updated-range.test.ts`
- `apps\api\src\__tests__\mock-pool.ts`
- `apps\api\src\__tests__\notification-message.test.ts`
- `apps\api\src\__tests__\notification-outbox.test.ts`
- `apps\api\src\__tests__\notification-telegram-bot.test.ts`
- `apps\api\src\__tests__\tag-colors.test.ts`
- `apps\api\src\__tests__\tag-manager.test.ts`
- `apps\api\src\__tests__\tag-table-fake.ts`
- `apps\api\src\__tests__\telegram-subscriptions-db.test.ts`
- `apps\api\src\__tests__\telegram-subscriptions-e2e.test.ts`
- `apps\api\src\__tests__\telegram-webhook-script.test.ts`

### apps/api/src/modules/news

- `apps\api\src\modules\news\deal-dto.ts`
- `apps\api\src\modules\news\read-clusters.ts`
- `apps\api\src\modules\news\read-deals.ts`
- `apps\api\src\modules\news\read.ts`
- `apps\api\src\modules\news\routes.ts`

### apps/api/src/modules/notifications

- `apps\api\src\modules\notifications\commands.ts`
- `apps\api\src\modules\notifications\config.ts`
- `apps\api\src\modules\notifications\message.ts`
- `apps\api\src\modules\notifications\outbox.ts`
- `apps\api\src\modules\notifications\replies.ts`
- `apps\api\src\modules\notifications\reply-limit.ts`
- `apps\api\src\modules\notifications\routes.ts`
- `apps\api\src\modules\notifications\subscriptions.ts`
- `apps\api\src\modules\notifications\telegram-bot.ts`
- `apps\api\src\modules\notifications\webhook-auth.ts`

### apps/api/src/modules/solutions

- `apps\api\src\modules\solutions\detail.ts`
- `apps\api\src\modules\solutions\evaluation.ts`
- `apps\api\src\modules\solutions\list-query.ts`
- `apps\api\src\modules\solutions\routes.ts`
- `apps\api\src\modules\solutions\serialize.ts`

### apps/api/src/modules/sync

- `apps\api\src\modules\sync\cron-auth.ts`
- `apps\api\src\modules\sync\news-digest-write.ts`
- `apps\api\src\modules\sync\news-sheets-client.ts`
- `apps\api\src\modules\sync\news-sync.ts`
- `apps\api\src\modules\sync\routes.ts`
- `apps\api\src\modules\sync\schedule.ts`
- `apps\api\src\modules\sync\service.ts`
- `apps\api\src\modules\sync\sheets-client.ts`
- `apps\api\src\modules\sync\status.ts`
- `apps\api\src\modules\sync\sync-shared.ts`

### apps/api/src/modules/tags

- `apps\api\src\modules\tags\colors.ts`
- `apps\api\src\modules\tags\read.ts`
- `apps\api\src\modules\tags\routes.ts`
- `apps\api\src\modules\tags\write.ts`

### apps/api/src/plugins

- `apps\api\src\plugins\autoload.ts`
- `apps\api\src\plugins\errors.ts`
- `apps\api\src\plugins\request-context.ts`

### apps/api/src/scripts

- `apps\api\src\scripts\telegram-webhook.ts`

### apps/web

- `apps\web\components.json`
- `apps\web\next-env.d.ts`
- `apps\web\next.config.ts`
- `apps\web\package.json`
- `apps\web\postcss.config.mjs`
- `apps\web\tsconfig.json`
- `apps\web\tsconfig.tsbuildinfo`

### apps/web/src

- `apps\web\src\next-redirects.test.ts`

### apps/web/src/app

- `apps\web\src\app\error.tsx`
- `apps\web\src\app\global-error.tsx`
- `apps\web\src\app\globals.css`
- `apps\web\src\app\layout.tsx`
- `apps\web\src\app\not-found.tsx`

### apps/web/src/app/(app)

- `apps\web\src\app\(app)\layout.tsx`
- `apps\web\src\app\(app)\page.tsx`

### apps/web/src/app/(app)/analytics

- `apps\web\src\app\(app)\analytics\page.tsx`

### apps/web/src/app/(app)/news

- `apps\web\src\app\(app)\news\page.tsx`

### apps/web/src/app/(app)/portfolio

- `apps\web\src\app\(app)\portfolio\page.tsx`

### apps/web/src/app/(app)/solutions/[id]

- `apps\web\src\app\(app)\solutions\[id]\page.test.tsx`
- `apps\web\src\app\(app)\solutions\[id]\page.tsx`

### apps/web/src/app/(app)/sync

- `apps\web\src\app\(app)\sync\page.tsx`

### apps/web/src/app/(app)/tags

- `apps\web\src\app\(app)\tags\page.tsx`

### apps/web/src/components/analytics

- `apps\web\src\components\analytics\analytics-screen.test.tsx`
- `apps\web\src\components\analytics\analytics-screen.tsx`

### apps/web/src/components/common

- `apps\web\src\components\common\data-table.tsx`
- `apps\web\src\components\common\empty-state.tsx`
- `apps\web\src\components\common\error-callout.tsx`
- `apps\web\src\components\common\external-link.test.tsx`
- `apps\web\src\components\common\external-link.tsx`
- `apps\web\src\components\common\linkified-text.test.tsx`
- `apps\web\src\components\common\linkified-text.tsx`
- `apps\web\src\components\common\page-head.tsx`
- `apps\web\src\components\common\stat-card.tsx`
- `apps\web\src\components\common\toast-provider.tsx`

### apps/web/src/components/detail

- `apps\web\src\components\detail\content-sections.tsx`
- `apps\web\src\components\detail\detail-header.tsx`
- `apps\web\src\components\detail\detail-screen.test.tsx`
- `apps\web\src\components\detail\detail-screen.tsx`
- `apps\web\src\components\detail\evaluation-panel.test.tsx`
- `apps\web\src\components\detail\evaluation-panel.tsx`
- `apps\web\src\components\detail\media-gallery.tsx`
- `apps\web\src\components\detail\solution-steps.tsx`
- `apps\web\src\components\detail\use-unsaved-warning.ts`

### apps/web/src/components/layout

- `apps\web\src\components\layout\app-shell-sidebar-toggle.test.tsx`
- `apps\web\src\components\layout\app-shell.test.tsx`
- `apps\web\src\components\layout\app-shell.tsx`
- `apps\web\src\components\layout\mobile-drawer.tsx`
- `apps\web\src\components\layout\offline-banner.tsx`
- `apps\web\src\components\layout\optimistic-count.test.ts`
- `apps\web\src\components\layout\optimistic-count.ts`
- `apps\web\src\components\layout\picks-provider.test.tsx`
- `apps\web\src\components\layout\picks-provider.tsx`
- `apps\web\src\components\layout\sidebar.tsx`
- `apps\web\src\components\layout\skip-link.tsx`
- `apps\web\src\components\layout\sync-status.tsx`
- `apps\web\src\components\layout\topbar.tsx`

### apps/web/src/components/library

- `apps\web\src\components\library\cover-image.tsx`
- `apps\web\src\components\library\date-range-filter.tsx`
- `apps\web\src\components\library\library-cache.test.tsx`
- `apps\web\src\components\library\library-empty-results.tsx`
- `apps\web\src\components\library\library-filters.test.tsx`
- `apps\web\src\components\library\library-filters.tsx`
- `apps\web\src\components\library\library-leave-list.test.tsx`
- `apps\web\src\components\library\library-pagination.tsx`
- `apps\web\src\components\library\library-scoped-facets.test.tsx`
- `apps\web\src\components\library\library-screen-scroll.test.tsx`
- `apps\web\src\components\library\library-screen.test.tsx`
- `apps\web\src\components\library\library-screen.tsx`
- `apps\web\src\components\library\library-section-filters.test.tsx`
- `apps\web\src\components\library\library-select.test.tsx`
- `apps\web\src\components\library\library-select.tsx`
- `apps\web\src\components\library\library-tabs-state.test.tsx`
- `apps\web\src\components\library\library-tabs.fixture.ts`
- `apps\web\src\components\library\library-tabs.test.tsx`
- `apps\web\src\components\library\library-tabs.tsx`
- `apps\web\src\components\library\library-toolbar.tsx`
- `apps\web\src\components\library\pick-buttons.test.tsx`
- `apps\web\src\components\library\pick-buttons.tsx`
- `apps\web\src\components\library\portfolio-pick.test.tsx`
- `apps\web\src\components\library\solution-card.tsx`
- `apps\web\src\components\library\solution-grid.tsx`
- `apps\web\src\components\library\visible-solutions.test.ts`
- `apps\web\src\components\library\visible-solutions.ts`

### apps/web/src/components/news

- `apps\web\src\components\news\news-cluster-card.tsx`
- `apps\web\src\components\news\news-cluster-deal-card.tsx`
- `apps\web\src\components\news\news-cluster-panel.tsx`
- `apps\web\src\components\news\news-clusters-content.test.tsx`
- `apps\web\src\components\news\news-clusters-fixtures.ts`
- `apps\web\src\components\news\news-clusters.test.tsx`
- `apps\web\src\components\news\news-clusters.tsx`
- `apps\web\src\components\news\news-deal-filters.tsx`
- `apps\web\src\components\news\news-deal-list.tsx`
- `apps\web\src\components\news\news-deals.test.tsx`
- `apps\web\src\components\news\news-deals.tsx`
- `apps\web\src\components\news\news-screen.test.tsx`
- `apps\web\src\components\news\news-screen.tsx`
- `apps\web\src\components\news\news-table.test.tsx`
- `apps\web\src\components\news\news-table.tsx`

### apps/web/src/components/portfolio

- `apps\web\src\components\portfolio\portfolio-document.test.tsx`
- `apps\web\src\components\portfolio\portfolio-document.tsx`
- `apps\web\src\components\portfolio\portfolio-screen.test.tsx`
- `apps\web\src\components\portfolio\portfolio-screen.tsx`
- `apps\web\src\components\portfolio\portfolio-selection.test.tsx`
- `apps\web\src\components\portfolio\portfolio-selection.tsx`
- `apps\web\src\components\portfolio\portfolio-settings.tsx`

### apps/web/src/components/sync

- `apps\web\src\components\sync\sync-schedule.test.tsx`
- `apps\web\src\components\sync\sync-schedule.tsx`
- `apps\web\src\components\sync\sync-screen.test.tsx`
- `apps\web\src\components\sync\sync-screen.tsx`
- `apps\web\src\components\sync\sync-status-data.ts`

### apps/web/src/components/tags

- `apps\web\src\components\tags\tag-dot.test.tsx`
- `apps\web\src\components\tags\tag-dot.tsx`
- `apps\web\src\components\tags\tag-editor.tsx`
- `apps\web\src\components\tags\tag-fields.ts`
- `apps\web\src\components\tags\tag-manager-screen.test.tsx`
- `apps\web\src\components\tags\tag-manager-screen.tsx`
- `apps\web\src\components\tags\tag-merge-dialog.tsx`

### apps/web/src/components/ui

- `apps\web\src\components\ui\badge.tsx`
- `apps\web\src\components\ui\button.tsx`
- `apps\web\src\components\ui\card.tsx`
- `apps\web\src\components\ui\dialog.dismiss.test.tsx`
- `apps\web\src\components\ui\dialog.native.test.tsx`
- `apps\web\src\components\ui\dialog.test.tsx`
- `apps\web\src\components\ui\dialog.tsx`
- `apps\web\src\components\ui\input.tsx`
- `apps\web\src\components\ui\label.tsx`
- `apps\web\src\components\ui\skeleton.tsx`
- `apps\web\src\components\ui\switch.test.tsx`
- `apps\web\src\components\ui\switch.tsx`
- `apps\web\src\components\ui\table.test.tsx`
- `apps\web\src\components\ui\table.tsx`
- `apps\web\src\components\ui\textarea.tsx`

### apps/web/src/lib

- `apps\web\src\lib\api-client.test.ts`
- `apps\web\src\lib\api-client.ts`
- `apps\web\src\lib\fetch-all-solutions.test.ts`
- `apps\web\src\lib\fetch-all-solutions.ts`
- `apps\web\src\lib\filter-counts.ts`
- `apps\web\src\lib\fonts.ts`
- `apps\web\src\lib\layer0-lib.test.ts`
- `apps\web\src\lib\library-dates.ts`
- `apps\web\src\lib\library-query.ts`
- `apps\web\src\lib\library-section-filters.ts`
- `apps\web\src\lib\news-view.test.ts`
- `apps\web\src\lib\news-view.ts`
- `apps\web\src\lib\portfolio-eligibility.ts`
- `apps\web\src\lib\portfolio-presets.test.ts`
- `apps\web\src\lib\portfolio-presets.ts`
- `apps\web\src\lib\safe-url.test.ts`
- `apps\web\src\lib\safe-url.ts`
- `apps\web\src\lib\solution-view.ts`
- `apps\web\src\lib\solutions-fixture.ts`
- `apps\web\src\lib\use-evaluation.ts`
- `apps\web\src\lib\use-resource.test.tsx`
- `apps\web\src\lib\use-resource.ts`
- `apps\web\src\lib\use-solution-edits.test.ts`
- `apps\web\src\lib\use-solution-edits.ts`
- `apps\web\src\lib\use-tags.ts`
- `apps\web\src\lib\utils.ts`

### apps/worker

- `apps\worker\package.json`
- `apps\worker\tsconfig.json`

### apps/worker/src

- `apps\worker\src\index.ts`

### packages/contracts

- `packages\contracts\package.json`
- `packages\contracts\tsconfig.json`

### packages/contracts/src

- `packages\contracts\src\enums.ts`
- `packages\contracts\src\envelope.ts`
- `packages\contracts\src\evaluation.ts`
- `packages\contracts\src\filters.ts`
- `packages\contracts\src\index.ts`
- `packages\contracts\src\news.ts`
- `packages\contracts\src\solution.ts`
- `packages\contracts\src\sync-schedule.ts`
- `packages\contracts\src\tags.ts`

### packages/contracts/src/__tests__

- `packages\contracts\src\__tests__\contracts.test.ts`
- `packages\contracts\src\__tests__\news.test.ts`
- `packages\contracts\src\__tests__\tags.test.ts`

### packages/core

- `packages\core\package.json`
- `packages\core\tsconfig.json`

### packages/core/src

- `packages\core\src\core.test.ts`
- `packages\core\src\index.ts`
- `packages\core\src\slug.ts`
- `packages\core\src\tag-color.ts`

### packages/core/src/__tests__

- `packages\core\src\__tests__\core.test.ts`
- `packages\core\src\__tests__\grid.test.ts`
- `packages\core\src\__tests__\news-digest-fixture.ts`
- `packages\core\src\__tests__\news-digest.test.ts`
- `packages\core\src\__tests__\news-fixture.ts`
- `packages\core\src\__tests__\news-sheet.test.ts`
- `packages\core\src\__tests__\sheet.test.ts`
- `packages\core\src\__tests__\sync-schedule.test.ts`
- `packages\core\src\__tests__\tag-color.test.ts`

### packages/core/src/sheet

- `packages\core\src\sheet\grid.ts`
- `packages\core\src\sheet\news-digest.ts`
- `packages\core\src\sheet\news.ts`
- `packages\core\src\sheet\parse.ts`

### packages/core/src/sort

- `packages\core\src\sort\comparator.ts`

### packages/core/src/status

- `packages\core\src\status\transition.ts`

### packages/core/src/sync

- `packages\core\src\sync\schedule.ts`

### packages/core/src/time

- `packages\core\src\time\tz.ts`

### packages/db

- `packages\db\README.md`
- `packages\db\drizzle.config.ts`
- `packages\db\package.json`
- `packages\db\tsconfig.json`

### packages/db/drizzle

- `packages\db\drizzle\0001_auth.sql`
- `packages\db\drizzle\0002_solutions.sql`
- `packages\db\drizzle\0003_sync_logs.sql`
- `packages\db\drizzle\0004_descriptive_sheet_text.sql`
- `packages\db\drizzle\0005_news_pricing.sql`
- `packages\db\drizzle\0006_news_clusters_deals.sql`
- `packages\db\drizzle\0007_solution_like_read.sql`
- `packages\db\drizzle\0008_notification_deliveries.sql`
- `packages\db\drizzle\0009_telegram_subscriptions.sql`

### packages/db/drizzle/meta

- `packages\db\drizzle\meta\0001_snapshot.json`
- `packages\db\drizzle\meta\0002_snapshot.json`
- `packages\db\drizzle\meta\0003_snapshot.json`
- `packages\db\drizzle\meta\0004_snapshot.json`
- `packages\db\drizzle\meta\0005_snapshot.json`
- `packages\db\drizzle\meta\0006_snapshot.json`
- `packages\db\drizzle\meta\0007_snapshot.json`
- `packages\db\drizzle\meta\0008_snapshot.json`
- `packages\db\drizzle\meta\0009_snapshot.json`
- `packages\db\drizzle\meta\_journal.json`

### packages/db/sql

- `packages\db\sql\supabase-cron-sync.sql`

### packages/db/src

- `packages\db\src\client.ts`
- `packages\db\src\index.ts`
- `packages\db\src\migrate.ts`
- `packages\db\src\seed.ts`

### packages/db/src/__tests__

- `packages\db\src\__tests__\client.test.ts`
- `packages\db\src\__tests__\schema.test.ts`

### packages/db/src/schema

- `packages\db\src\schema\auth.ts`
- `packages\db\src\schema\index.ts`
- `packages\db\src\schema\news.ts`
- `packages\db\src\schema\notifications.ts`
- `packages\db\src\schema\solutions.ts`
- `packages\db\src\schema\sync.ts`
- `packages\db\src\schema\tags.ts`
- `packages\db\src\schema\telegram.ts`
