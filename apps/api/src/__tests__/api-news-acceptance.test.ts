// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { gridToTable, SHEET_COLUMNS, type GridTable, type SheetCell, type SheetRowData } from '@aih/core';
import { NewsClustersResponseSchema, NewsResponseSchema } from '@aih/contracts';
import { buildApp } from '../app.ts';
import type { NewsSheetsClient } from '../modules/sync/news-sheets-client.ts';
import type { SheetsClient } from '../modules/sync/sheets-client.ts';
import {
  NEWS_CHAT_HEADER, NEWS_CHAT_ROWS, NEWS_IMAGE_HEADER, NEWS_IMAGE_ROWS,
} from '../../../../packages/core/src/__tests__/news-fixture.ts';
import { CLUSTER_GRID, DEAL_GRID, DEAL_HEADER } from '../../../../packages/core/src/__tests__/news-digest-fixture.ts';
import { createMockPool, emptyResult, rowsResult, type QueryCall } from './mock-pool.ts';

/** Ô của lưới giả: số là số thật, còn lại là chữ (như UNFORMATTED_VALUE). */
function valueCell(value: unknown): SheetCell {
  return typeof value === 'number'
    ? { formattedValue: String(value), effectiveValue: { numberValue: value } }
    : { formattedValue: String(value), effectiveValue: { stringValue: String(value) } };
}

/** Lưới bảng giá từ mảng giá trị (hàng đầu là header). */
function pricingGrid(header: unknown[], rows: unknown[][]): GridTable {
  const data: SheetRowData[] = [header, ...rows].map((row) => ({ values: row.map(valueCell) }));
  return gridToTable(data);
}

/** Lưới Model Ảnh có một link thật ở ô Nguồn của dòng dữ liệu đầu (cột cuối, dạng công thức HYPERLINK). */
const LINKED_SOURCE_URL = 'https://ex.example/bai-viet';
const LINK_CELL: SheetCell = {
  formattedValue: 'Nguon',
  effectiveValue: { stringValue: 'Nguon' },
  userEnteredValue: { formulaValue: `=HYPERLINK("${LINKED_SOURCE_URL}", "Nguon")` },
};
function imageGridWithLink(): GridTable {
  const data: SheetRowData[] = [NEWS_IMAGE_HEADER, ...NEWS_IMAGE_ROWS].map((row, rowIndex) => ({
    values: row.map((value, column) => (rowIndex === 1 && column === row.length - 1 ? LINK_CELL : valueCell(value))),
  }));
  return gridToTable(data);
}

/**
 * Chấp nhận CR-023: dữ liệu mẫu 25 dòng (13 ảnh + 12 chat, mỗi tab có dòng Tổng cộng) đi qua
 * `POST /api/sync`, rồi chính các câu INSERT đã ghi được dựng lại thành DB giả cho `GET /api/news`.
 */

const SOLUTIONS_HEADER = [...SHEET_COLUMNS];

function solutionRow(id: string): string[] {
  const values: Record<string, string> = {
    id, title: 'T', domain: 'Nông nghiệp', techType: 'software', status: 'archive', addedDate: '2026-12-01',
    location: 'Huế', summary: 'S', software: 'AI', reason: 'R', impact: 'I', operationDetails: 'O', updatedAt: '2026-12-01 09:30',
  };
  return SHEET_COLUMNS.map((column) => values[column] ?? '');
}

/** Lưới cụm/deal của đồng bộ. Mặc định là lưới mẫu CR-035 (Cum tin #1 có 3 deal, #2 không có deal). */
interface DigestTables { cluster: GridTable; deal: GridTable }
interface PricingTables { image: GridTable; chat: GridTable }
interface SyncFixtureOptions { digest?: DigestTables; pricing?: PricingTables }

