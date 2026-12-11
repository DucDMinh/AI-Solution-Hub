import type { FastifyPluginAsync } from 'fastify';
import type { Pool } from 'pg';
import { TagCountQuerySchema, TagCreateSchema, TagMergeSchema, TagPatchSchema, TagPathIdSchema } from '@aih/contracts';
import { ok } from '../../plugins/errors.ts';
import { readTagGroups } from './read.ts';
import { createTag, mergeTags, patchTag } from './write.ts';

const routes: FastifyPluginAsync = async (app) => {
  const pool = (app as typeof app & { pool: Pool }).pool;

  app.get('/api/tags', async (request) => {
    const { read, status, shortlisted, liked } = TagCountQuerySchema.parse(request.query);
    return ok(await readTagGroups(pool, { read, statuses: status, shortlisted, liked }));
  });

  app.post('/api/tags', async (request, reply) => {
    const tag = await createTag(pool, TagCreateSchema.parse(request.body));
    return reply.code(201).send(ok(tag));
  });

  app.patch<{ Params: { id: string } }>('/api/tags/:id', async (request) => (
    ok(await patchTag(pool, TagPathIdSchema.parse(request.params.id), TagPatchSchema.parse(request.body)))
  ));

  app.post('/api/tags/merge', async (request) => ok(await mergeTags(pool, TagMergeSchema.parse(request.body))));
};

export default routes;
