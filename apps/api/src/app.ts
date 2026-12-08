import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import { Pool } from 'pg';
import { createDb } from '@aih/db';
import { registerAutoload } from './plugins/autoload.ts';
import { fail, registerErrors } from './plugins/errors.ts';
import { registerRequestContext } from './plugins/request-context.ts';
import { bootstrapAdmin } from './modules/auth/bootstrap.ts';
import type { SheetsClient } from './modules/sync/sheets-client.ts';

declare module 'fastify' {
  interface FastifyInstance {
    pool: Pool;
    sheetsClient: SheetsClient | null;
  }
}

export interface BuildAppOptions {
  pool?: Pool;
  bootstrapAdmin?: boolean;
  logger?: boolean;
  /** Test truyền client giả; production đọc env tại từng request. */
  sheetsClient?: SheetsClient;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? false });
  const pool = options.pool ?? createDb();
  app.decorate('pool', pool);
  app.decorate('sheetsClient', options.sheetsClient ?? null);
  registerErrors(app);
  await app.register(cookie);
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

  if (options.bootstrapAdmin) await bootstrapAdmin(pool);

  app.addHook('onClose', async () => {
    if (!options.pool) await pool.end();
  });

  return app;
}
