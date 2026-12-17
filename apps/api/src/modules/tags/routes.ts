import type { FastifyPluginAsync } from 'fastify';
import type { Pool } from 'pg';
import { TagCountQuerySchema, TagCreateSchema, TagMergeSchema, TagPatchSchema, TagPathIdSchema } from '@aih/contracts';
import { ok } from '../../plugins/errors.ts';
import { buildTagGroups } from './read.ts';
import { createTag, mergeTags, patchTag } from './write.ts';

const routes: FastifyPluginAsync = async (app) => {
  const pool = (app as typeof app & { pool: Pool }).pool;

  // Đếm từ cùng snapshot cache với `/api/solutions`: trong TTL không đọc lại ai_solutions/tag_definitions.
  app.get('/api/tags', async (request) => {
    // `home=1` (CR-067) được schema chấp nhận nhưng không đổi kết quả: đếm theo `status` của Sheet.
    const { read, status, shortlisted, liked } = TagCountQuerySchema.parse(request.query);
    const snapshot = await app.solutionCache.snapshot();
    return ok(buildTagGroups(snapshot, { read, statuses: status, shortlisted, liked }));
  });

  // Ba route ghi vô hiệu cache ảnh chụp Solutions trong finally: thẻ đổi nhãn/màu/alias ảnh hưởng mọi danh sách.
  app.post('/api/tags', async (request, reply) => {
    try {
      const tag = await createTag(pool, TagCreateSchema.parse(request.body));
      return reply.code(201).send(ok(tag));
    } finally {
      app.solutionCache.invalidate();
    }
  });

  app.patch<{ Params: { id: string } }>('/api/tags/:id', async (request) => {
    try {
      return ok(await patchTag(pool, TagPathIdSchema.parse(request.params.id), TagPatchSchema.parse(request.body)));
    } finally {
      app.solutionCache.invalidate();
    }
  });

  app.post('/api/tags/merge', async (request) => {
    try {
      return ok(await mergeTags(pool, TagMergeSchema.parse(request.body)));
    } finally {
      app.solutionCache.invalidate();
    }
  });
};

export default routes;
