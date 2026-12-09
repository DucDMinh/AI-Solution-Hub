// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SHEET_COLUMNS } from '@aih/core';
import { NewsResponseSchema } from '@aih/contracts';
import { buildApp } from '../app.ts';
import type { NewsSheetsClient } from '../modules/sync/news-sheets-client.ts';
import type { SheetsClient } from '../modules/sync/sheets-client.ts';
import {
  NEWS_CHAT_HEADER, NEWS_CHAT_ROWS, NEWS_IMAGE_HEADER, NEWS_IMAGE_ROWS,
} from '../../../../packages/core/src/__tests__/news-fixture.ts';
import { createMockPool, emptyResult, rowsResult, type QueryCall } from './mock-pool.ts';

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

/** Chạy một lượt đồng bộ với client giả; trả về mọi câu INSERT vào `news_pricing_rows`. */
async function syncFixture(): Promise<{ inserts: QueryCall[]; news: unknown }> {
  const { pool, calls } = createMockPool((sql) => {
    if (sql.includes('INSERT INTO sync_logs')) return rowsResult([{ id: 5 }]);
    if (sql.includes('FOR UPDATE')) return rowsResult([{ status: 'running' }]);
    return emptyResult();
  });
  const sheetsClient: SheetsClient = { readRows: async () => [SOLUTIONS_HEADER, solutionRow('a')] };
  const newsSheetsClient: NewsSheetsClient = {
    readTabs: async () => ({
      image: [NEWS_IMAGE_HEADER, ...NEWS_IMAGE_ROWS],
      chat: [NEWS_CHAT_HEADER, ...NEWS_CHAT_ROWS],
    }),
  };
  const app = await buildApp({ pool, sheetsClient, newsSheetsClient });
  const response = await app.inject({ method: 'POST', url: '/api/sync' });
  await app.close();
  expect(response.statusCode, response.body).toBe(200);
  return {
    inserts: calls.filter((call) => call.sql.startsWith('INSERT INTO news_pricing_rows')),
    news: response.json().data.news,
  };
}

/** Hàng thô như `pg` trả về, dựng từ tham số INSERT (thứ tự cột theo `INSERT_ROW_SQL`). */
function tableRowOf(params: unknown[]): Record<string, unknown> {
  const [group_key, position, updated_on, provider, model, kind, price_main, price_secondary, cost_estimate, offer, note, source] = params;
  return {
    group_key, position, updated_on, provider, model, kind, price_main, price_secondary, cost_estimate, offer, note, source,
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

describe('CR-023 chấp nhận: dữ liệu hiển thị khớp 25 dòng', () => {
  it('đồng bộ rồi đọc lại đúng 13 dòng Model Ảnh + 12 dòng Chat & Sub, không có dòng Tổng cộng', async () => {
    const { inserts, news } = await syncFixture();
    expect(news).toMatchObject({ status: 'success', totalRows: 25, importedRows: 25, errorMessage: null });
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
});
