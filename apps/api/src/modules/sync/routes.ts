import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { SyncScheduleRequestSchema } from '@aih/contracts';
import { ApiError, ok } from '../../plugins/errors.ts';
import { assertSyncCronToken, syncCronTokenFromEnv } from './cron-auth.ts';
import { notifierFromEnv } from '../notifications/config.ts';
import { newsSheetsClientFromEnv } from './news-sheets-client.ts';
import { readSchedule, updateSchedule } from './schedule.ts';
import { runSync, type SyncResult, type SyncTrigger } from './service.ts';
import { sheetsClientFromEnv } from './sheets-client.ts';
import { readSyncStatus } from './status.ts';

const routes: FastifyPluginAsync = async (app) => {
  /** Một luồng chung cho lượt gọi tay và lượt cron (R-10/R-44); chỉ `triggerType` khác nhau. */
  async function startSync(request: FastifyRequest, triggerType: SyncTrigger): Promise<SyncResult> {
    const client = app.sheetsClient ?? sheetsClientFromEnv();
    if (!client) throw new ApiError(503, 'SYNC_NOT_CONFIGURED', 'Chưa cấu hình kết nối Google Sheet.');
    // Test inject sheetsClient thì không bao giờ rơi về client Tin tức thật từ env.
    const newsClient = app.newsSheetsClient ?? (app.sheetsClient ? null : newsSheetsClientFromEnv());
    // Cùng quy tắc với Tin tức: test inject sheetsClient mà không inject notifier thì tắt thông báo, không đọc env.
    const notifier = app.notifier ?? (app.sheetsClient ? null : notifierFromEnv(process.env, (message) => request.log.warn(message)));
    const notify = notifier ? {
      notifier,
      // Nhãn riêng: lỗi Telegram không làm đợt đồng bộ thất bại, người vận hành phải đọc được điều đó từ log.
      onNotifyError: (message: string, level: 'warn' | 'error') => {
        if (level === 'error') request.log.error({ channel: 'telegram' }, message);
        else request.log.warn({ channel: 'telegram' }, message);
      },
    } : null;
    // `claimed` chỉ bật khi đã giữ chỗ được `running`; 409/503 không được vô hiệu cache (không có ghi nào).
    let claimed = false;
    try {
      const result = await runSync(app.pool, client, (error) => {
        // Chỉ log mã và message: lỗi pg có thể mang theo giá trị dòng dữ liệu trong `detail`.
        const { code, message } = error as { code?: string; message?: string };
        request.log.error({ code, message }, 'sync failed');
      }, newsClient, triggerType, notify, {
        onSolutionsSettled: () => {
          claimed = true;
          app.solutionCache.invalidate();
        },
      });
      // Ảnh nguồn (CR-069) chạy nền SAU khi Solutions thành công: không await để không giữ
      // response, không đổi status/DTO và không đụng Tin tức/Telegram. Lỗi runner đã được nuốt
      // bên trong (`createAutoCoverRunner` không ném) nên `.catch` chỉ là lưới an toàn cuối.
      if (result.status === 'success' && app.autoCover) {
        void app.autoCover.run(result.syncId).catch(() => undefined);
      }
      return result;
    } finally {
      // Lần cuối sau `dispatchPending` (đã await trong runSync): phủ `notified_at` và mọi lỗi giữa chừng.
      if (claimed) app.solutionCache.invalidate();
    }
  }

  // Đường dự phòng gọi bằng curl/script: không token, contract không đổi.
  app.post('/api/sync', async (request) => {
    return ok(await startSync(request, 'manual'));
  });

  // Đường vận hành tự động (CR-027): kiểm token TRƯỚC — sai/thiếu thì không đụng tới sync.
  app.post('/api/sync/cron', async (request) => {
    assertSyncCronToken(app.syncCronToken ?? syncCronTokenFromEnv(), request.headers['x-sync-token']);
    return ok(await startSync(request, 'cron'));
  });

  app.get('/api/sync/status', async () => {
    return ok(await readSyncStatus(app.pool));
  });

  // CR-028: lịch tự động — CÔNG KHAI, không token (quyết định đã chốt, như POST /api/sync).
  // GET chỉ SELECT `cron.job` qua pool chính; POST chạy `cron.*` trên pool session (DATABASE_URL_SESSION).
  app.get('/api/sync/schedule', async () => {
    return ok(await readSchedule(app.pool));
  });

  app.post('/api/sync/schedule', async (request) => {
    const body = SyncScheduleRequestSchema.parse(request.body);
    return ok(await updateSchedule(app.syncSchedulePool, body.times));
  });
};

export default routes;
