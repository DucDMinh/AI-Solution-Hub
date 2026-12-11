import { describe, expect, it } from 'vitest';
import { NewsDealsResponseSchema } from '@aih/contracts';
import { buildApp } from '../app.ts';
import { createMockPool, emptyResult, rowsResult } from './mock-pool.ts';

const deal = {
  position: 4,
  updated_on: '2026-12-09',
  group_key: 'image',
  cluster_code: 'Cụm Tin #2',
  provider: 'Pixel Studio',
  name: 'Gói Ảnh',
  original_price: '$10',
  deal_price: '$5',
  saving: '50%',
  how_to: 'Nhập mã',
  conditions: 'Đến 31/12',
  link_label: 'Xem deal',
  link_url: 'https://example.com/deal',
};

async function getDeals(search = '', { deals = [deal], total = 1, lastSyncedAt = '2026-12-10T02:00:00.000Z' } = {}) {
  const { pool, calls } = createMockPool((sql) =>
    sql.includes('FROM news_deals') ? rowsResult([{ total, last_synced_at: lastSyncedAt || null, deals }]) : emptyResult(),
  );
  const app = await buildApp({ pool });
  try {
    const response = await app.inject({ method: 'GET', url: `/api/news/deals${search}` });
    return { response, queries: calls.filter(({ sql }) => sql.includes('FROM news_deals')) };
  } finally {
    await app.close();
  }
}

