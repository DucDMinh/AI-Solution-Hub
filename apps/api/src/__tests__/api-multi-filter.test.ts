import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import type { RawSolutionRow } from '../modules/solutions/list-query.ts';
import { createMockPool, emptyResult, rowsResult, solutionsTableHandler, type MockHandler } from './mock-pool.ts';
import { LIST_INDEX_SQL, PAGE_ROWS_SQL } from '../modules/solutions/solution-columns.ts';

/**
 * CR-012: techType/status/feasibility/scaleTier nhận danh sách phân tách dấu phẩy
 * (OR trong nhóm, AND giữa nhóm), và `feasibility` NULL được coi là `pending`
 * giống serializer, cả khi lọc lẫn khi sort `feasible_first`.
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

const updated = (day: number) => `2026-01-${String(day).padStart(2, '0')}T00:00:00Z`;

// Ngày cập nhật giảm dần theo thứ tự khai báo, nên sort mặc định giữ đúng thứ tự này.
const rows: SolutionRow[] = [
  solutionRow({ id: 'no', feasibility: 'not_feasible', tech_type: 'hybrid', scale_tier: 'large', sheet_updated_at: updated(9) }),
  solutionRow({ id: 'unrated', feasibility: null, scale_tier: 'medium', sheet_updated_at: updated(8) }),
  solutionRow({ id: 'yes', feasibility: 'feasible', tech_type: 'hybrid', scale_tier: 'small', sheet_updated_at: updated(7) }),
  solutionRow({ id: 'pending', feasibility: 'pending', scale_tier: null, sheet_updated_at: updated(6) }),
  solutionRow({ id: 'old', feasibility: 'feasible', status: 'archive', sheet_updated_at: updated(5) }),
  solutionRow({ id: 'hidden', feasibility: null, is_archived: true, sheet_updated_at: updated(10) }),
];

const handler: MockHandler = (sql, params) => {
  if (sql === LIST_INDEX_SQL || sql === PAGE_ROWS_SQL) return solutionsTableHandler(rows)(sql, params);
  if (sql === 'SELECT * FROM ai_solutions WHERE id = $1 LIMIT 1') return rowsResult(rows.filter((row) => row.id === params[0]));
  return emptyResult();
};

async function get(url: string, mockHandler = handler) {
  const app = await buildApp({ pool: createMockPool(mockHandler).pool });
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

describe('feasibility NULL được coi là pending', () => {
  it('feasibility=pending trả cả bản ghi chưa từng đánh giá', async () => {
    expect(await ids('feasibility=pending')).toEqual(['unrated', 'pending']);
  });

  it('feasible_first xếp NULL cùng hạng pending, trước not_feasible', async () => {
    expect(await ids('sort=feasible_first')).toEqual(['yes', 'old', 'unrated', 'pending', 'no']);
  });
});

describe('CR-050: sort chung cho cả hai trạng thái', () => {
  const mixed = [
    solutionRow({ id: 'new-old', sheet_updated_at: updated(5) }),
    solutionRow({ id: 'archive-newest', status: 'archive', sheet_updated_at: updated(9) }),
    solutionRow({ id: 'new-middle', sheet_updated_at: updated(7) }),
  ];
  const mixedHandler: MockHandler = (sql, params) => {
    if (sql === LIST_INDEX_SQL || sql === PAGE_ROWS_SQL) return solutionsTableHandler(mixed)(sql, params);
    if (sql === 'SELECT * FROM ai_solutions WHERE id = $1 LIMIT 1') return rowsResult(mixed.filter((row) => row.id === params[0]));
    return emptyResult();
  };

  it('không status: một danh sách theo sort, bài archive không bị đẩy xuống cuối', async () => {
    expect((await get('/api/solutions', mixedHandler)).body).toMatchObject({
      data: [{ id: 'archive-newest' }, { id: 'new-middle' }, { id: 'new-old' }],
    });
  });

  it('chi tiết không status: previous/next đi qua cả hai trạng thái', async () => {
    const { body } = await get('/api/solutions/new-middle', mixedHandler);
    expect(body).toMatchObject({ previousId: 'archive-newest', nextId: 'new-old' });
  });

  it('chi tiết với status=new: previous/next chỉ trong tab Mới', async () => {
    const { body } = await get('/api/solutions/new-middle?status=new', mixedHandler);
    expect(body).toMatchObject({ previousId: null, nextId: 'new-old' });
  });
});

describe('lọc nhiều giá trị', () => {
  it.each([
    ['techType=hybrid,software', ['no', 'unrated', 'yes', 'pending', 'old']],
    ['status=new,archive', ['no', 'unrated', 'yes', 'pending', 'old']],
    ['feasibility=feasible,not_feasible', ['no', 'yes', 'old']],
    ['scaleTier=medium,large', ['no', 'unrated']],
    ['scaleTier=medium%2Clarge', ['no', 'unrated']],
  ])('OR trong cùng nhóm: %s', async (query, expected) => {
    expect(await ids(query)).toEqual(expected);
  });

  it('AND giữa các nhóm', async () => {
    expect(await ids('techType=hybrid&feasibility=feasible,pending')).toEqual(['yes']);
    expect(await ids('status=new&feasibility=feasible,pending&scaleTier=small,medium')).toEqual(['unrated', 'yes']);
  });

  it('link cũ một giá trị chạy như trước', async () => {
    expect(await ids('feasibility=feasible')).toEqual(['yes', 'old']);
  });

  it.each([
    'techType=hybrid,web',
    'status=new,draft',
    'feasibility=pending,unknown',
    'scaleTier=small,xl',
    'techType=',
    'status=new,',
    'feasibility=',
    'scaleTier=,',
    'status=new&status=archive',
  ])('trả 400 cho %s', async (query) => {
    expect((await get(`/api/solutions?${query}`)).statusCode).toBe(400);
  });

  it('previous/next của chi tiết theo đúng bộ lọc danh sách', async () => {
    const { statusCode, body } = await get('/api/solutions/yes?feasibility=feasible,pending&status=new');
    expect(statusCode).toBe(200);
    expect(body).toMatchObject({ previousId: 'unrated', nextId: 'pending' });
  });
});

describe('CR-024: lọc theo tất cả thẻ đang chọn', () => {
  const taggedRows = [
    solutionRow({ id: 'camera-only', tags_json: ['camera'], sheet_updated_at: updated(9) }),
    solutionRow({ id: 'both-newest', tags_json: ['camera'], custom_tags: ['indoor', 'extra'], sheet_updated_at: updated(8) }),
    solutionRow({ id: 'indoor-only', custom_tags: ['indoor'], sheet_updated_at: updated(7) }),
    solutionRow({ id: 'both-middle', tags_json: ['camera'], custom_tags: ['indoor'], tech_type: 'hybrid', sheet_updated_at: updated(6) }),
    solutionRow({ id: 'both-oldest', tags_json: ['camera'], custom_tags: ['indoor'], sheet_updated_at: updated(5) }),
    solutionRow({ id: 'hidden', tags_json: ['camera'], custom_tags: ['indoor'], is_archived: true }),
  ];
  const taggedHandler: MockHandler = (sql, params) => {
    if (sql === LIST_INDEX_SQL || sql === PAGE_ROWS_SQL) return solutionsTableHandler(taggedRows)(sql, params);
    if (sql === 'SELECT * FROM ai_solutions WHERE id = $1 LIMIT 1') {
      return rowsResult(taggedRows.filter((row) => row.id === params[0]));
    }
    if (sql === 'SELECT group_key, slug, display_label, aliases FROM tag_definitions ORDER BY id') {
      return rowsResult([{ group_key: 'device_tag', slug: 'camera', display_label: 'Camera AI', aliases: ['Vision'] }]);
    }
    return emptyResult();
  };

  it.each([
    ['', ['camera-only', 'both-newest', 'indoor-only', 'both-middle', 'both-oldest']],
    ['tags=', ['camera-only', 'both-newest', 'indoor-only', 'both-middle', 'both-oldest']],
    ['tags=camera', ['camera-only', 'both-newest', 'both-middle', 'both-oldest']],
    ['tags=indoor', ['both-newest', 'indoor-only', 'both-middle', 'both-oldest']],
    ['tags=camera,unknown', []],
    ['tags=CAMERA%20AI,INDOOR', ['both-newest', 'both-middle', 'both-oldest']],
    ['tags=ViSiOn,indoor', ['both-newest', 'both-middle', 'both-oldest']],
  ])('lọc giá trị rỗng, một thẻ, mã lạ, nhãn hoặc alias: %s', async (query, expected) => {
    const { statusCode, body } = await get('/api/solutions?' + query, taggedHandler);
    expect(statusCode).toBe(200);
    expect((body as { data: { id: string }[] }).data.map((solution) => solution.id)).toEqual(expected);
  });

  it('lọc tất cả thẻ trước khi phân trang và giữ sort, search, OR trong nhóm Công nghệ', async () => {
    const query = 'tags=camera,indoor&techType=hybrid,software&search=HCMC&sort=oldest&pageSize=2';
    const first = await get('/api/solutions?' + query, taggedHandler);
    expect(first.statusCode).toBe(200);
    expect(first.body).toMatchObject({
      data: [{ id: 'both-oldest' }, { id: 'both-middle' }],
      pagination: { page: 1, total: 3, totalPages: 2 },
    });
    const second = await get('/api/solutions?' + query + '&page=2', taggedHandler);
    expect(second.statusCode).toBe(200);
    expect(second.body).toMatchObject({
      data: [{ id: 'both-newest' }],
      pagination: { page: 2, total: 3, totalPages: 2 },
    });
    const restricted = await get('/api/solutions?tags=camera,indoor&techType=hybrid', taggedHandler);
    expect(restricted.statusCode).toBe(200);
    expect(restricted.body).toMatchObject({ data: [{ id: 'both-middle' }], pagination: { total: 1 } });
  });

  it('Bài trước/Bài tiếp bỏ qua bài chỉ có một thẻ đã chọn', async () => {
    const { statusCode, body } = await get('/api/solutions/both-middle?tags=camera,indoor', taggedHandler);
    expect(statusCode).toBe(200);
    expect(body).toMatchObject({ previousId: 'both-newest', nextId: 'both-oldest' });
  });
});

it('CR-034: số đếm thẻ và bộ lọc chỉ mở rộng alias trong mảng sở hữu', async () => {
  const definitions = [
    { id: 1, group_key: 'device_tag', slug: 'new', display_label: 'Mới', aliases: ['old'], color_hex: null, sort_order: 0, is_active: true },
    { id: 2, group_key: 'custom_tag', slug: 'old', display_label: 'Tùy chỉnh', aliases: [], color_hex: null, sort_order: 0, is_active: true },
  ];
  const rows = [
    solutionRow({ id: 'sheet-alias', tags_json: ['old'] }),
    solutionRow({ id: 'custom-homonym', custom_tags: ['old'] }),
    solutionRow({ id: 'exact-match', custom_tags: ['new'] }),
  ];
  const handler: MockHandler = (sql, params) => {
    if (sql.includes('FROM tag_definitions')) return rowsResult(definitions);
    if (sql === LIST_INDEX_SQL || sql === PAGE_ROWS_SQL) return solutionsTableHandler(rows)(sql, params);
    if (sql.startsWith('SELECT domain, tech_type')) return rowsResult(rows);
    return emptyResult();
  };
  const tags = await get('/api/tags', handler);
  const filtered = await get('/api/solutions?tags=new', handler);
  expect(tags.body).toMatchObject({ data: expect.arrayContaining([
    { groupKey: 'device_tag', tags: [expect.objectContaining({ slug: 'new', count: 2 })] },
  ]) });
  expect(filtered.body).toMatchObject({
    data: [expect.objectContaining({ id: 'exact-match' }), expect.objectContaining({ id: 'sheet-alias' })],
    pagination: { total: 2 },
  });
});
