// @vitest-environment node
// CR-069 giai đoạn 2: sau khi sync Solutions thành công, route gọi runner tự lấy ảnh NỀN
// (đúng1 lần với syncId, không await) và KHÔNG đụng tới status/DTO/Tin tức/Telegram.
import { describe, expect, it, vi } from 'vitest';
import { SHEET_COLUMNS } from '@aih/core';
import { buildApp } from '../app.ts';
import type { SheetsClient } from '../modules/sync/sheets-client.ts';
import type { AutoCoverRunner, AutoCoverSummary } from '../modules/solutions/auto-cover/runner.ts';
import { createMockPool, emptyResult, rowsResult, type MockResult } from './mock-pool.ts';

const HEADER = [...SHEET_COLUMNS];

function sheetRow(id: string, title = 'T'): string[] {
  const values: Record<string, string> = {
    id, title, domain: 'Nông nghiệp', techType: 'software', status: 'archive', addedDate: '2026-12-01',
    location: 'Huế', summary: 'S', software: 'AI', reason: 'R', impact: 'I', operationDetails: 'O',
    updatedAt: '2026-12-01 09:30',
  };
  return SHEET_COLUMNS.map((column) => values[column] ?? '');
}

const SUCCESS_ROWS: unknown[][] = [HEADER, sheetRow('a')];

interface Options {
  rows?: unknown[][] | Error;
  running?: boolean;
  autoCover?: AutoCoverRunner;
  syncCronToken?: string;
}

async function sync(options: Options = {}) {
  const { pool, calls } = createMockPool((sql): MockResult => {
    if (sql.includes("WHERE status = 'running' LIMIT 1")) return rowsResult(options.running ? [{ id: 1 }] : []);
    if (sql.includes('INSERT INTO sync_logs')) return rowsResult([{ id: 5 }]);
    if (sql.includes('FOR UPDATE')) return rowsResult([{ status: 'running' }]);
    if (sql.startsWith('SELECT id, is_archived')) return rowsResult([{ id: 'old', is_archived: false }]);
    return emptyResult();
  });
  const sheetsClient: SheetsClient = {
    async readRows() {
      if (options.rows instanceof Error) throw options.rows;
      return options.rows ?? [];
    },
  };
  const app = await buildApp({
    pool, sheetsClient, autoCover: options.autoCover ?? null, syncCronToken: options.syncCronToken,
  });
  // `sql` phải đọc SAU khi inject: trả về sẵn mảng lúc buildApp sẽ rỗng (mạo nhận false).
  return { app, calls, sql: () => calls.map((call) => call.sql) };
}

/** Runner ghi nhận lời gọi nhưng promise treo vô hạn: nếu route có await thì inject sẽ không về. */
function hangingRunner(): { runner: AutoCoverRunner; run: ReturnType<typeof vi.fn> } {
  const run = vi.fn(() => new Promise<AutoCoverSummary>(() => { /* không bao giờ settle */ }));
  return { runner: { run }, run };
}

const EMPTY_SUMMARY: AutoCoverSummary = { claimed: 0, fetches: 0, written: 0, warnings: 0 };