/** Chạy một lượt đồng bộ với client giả; trả về mọi câu lệnh đã chạy và kết quả Tin tức. */
async function syncFixture(options: SyncFixtureOptions = {}): Promise<{ calls: QueryCall[]; inserts: QueryCall[]; news: unknown }> {
  let clusterSeq = 0;
  const { pool, calls } = createMockPool((sql) => {
    if (sql.includes('INSERT INTO sync_logs')) return rowsResult([{ id: 5 }]);
    if (sql.includes('FOR UPDATE')) return rowsResult([{ status: 'running' }]);
    // INSERT ... RETURNING id của cụm: mỗi cụm một id để deal nối đúng.
    if (sql.startsWith('INSERT INTO news_clusters')) {
      clusterSeq += 1;
      return rowsResult([{ id: clusterSeq }]);
    }
    return emptyResult();
  });
  const sheetsClient: SheetsClient = { readRows: async () => [SOLUTIONS_HEADER, solutionRow('a')] };
  const newsSheetsClient: NewsSheetsClient = {
    readPricingTabs: async () => options.pricing ?? {
      image: pricingGrid(NEWS_IMAGE_HEADER, NEWS_IMAGE_ROWS),
      chat: pricingGrid(NEWS_CHAT_HEADER, NEWS_CHAT_ROWS),
    },
    readDigestTabs: async () => options.digest ?? { cluster: gridToTable(CLUSTER_GRID), deal: gridToTable(DEAL_GRID) },
  };
  const app = await buildApp({ pool, sheetsClient, newsSheetsClient });
  const response = await app.inject({ method: 'POST', url: '/api/sync' });
  await app.close();
  expect(response.statusCode, response.body).toBe(200);
  return {
    calls,
    inserts: calls.filter((call) => call.sql.startsWith('INSERT INTO news_pricing_rows')),
    news: response.json().data.news,
  };
}

/** Hàng thô như `pg` trả về, dựng từ tham số INSERT (thứ tự cột theo `INSERT_ROW_SQL`). */
function tableRowOf(params: unknown[]): Record<string, unknown> {
  const [
    group_key, position, updated_on, provider, model, kind, price_main, price_secondary, cost_estimate, offer, note, source, source_url,
  ] = params;
  return {
    group_key, position, updated_on, provider, model, kind, price_main, price_secondary, cost_estimate, offer, note, source, source_url,
    synced_at: new Date('2026-12-09T01:00:00.000Z'),
  };
}

async function readNews(inserts: QueryCall[]) {
  const stored = inserts.map((call) => tableRowOf(call.params));
  const { pool } = createMockPool((sql) => {
    if (!sql.includes('FROM news_pricing_rows')) return emptyResult();
    // Mô phỏng ORDER BY group_key, position của truy vấn thật.
    const ordered = [...stored].sort((a, b) =>
      String(a.group_key).localeCompare(String(b.group_key)) || Number(a.position) - Number(b.position));
    return rowsResult(ordered);
  });
  const app = await buildApp({ pool });
  const response = await app.inject({ method: 'GET', url: '/api/news' });
  await app.close();
  expect(response.statusCode, response.body).toBe(200);
  return NewsResponseSchema.parse(response.json()).data;
}

/**
 * Hàng cụm và deal như `json_agg` của câu SQL đọc cụm, dựng từ các câu INSERT đã ghi.
 * Cụm lấy id theo thứ tự ghi (cùng cách `syncFixture` cấp id), deal nối qua `cluster_id` (tham số đầu).
 */
function clusterPageOf(calls: QueryCall[]): Record<string, unknown> {
  const clusterInserts = calls.filter((call) => call.sql.startsWith('INSERT INTO news_clusters'));
  const dealInserts = calls.filter((call) => call.sql.startsWith('INSERT INTO news_deals'));
  const dealsOf = (clusterId: number) => dealInserts
    .filter((deal) => deal.params[0] === clusterId)
    .map((deal) => {
      const [, position, updated_on, group_key, provider, name, original_price, deal_price, saving, how_to, conditions, link_label, link_url] = deal.params;
      return { position, updated_on, group_key, provider, name, original_price, deal_price, saving, how_to, conditions, link_label, link_url };
    })
    .sort((a, b) => Number(a.position) - Number(b.position));
  const clusters = clusterInserts.map((call, index) => {
    const [, code, position, updated_on, title, image_summary, chat_summary, digest] = call.params;
    return {
      sortKey: { position: Number(position), updated_on: String(updated_on) },
      json: { code, updated_on, title, image_summary, chat_summary, digest, deals: dealsOf(index + 1) },
    };
  });
  // Mô phỏng ORDER BY updated_on DESC, position DESC của câu SQL thật.
  const ordered = clusters.sort((a, b) =>
    b.sortKey.updated_on.localeCompare(a.sortKey.updated_on) || b.sortKey.position - a.sortKey.position);
  return {
    total: ordered.length,
    last_synced_at: new Date('2026-12-09T01:00:00.000Z'),
    clusters: ordered.map((cluster) => cluster.json),
  };
}

