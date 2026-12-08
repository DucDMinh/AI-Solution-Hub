import type { FastifyPluginAsync } from 'fastify';
import type { Pool } from 'pg';
import { ok } from '../../plugins/errors.ts';
import { requireAuth } from '../auth/service.ts';
import { readTagGroups } from './read.ts';

const routes: FastifyPluginAsync = async (app) => {
  app.get('/api/tags', async (request) => {
    await requireAuth(request);
    const pool = (app as typeof app & { pool: Pool }).pool;
    return ok(await readTagGroups(pool));
  });
};

export default routes;
