import type { FastifyPluginAsync } from 'fastify';
import { ApiError, ok } from '../../plugins/errors.ts';
import { readSyncSchedule, updateSyncSchedule } from './schedule.ts';
import { runSync } from './service.ts';
import { sheetsClientFromEnv } from './sheets-client.ts';
import { readSyncStatus } from './status.ts';

const routes: FastifyPluginAsync = async (app) => {
  app.post('/api/sync', async (request) => {
    const client = app.sheetsClient ?? sheetsClientFromEnv();
    if (!client) throw new ApiError(503, 'SYNC_NOT_CONFIGURED', 'Chưa cấu hình kết nối Google Sheet.');
    const result = await runSync(app.pool, client, (error) => {
      // Chỉ log mã và message: lỗi pg có thể mang theo giá trị dòng dữ liệu trong `detail`.
      const { code, message } = error as { code?: string; message?: string };
      request.log.error({ code, message }, 'sync failed');
    });
    return ok(result);
  });

  app.get('/api/sync/status', async () => {
    return ok(await readSyncStatus(app.pool));
  });

  app.get('/api/sync/schedule', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    return ok(await readSyncSchedule());
  });

  app.patch('/api/sync/schedule', async (request) => {
    return ok(await updateSyncSchedule(request.body));
  });
};

export default routes;
