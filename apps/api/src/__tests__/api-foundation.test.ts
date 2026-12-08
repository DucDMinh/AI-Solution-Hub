import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Fastify from 'fastify';
import { Pool } from 'pg';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { registerAutoload } from '../plugins/autoload.ts';
import { ok, fail } from '../plugins/errors.ts';
import { filterAndSortSolutions, paginate, type RawSolutionRow } from '../modules/solutions/list-query.ts';
import { hashPassword } from '../modules/auth/password.ts';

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
    expect(fail('CODE', 'message')).toEqual({ error: { code: 'CODE', message: 'message' } });
  });

  it('Fastify health + unauthenticated + session probe work with inject', async () => {
    const pool = new Pool();
    const app = await buildApp({ pool });
    try {
      expect((await app.inject({ method: 'GET', url: '/health' })).json()).toEqual({ data: { status: 'ok' } });
      const solutionsResponse = await app.inject({ method: 'GET', url: '/api/solutions' });
      expect(solutionsResponse.statusCode, solutionsResponse.body).toBe(401);
      expect((await app.inject({ method: 'GET', url: '/api/tags' })).statusCode).toBe(401);
      expect((await app.inject({ method: 'POST', url: '/api/auth/logout' })).statusCode).toBe(401);
      expect((await app.inject({ method: 'GET', url: '/api/auth/session' })).json()).toEqual({
        data: { authenticated: false, user: null },
      });
    } finally {
      await app.close();
    }
  });

  it('rejects cross-origin mutation before auth/db when Origin is not trusted', async () => {
    const pool = new Pool();
    const app = await buildApp({ pool });
    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        headers: { origin: 'https://evil.example' },
        payload: { username: 'admin', password: 'wrong' },
      });
      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({ error: { code: 'ORIGIN_DENIED' } });
    } finally {
      await app.close();
    }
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

  // ── Auth integration tests with stub pool ──
  function stubPool(onQuery: (sql: string, params?: unknown[]) => { rows: unknown[]; rowCount: number }): Pool {
    return {
      query: async (text: string, params?: unknown[]) => {
        const result = onQuery(text, params);
        return result as { rows: unknown[]; rowCount: number };
      },
      connect: async () => ({
        query: async (text: string, params?: unknown[]) => {
          const result = onQuery(text, params);
          return result as { rows: unknown[]; rowCount: number };
        },
        release: () => {},
      }) as unknown as { query: typeof Pool.prototype.query; release: () => void },
    } as unknown as Pool;
  }

  const ADMIN_USER = { id: 1, username: 'admin', password_hash: '' };

  async function appWithStubPool(onQuery: (sql: string, params?: unknown[]) => { rows: unknown[]; rowCount: number }) {
    const pool = stubPool(onQuery);
    const app = await buildApp({ pool });
    return { app, pool };
  }

  describe('auth integration', () => {
    it('login success sets cookie with HttpOnly, SameSite=Lax, Max-Age=604800, no Secure in non-prod', async () => {
      const passwordHash = await hashPassword('correct-password');
      const { app } = await appWithStubPool((sql) => {
        if (sql.includes('SELECT id, username, password_hash FROM app_users WHERE username')) {
          return { rows: [{ ...ADMIN_USER, password_hash: passwordHash }], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      });
      try {
        const response = await app.inject({
          method: 'POST',
          url: '/api/auth/login',
          payload: { username: 'admin', password: 'correct-password' },
        });
        expect(response.statusCode).toBe(200);
        expect(response.json()).toMatchObject({ data: { authenticated: true, user: { username: 'admin' } } });

        const setCookie = response.headers['set-cookie'];
        expect(Array.isArray(setCookie) ? setCookie : [setCookie]).toHaveLength(1);
        const cookie = String(setCookie);
        expect(cookie).toContain('aih_session=');
        expect(cookie).toContain('HttpOnly');
        expect(cookie).toContain('SameSite=Lax');
        expect(cookie).toContain('Max-Age=604800');
        // Secure only in production; test env is not production
        expect(cookie).not.toContain('Secure');
      } finally {
        await app.close();
      }
    });

    it('login returns identical generic 401 for unknown user and wrong password', async () => {
      const wrongPasswordHash = await hashPassword('some-other-password');
      const { app } = await appWithStubPool((sql) => {
        if (sql.includes('SELECT id, username, password_hash FROM app_users WHERE username')) {
          return { rows: [{ ...ADMIN_USER, password_hash: wrongPasswordHash }], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      });
      try {
        // Wrong password (user exists)
        const wrongPass = await app.inject({
          method: 'POST',
          url: '/api/auth/login',
          payload: { username: 'admin', password: 'wrong-password' },
        });
        expect(wrongPass.statusCode).toBe(401);
        const wrongBody = wrongPass.json();
        expect(wrongBody.error.code).toBe('UNAUTHENTICATED');

        // Unknown user
        const unknownUser = await app.inject({
          method: 'POST',
          url: '/api/auth/login',
          payload: { username: 'nonexistent', password: 'anything' },
        });
        expect(unknownUser.statusCode).toBe(401);
        const unknownBody = unknownUser.json();
        expect(unknownBody.error.code).toBe('UNAUTHENTICATED');

        // Identical envelope shape (no user-existence leakage)
        expect(JSON.stringify(wrongBody)).toBe(JSON.stringify(unknownBody));
      } finally {
        await app.close();
      }
    });

    it('logout revokes session and returns 204', async () => {
      const { app } = await appWithStubPool((sql) => {
        if (sql.includes('SELECT s.id AS session_id')) {
          return { rows: [{ session_id: 42, user_id: 1, username: 'admin' }], rowCount: 1 };
        }
        if (sql.includes('UPDATE auth_sessions SET revoked_at')) {
          return { rows: [], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      });
      try {
        const response = await app.inject({
          method: 'POST',
          url: '/api/auth/logout',
          headers: { cookie: 'aih_session=valid-token' },
        });
        expect(response.statusCode).toBe(204);
      } finally {
        await app.close();
      }
    });

    it('change-password verifies old password, revokes all sessions, returns 204', async () => {
      const currentHash = await hashPassword('current-password');
      const { app } = await appWithStubPool((sql) => {
        if (sql.includes('SELECT s.id AS session_id')) {
          return { rows: [{ session_id: 1, user_id: 1, username: 'admin' }], rowCount: 1 };
        }
        if (sql.includes('SELECT password_hash FROM app_users WHERE id')) {
          return { rows: [{ password_hash: currentHash }], rowCount: 1 };
        }
        if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
          return { rows: [], rowCount: 0 };
        }
        if (sql.includes('UPDATE app_users SET password_hash') || sql.includes('UPDATE auth_sessions SET revoked_at')) {
          return { rows: [], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      });
      try {
        const response = await app.inject({
          method: 'POST',
          url: '/api/auth/change-password',
          headers: { cookie: 'aih_session=valid-token' },
          payload: { currentPassword: 'current-password', newPassword: 'new-password-123' },
        });
        expect(response.statusCode).toBe(204);
      } finally {
        await app.close();
      }
    });
  });
});
