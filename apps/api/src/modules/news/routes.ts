import type { FastifyPluginAsync } from 'fastify';
import type { Pool } from 'pg';
import { NewsClustersQuerySchema, NewsDealsQuerySchema } from '@aih/contracts';
import { ok } from '../../plugins/errors.ts';
import { readNews } from './read.ts';
import { readNewsClusterOptions, readNewsClusters } from './read-clusters.ts';
import { readNewsDeals } from './read-deals.ts';

const routes: FastifyPluginAsync = async (app) => {
  app.get('/api/news', async () => {
    const pool = (app as typeof app & { pool: Pool }).pool;
    return ok(await readNews(pool));
  });

  // Tham số sai → ZodError → 400 VALIDATION_ERROR qua error handler chung.
  app.get('/api/news/clusters', async (request) => {
    const query = NewsClustersQuerySchema.parse(request.query);
    const pool = (app as typeof app & { pool: Pool }).pool;
    return readNewsClusters(pool, query);
  });

  app.get('/api/news/deals', async (request) => {
    const query = NewsDealsQuerySchema.parse(request.query);
    const pool = (app as typeof app & { pool: Pool }).pool;
    return readNewsDeals(pool, query);
  });

  app.get('/api/news/cluster-options', async (request) => {
    const query = NewsClustersQuerySchema.parse(request.query);
    const pool = (app as typeof app & { pool: Pool }).pool;
    return readNewsClusterOptions(pool, query);
  });
};

export default routes;
