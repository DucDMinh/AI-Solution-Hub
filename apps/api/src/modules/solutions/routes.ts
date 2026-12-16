import type { FastifyPluginAsync } from 'fastify';
import type { Pool } from 'pg';
import { EvaluationPatchSchema } from '@aih/contracts';
import { ApiError, ok } from '../../plugins/errors.ts';
import { updateEvaluation } from './evaluation.ts';
import { filterAndSortSolutions, paginate, parseListQuery } from './list-query.ts';
import { serializeSolution } from './serialize.ts';
import { navigation } from './detail.ts';
import type { SolutionRow } from './solution-cache.ts';

const routes: FastifyPluginAsync = async (app) => {
  app.get('/api/solutions', async (request) => {
    const query = parseListQuery(request.query);
    const { rows, tagLabels } = await app.solutionCache.snapshot();
    const sorted = filterAndSortSolutions(rows, query, tagLabels);
    const page = paginate(sorted, query.page, query.pageSize);
    return {
      data: page.items.map((row) => serializeSolution(row)),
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
      data: serializeSolution(row),
      previousId: nav.previousId,
      nextId: nav.nextId,
    };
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
