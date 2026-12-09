import Fastify, { type FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import { createDb } from '@aih/db';
import { registerAutoload } from './plugins/autoload.ts';
import { fail, registerErrors } from './plugins/errors.ts';
import { registerRequestContext } from './plugins/request-context.ts';
import type { NewsSheetsClient } from './modules/sync/news-sheets-client.ts';
import type { SheetsClient } from './modules/sync/sheets-client.ts';

declare module 'fastify' {
  interface FastifyInstance {
    pool: Pool;
    sheetsClient: SheetsClient | null;
    newsSheetsClient: NewsSheetsClient | null;
  }
}

export interface BuildAppOptions {
  pool?: Pool;
  logger?: boolean;
  /** Test truyền client giả; production đọc env tại từng request. */
  sheetsClient?: SheetsClient;
  /** Test truyền client Tin tức giả; thiếu thì route đọc env (trừ khi đã inject `sheetsClient`). */
  newsSheetsClient?: NewsSheetsClient;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? false });
  const pool = options.pool ?? createDb();
  app.decorate('pool', pool);
  app.decorate('sheetsClient', options.sheetsClient ?? null);
  app.decorate('newsSheetsClient', options.newsSheetsClient ?? null);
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
  });

  return app;
}
