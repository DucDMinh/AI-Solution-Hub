import type { FastifyPluginAsync } from 'fastify';
import { ApiError, ok } from '../../plugins/errors.ts';
import { newsSheetsClientFromEnv } from './news-sheets-client.ts';
import { runSync } from './service.ts';
import { sheetsClientFromEnv } from './sheets-client.ts';
import { readSyncStatus } from './status.ts';

const routes: FastifyPluginAsync = async (app) => {
  app.post('/api/sync', async (request) => {
    const client = app.sheetsClient ?? sheetsClientFromEnv();
    if (!client) throw new ApiError(503, 'SYNC_NOT_CONFIGURED', 'Chưa cấu hình kết nối Google Sheet.');
    // Test inject sheetsClient thì không bao giờ rơi về client Tin tức thật từ env.
    const newsClient = app.newsSheetsClient ?? (app.sheetsClient ? null : newsSheetsClientFromEnv());
    const result = await runSync(app.pool, client, (error) => {
      // Chỉ log mã và message: lỗi pg có thể mang theo giá trị dòng dữ liệu trong `detail`.
      const { code, message } = error as { code?: string; message?: string };
      request.log.error({ code, message }, 'sync failed');
    }, newsClient);
    return ok(result);
  });

  app.get('/api/sync/status', async () => {
    return ok(await readSyncStatus(app.pool));
  });
};

export default routes;
