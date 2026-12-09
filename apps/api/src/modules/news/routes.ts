import type { FastifyPluginAsync } from 'fastify';
import type { Pool } from 'pg';
import { ok } from '../../plugins/errors.ts';
import { readNews } from './read.ts';

const routes: FastifyPluginAsync = async (app) => {
  app.get('/api/news', async () => {
    const pool = (app as typeof app & { pool: Pool }).pool;
    return ok(await readNews(pool));
  });
};

export default routes;
