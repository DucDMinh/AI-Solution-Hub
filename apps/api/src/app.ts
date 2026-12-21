import Fastify, { type FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import { createDb } from '@aih/db';
import { registerAutoload } from './plugins/autoload.ts';
import { fail, registerErrors } from './plugins/errors.ts';
import { registerRequestContext } from './plugins/request-context.ts';
import type { NewsSheetsClient } from './modules/sync/news-sheets-client.ts';
import type { SheetsClient } from './modules/sync/sheets-client.ts';
import type { Notifier } from './modules/notifications/config.ts';
import type { TelegramBot } from './modules/notifications/telegram-bot.ts';
import { createSolutionCache, parseSolutionCacheTtl, type SolutionCache } from './modules/solutions/solution-cache.ts';
import { createAutoCoverRunner, type AutoCoverRunner } from './modules/solutions/auto-cover/runner.ts';

export interface TelegramWebhookConfig {
  bot: TelegramBot;
  secret: string;
  now?: () => number;
}

declare module 'fastify' {
  interface FastifyInstance {
    pool: Pool;
    /** Test inject notifier giả; production để `null` và route đọc env Telegram tại request. */
    notifier: Notifier | null;
    telegramWebhook: TelegramWebhookConfig | null;
    /**
     * Pool session (env `DATABASE_URL_SESSION`, session mode 5432) cho mọi lệnh `cron.*` (CR-028).
     * `null` = chưa cấu hình → route trả 503; KHÔNG fallback về `DATABASE_URL` (pooler 6543 không
     * hỗ trợ `cron.*` được Supabase tài liệu hoá). Test inject qua `BuildAppOptions.syncSchedulePool`.
     */
    syncSchedulePool: Pool | null;
    sheetsClient: SheetsClient | null;
    newsSheetsClient: NewsSheetsClient | null;
    /** Test inject token cron; production đọc env `SYNC_CRON_TOKEN` tại request. */
    syncCronToken: string | null;
    /** Cache ảnh chụp `ai_solutions` theo instance (CR-063); không tải trước, không timer. */
    solutionCache: SolutionCache;
    /** Tác vụ nền tự lấy ảnh nguồn sau sync Solutions (CR-069); `null` = tắt (mặc định test). */
    autoCover: AutoCoverRunner | null;
  }
}

export interface BuildAppOptions {
  pool?: Pool;
  /** Test inject TTL/đồng hồ/timeout; thắng `SOLUTION_INDEX_TTL_MS` (kể cả `ttlMs: 0`). */
  solutionCache?: { ttlMs?: number; now?: () => number; loadTimeoutMs?: number };
  /** Test inject pool session cho `cron.*`; thiếu thì buildApp tạo từ env `DATABASE_URL_SESSION`. */
  syncSchedulePool?: Pool;
  logger?: boolean;
  /** Test truyền client giả; production đọc env tại từng request. */
  sheetsClient?: SheetsClient;
  /** Test truyền client Tin tức giả; thiếu thì route đọc env (trừ khi đã inject `sheetsClient`). */
  newsSheetsClient?: NewsSheetsClient;
  /** Test truyền notifier giả; thiếu thì route đọc env Telegram (trừ khi đã inject `sheetsClient`). */
  notifier?: Notifier;
  telegramWebhook?: TelegramWebhookConfig;
  /** Test truyền token cron; thiếu thì route đọc env `SYNC_CRON_TOKEN` (CR-027). */
  syncCronToken?: string;
  /** Test inject runner tự lấy ảnh (CR-069); thiếu thì dùng `enableAutoCover`. */
  autoCover?: AutoCoverRunner | null;
  /** Bật runner thật từ pool + invalidate cache (server.ts truyền; test mặc định tắt). */
  enableAutoCover?: boolean;
}

/** Pool session riêng cho `cron.*`; không có env → `null` (route trả 503, không tự dùng `DATABASE_URL`). */
function sessionPoolFromEnv(): Pool | null {
  const url = process.env.DATABASE_URL_SESSION;
  return url ? new Pool({ connectionString: url }) : null;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? false });
  const pool = options.pool ?? createDb();
  const syncSchedulePool = options.syncSchedulePool ?? sessionPoolFromEnv();
  app.decorate('pool', pool);
  app.decorate('solutionCache', createSolutionCache(pool, {
    ttlMs: options.solutionCache?.ttlMs ?? parseSolutionCacheTtl(process.env.SOLUTION_INDEX_TTL_MS),
    now: options.solutionCache?.now,
    loadTimeoutMs: options.solutionCache?.loadTimeoutMs,
    onLoad: (stats) => app.log.info({ event: 'solution_cache_load', ...stats }),
  }));
  app.decorate('syncSchedulePool', syncSchedulePool);
  app.decorate('sheetsClient', options.sheetsClient ?? null);
  app.decorate('newsSheetsClient', options.newsSheetsClient ?? null);
  app.decorate('notifier', options.notifier ?? null);
  app.decorate('telegramWebhook', options.telegramWebhook ?? null);
  app.decorate('syncCronToken', options.syncCronToken ?? null);
  // Runner nền CR-069: test inject qua `options.autoCover`; production bật `enableAutoCover`.
  // `onImageWritten` vô hiệu cache để lần đọc kế tiếp thấy URL vừa ghi; lỗi chỉ ghi log.
  const autoCover = options.autoCover !== undefined
    ? options.autoCover
    : options.enableAutoCover
      ? createAutoCoverRunner({
          pool,
          onImageWritten: () => app.solutionCache.invalidate(),
          onError: (error) => app.log.error({ err: error }, 'auto cover run failed'),
        })
      : null;
  app.decorate('autoCover', autoCover);
  registerErrors(app);
  await registerRequestContext(app);
  await registerAutoload(app);

  app.get('/health', async () => ({ data: { status: 'ok' } }));
  app.get('/ready', async (_request, reply) => {
    try {
      await pool.query('SELECT 1');
      return { data: { status: 'ready' } };
    } catch (error) {
      app.log.error({ err: error }, 'readiness check failed');
      return reply
        .status(503)
        .send(fail('READY_CHECK_FAILED', 'Dịch vụ chưa sẵn sàng, vui lòng thử lại sau.'));
    }
  });

  app.addHook('onClose', async () => {
    if (!options.pool) await pool.end();
    // Pool session tạo nội bộ từ env mới tự trả; pool inject thuộc về caller.
    if (!options.syncSchedulePool && syncSchedulePool) await syncSchedulePool.end();
  });

  return app;
}
