import { describe, expect, it } from 'vitest';
import { NewsResponseSchema } from '@aih/contracts';
import { buildApp } from '../app.ts';
import { createMockPool, emptyResult, rowsResult, type MockHandler } from './mock-pool.ts';

/** Hàng thô như `pg` trả về từ `news_pricing_rows` (snake_case, `updated_on` đã `to_char` trong SQL). */
function newsRow(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    group_key: 'chat',
    position: 2,
    updated_on: '2026-05-01',
    provider: 'OpenAI',
    model: 'GPT-X',
    kind: 'Chat',
    price_main: '2.5',
    price_secondary: '10',
    cost_estimate: null,
    offer: '',
    note: '',
    source: 'https://example.com/pricing',
    source_url: null,
    synced_at: new Date('2026-05-02T03:04:05.000Z'),
    ...overrides,
  };
}

function handlerFor(rows: Array<Record<string, unknown>>): MockHandler {
  return (sql) => {
    if (sql.includes('FROM news_pricing_rows')) return rowsResult(rows);
    return emptyResult();
  };
}

async function getNews(handler: MockHandler) {
  const { pool, calls } = createMockPool(handler);
  const app = await buildApp({ pool });
  try {
    const response = await app.inject({ method: 'GET', url: '/api/news' });
    return { response, calls };
  } finally {
    await app.close();
  }
}

describe('GET /api/news', () => {
  it('trả hai nhóm theo thứ tự position, ánh xạ đúng cột và khớp NewsResponseSchema', async () => {
    const { response } = await getNews(
      handlerFor([
        newsRow({ group_key: 'chat', position: 2, model: 'Chat-A' }),
        newsRow({ group_key: 'chat', position: 5, model: 'Chat-B', cost_estimate: '0.01', offer: 'Free tier' }),
        newsRow({
          group_key: 'image',
          position: 3,
          model: 'Img-A',
          kind: 'Image',
          price_main: 'N/A',
          price_secondary: null,
          synced_at: new Date('2026-05-09T00:00:00.000Z'),
        }),
      ]),
    );
    expect(response.statusCode, response.body).toBe(200);

    const body = NewsResponseSchema.parse(response.json());
    expect(body.data.groups.chat.map((row) => [row.position, row.model])).toEqual([
      [2, 'Chat-A'],
      [5, 'Chat-B'],
    ]);
    expect(body.data.groups.chat[1]).toEqual({
      position: 5,
      updatedOn: '2026-05-01',
      provider: 'OpenAI',
      model: 'Chat-B',
      kind: 'Chat',
      priceMain: '2.5',
      priceSecondary: '10',
      costEstimate: '0.01',
      offer: 'Free tier',
      note: '',
      source: 'https://example.com/pricing',
      sourceUrl: null,
    });
    expect(body.data.groups.image).toHaveLength(1);
    expect(body.data.groups.image[0]).toMatchObject({ position: 3, priceMain: 'N/A', priceSecondary: null });
    // lastSyncedAt là mốc mới nhất trong các hàng (ISO).
    expect(body.data.lastSyncedAt).toBe('2026-05-09T00:00:00.000Z');
  });

  it('sourceUrl lấy từ source_url; ô không có link (null) thì sourceUrl là null', async () => {
    const { response } = await getNews(
      handlerFor([
        newsRow({ group_key: 'chat', position: 2, source_url: 'https://example.com/bai-viet' }),
        newsRow({ group_key: 'chat', position: 3, source_url: null }),
      ]),
    );
    expect(response.statusCode, response.body).toBe(200);
    const body = NewsResponseSchema.parse(response.json());
    expect(body.data.groups.chat.map((row) => row.sourceUrl)).toEqual(['https://example.com/bai-viet', null]);
  });

  it('câu SELECT đọc cột source_url', async () => {
    const { calls } = await getNews(handlerFor([newsRow({})]));
    const newsCall = calls.find((call) => call.sql.includes('FROM news_pricing_rows'));
    expect(newsCall?.sql).toContain('source_url');
  });

  it('bảng rỗng → hai mảng rỗng và lastSyncedAt null', async () => {
    const { response } = await getNews(handlerFor([]));
    expect(response.statusCode).toBe(200);
    const body = NewsResponseSchema.parse(response.json());
    expect(body.data).toEqual({ groups: { image: [], chat: [] }, lastSyncedAt: null });
  });

  it('chỉ đọc: mọi query là SELECT và lấy updated_on bằng to_char trong SQL', async () => {
    const { calls } = await getNews(handlerFor([newsRow({})]));
    const newsCalls = calls.filter((call) => call.sql.includes('news_pricing_rows'));
    expect(newsCalls.length).toBeGreaterThan(0);
    for (const call of newsCalls) {
      expect(call.sql.trim().toUpperCase().startsWith('SELECT')).toBe(true);
      expect(call.sql).toContain("to_char(updated_on, 'YYYY-MM-DD')");
    }
    expect(calls.some((call) => /\b(INSERT|UPDATE|DELETE)\b/i.test(call.sql))).toBe(false);
  });

  it('bảng chưa tồn tại (42P01) → 500 chuẩn, không che bằng dữ liệu rỗng và không lộ chi tiết', async () => {
    const { response } = await getNews((sql) => {
      if (sql.includes('FROM news_pricing_rows')) {
        throw Object.assign(new Error('relation "news_pricing_rows" does not exist'), { code: '42P01' });
      }
      return emptyResult();
    });
    expect(response.statusCode).toBe(500);
    const body = response.json() as { error: { code: string; message: string } };
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(response.body).not.toContain('news_pricing_rows');
  });
});
