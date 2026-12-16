import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { DETAIL_ROW_SQL, LIST_INDEX_SQL, PAGE_ROWS_SQL, TAG_LABELS_SQL } from '../modules/solutions/solution-columns.ts';
import { createMockPool, solutionsTableHandler, type MockHandler, type QueryCall } from './mock-pool.ts';

// CR-062 task-02: danh sách và Chi tiết đọc hai pha. Pha 1 chỉ đọc cột nhẹ; pha 2 chỉ đọc đầy đủ các bài của trang.
const HEAVY_COLUMNS = ['summary', 'reason', 'operation_details', 'metrics_json', 'metrics_raw', 'sources_json', 'images_json', 'videos_json'];
const DEFINITIONS = [{ group_key: 'device_tag', slug: 'camera', display_label: 'Camera AI', aliases: [] }];

function solutionRow(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    id: 'x', title: 'Bài mẫu', domain: 'tourism', tech_type: 'software', status: 'new',
    status_updated_at: null, status_updated_by: null, status_version: 1, added_date: '2026-01-01',
    deploy_year: '2025', location: 'HCMC', summary: 'Tóm tắt nặng', hardware: null, software: 'AI',
    reason: 'Lý do nặng', impact: 'Hiệu quả', metrics_json: [{ v: 1 }], metrics_raw: 'raw', sources_json: [],
    operation_details: 'Bước nặng', images_json: [], videos_json: [], tags_json: [], scale_tier: 'small',
    sheet_updated_at: '2026-01-01T00:00:00Z', feasibility: 'pending', internal_note: null,
    is_shortlisted: false, is_liked: false, is_read: false, read_at: null, scrolled_at: null,
    custom_tags: [], evaluated_at: null, synced_at: '2026-01-01T00:00:00Z', notified_at: null, is_archived: false,
    ...overrides,
  };
}

// Bảng theo thứ tự khai báo a, b, c, d; sort mặc định giảm dần theo sheet_updated_at: d (archive) > c > b > a.
const TABLE = [
  solutionRow({ id: 'a', title: 'Bài A', sheet_updated_at: '2026-01-01T00:00:00Z', tags_json: ['camera'], feasibility: 'feasible' }),
  solutionRow({ id: 'b', title: 'Bài B', sheet_updated_at: '2026-01-02T00:00:00Z', is_read: true, read_at: '2026-03-01T00:00:00Z' }),
  solutionRow({ id: 'c', title: 'Bài C', sheet_updated_at: '2026-01-03T00:00:00Z', status: 'archive', tags_json: ['camera'] }),
  solutionRow({ id: 'd', title: 'Bài D', sheet_updated_at: '2026-01-04T00:00:00Z', is_archived: true }),
];

interface Harness {
  get(url: string): Promise<{ statusCode: number; body: { data?: unknown; pagination?: unknown; previousId?: unknown; nextId?: unknown } }>;
  calls: QueryCall[];
}

async function harness(options: { table?: Record<string, unknown>[]; failPage?: boolean; dropFromPage?: string } = {}): Promise<Harness & { close: () => Promise<void> }> {
  const table = options.table ?? TABLE;
  const pages = solutionsTableHandler(table, { tagDefinitions: DEFINITIONS });
  const handler: MockHandler = (sql, params) => {
    if (options.failPage && sql === PAGE_ROWS_SQL) throw new Error('db down');
    if (sql === PAGE_ROWS_SQL && options.dropFromPage) {
      const ids = Array.isArray(params[0]) ? params[0].map(String).filter((id) => id !== options.dropFromPage) : [];
      return pages(sql, [ids]);
    }
    return pages(sql, params);
  };
  const { pool, calls } = createMockPool(handler);
  // TTL 0: mỗi request đọc lại đúng một lần để đếm được câu SQL của từng request.
  const app = await buildApp({ pool, solutionCache: { ttlMs: 0 } });
  return {
    calls,
    close: () => app.close(),
    get: async (url) => {
      const response = await app.inject({ method: 'GET', url });
      return { statusCode: response.statusCode, body: response.json() };
    },
  };
}

function ids(data: unknown): string[] {
  return (data as { id: string }[]).map((row) => row.id);
}

function sqlsSince(calls: QueryCall[], start: number): string[] {
  return calls.slice(start).map((call) => call.sql);
}

