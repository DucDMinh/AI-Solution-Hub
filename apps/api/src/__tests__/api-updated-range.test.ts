import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import type { RawSolutionRow } from '../modules/solutions/list-query.ts';
import { createMockPool, emptyResult, rowsResult, solutionsTableHandler, type MockHandler } from './mock-pool.ts';
import { DETAIL_ROW_SQL, LIST_INDEX_SQL, PAGE_ROWS_SQL } from '../modules/solutions/solution-columns.ts';

/**
 * CR-016: `updatedFrom`/`updatedTo` lọc `sheet_updated_at` theo ngày lịch
 * giờ Việt Nam (UTC+7), bao gồm hai đầu; một đầu vẫn lọc; NULL bị loại khi
 * bật lọc; khoảng ngược trả rỗng; ngày sai → 400 VALIDATION_ERROR.
 */

type SolutionRow = RawSolutionRow & Record<string, unknown>;

function solutionRow(overrides: Partial<SolutionRow>): SolutionRow {
  return {
    id: 'sol-1',
    title: 'Giải pháp mẫu',
    domain: 'tourism',
    tech_type: 'software',
    status: 'new',
    status_updated_at: null,
    status_updated_by: null,
    status_version: 1,
    added_date: '2026-01-01',
    deploy_year: 2025,
    location: 'HCMC',
    summary: 'Tóm tắt giải pháp.',
    hardware: 'Thiết bị',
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

/**
 * Ngày 01/12/2026 giờ VN (UTC+7) = [2026-11-30T17:00:00Z, 2026-12-01T17:00:00Z).
 * `start` đúng 00:00 đầu ngày, `end` 23:59 cuối ngày — cả hai phải vào khoảng.
 */
const rows: SolutionRow[] = [
  solutionRow({ id: 'before', title: 'Giải pháp before', sheet_updated_at: '2026-11-30T16:59:00Z' }),
  solutionRow({ id: 'start', title: 'Giải pháp start', sheet_updated_at: '2026-11-30T17:00:00Z' }),
  solutionRow({ id: 'mid', title: 'Giải pháp mid', tech_type: 'hybrid', sheet_updated_at: '2026-12-01T04:00:00Z' }),
  solutionRow({ id: 'end', title: 'Giải pháp end', sheet_updated_at: '2026-12-01T16:59:00Z' }),
  solutionRow({ id: 'after', title: 'Giải pháp after', sheet_updated_at: '2026-12-01T17:00:00Z' }),
  solutionRow({ id: 'empty', title: 'Giải pháp empty', sheet_updated_at: null }),
];

// Sort mặc định `newest`: giảm dần theo sheet_updated_at, NULL (time=0) đứng cuối.
const allIds = ['after', 'end', 'mid', 'start', 'before', 'empty'];

it('CR-064 publishes the shared scroll archive and preserves source status', async () => {
  const row = solutionRow({ id: 'scrolled-1', tags_json: ['sensor'] });
  const { pool, calls } = createMockPool((sql, params) => {
    if (sql.startsWith('UPDATE ai_solutions SET scrolled_at')) {
      expect(params).toEqual([[row.id]]);
      expect(sql).toContain('scrolled_at IS NULL');
      if (row.scrolled_at) return emptyResult();
      row.scrolled_at = new Date();
      return { rows: [], rowCount: 1 };
    }
    if (sql === LIST_INDEX_SQL || sql === PAGE_ROWS_SQL || sql === DETAIL_ROW_SQL) return solutionsTableHandler([row])(sql, params);
    if (sql.startsWith('SELECT domain, tech_type')) return rowsResult([row]);
    return emptyResult();
  });
  const app = await buildApp({ pool });
  const get = (query: string) => app.inject({ url: `/api/solutions?${query}` });
  const post = (ids: string[]) => app.inject({ method: 'POST', url: '/api/solutions/scrolled', payload: { ids } });
  try {
    expect((await get('home=1&status=new')).json().data).toHaveLength(1);
    expect((await post([])).statusCode).toBe(400);
    expect((await post(['invalid\0id'])).statusCode).toBe(400);
    expect(calls.filter(({ sql }) => sql.startsWith('UPDATE'))).toHaveLength(0);
    expect((await post([row.id])).json()).toEqual({ data: { updated: 1 } });
    expect((await get('home=1&status=new')).json().data).toHaveLength(0);
    expect((await get('home=1&status=archive')).json().data).toMatchObject([{ id: row.id, status: 'archive', isRead: false }]);
    expect((await get('status=new')).json().data).toMatchObject([{ id: row.id, status: 'new' }]);
    const detail = await app.inject({ url: `/api/solutions/${row.id}?home=1&status=archive` });
    expect(detail.json().data.status).toBe('archive');
    const tags = await app.inject({ url: '/api/tags?home=1&status=archive' });
    expect(tags.json().data).toMatchObject([{ tags: [{ slug: 'sensor', count: 1 }] }]);
    const snapshotLoads = calls.filter(({ sql }) => sql === LIST_INDEX_SQL).length;
    expect((await post([row.id])).json()).toEqual({ data: { updated: 0 } });
    await get('home=1&status=archive');
    expect(calls.filter(({ sql }) => sql === LIST_INDEX_SQL)).toHaveLength(snapshotLoads);
  } finally {
    await app.close();
  }
});

const handler: MockHandler = (sql, params) => {
  if (sql === LIST_INDEX_SQL || sql === PAGE_ROWS_SQL) return solutionsTableHandler(rows)(sql, params);
  if (sql === 'SELECT * FROM ai_solutions WHERE id = $1 LIMIT 1') return rowsResult(rows.filter((row) => row.id === params[0]));
  return emptyResult();
};

async function get(url: string) {
  const app = await buildApp({ pool: createMockPool(handler).pool });
  try {
    const response = await app.inject({ method: 'GET', url });
    return { statusCode: response.statusCode, body: response.json() };
  } finally {
    await app.close();
  }
}

async function ids(query: string): Promise<string[]> {
  const { statusCode, body } = await get(`/api/solutions?${query}`);
  expect(statusCode).toBe(200);
  return (body as { data: { id: string }[] }).data.map((solution) => solution.id);
}

describe('lọc theo ngày cập nhật (CR-016)', () => {
  it('không truyền thì danh sách như trước', async () => {
    expect(await ids('')).toEqual(allIds);
    expect(await ids('updatedFrom=&updatedTo=')).toEqual(allIds);
  });

  it('bao gồm hai đầu của ngày 01/12/2026 giờ Việt Nam', async () => {
    expect(await ids('updatedFrom=2026-12-01&updatedTo=2026-12-01')).toEqual(['end', 'mid', 'start']);
  });

  it('một đầu vẫn lọc được', async () => {
    // `before` = 23:59 ngày 30/11 giờ VN nên nằm ngoài `updatedFrom=2026-12-01`.
    expect(await ids('updatedFrom=2026-12-01')).toEqual(['after', 'end', 'mid', 'start']);
    expect(await ids('updatedTo=2026-12-01')).toEqual(['end', 'mid', 'start', 'before']);
  });

  it('sheet_updated_at NULL bị loại khi bật lọc', async () => {
    const withFilter = await ids('updatedFrom=2000-01-01');
    expect(withFilter).not.toContain('empty');
    expect(withFilter).toEqual(['after', 'end', 'mid', 'start', 'before']);
  });

  it('khoảng ngược trả rỗng với status 200', async () => {
    const { statusCode, body } = await get('/api/solutions?updatedFrom=2026-12-05&updatedTo=2026-12-01');
    expect(statusCode).toBe(200);
    expect((body as { data: unknown[] }).data).toEqual([]);
    expect((body as { pagination: { total: number } }).pagination.total).toBe(0);
  });

  it('AND với search và nhóm filter khác', async () => {
    expect(await ids('updatedFrom=2026-12-01&updatedTo=2026-12-01&search=start')).toEqual(['start']);
    expect(await ids('updatedFrom=2026-12-02&updatedTo=2026-12-02&search=start')).toEqual([]);
    expect(await ids('updatedFrom=2026-12-01&updatedTo=2026-12-01&techType=hybrid')).toEqual(['mid']);
  });

  it('pagination vẫn đúng trên tập đã lọc', async () => {
    const first = await get('/api/solutions?updatedFrom=2026-12-01&updatedTo=2026-12-01&pageSize=2&page=1');
    expect(first.statusCode).toBe(200);
    expect((first.body as { data: { id: string }[] }).data.map((solution) => solution.id)).toEqual(['end', 'mid']);
    expect(first.body as { pagination: Record<string, number> }).toMatchObject({
      pagination: { page: 1, pageSize: 2, total: 3, totalPages: 2 },
    });

    const second = await get('/api/solutions?updatedFrom=2026-12-01&updatedTo=2026-12-01&pageSize=2&page=2');
    expect((second.body as { data: { id: string }[] }).data.map((solution) => solution.id)).toEqual(['start']);
    expect(second.body as { pagination: Record<string, number> }).toMatchObject({ pagination: { page: 2, total: 3 } });
  });

  it.each(['2026-13-40', 'abc', '2026-02-31'])('trả 400 VALIDATION_ERROR cho ngày sai %s', async (value) => {
    for (const param of ['updatedFrom', 'updatedTo']) {
      const { statusCode, body } = await get(`/api/solutions?${param}=${value}`);
      expect(statusCode).toBe(400);
      expect(body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    }
  });
});
