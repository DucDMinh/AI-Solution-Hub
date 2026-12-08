import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { registerAutoload } from '../plugins/autoload.ts';
import {
  filterAndSortSolutions,
  paginate,
  parseListQuery,
  type RawSolutionRow,
} from '../modules/solutions/list-query.ts';
import { createMockPool, emptyResult, rowsResult, type MockHandler } from './mock-pool.ts';

type SolutionRow = RawSolutionRow & Record<string, unknown>;

function solutionRow(overrides: Partial<SolutionRow>): SolutionRow {
  return {
    id: 'sol-1',
    title: 'Giải pháp mẫu',
    domain: 'Tourism',
    tech_type: 'software',
    status: 'new',
    status_updated_at: null,
    status_updated_by: null,
    status_version: 1,
    added_date: '2026-01-01',
    deploy_year: 2025,
    location: 'HCMC',
    summary: 'Tóm tắt giải pháp.',
    hardware: null,
    software: 'Phần mềm AI',
    reason: 'Lý do áp dụng.',
    impact: 'Hiệu quả mẫu.',
    metrics_json: null,
    sources_json: null,
    operation_details: 'Bước 1: cài đặt.',
    images_json: null,
    videos_json: null,
    tags_json: [],
    scale_tier: 'small',
    sheet_updated_at: '2026-01-01T00:00:00Z',
    feasibility: 'pending',
    internal_note: null,
    is_shortlisted: false,
    custom_tags: [],
    evaluated_at: null,
    synced_at: null,
    notified_at: null,
    is_archived: false,
    ...overrides,
  };
}

const SESSION_ROW = { session_id: 7, user_id: 1, username: 'admin' };
const AUTH_COOKIE = { cookie: 'aih_session=valid-token' };

interface AcceptanceOptions {
  failReady?: boolean;
  tagDefinitions?: unknown[];
}

function acceptanceHandler(rows: SolutionRow[], options: AcceptanceOptions = {}): MockHandler {
  return (sql, params) => {
    if (sql.includes('SELECT s.id AS session_id')) return rowsResult([SESSION_ROW]);
    if (sql.includes('WHERE id = $1')) {
      const found = rows.find((r) => r.id === params[0]);
      return rowsResult(found ? [found] : []);
    }
    if (sql.includes('FROM tag_definitions ORDER BY')) {
      return rowsResult(options.tagDefinitions ?? []);
    }
    if (sql.includes('WHERE is_active = TRUE')) return rowsResult([]);
    if (sql.includes('tags_json, custom_tags, is_archived')) {
      return rowsResult(
        rows.map(({ domain, tech_type, scale_tier, tags_json, custom_tags, is_archived }) => ({
          domain, tech_type, scale_tier, tags_json, custom_tags, is_archived,
        })),
      );
    }
    if (sql.trim() === 'SELECT 1') {
      if (options.failReady) throw new Error('db down');
      return emptyResult();
    }
    if (sql === 'SELECT * FROM ai_solutions') return rowsResult(rows);
    return emptyResult();
  };
}

async function appWithRows(rows: SolutionRow[], options: AcceptanceOptions = {}) {
  const { pool, calls } = createMockPool(acceptanceHandler(rows, options));
  const app = await buildApp({ pool });
  return { app, calls };
}

