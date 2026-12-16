import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { createMockPool, emptyResult, rowsResult, solutionsTableHandler, type MockHandler } from './mock-pool.ts';
import { LIST_INDEX_SQL, PAGE_ROWS_SQL } from '../modules/solutions/solution-columns.ts';

// CR-061 / R-51: trong ngữ cảnh Đã đọc, thứ tự theo read_at; read_at NULL (bài đọc trước migration 0010) xếp sau cùng.
function row(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'a', title: 'Mẫu', domain: 'tourism', tech_type: 'software', status: 'new',
    status_updated_at: null, status_updated_by: null, status_version: 1, added_date: '2026-01-01',
    deploy_year: '2025', location: 'HCMC', summary: 'Tóm tắt', hardware: null, software: 'AI',
    reason: 'Lý do', impact: 'Hiệu quả', metrics_json: [], sources_json: [], operation_details: 'Bước 1',
    images_json: [], videos_json: [], tags_json: [], scale_tier: 'small',
    sheet_updated_at: '2026-01-01T00:00:00Z', feasibility: 'pending', internal_note: null,
    is_shortlisted: false, is_liked: false, is_read: false, read_at: null, custom_tags: [],
    evaluated_at: null, synced_at: null, notified_at: null, is_archived: false, ...overrides,
  };
}

function solutionsHandler(rows: Array<Record<string, unknown>>): MockHandler {
  return (sql, params) => {
    const found = rows.find((item) => item.id === params[0]);
    if (sql.includes('WHERE id = $1')) return rowsResult(found ? [found] : []);
    if (sql === LIST_INDEX_SQL || sql === PAGE_ROWS_SQL) return solutionsTableHandler(rows)(sql, params);
    if (sql.includes('FROM tag_definitions ORDER BY')) return rowsResult([]);
    return emptyResult();
  };
}

// Thứ tự sheet_updated_at giảm dần: e > d > c > b > a. d và a cùng read_at để kiểm tra hoà.
const rows = [
  row({ id: 'a', is_read: true, read_at: '2026-03-10T00:00:00Z', sheet_updated_at: '2026-01-01T00:00:00Z', feasibility: 'pending' }),
  row({ id: 'b', is_read: true, read_at: '2026-03-20T00:00:00Z', sheet_updated_at: '2026-02-01T00:00:00Z', feasibility: 'feasible' }),
  row({ id: 'c', is_read: true, read_at: null, sheet_updated_at: '2026-04-01T00:00:00Z', feasibility: 'feasible' }),
  row({ id: 'd', is_read: true, read_at: '2026-03-10T00:00:00Z', sheet_updated_at: '2026-05-01T00:00:00Z', feasibility: 'pending' }),
  row({ id: 'e', is_read: false, read_at: null, sheet_updated_at: '2026-06-01T00:00:00Z' }),
];

async function ids(url: string): Promise<string[]> {
  const { pool } = createMockPool(solutionsHandler(rows));
  const app = await buildApp({ pool });
  try {
    const response = await app.inject(url);
    expect(response.statusCode).toBe(200);
    return (response.json().data as Array<{ id: string }>).map((item) => item.id);
  } finally {
    await app.close();
  }
}

describe('GET /api/solutions — sắp xếp Đã đọc theo read_at', () => {
  it('read=true, newest: đọc gần nhất đứng đầu, read_at rỗng xếp cuối', async () => {
    expect(await ids('/api/solutions?read=true&sort=newest')).toEqual(['b', 'd', 'a', 'c']);
  });

  it('read=true, oldest: đọc lâu nhất đứng đầu, read_at rỗng vẫn ở cuối', async () => {
    expect(await ids('/api/solutions?read=true&sort=oldest')).toEqual(['a', 'd', 'b', 'c']);
  });

  it('read=true, feasible_first: hạng khả thi trước, trong nhóm theo read_at giảm dần, rỗng cuối', async () => {
    expect(await ids('/api/solutions?read=true&sort=feasible_first')).toEqual(['b', 'c', 'd', 'a']);
  });

  it('read=true kết hợp liked=true vẫn theo read_at', async () => {
    const likedRows = rows.map((item) => ({ ...item, is_liked: item.id !== 'd' }));
    const { pool } = createMockPool(solutionsHandler(likedRows));
    const app = await buildApp({ pool });
    try {
      const response = await app.inject('/api/solutions?read=true&liked=true&sort=newest');
      expect((response.json().data as Array<{ id: string }>).map((item) => item.id)).toEqual(['b', 'a', 'c']);
    } finally {
      await app.close();
    }
  });

  it('read=true kết hợp shortlisted=true vẫn theo read_at', async () => {
    const shortlistedRows = rows.map((item) => ({ ...item, is_shortlisted: item.id !== 'a' }));
    const { pool } = createMockPool(solutionsHandler(shortlistedRows));
    const app = await buildApp({ pool });
    try {
      const response = await app.inject('/api/solutions?read=true&shortlisted=true&sort=oldest');
      expect((response.json().data as Array<{ id: string }>).map((item) => item.id)).toEqual(['d', 'b', 'c']);
    } finally {
      await app.close();
    }
  });

  it('read không truyền hoặc false: giữ thứ tự cũ theo sheet_updated_at (hồi quy)', async () => {
    expect(await ids('/api/solutions?sort=newest')).toEqual(['e', 'd', 'c', 'b', 'a']);
    expect(await ids('/api/solutions?sort=oldest')).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(await ids('/api/solutions?read=false')).toEqual(['e']);
  });
});

describe('GET /api/solutions/:id — Bài trước/Bài tiếp theo thứ tự Đã đọc', () => {
  it('read=true&sort=newest: previousId/nextId theo read_at', async () => {
    const { pool } = createMockPool(solutionsHandler(rows));
    const app = await buildApp({ pool });
    try {
      const detail = await app.inject('/api/solutions/d?read=true&sort=newest');
      expect(detail.json()).toMatchObject({ previousId: 'b', nextId: 'a' });
      const last = await app.inject('/api/solutions/c?read=true&sort=newest');
      expect(last.json()).toMatchObject({ previousId: 'a', nextId: null });
    } finally {
      await app.close();
    }
  });
});
