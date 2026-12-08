import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import type { RawSolutionRow } from '../modules/solutions/list-query.ts';
import { createMockPool, emptyResult, rowsResult, type MockHandler } from './mock-pool.ts';

/**
 * Acceptance test-scope v4 mục 2: `GET /api/solutions?domain=<slug>`.
 *
 * `ai_solutions.domain` lưu slug (API_SPEC §5: query `domain` là mã slug; §13 mục 10:
 * tên hiển thị lấy từ `/api/tags`). Việc khớp slug / display_label / alias của Sheet
 * diễn ra lúc ingest (`packages/core/src/sheet/parse.ts` → `lookupOf`/`domainSlug`),
 * nên filter list chỉ cần so slug không phân biệt hoa thường trên cột `domain`.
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

/** Definition nhóm domain như sync thật tạo ra (slug canonical + display label). */
const DOMAIN_DEFINITIONS = [
  { slug: 'tourism', display_label: 'Du lịch', aliases: ['du-lich'] },
  { slug: 'fnb', display_label: 'F&B', aliases: [] },
];

function listHandler(rows: SolutionRow[]): MockHandler {
  return (sql) => {
    if (sql.includes('SELECT s.id AS session_id')) return rowsResult([SESSION_ROW]);
    if (sql.includes('FROM tag_definitions WHERE is_active = TRUE')) return rowsResult(DOMAIN_DEFINITIONS);
    if (sql.trim() === 'SELECT 1') return emptyResult();
    if (sql === 'SELECT * FROM ai_solutions') return rowsResult(rows);
    return emptyResult();
  };
}

async function appWithRows(rows: SolutionRow[]) {
  const { pool } = createMockPool(listHandler(rows));
  return buildApp({ pool });
}

const rows: SolutionRow[] = [
  solutionRow({ id: 't-1', domain: 'tourism', sheet_updated_at: '2026-01-05T00:00:00Z' }),
  solutionRow({ id: 't-2', domain: 'tourism', sheet_updated_at: '2026-01-04T00:00:00Z' }),
  // Tag trùng tên domain không được biến solution F&B thành tourism (filter theo cột domain).
  solutionRow({ id: 'f-1', domain: 'fnb', tags_json: ['tourism'], sheet_updated_at: '2026-01-03T00:00:00Z' }),
  solutionRow({ id: 'h-1', domain: 'heritage', sheet_updated_at: '2026-01-02T00:00:00Z' }),
  solutionRow({ id: 't-archived', domain: 'tourism', is_archived: true, sheet_updated_at: '2026-01-06T00:00:00Z' }),
];

interface ListBody {
  data: Array<{ id: string; domain: string }>;
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

async function getList(url: string): Promise<{ statusCode: number; body: ListBody }> {
  const app = await appWithRows(rows);
  try {
    const response = await app.inject({ method: 'GET', url, headers: AUTH_COOKIE });
    return { statusCode: response.statusCode, body: response.json() as ListBody };
  } finally {
    await app.close();
  }
}

describe('GET /api/solutions?domain=<slug>', () => {
  it('trả đúng solution thuộc domain, loại archived và không lẫn solution chỉ trùng tag', async () => {
    const { statusCode, body } = await getList('/api/solutions?domain=tourism');
    expect(statusCode).toBe(200);
    expect(body.data.map((solution) => solution.id)).toEqual(['t-1', 't-2']);
    expect(body.data.every((solution) => solution.domain === 'tourism')).toBe(true);
    expect(body.pagination).toEqual({ page: 1, pageSize: 20, total: 2, totalPages: 1 });
  });

  it('so khớp slug không phân biệt hoa thường', async () => {
    const { body } = await getList('/api/solutions?domain=TOURISM');
    expect(body.data.map((solution) => solution.id)).toEqual(['t-1', 't-2']);
  });

  it('nhiều domain trong cùng nhóm là OR', async () => {
    const { body } = await getList('/api/solutions?domain=tourism,heritage');
    expect(body.data.map((solution) => solution.id)).toEqual(['t-1', 't-2', 'h-1']);
  });

  it('slug không tồn tại → 200 rỗng (không 500)', async () => {
    const { statusCode, body } = await getList('/api/solutions?domain=khong-ton-tai');
    expect(statusCode).toBe(200);
    expect(body.data).toEqual([]);
    expect(body.pagination).toEqual({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  });
});