describe('pha 1 không đọc cột nặng', () => {
  it('mọi request danh sách: câu pha 1 đúng LIST_INDEX_SQL, và chỉ PAGE_ROWS_SQL có *', async () => {
    const h = await harness();
    const urls = [
      '/api/solutions', '/api/solutions?pageSize=1', '/api/solutions?home=1&status=new&pageSize=1',
      '/api/solutions?read=true&sort=oldest&pageSize=1', '/api/solutions?search=bài&tags=camera',
    ];
    try {
      for (const url of urls) {
        const start = h.calls.length;
        expect((await h.get(url)).statusCode).toBe(200);
        const sqls = sqlsSince(h.calls, start);
        expect(sqls.filter((sql) => sql === LIST_INDEX_SQL)).toHaveLength(1);
        expect(sqls.filter((sql) => sql.includes('*'))).toEqual(sqls.includes(PAGE_ROWS_SQL) ? [PAGE_ROWS_SQL] : []);
        for (const sql of sqls) {
          expect(sql.includes('*') && sql !== PAGE_ROWS_SQL).toBe(false);
          if (sql === LIST_INDEX_SQL || sql === TAG_LABELS_SQL) {
            for (const column of HEAVY_COLUMNS) expect(sql).not.toMatch(new RegExp(`\\b${column}\\b`));
          }
        }
      }
    } finally {
      await h.close();
    }
  });

  it('pageSize=1 nạp đúng 1 dòng đầy đủ ở pha 2 và trả đủ cột nặng', async () => {
    const h = await harness();
    try {
      const { body } = await h.get('/api/solutions?pageSize=1');
      const pageCalls = h.calls.filter((call) => call.sql === PAGE_ROWS_SQL);
      expect(pageCalls.map((call) => call.params)).toEqual([[['c']]]);
      expect(body.data).toMatchObject([{ id: 'c', summary: 'Tóm tắt nặng', reason: 'Lý do nặng' }]);
    } finally {
      await h.close();
    }
  });

  it('trang rỗng không gọi pha 2', async () => {
    const h = await harness();
    try {
      const noMatch = await h.get('/api/solutions?search=khongcotu');
      expect(noMatch.body).toMatchObject({ data: [], pagination: { total: 0, totalPages: 0 } });
      const beyond = await h.get('/api/solutions?page=9&pageSize=2');
      expect(beyond.body).toMatchObject({ data: [], pagination: { page: 9, pageSize: 2, total: 3, totalPages: 2 } });
      expect(h.calls.some((call) => call.sql === PAGE_ROWS_SQL)).toBe(false);
    } finally {
      await h.close();
    }
  });
});

describe('thứ tự và điều hướng qua hai pha', () => {
  it('data đúng thứ tự sắp xếp dù DB trả pha 2 theo thứ tự bảng', async () => {
    const h = await harness();
    try {
      const { body } = await h.get('/api/solutions');
      expect(ids(body.data)).toEqual(['c', 'b', 'a']);
      const pageCall = h.calls.find((call) => call.sql === PAGE_ROWS_SQL);
      expect(pageCall?.params).toEqual([['c', 'b', 'a']]);
      const second = await h.get('/api/solutions?pageSize=2&page=2');
      expect(ids(second.body.data)).toEqual(['a']);
    } finally {
      await h.close();
    }
  });

  it('hàng bị xoá giữa hai pha được bỏ qua, không ném; pagination lấy từ pha 1', async () => {
    const h = await harness({ dropFromPage: 'b' });
    try {
      const { statusCode, body } = await h.get('/api/solutions');
      expect(statusCode).toBe(200);
      expect(ids(body.data)).toEqual(['c', 'a']);
      expect(body.pagination).toMatchObject({ total: 3, totalPages: 1 });
    } finally {
      await h.close();
    }
  });

  it('Chi tiết giữ previousId/nextId theo danh sách và chỉ đọc một dòng đầy đủ', async () => {
    const h = await harness();
    try {
      const cases: Array<[string, unknown, unknown]> = [
        ['/api/solutions/b', 'c', 'a'],
        ['/api/solutions/a?status=new', 'b', null],
        ['/api/solutions/c?tags=camera', null, 'a'],
        ['/api/solutions/b?search=bài', 'c', 'a'],
        ['/api/solutions/a?read=false', 'c', null],
      ];
      for (const [url, previousId, nextId] of cases) {
        const start = h.calls.length;
        const { statusCode, body } = await h.get(url);
        expect(statusCode).toBe(200);
        expect({ previousId: body.previousId, nextId: body.nextId }, url).toEqual({ previousId, nextId });
        const sqls = sqlsSince(h.calls, start);
        expect(sqls.filter((sql) => sql === DETAIL_ROW_SQL)).toHaveLength(1);
        expect(sqls.includes(PAGE_ROWS_SQL)).toBe(false);
        expect(sqls.filter((sql) => sql.includes('*'))).toEqual([DETAIL_ROW_SQL]);
      }
    } finally {
      await h.close();
    }
  });

  it('Chi tiết: 404 khi không có id; bài archived vẫn trả được', async () => {
    const h = await harness();
    try {
      expect((await h.get('/api/solutions/khong-co')).statusCode).toBe(404);
      const archived = await h.get('/api/solutions/d');
      expect(archived.statusCode).toBe(200);
      expect(archived.body).toMatchObject({ previousId: null, nextId: null });
    } finally {
      await h.close();
    }
  });
});

describe('lỗi ở pha 2', () => {
  it('pool lỗi ở pha 2 trả 500, không nuốt lỗi', async () => {
    const h = await harness({ failPage: true });
    try {
      expect((await h.get('/api/solutions')).statusCode).toBe(500);
    } finally {
      await h.close();
    }
  });
});