describe('GET /api/news/deals', () => {
  it('trả đúng contract, gồm mã cụm, ngày, nhóm, giá và link, mặc định 20 dòng', async () => {
    const { response, queries } = await getDeals();
    expect(response.statusCode).toBe(200);
    expect(NewsDealsResponseSchema.parse(response.json())).toEqual({
      data: [{
        position: 4, updatedOn: '2026-12-09', group: 'image', clusterCode: 'Cụm Tin #2',
        provider: 'Pixel Studio', name: 'Gói Ảnh', originalPrice: '$10', dealPrice: '$5', saving: '50%',
        howTo: 'Nhập mã', conditions: 'Đến 31/12', linkLabel: 'Xem deal', linkUrl: 'https://example.com/deal',
      }],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
      lastSyncedAt: '2026-12-10T02:00:00.000Z',
    });
    expect(queries).toHaveLength(1);
    expect(queries[0]?.params).toEqual([null, null, 20, 0, null, []]);
  });

  it('chuẩn hóa mã cụm, lọc trước khi sắp thứ tự Sheet và phân trang', async () => {
    const params = new URLSearchParams({ clusterCode: '  CỤM    Tin #2 ', page: '2', pageSize: '3' });
    const { response, queries } = await getDeals(`?${params}`, { total: 4 });
    expect(response.statusCode).toBe(200);
    expect(queries[0]?.params).toEqual(['cum tin #2', null, 3, 3, null, []]);
    const sql = queries[0]?.sql ?? '';
    expect(sql).toMatch(/c\.cluster_key = \$1[\s\S]*FROM matching_deals\s+ORDER BY position ASC LIMIT \$3 OFFSET \$4/);
    expect(sql).toContain('count(*) FROM matching_deals');
    expect(NewsDealsResponseSchema.parse(response.json()).pagination).toEqual({ page: 2, pageSize: 3, total: 4, totalPages: 2 });
  });

  it('lọc theo nhóm qua nhiều mã cụm, không giới hạn cụm hiện hành', async () => {
    const older = { ...deal, position: 7, cluster_code: 'Cụm Tin #1' };
    const { response, queries } = await getDeals('?group=image', { deals: [deal, older], total: 2 });
    expect(response.statusCode).toBe(200);
    expect(queries[0]?.params).toEqual([null, 'image', 20, 0, null, []]);
    expect(queries[0]?.sql).toContain('d.group_key = $2');
    expect(NewsDealsResponseSchema.parse(response.json()).data.map((row) => row.clusterCode)).toEqual(['Cụm Tin #2', 'Cụm Tin #1']);
  });

  it('kết hợp cụm, nhóm và mọi từ khóa trước khi đếm và phân trang', async () => {
    const params = new URLSearchParams({ clusterCode: 'Cụm Tin #2', group: 'image', q: '  ĐẾN   Ảnh %_  ', page: '2', pageSize: '1' });
    const { response, queries } = await getDeals(`?${params}`, { total: 2 });
    expect(response.statusCode).toBe(200);
    expect(queries[0]?.params).toEqual(['cum tin #2', 'image', 1, 1, null, ['den', 'anh', '%_']]);
    const sql = queries[0]?.sql ?? '';
    expect(sql).toMatch(/c\.cluster_key = \$1[\s\S]*d\.group_key = \$2[\s\S]*NOT EXISTS[\s\S]*FROM unnest\(\$6::text\[\]\)[\s\S]*strpos\([\s\S]*FROM matching_deals/);
    expect(sql).toContain("normalize(concat_ws(' ', d.name, d.provider, d.how_to, d.conditions), NFD)");
    expect(sql).toContain('count(*) FROM matching_deals');
    expect(NewsDealsResponseSchema.parse(response.json()).pagination).toEqual({ page: 2, pageSize: 1, total: 2, totalPages: 2 });
  });

  it('xử lý cùng từ khóa dạng NFD và coi từ khóa rỗng là không lọc', async () => {
    const decomposed = await getDeals(`?${new URLSearchParams({ q: 'Đến Ảnh'.normalize('NFD') })}`);
    expect(decomposed.queries[0]?.params.at(-1)).toEqual(['den', 'anh']);
    const blank = await getDeals('?q=++');
    expect(blank.response.statusCode).toBe(200);
    expect(blank.queries[0]?.params.at(-1)).toEqual([]);
  });

  it('trang vượt quá kết quả giữ tổng và dữ liệu rỗng có tổng 0', async () => {
    const beyond = await getDeals('?page=3', { deals: [], total: 1 });
    expect(NewsDealsResponseSchema.parse(beyond.response.json()).pagination).toEqual({ page: 3, pageSize: 20, total: 1, totalPages: 1 });
    const empty = await getDeals('?clusterCode=missing', { deals: [], total: 0, lastSyncedAt: '' });
    expect(NewsDealsResponseSchema.parse(empty.response.json())).toEqual({
      data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 }, lastSyncedAt: null,
    });
  });

  it('lọc theo position: đúng một deal, tổng khớp', async () => {
    const { response, queries } = await getDeals('?position=4');
    expect(response.statusCode).toBe(200);
    expect(queries[0]?.params).toEqual([null, null, 20, 0, 4, []]);
    expect(queries[0]?.sql).toContain('d.position = $5');
    const body = NewsDealsResponseSchema.parse(response.json());
    expect(body.data.map((row) => row.position)).toEqual([4]);
    expect(body.pagination).toEqual({ page: 1, pageSize: 20, total: 1, totalPages: 1 });
  });

  it('position + clusterCode kết hợp AND: khớp mã trả 1 deal, lệch mã trả total 0 (200)', async () => {
    const hitParams = new URLSearchParams({ position: '4', clusterCode: 'Cụm Tin #2' });
    const hit = await getDeals(`?${hitParams}`);
    expect(hit.response.statusCode).toBe(200);
    expect(hit.queries[0]?.params).toEqual(['cum tin #2', null, 20, 0, 4, []]);
    expect(NewsDealsResponseSchema.parse(hit.response.json()).pagination.total).toBe(1);

    const missParams = new URLSearchParams({ position: '4', clusterCode: 'Cụm Tin #9' });
    const miss = await getDeals(`?${missParams}`, { deals: [], total: 0, lastSyncedAt: '' });
    expect(miss.response.statusCode).toBe(200);
    expect(miss.queries[0]?.params).toEqual(['cum tin #9', null, 20, 0, 4, []]);
    expect(NewsDealsResponseSchema.parse(miss.response.json()).pagination).toEqual({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  });

  it('position không tồn tại trả total 0', async () => {
    const { response, queries } = await getDeals('?position=999999', { deals: [], total: 0, lastSyncedAt: '' });
    expect(response.statusCode).toBe(200);
    expect(queries[0]?.params).toEqual([null, null, 20, 0, 999999, []]);
    expect(NewsDealsResponseSchema.parse(response.json()).pagination.total).toBe(0);
  });

  it.each([
    '?page=0', '?page=1e20', '?pageSize=101', '?group=unknown', '?clusterCode=++', '?clusterCode=%00', '?q=%00', `?q=${'x'.repeat(201)}`,
    '?position=4&group=chat',
    '?position=0', '?position=-1', '?position=abc', '?position=1.5', '?position=2147483648', '?position=1e20',
  ])(
    'chặn tham số %s bằng VALIDATION_ERROR trước khi truy vấn',
    async (search) => {
      const { response, queries } = await getDeals(search);
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(queries).toHaveLength(0);
    },
  );
});
