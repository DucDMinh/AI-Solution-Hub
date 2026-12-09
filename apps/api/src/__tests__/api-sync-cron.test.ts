// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SHEET_COLUMNS } from '@aih/core';
import { buildApp } from '../app.ts';
import type { SheetsClient } from '../modules/sync/sheets-client.ts';
import { createMockPool, emptyResult, rowsResult } from './mock-pool.ts';

const TOKEN = 'test-cron-token-0123456789';
const HEADER = [...SHEET_COLUMNS];

function validRow(id: string): string[] {
  const values: Record<string, string> = {
    id, title: 'T', domain: 'Nông nghiệp', techType: 'software', status: 'archive', addedDate: '2026-12-01',
    location: 'Huế', summary: 'S', software: 'AI', reason: 'R', impact: 'I', operationDetails: 'O',
    updatedAt: '2026-12-01 09:30',
  };
  return SHEET_COLUMNS.map((column) => values[column] ?? '');
}

function mockSyncPool(running: boolean) {
  return createMockPool((sql) => {
    if (sql.includes("WHERE status = 'running' LIMIT 1")) return rowsResult(running ? [{ id: 1 }] : []);
    if (sql.includes('INSERT INTO sync_logs')) return rowsResult([{ id: 5 }]);
    if (sql.includes('FOR UPDATE')) return rowsResult([{ status: 'running' }]);
    if (sql.startsWith('SELECT id, is_archived')) return rowsResult([{ id: 'old', is_archived: false }]);
    return emptyResult();
  });
}

const sheetsClient: SheetsClient = {
  async readRows() {
    return [HEADER, validRow('a')];
  },
};

interface CronCallOptions {
  /** Inject qua `BuildAppOptions.syncCronToken`; undefined = không inject (route đọc env tại request). */
  injected?: string;
  /** undefined = không gửi header `x-sync-token`. */
  header?: string;
  running?: boolean;
}

async function postCron(options: CronCallOptions = {}) {
  const { pool, calls } = mockSyncPool(options.running ?? false);
  const app = await buildApp({ pool, sheetsClient, syncCronToken: options.injected });
  const response = await app.inject({
    method: 'POST',
    url: '/api/sync/cron',
    ...(options.header === undefined ? {} : { headers: { 'x-sync-token': options.header } }),
  });
  await app.close();
  return { response, calls };
}

function syncInsert(calls: Array<{ sql: string; params: unknown[] }>) {
  return calls.find((call) => call.sql.includes('INSERT INTO sync_logs'));
}

describe('POST /api/sync/cron — CR-027', () => {
  it('thiếu header x-sync-token → 401 SYNC_CRON_UNAUTHORIZED, không chạy sync', async () => {
    const { response, calls } = await postCron({ injected: TOKEN });
    expect(response.statusCode).toBe(401);
    expect(response.json().error.code).toBe('SYNC_CRON_UNAUTHORIZED');
    expect(syncInsert(calls)).toBeUndefined();
  });

  it('header x-sync-token rỗng → 401 SYNC_CRON_UNAUTHORIZED, không chạy sync', async () => {
    const { response, calls } = await postCron({ injected: TOKEN, header: '' });
    expect(response.statusCode).toBe(401);
    expect(response.json().error.code).toBe('SYNC_CRON_UNAUTHORIZED');
    expect(syncInsert(calls)).toBeUndefined();
  });

  it('sai token cùng độ dài → 403 (nhánh timingSafeEqual), không chạy sync, không lộ token', async () => {
    const sameLength = `${TOKEN.slice(0, -1)}${TOKEN.endsWith('9') ? '8' : '9'}`;
    expect(sameLength).toHaveLength(TOKEN.length);
    const { response, calls } = await postCron({ injected: TOKEN, header: sameLength });
    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe('SYNC_CRON_FORBIDDEN');
    expect(syncInsert(calls)).toBeUndefined();
    expect(response.body).not.toContain(sameLength);
  });

  it('sai token → 403 SYNC_CRON_FORBIDDEN, không chạy sync, không lộ token', async () => {
    const wrong = `${TOKEN}-sai`;
    const { response, calls } = await postCron({ injected: TOKEN, header: wrong });
    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe('SYNC_CRON_FORBIDDEN');
    expect(syncInsert(calls)).toBeUndefined();
    expect(response.body).not.toContain(wrong);
    expect(response.body).not.toContain(TOKEN);
  });

  it('chưa cấu hình SYNC_CRON_TOKEN → 503 SYNC_CRON_NOT_CONFIGURED (fail-closed)', async () => {
    const saved = process.env.SYNC_CRON_TOKEN;
    delete process.env.SYNC_CRON_TOKEN;
    try {
      const { response, calls } = await postCron({ header: TOKEN });
      expect(response.statusCode).toBe(503);
      expect(response.json().error.code).toBe('SYNC_CRON_NOT_CONFIGURED');
      expect(syncInsert(calls)).toBeUndefined();
    } finally {
      if (saved === undefined) delete process.env.SYNC_CRON_TOKEN;
      else process.env.SYNC_CRON_TOKEN = saved;
    }
  });

  it('đúng token (inject cho test) → 200 + sync_logs ghi trigger_type=cron', async () => {
    const { response, calls } = await postCron({ injected: TOKEN, header: TOKEN });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ syncId: 5, status: 'success', totalRows: 1, newAdded: 1 });
    expect(syncInsert(calls)?.params).toEqual(['cron', 'running']);
    expect(response.body).not.toContain(TOKEN);
  });

  it('đúng token đọc từ env tại request → 200 + trigger_type=cron', async () => {
    const saved = process.env.SYNC_CRON_TOKEN;
    process.env.SYNC_CRON_TOKEN = `  ${TOKEN}  `;
    try {
      const { response, calls } = await postCron({ header: TOKEN });
      expect(response.statusCode).toBe(200);
      expect(syncInsert(calls)?.params).toEqual(['cron', 'running']);
    } finally {
      if (saved === undefined) delete process.env.SYNC_CRON_TOKEN;
      else process.env.SYNC_CRON_TOKEN = saved;
    }
  });

  it('đang có đợt chạy → 409 SYNC_RUNNING, không insert lượt mới', async () => {
    const { response, calls } = await postCron({ injected: TOKEN, header: TOKEN, running: true });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('SYNC_RUNNING');
    expect(syncInsert(calls)).toBeUndefined();
  });

  it('regression: POST /api/sync không token vẫn 200 + trigger_type=manual', async () => {
    const { pool, calls } = mockSyncPool(false);
    const app = await buildApp({ pool, sheetsClient });
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ syncId: 5, status: 'success' });
    expect(syncInsert(calls)?.params).toEqual(['manual', 'running']);
  });
});
