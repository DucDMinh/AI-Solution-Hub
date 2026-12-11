import { describe, expect, it } from 'vitest';
import { NewsClusterOptionsResponseSchema, NewsClustersResponseSchema } from '@aih/contracts';
import { buildApp } from '../app.ts';
import { createMockPool, emptyResult, rowsResult, type MockHandler } from './mock-pool.ts';

/** Một deal đúng hình JSON mà câu SQL đọc cụm trả về (`json_agg(json_build_object(...))`). */
function dealJson(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    position: 4,
    updated_on: '2026-12-09',
    group_key: 'image',
    provider: 'Google',
    name: 'Gói Ảnh A',
    original_price: '$10',
    deal_price: '$5',
    saving: '50.0%',
    how_to: 'Nhập mã',
    conditions: 'Đến 31/12',
    link_label: 'Xem deal',
    link_url: 'https://example.com/deal',
    ...overrides,
  };
}

/** Một cụm đúng hình JSON; `deals` mặc định rỗng. */
function clusterJson(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    code: 'Cum tin #1',
    updated_on: '2026-12-09',
    title: 'Tiêu đề cụm',
    image_summary: 'Tóm tắt ảnh',
    chat_summary: 'Tóm tắt chat',
    digest: 'Bài tổng hợp',
    deals: [],
    ...overrides,
  };
}

/** Một hàng duy nhất như câu SQL trả về: tổng số cụm, mốc đồng bộ và các cụm của trang. */
function pageRow(options: {
  total: number;
  lastSyncedAt?: Date | null;
  clusters?: Array<Record<string, unknown>>;
}): Record<string, unknown> {
  return {
    total: options.total,
    last_synced_at: options.lastSyncedAt ?? null,
    clusters: options.clusters ?? [],
  };
}

function handlerFor(row: Record<string, unknown>): MockHandler {
  return (sql) => (sql.includes('news_clusters') ? rowsResult([row]) : emptyResult());
}

async function getClusters(url: string, handler: MockHandler) {
  const { pool, calls } = createMockPool(handler);
  const app = await buildApp({ pool });
  try {
    const response = await app.inject({ method: 'GET', url });
    return { response, calls };
  } finally {
    await app.close();
  }
}

function clusterQueries(calls: Array<{ sql: string; params: unknown[] }>) {
  return calls.filter((call) => /news_(clusters|deals)/.test(call.sql));
}