describe('POST /api/sync → runner tự lấy ảnh nền (CR-069)', () => {
  it('sync thành công: gọi runner đúng1 lần với syncId của sync_logs, KHÔNG await (response về dù promise treo)', async () => {
    const { runner, run } = hangingRunner();
    const { app, sql } = await sync({ rows: SUCCESS_ROWS, autoCover: runner });
    // Nếu route await runner thì app.inject() sẽ treo tới timeout → test FAIL.
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ syncId: 5, status: 'success' });
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith(5);
    // Lượt sync chính không sinh thêm câu lệnh nào của auto cover (runner nền tự lo).
    expect(sql().some((query) => query.includes('auto_cover'))).toBe(false);
  });

  it('cron cùng gọi runner sau khi Solutions thành công', async () => {
    const run = vi.fn(async () => ({ ...EMPTY_SUMMARY }));
    const { app } = await sync({ rows: SUCCESS_ROWS, autoCover: { run }, syncCronToken: 'cron-tok' });
    const response = await app.inject({
      method: 'POST', url: '/api/sync/cron', headers: { 'x-sync-token': 'cron-tok' },
    });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith(5);
  });

  it('runner ném lỗi cũng không đổi response/status/error của lượt sync', async () => {
    const run = vi.fn(() => Promise.reject(new Error('runner exploded')));
    const { app } = await sync({ rows: SUCCESS_ROWS, autoCover: { run } });
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ syncId: 5, status: 'success', newAdded: 1 });
    expect(response.body).not.toContain('runner exploded');
    // Chờ một vòng vi mô để lời từ chối đã xử lý (không rơi unhandled rejection).
    await new Promise((done) => { setTimeout(done, 0); });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('sync failed → KHÔNG gọi runner', async () => {
    const run = vi.fn(async () => ({ ...EMPTY_SUMMARY }));
    const { app } = await sync({ rows: new Error('mạng đứt'), autoCover: { run } });
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();

    expect(response.json().data).toMatchObject({ status: 'failed' });
    expect(run).not.toHaveBeenCalled();
  });

  it('409 SYNC_RUNNING → KHÔNG gọi runner', async () => {
    const run = vi.fn(async () => ({ ...EMPTY_SUMMARY }));
    const { app } = await sync({ rows: SUCCESS_ROWS, running: true, autoCover: { run } });
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();

    expect(response.statusCode).toBe(409);
    expect(run).not.toHaveBeenCalled();
  });

  it('503 SYNC_NOT_CONFIGURED → KHÔNG gọi runner', async () => {
    const saved = [process.env.GOOGLE_SERVICE_ACCOUNT_JSON, process.env.GOOGLE_SHEET_ID];
    delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    delete process.env.GOOGLE_SHEET_ID;
    try {
      const run = vi.fn(async () => ({ ...EMPTY_SUMMARY }));
      const { pool } = createMockPool(() => emptyResult());
      const app = await buildApp({ pool, autoCover: { run } });
      const response = await app.inject({ method: 'POST', url: '/api/sync' });
      await app.close();
      expect(response.statusCode).toBe(503);
      expect(run).not.toHaveBeenCalled();
    } finally {
      if (saved[0]) process.env.GOOGLE_SERVICE_ACCOUNT_JSON = saved[0];
      if (saved[1]) process.env.GOOGLE_SHEET_ID = saved[1];
    }
  });

  it('không đụng Tin tức/Telegram: toàn bộ câu lệnh lượt sync không chạm bảng news/telegram', async () => {
    const { runner, run } = hangingRunner();
    const { app, sql } = await sync({ rows: SUCCESS_ROWS, autoCover: runner });
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(run).toHaveBeenCalledTimes(1);
    expect(sql().some((query) => query.includes('telegram'))).toBe(false);
    expect(sql().some((query) => query.includes('news_'))).toBe(false);
  });

  it('UPSERT từ Sheet không ghi/đụng cột auto_cover_*', async () => {
    const { runner } = hangingRunner();
    const { app, sql } = await sync({ rows: SUCCESS_ROWS, autoCover: runner });
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();

    expect(response.json().data).toMatchObject({ status: 'success', newAdded: 1 });
    const queries = sql();
    const upserts = queries.filter((query) => query.startsWith('INSERT INTO ai_solutions'));
    expect(upserts.length).toBeGreaterThan(0);
    for (const upsert of upserts) expect(upsert).not.toContain('auto_cover');
    // Không câu lệnh UPDATE/INSERT nào của lượt sync chính chạm cột auto cover.
    expect(queries.every((query) => !query.includes('auto_cover'))).toBe(true);
  });

  it('không inject runner (mặc định test) → không lỗi, không gọi gì', async () => {
    const { app, sql } = await sync({ rows: SUCCESS_ROWS });
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ status: 'success' });
    expect(sql().some((query) => query.includes('auto_cover'))).toBe(false);
  });
});