describe('solutions detail acceptance', () => {
  const rows = [
    solutionRow({ id: 'a', sheet_updated_at: '2026-01-03T00:00:00Z' }),
    solutionRow({ id: 'b', sheet_updated_at: '2026-01-02T00:00:00Z' }),
    solutionRow({ id: 'c', sheet_updated_at: '2026-01-01T00:00:00Z' }),
  ];

  it('GET /api/solutions/:id returns detail with previous/next theo thứ tự hiện tại', async () => {
    const { app } = await appWithRows(rows);
    try {
      const response = await app.inject({ method: 'GET', url: '/api/solutions/b', headers: AUTH_COOKIE });
      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.data.id).toBe('b');
      expect(body.previousId).toBe('a');
      expect(body.nextId).toBe('c');
    } finally {
      await app.close();
    }
  });

  it('GET /api/solutions/:id không tồn tại → 404 SOLUTION_NOT_FOUND', async () => {
    const { app } = await appWithRows(rows);
    try {
      const response = await app.inject({ method: 'GET', url: '/api/solutions/nope', headers: AUTH_COOKIE });
      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({ error: { code: 'SOLUTION_NOT_FOUND' } });
    } finally {
      await app.close();
    }
  });

  it('archived solution vẫn trả detail (deep-link), previous/next null vì đã loại khỏi list', async () => {
    const archived = solutionRow({ id: 'z-archived', is_archived: true });
    const { app } = await appWithRows([...rows, archived]);
    try {
      const response = await app.inject({ method: 'GET', url: '/api/solutions/z-archived', headers: AUTH_COOKIE });
      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.data.id).toBe('z-archived');
      expect(body.data.isArchived).toBe(true);
      expect(body.previousId).toBeNull();
      expect(body.nextId).toBeNull();
    } finally {
      await app.close();
    }
  });
});

describe('tags acceptance', () => {
  it('GET /api/tags trả groups với count qua alias, archived bị loại khỏi count', async () => {
    const tagDefinitions = [
      { id: 1, group_key: 'tech', slug: 'ai-chat', display_label: 'AI Chat', color_hex: '#123456', sort_order: 1, is_active: true, aliases: ['chatbot'] },
      { id: 2, group_key: 'tech', slug: 'pos', display_label: 'POS', color_hex: null, sort_order: 2, is_active: true, aliases: [] },
    ];
    const rows = [
      solutionRow({ id: 'live', tags_json: ['chatbot'] }),
      solutionRow({ id: 'arch', is_archived: true, tags_json: ['ai-chat'] }),
    ];
    const { app } = await appWithRows(rows, { tagDefinitions });
    try {
      const response = await app.inject({ method: 'GET', url: '/api/tags', headers: AUTH_COOKIE });
      expect(response.statusCode).toBe(200);
      const groups = response.json().data;
      expect(groups).toHaveLength(1);
      expect(groups[0].groupKey).toBe('tech');
      expect(groups[0].tags[0]).toMatchObject({ slug: 'ai-chat', displayLabel: 'AI Chat', count: 1, aliases: ['chatbot'] });
      expect(groups[0].tags[1]).toMatchObject({ slug: 'pos', count: 0 });
    } finally {
      await app.close();
    }
  });
});

describe('tags count theo cột của solution', () => {
  const definition = (id: number, group_key: string, slug: string, display_label: string) => ({
    id, group_key, slug, display_label, color_hex: null, sort_order: id, is_active: true, aliases: [],
  });

  it('domain/tech_type/scale_tier đếm theo cột, không theo mảng tag; archived bị loại', async () => {
    const tagDefinitions = [
      definition(1, 'domain', 'tourism', 'Tourism & Hospitality'),
      definition(2, 'tech_type', 'hybrid', 'Hybrid'),
      definition(3, 'scale_tier', 'large', 'Lớn'),
      definition(4, 'custom_tag', 'chatbot', 'Chatbot'),
    ];
    const rows = [
      solutionRow({ id: 'a', domain: 'Tourism & Hospitality', tech_type: 'hybrid', scale_tier: 'large', tags_json: ['chatbot'] }),
      solutionRow({ id: 'b', domain: 'tourism', tech_type: 'software', scale_tier: null }),
      // tag trùng slug không biến solution F&B thành tourism
      solutionRow({ id: 'c', domain: 'F&B', tech_type: 'hybrid', tags_json: ['tourism', 'large'] }),
      solutionRow({ id: 'arch', domain: 'Tourism & Hospitality', tech_type: 'hybrid', scale_tier: 'large', is_archived: true }),
    ];
    const { app } = await appWithRows(rows, { tagDefinitions });
    try {
      const response = await app.inject({ method: 'GET', url: '/api/tags', headers: AUTH_COOKIE });
      const counts = Object.fromEntries(
        (response.json().data as Array<{ groupKey: string; tags: Array<{ count: number }> }>).map((g) => [g.groupKey, g.tags[0]?.count]),
      );
      expect(counts).toEqual({ domain: 2, tech_type: 2, scale_tier: 1, custom_tag: 1 });
    } finally {
      await app.close();
    }
  });
});