describe('GET /api/news/clusters', () => {
  it('trả cụm đúng hình, deal theo thứ tự trả về, ánh xạ group_key→group và khớp NewsClustersResponseSchema', async () => {
    const { response } = await getClusters(
      '/api/news/clusters',
      handlerFor(
        pageRow({
          total: 2,
          lastSyncedAt: new Date('2026-12-10T02:00:00.000Z'),
          clusters: [
            clusterJson({
              code: 'Cum tin #2',
              updated_on: '2026-12-10',
              deals: [
                dealJson({ position: 6, group_key: 'chat', name: 'Deal Chat' }),
                dealJson({ position: 7, group_key: 'image', link_url: null }),
              ],
            }),
            clusterJson({ code: 'Cum tin #1', updated_on: '2026-12-09' }),
          ],
        }),
      ),
    );
    expect(response.statusCode, response.body).toBe(200);

    const body = NewsClustersResponseSchema.parse(response.json());
    expect(body.lastSyncedAt).toBe('2026-12-10T02:00:00.000Z');
    expect(body.pagination).toEqual({ page: 1, pageSize: 5, total: 2, totalPages: 1 });
    expect(body.data.map((cluster) => cluster.code)).toEqual(['Cum tin #2', 'Cum tin #1']);
    expect(body.data[0]).toEqual({
      code: 'Cum tin #2',
      updatedOn: '2026-12-10',
      title: 'Tiêu đề cụm',
      imageSummary: 'Tóm tắt ảnh',
      chatSummary: 'Tóm tắt chat',
      digest: 'Bài tổng hợp',
      deals: [
        {
          position: 6,
          updatedOn: '2026-12-09',
          group: 'chat',
          provider: 'Google',
          name: 'Deal Chat',
          originalPrice: '$10',
          dealPrice: '$5',
          saving: '50.0%',
          howTo: 'Nhập mã',
          conditions: 'Đến 31/12',
          linkLabel: 'Xem deal',
          linkUrl: 'https://example.com/deal',
        },
        {
          position: 7,
          updatedOn: '2026-12-09',
          group: 'image',
          provider: 'Google',
          name: 'Gói Ảnh A',
          originalPrice: '$10',
          dealPrice: '$5',
          saving: '50.0%',
          howTo: 'Nhập mã',
          conditions: 'Đến 31/12',
          linkLabel: 'Xem deal',
          linkUrl: null,
        },
      ],
    });
    expect(body.data[1]?.deals).toEqual([]);
  });

  it('cụm mới nhất đầu: SQL sắp cụm theo updated_on DESC rồi position DESC (cùng ngày thì dòng dưới trước), deal theo position ASC', async () => {
    const { calls } = await getClusters('/api/news/clusters', handlerFor(pageRow({ total: 0 })));
    const [query] = clusterQueries(calls);
    expect(query?.sql).toContain('ORDER BY c.updated_on DESC, c.position DESC');
    expect(query?.sql).toContain('ORDER BY d.position ASC');
  });

  it('không truyền pageSize → 5 cụm/trang, OFFSET 0; page và pageSize được truyền làm tham số LIMIT/OFFSET', async () => {
    const { response, calls } = await getClusters('/api/news/clusters', handlerFor(pageRow({ total: 2 })));
    expect(response.statusCode).toBe(200);
    expect(clusterQueries(calls)[0]?.params).toEqual([5, 0]);
    expect(NewsClustersResponseSchema.parse(response.json()).pagination.pageSize).toBe(5);

    const second = await getClusters('/api/news/clusters?page=3&pageSize=2', handlerFor(pageRow({ total: 5 })));
    expect(clusterQueries(second.calls)[0]?.params).toEqual([2, 4]);
    expect(NewsClustersResponseSchema.parse(second.response.json()).pagination).toEqual({
      page: 3,
      pageSize: 2,
      total: 5,
      totalPages: 3,
    });
  });

  it('cụm không có deal trả deals: []', async () => {
    const { response } = await getClusters(
      '/api/news/clusters',
      handlerFor(pageRow({ total: 1, clusters: [clusterJson({ deals: [] })] })),
    );
    const body = NewsClustersResponseSchema.parse(response.json());
    expect(body.data[0]?.deals).toEqual([]);
  });

  it('trang vượt quá số trang trả data rỗng nhưng total vẫn đúng', async () => {
    const { response } = await getClusters(
      '/api/news/clusters?page=9&pageSize=5',
      handlerFor(pageRow({ total: 7, lastSyncedAt: new Date('2026-12-10T02:00:00.000Z') })),
    );
    expect(response.statusCode).toBe(200);
    const body = NewsClustersResponseSchema.parse(response.json());
    expect(body.data).toEqual([]);
    expect(body.pagination).toEqual({ page: 9, pageSize: 5, total: 7, totalPages: 2 });
    expect(body.lastSyncedAt).toBe('2026-12-10T02:00:00.000Z');
  });

  it('bảng cụm rỗng → data rỗng, total 0, totalPages 0, lastSyncedAt null', async () => {
    const { response } = await getClusters('/api/news/clusters', handlerFor(pageRow({ total: 0 })));
    const body = NewsClustersResponseSchema.parse(response.json());
    expect(body).toEqual({
      data: [],
      pagination: { page: 1, pageSize: 5, total: 0, totalPages: 0 },
      lastSyncedAt: null,
    });
  });

  it('tham số sai (pageSize 0/101, page 0, page không phải số) → 400 VALIDATION_ERROR, không chạm bảng cụm', async () => {
    const badUrls = [
      '/api/news/clusters?pageSize=0',
      '/api/news/clusters?pageSize=101',
      '/api/news/clusters?page=0',
      '/api/news/clusters?page=abc',
    ];
    for (const url of badUrls) {
      const { response, calls } = await getClusters(url, handlerFor(pageRow({ total: 1 })));
      expect(response.statusCode, url).toBe(400);
      expect(response.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(clusterQueries(calls), url).toHaveLength(0);
    }
  });

  it('page vượt trần 100000 (kể cả 1e20 làm offset vượt bigint) → 400 VALIDATION_ERROR, không chạm bảng cụm', async () => {
    for (const url of ['/api/news/clusters?page=1e20', '/api/news/clusters?page=100001']) {
      const { response, calls } = await getClusters(url, handlerFor(pageRow({ total: 1 })));
      expect(response.statusCode, url).toBe(400);
      expect(response.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(clusterQueries(calls), url).toHaveLength(0);
    }
  });

  it('chỉ đọc: đúng một câu SELECT trên bảng cụm và deal, không có INSERT/UPDATE/DELETE', async () => {
    const { calls } = await getClusters('/api/news/clusters', handlerFor(pageRow({ total: 0 })));
    const queries = clusterQueries(calls);
    expect(queries).toHaveLength(1);
    expect(queries[0]?.sql.trim().toUpperCase().startsWith('SELECT')).toBe(true);
    expect(queries[0]?.sql).toContain("to_char(c.updated_on, 'YYYY-MM-DD')");
    expect(calls.some((call) => /\b(INSERT|UPDATE|DELETE)\b/i.test(call.sql))).toBe(false);
  });

  it('bảng chưa tồn tại (42P01) → 500 chuẩn, không lộ tên bảng', async () => {
    const { response } = await getClusters('/api/news/clusters', (sql) => {
      if (sql.includes('news_clusters')) {
        throw Object.assign(new Error('relation "news_clusters" does not exist'), { code: '42P01' });
      }
      return emptyResult();
    });
    expect(response.statusCode).toBe(500);
    const body = response.json() as { error: { code: string } };
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(response.body).not.toContain('news_clusters');
  });
});

describe('GET /api/news/cluster-options', () => {
  it('trang metadata cũ giữ cùng thứ tự, LIMIT/OFFSET và không đọc bài tổng hợp hoặc deal', async () => {
    const option = { code: 'Cụm tin #1', title: 'Cụm cũ', updatedOn: '2026-12-09' };
    const { response, calls } = await getClusters('/api/news/cluster-options?page=2&pageSize=5', handlerFor({ total: 6, options: [option] }));
    expect(response.statusCode).toBe(200);
    expect(NewsClusterOptionsResponseSchema.parse(response.json())).toEqual({
      data: [option],
      pagination: { page: 2, pageSize: 5, total: 6, totalPages: 2 },
    });
    const [query] = clusterQueries(calls);
    expect(query?.params).toEqual([5, 5]);
    expect(query?.sql).toContain('ORDER BY updated_on DESC, position DESC LIMIT $1 OFFSET $2');
    expect(query?.sql).not.toMatch(/news_deals|digest|summary/);
  });

  it('bác pageSize quá lớn trước truy vấn', async () => {
    const { response, calls } = await getClusters('/api/news/cluster-options?pageSize=101', handlerFor({ total: 0, options: [] }));
    expect(response.statusCode).toBe(400);
    expect(clusterQueries(calls)).toHaveLength(0);
  });
});