async function readClusters(calls: QueryCall[]) {
  const page = clusterPageOf(calls);
  const { pool } = createMockPool((sql) => (sql.includes('news_clusters') ? rowsResult([page]) : emptyResult()));
  const app = await buildApp({ pool });
  const response = await app.inject({ method: 'GET', url: '/api/news/clusters' });
  await app.close();
  expect(response.statusCode, response.body).toBe(200);
  return NewsClustersResponseSchema.parse(response.json());
}

describe('CR-023 chấp nhận: dữ liệu hiển thị khớp 25 dòng', () => {
  it('đồng bộ rồi đọc lại đúng 13 dòng Model Ảnh + 12 dòng Chat & Sub, không có dòng Tổng cộng', async () => {
    const { inserts, news } = await syncFixture();
    // Bảng giá 25 dòng + cụm 2 + deal 4 dòng (1 mồ côi: cụm #9 không có trong tab cụm).
    expect(news).toMatchObject({
      status: 'success', totalRows: 25 + 6, importedRows: 25 + 2 + 3,
      errorMessage: 'Cụm tin: 1 dòng lỗi. Deal dòng 5: không tìm thấy cụm Cum tin #9',
    });
    expect(inserts).toHaveLength(25);

    const data = await readNews(inserts);
    expect(data.groups.image).toHaveLength(13);
    expect(data.groups.chat).toHaveLength(12);
    // Dòng 1 là header nên dữ liệu bắt đầu ở dòng 2; thứ tự Sheet được giữ.
    expect(data.groups.image.map((row) => row.position)).toEqual(Array.from({ length: 13 }, (_, index) => index + 2));
    expect(data.groups.chat.map((row) => row.position)).toEqual(Array.from({ length: 12 }, (_, index) => index + 2));

    const every = [...data.groups.image, ...data.groups.chat];
    expect(every.some((row) => /tổng cộng/i.test(`${row.provider} ${row.model} ${row.kind}`))).toBe(false);
    expect(every.every((row) => row.updatedOn === '2026-12-09')).toBe(true);
    expect(data.lastSyncedAt).toBe('2026-12-09T01:00:00.000Z');
  });

  it('giữ nguyên N/A ở dòng 1 của Model Ảnh, số được chuẩn hóa thành chuỗi, ô giá phụ chỉ có ở Chat', async () => {
    const { inserts } = await syncFixture();
    const { groups } = await readNews(inserts);
    expect(groups.image[0]).toMatchObject({
      provider: 'Runware (Startup / Secret Deal)', priceMain: '0', priceSecondary: null, costEstimate: 'N/A',
    });
    expect(groups.image[1]).toMatchObject({ priceMain: '0.0011', priceSecondary: null, costEstimate: '0.11' });
    expect(groups.chat[2]).toMatchObject({ provider: 'SiliconFlow', priceMain: '0.04', priceSecondary: '0.06', costEstimate: '0.1' });
    expect(groups.image.every((row) => row.priceSecondary === null)).toBe(true);
    expect(groups.chat.every((row) => row.priceSecondary !== null)).toBe(true);
  });

  it('khứ hồi sourceUrl: GET /api/news trả đúng link của ô Nguồn đã ghi, dòng không có link là null', async () => {
    const { inserts } = await syncFixture({ pricing: { image: imageGridWithLink(), chat: pricingGrid(NEWS_CHAT_HEADER, NEWS_CHAT_ROWS) } });
    const { groups } = await readNews(inserts);
    expect(groups.image[0]?.sourceUrl).toBe(LINKED_SOURCE_URL);
    for (const group of ['image', 'chat'] as const) {
      const written = inserts.filter((call) => call.params[0] === group).map((call) => call.params[12]);
      expect(groups[group].map((row) => row.sourceUrl)).toEqual(written);
    }
    expect(groups.image.slice(1).every((row) => row.sourceUrl === null)).toBe(true);
  });
});