describe('ready acceptance', () => {
  it('GET /ready thành công → 200 ready', async () => {
    const { app } = await appWithRows([]);
    try {
      const response = await app.inject({ method: 'GET', url: '/ready' });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ data: { status: 'ready' } });
    } finally {
      await app.close();
    }
  });

  it('GET /ready khi DB lỗi → 503 READY_CHECK_FAILED', async () => {
    const { app } = await appWithRows([], { failReady: true });
    try {
      const response = await app.inject({ method: 'GET', url: '/ready' });
      expect(response.statusCode).toBe(503);
      expect(response.json()).toMatchObject({ error: { code: 'READY_CHECK_FAILED' } });
    } finally {
      await app.close();
    }
  });
});

describe('filter/pagination unit acceptance', () => {
  const rows = [
    solutionRow({ id: 't-soft', domain: 'Tourism', tech_type: 'software' }),
    solutionRow({ id: 't-hybrid', domain: 'Tourism', tech_type: 'hybrid', hardware: 'Kiosk' }),
    solutionRow({ id: 'f-hybrid', domain: 'F&B', tech_type: 'hybrid', hardware: 'Máy POS' }),
  ];

  it('nhiều domain trong cùng nhóm là OR', () => {
    const filtered = filterAndSortSolutions(rows, parseListQuery({ domain: 'Tourism,F&B' }), new Map());
    expect(filtered.map((r) => r.id).sort()).toEqual(['f-hybrid', 't-hybrid', 't-soft']);
  });

  it('khác nhóm (domain + techType) là AND', () => {
    const filtered = filterAndSortSolutions(
      rows,
      parseListQuery({ domain: 'Tourism', techType: 'hybrid' }),
      new Map(),
    );
    expect(filtered.map((r) => r.id)).toEqual(['t-hybrid']);
  });

  it('paginate: trang vượt dải → rỗng nhưng total/totalPages đúng; total=0 → totalPages=0', () => {
    expect(paginate([1, 2, 3], 5, 2)).toEqual({ items: [], total: 3, totalPages: 2 });
    expect(paginate([], 1, 10)).toEqual({ items: [], total: 0, totalPages: 0 });
  });
});

describe('production runtime acceptance', () => {
  it('NODE_ENV=production vẫn đăng ký module routes (session probe authenticated, không phải route-missing 404)', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousSecret = process.env.SESSION_SECRET;
    process.env.NODE_ENV = 'production';
    process.env.SESSION_SECRET = 'test-production-secret-32-chars-xx';
    try {
      const { app } = await appWithRows([]);
      try {
        const response = await app.inject({ method: 'GET', url: '/api/auth/session', headers: AUTH_COOKIE });
        expect(response.statusCode).toBe(200);
        expect(response.json()).toMatchObject({ data: { authenticated: true, user: { username: 'admin' } } });
      } finally {
        await app.close();
      }
    } finally {
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousNodeEnv;
      if (previousSecret === undefined) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET = previousSecret;
    }
  });

  it('registerAutoload fail-fast khi thư mục không có module route nào', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'aih-no-routes-'));
    const app = Fastify();
    await expect(registerAutoload(app, dir)).rejects.toThrow(/Không tìm thấy module route/);
    await app.close();
  });
});
