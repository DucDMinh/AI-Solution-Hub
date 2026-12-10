import type { FastifyPluginAsync } from 'fastify';
import type { Pool } from 'pg';
import { EvaluationPatchSchema, type TagDefinitionDTO } from '@aih/contracts';
import { ApiError, ok } from '../../plugins/errors.ts';
import { updateEvaluation } from './evaluation.ts';
import { filterAndSortSolutions, paginate, parseListQuery, solutionTagLabels, type RawSolutionRow } from './list-query.ts';
import { serializeSolution, type SolutionRowForSerialize } from './serialize.ts';
import { navigation } from './detail.ts';

type SolutionRow = RawSolutionRow & SolutionRowForSerialize;

async function allSolutionRows(pool: Pool): Promise<SolutionRow[]> {
  const result = await pool.query<SolutionRow>('SELECT * FROM ai_solutions');
  return result.rows;
}

async function tagLabels(pool: Pool): Promise<Map<string, string[]>> {
  const result = await pool.query<Pick<TagDefinitionDTO, 'group_key' | 'slug' | 'display_label' | 'aliases'>>(
    'SELECT group_key, slug, display_label, aliases FROM tag_definitions ORDER BY id',
  );
  return solutionTagLabels(result.rows);
}

const routes: FastifyPluginAsync = async (app) => {
  app.get('/api/solutions', async (request) => {
    const query = parseListQuery(request.query);
    const pool = (app as typeof app & { pool: Pool }).pool;
    const [rows, labels] = await Promise.all([allSolutionRows(pool), tagLabels(pool)]);
    const sorted = filterAndSortSolutions(rows, query, labels);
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
    // Chỉ solution không tồn tại mới trả 404 SOLUTION_NOT_FOUND.
    const result = await pool.query<SolutionRow>('SELECT * FROM ai_solutions WHERE id = $1 LIMIT 1', [request.params.id]);
    const row = result.rows[0];
    if (!row) throw new ApiError(404, 'SOLUTION_NOT_FOUND', 'Không tìm thấy giải pháp.');

    const [rows, labels] = await Promise.all([allSolutionRows(pool), tagLabels(pool)]);
    const filteredSorted = filterAndSortSolutions(rows, query, labels);
    const nav = navigation(filteredSorted, row.id);
    return {
      data: serializeSolution(row),
      previousId: nav.previousId,
      nextId: nav.nextId,
    };
  });

  app.patch<{ Params: { id: string } }>('/api/solutions/:id/evaluation', async (request) => {
    const patch = EvaluationPatchSchema.parse(request.body);
    const pool = (app as typeof app & { pool: Pool }).pool;
    const row = await updateEvaluation(pool, request.params.id, patch);
    return ok(serializeSolution(row));
  });
};

export default routes;
