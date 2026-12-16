import type { FastifyPluginAsync } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { EvaluationPatchSchema } from '@aih/contracts';
import { ApiError, ok } from '../../plugins/errors.ts';
import { updateEvaluation } from './evaluation.ts';
import { filterAndSortSolutions, paginate, parseListQuery } from './list-query.ts';
import { serializeSolution } from './serialize.ts';
import { navigation } from './detail.ts';
import { homeStatus } from './home-status.ts';
import type { SolutionRow } from './solution-cache.ts';

const ScrolledIdSchema = z.string().min(1).max(120).refine((id) => !id.includes('\0'));
const ScrolledBatchSchema = z.object({ ids: z.array(ScrolledIdSchema).min(1).max(100) }).strict();

function serializeForScope(row: SolutionRow, home: boolean) {
  return serializeSolution(home ? { ...row, status: homeStatus(row) } : row);
}

const routes: FastifyPluginAsync = async (app) => {
  app.get('/api/solutions', async (request) => {
    const query = parseListQuery(request.query);
    const { rows, tagLabels } = await app.solutionCache.snapshot();
    const sorted = filterAndSortSolutions(rows, query, tagLabels);
    const page = paginate(sorted, query.page, query.pageSize);
    return {
      data: page.items.map((row) => serializeForScope(row, query.home === '1')),
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total: page.total,
        totalPages: page.totalPages,
      },
    };
  });

  app.get<{ Params: { id: string } }>('/api/solutions/:id', async (request) => {
    const query = parseListQuery(request.query);
    const pool = (app as typeof app & { pool: Pool }).pool;
    // Archived vẫn trả detail để deep-link / read / evaluation (API_SPEC §5).
    // Chỉ solution không tồn tại mới trả 404 SOLUTION_NOT_FOUND. Dòng luôn đọc tươi từ DB; cache chỉ cho điều hướng.
    const result = await pool.query<SolutionRow>('SELECT * FROM ai_solutions WHERE id = $1 LIMIT 1', [request.params.id]);
    const row = result.rows[0];
    if (!row) throw new ApiError(404, 'SOLUTION_NOT_FOUND', 'Không tìm thấy giải pháp.');

    const { rows, tagLabels } = await app.solutionCache.snapshot();
    const nav = navigation(filterAndSortSolutions(rows, query, tagLabels), row.id);
    return {
      data: serializeForScope(row, query.home === '1'),
      previousId: nav.previousId,
      nextId: nav.nextId,
    };
  });

  app.post('/api/solutions/scrolled', async (request) => {
    const { ids } = ScrolledBatchSchema.parse(request.body);
    const pool = (app as typeof app & { pool: Pool }).pool;
    const result = await pool.query(
      `UPDATE ai_solutions SET scrolled_at = NOW()
       WHERE id = ANY($1::varchar[]) AND status = 'new' AND NOT is_archived
         AND NOT is_read AND scrolled_at IS NULL`,
      [ids],
    );
    const updated = result.rowCount ?? 0;
    if (updated > 0) app.solutionCache.invalidate();
    return ok({ updated });
  });

  app.patch<{ Params: { id: string } }>('/api/solutions/:id/evaluation', async (request) => {
    const patch = EvaluationPatchSchema.parse(request.body);
    const pool = (app as typeof app & { pool: Pool }).pool;
    try {
      return ok(serializeSolution(await updateEvaluation(pool, request.params.id, patch)));
    } finally {
      // Vô hiệu cả khi ném lỗi (ví dụ NOTE_REQUIRED, 404): đường ghi đã qua cửa này thì cache không được giữ bản cũ.
      app.solutionCache.invalidate();
    }
  });
};

export default routes;
