import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { loadEnv } from '../env.ts';
import { registerAutoload } from '../plugins/autoload.ts';
import { ok, fail } from '../plugins/errors.ts';
import { filterAndSortSolutions, paginate, type RawSolutionRow } from '../modules/solutions/list-query.ts';
import { createMockPool, emptyResult } from './mock-pool.ts';

function row(overrides: Partial<RawSolutionRow>): RawSolutionRow {
  return {
    id: 'a',
    title: 'A',
    domain: 'Tourism',
    tech_type: 'software',
    status: 'new',
    added_date: '2026-01-01',
    sheet_updated_at: '2026-01-01T00:00:00Z',
    synced_at: null,
    is_archived: false,
    feasibility: 'pending',
    is_shortlisted: false,
    scale_tier: null,
    internal_note: null,
    hardware: null,
    software: 'software',
    location: 'HCMC',
    impact: 'impact',
    tags_json: [],
    custom_tags: [],
    ...overrides,
  };
}

describe('API foundation', () => {
  it('response helpers use { data } / { error } envelope', () => {
    expect(ok({ ok: true })).toEqual({ data: { ok: true } });
    expect(fail('VALIDATION_ERROR', 'message')).toEqual({ error: { code: 'VALIDATION_ERROR', message: 'message' } });
  });

  it('Fastify health + request ẩn danh đọc được solutions/tags', async () => {
    const { pool } = createMockPool(() => emptyResult());
    const app = await buildApp({ pool });
    try {
      expect((await app.inject({ method: 'GET', url: '/health' })).json()).toEqual({ data: { status: 'ok' } });
      const solutionsResponse = await app.inject({ method: 'GET', url: '/api/solutions' });
      expect(solutionsResponse.statusCode, solutionsResponse.body).toBe(200);
      expect(solutionsResponse.json()).toMatchObject({ data: [], pagination: { total: 0 } });
      const tagsResponse = await app.inject({ method: 'GET', url: '/api/tags' });
      expect(tagsResponse.statusCode, tagsResponse.body).toBe(200);
      expect(tagsResponse.json()).toEqual({ data: [] });
    } finally {
      await app.close();
    }
  });

  it.each([
    ['GET', '/api/auth/session'],
    ['POST', '/api/auth/login'],
    ['POST', '/api/auth/logout'],
    ['POST', '/api/auth/change-password'],
  ] as const)('%s %s không còn tồn tại → 404', async (method, url) => {
    const { pool } = createMockPool(() => emptyResult());
    const app = await buildApp({ pool });
    try {
      const response = await app.inject({ method, url });
      expect(response.statusCode, response.body).toBe(404);
      expect(response.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
    } finally {
      await app.close();
    }
  });

  it.each([
    ['POST', '/api/sync'],
    ['PATCH', '/api/solutions/a/evaluation'],
  ] as const)('%s %s với Origin lạ → 403 ORIGIN_DENIED, không chạm DB', async (method, url) => {
    const { pool, calls } = createMockPool(() => emptyResult());
    const app = await buildApp({ pool });
    try {
      const response = await app.inject({
        method,
        url,
        headers: { origin: 'https://evil.example' },
        payload: { is_shortlisted: true },
      });
      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({ error: { code: 'ORIGIN_DENIED' } });
      expect(calls).toEqual([]);
    } finally {
      await app.close();
    }
  });

  it('loadEnv production chỉ cần DATABASE_URL', () => {
    const env = loadEnv({ NODE_ENV: 'production', DATABASE_URL: 'postgres://db.example/aih' });
    expect(env).toEqual({ NODE_ENV: 'production', PORT: 4000, DATABASE_URL: 'postgres://db.example/aih' });
    expect(() => loadEnv({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL/);
  });

  it('@fastify/autoload registers src/modules/*/routes.ts style plugin without barrel registration', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'aih-autoload-'));
    await writeFile(
      join(dir, 'routes.ts'),
      `import type { FastifyPluginAsync } from 'fastify';\nconst routes: FastifyPluginAsync = async (app) => { app.get('/__autoload-test', async () => ({ data: true })); };\nexport default routes;\n`,
    );
    const app = Fastify();
    await registerAutoload(app, dir);
    try {
      const response = await app.inject({ method: 'GET', url: '/__autoload-test' });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ data: true });
    } finally {
      await app.close();
    }
  });

  it('filter + sort + pagination uses stable ordering and excludes archived', () => {
    const rows = [
      row({ id: 'b', sheet_updated_at: '2026-01-01T00:00:00Z', added_date: '2026-01-01' }),
      row({ id: 'a', sheet_updated_at: '2026-01-01T00:00:00Z', added_date: '2026-01-01' }),
      row({ id: 'c', sheet_updated_at: '2026-01-02T00:00:00Z', added_date: '2026-01-01' }),
      row({ id: 'z', is_archived: true, sheet_updated_at: '2027-01-01T00:00:00Z' }),
    ];
    const query = {
      page: 1,
      pageSize: 2,
      shortlisted: undefined,
      domain: undefined,
      techType: undefined,
      tags: undefined,
      status: undefined,
      feasibility: undefined,
      scaleTier: undefined,
      search: undefined,
      sort: 'newest' as const,
    };
    const sorted = filterAndSortSolutions(rows, query, new Map());
    expect(sorted.map((r) => r.id)).toEqual(['c', 'a', 'b']);
    expect(paginate(sorted, 1, 2)).toEqual({ items: sorted.slice(0, 2), total: 3, totalPages: 2 });
  });

  it('filterAndSortSolutions oldest sort is stable ascending', () => {
    const baseQuery = {
      page: 1,
      pageSize: 2,
      shortlisted: undefined,
      domain: undefined,
      techType: undefined,
      tags: undefined,
      status: undefined,
      feasibility: undefined,
      scaleTier: undefined,
      search: undefined,
    };
    const rows = [
      row({ id: 'a', sheet_updated_at: '2026-01-01T00:00:00Z', added_date: '2026-01-01' }),
      row({ id: 'b', sheet_updated_at: '2026-01-02T00:00:00Z', added_date: '2026-01-01' }),
      row({ id: 'c', sheet_updated_at: '2026-01-01T00:00:00Z', added_date: '2026-01-02' }),
    ];
    const oldestQuery = { ...baseQuery, sort: 'oldest' as const };
    const sorted = filterAndSortSolutions(rows, oldestQuery, new Map());
    expect(sorted.map((r) => r.id)).toEqual(['a', 'c', 'b']);
  });

  it('filterAndSortSolutions feasible_first sort ranks feasible before pending before not_feasible', () => {
    const baseQuery = {
      page: 1,
      pageSize: 2,
      shortlisted: undefined,
      domain: undefined,
      techType: undefined,
      tags: undefined,
      status: undefined,
      feasibility: undefined,
      scaleTier: undefined,
      search: undefined,
    };
    const rows = [
      row({ id: 'a', feasibility: 'not_feasible' }),
      row({ id: 'b', feasibility: 'feasible' }),
      row({ id: 'c', feasibility: 'pending' }),
    ];
    const feasibleFirstQuery = { ...baseQuery, sort: 'feasible_first' as const };
    const sorted = filterAndSortSolutions(rows, feasibleFirstQuery, new Map());
    expect(sorted.map((r) => r.id)).toEqual(['b', 'c', 'a']);
  });
});