describe('CR-035 khứ hồi: đồng bộ cụm tin + deal rồi đọc lại qua GET /api/news/clusters', () => {
  it('đúng cụm theo thứ tự mới nhất, deal theo dòng Sheet, deal mồ côi bị bỏ, linkUrl từ công thức/hyperlink/không an toàn', async () => {
    const { calls, news } = await syncFixture();
    expect(news).toMatchObject({ status: 'success' });

    const body = await readClusters(calls);
    expect(body.pagination).toEqual({ page: 1, pageSize: 5, total: 2, totalPages: 1 });
    expect(body.lastSyncedAt).toBe('2026-12-09T01:00:00.000Z');
    // Cùng ngày: cụm ở dòng dưới của Sheet (position lớn hơn) là mới hơn, nên đứng trước.
    expect(body.data.map((cluster) => cluster.code)).toEqual(['Cum tin #2', 'Cum tin #1']);

    const [clusterTwo, clusterOne] = body.data;
    expect(clusterTwo?.deals).toEqual([]);
    expect(clusterOne?.title).toBe('Tieu de 1');
    expect(clusterOne?.digest).toContain('https://ex.example/a');
    // Ba deal của Cum tin #1 (dòng 2, 3, 4); deal dòng 5 trỏ tới Cum tin #9 không có trong tab cụm nên không có mặt.
    expect(clusterOne?.deals.map((deal) => deal.linkUrl)).toEqual(['https://runware.ai/flux', 'https://kie.ai/deal', null]);
    expect(clusterOne?.deals.map((deal) => deal.group)).toEqual(['image', 'chat', 'image']);
    expect(clusterOne?.deals.map((deal) => deal.position)).toEqual([2, 3, 4]);
  });
});

describe('TC-09: header tab Deal sai', () => {
  /** Header Deal thiếu cột Link Deal (chỉ còn 10 cột): phần cụm tin phải dừng trước khi ghi gì. */
  function dealGridWithWrongHeader(): GridTable {
    const headerRow: SheetRowData = { values: DEAL_HEADER.slice(0, 10).map(valueCell) };
    return gridToTable([headerRow, ...DEAL_GRID.slice(1)]);
  }

  it('news_sync_results = failed, errorMessage có "Cụm tin:", sync/status báo failed; không xóa cụm cũ, bảng giá vẫn ghi', async () => {
    const { calls, news } = await syncFixture({
      digest: { cluster: gridToTable(CLUSTER_GRID), deal: dealGridWithWrongHeader() },
    });
    expect(news).toMatchObject({
      status: 'failed',
      errorMessage: expect.stringMatching(/^Cụm tin: Dòng header của tab Deal không đúng/),
    });
    expect(calls.some((call) => call.sql.startsWith('DELETE FROM news_clusters'))).toBe(false);
    expect(calls.filter((call) => call.sql.startsWith('INSERT INTO news_pricing_rows'))).toHaveLength(25);

    const resultParams = calls.find((call) => call.sql.startsWith('INSERT INTO news_sync_results'))?.params ?? [];
    expect(resultParams[1]).toBe('failed');
    expect(String(resultParams[4])).toMatch(/^Cụm tin: /);

    // Trạng thái đồng bộ đọc qua GET /api/sync/status phải báo failed cho Tin tức.
    const logRow = {
      id: 5, trigger_type: 'manual', started_at: new Date(), finished_at: new Date(), status: 'success',
      total_rows: 0, new_added: 0, updated_rows: 0, restored_rows: 0, error_message: null,
    };
    const newsRow = {
      sync_id: resultParams[0], status: resultParams[1], total_rows: resultParams[2],
      imported_rows: resultParams[3], error_message: resultParams[4],
    };
    const { pool } = createMockPool((sql) => {
      if (sql.includes('FROM sync_logs')) return rowsResult([logRow]);
      return sql.includes('news_sync_results') ? rowsResult([newsRow]) : emptyResult();
    });
    const app = await buildApp({ pool });
    const response = await app.inject({ method: 'GET', url: '/api/sync/status' });
    await app.close();
    expect(response.json().data.logs[0].news).toMatchObject({ status: 'failed' });
    expect(String(response.json().data.logs[0].news.errorMessage)).toMatch(/^Cụm tin: /);
  });
});
