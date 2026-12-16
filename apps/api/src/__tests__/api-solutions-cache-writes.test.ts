import { describe, expect, it, vi } from 'vitest';
import { SHEET_COLUMNS } from '@aih/core';
import type { Notifier } from '../modules/notifications/config.ts';
import type { SheetsClient } from '../modules/sync/sheets-client.ts';
import { emptyResult, rowsResult, type MockResult } from './mock-pool.ts';
import { createCacheDb, solutionRow, startApp, type Row } from './solution-cache-fixture.ts';
import { createFakeTagTable } from './tag-table-fake.ts';

const LIST_PATH = '/api/solutions';
const HEADER = [...SHEET_COLUMNS];

function sheetRow(id: string, title: string): string[] {
  const values: Record<string, string> = {
    id, title, domain: 'Nông nghiệp', techType: 'software', status: 'archive', addedDate: '2026-12-01',
    location: 'Huế', summary: 'S', software: 'AI', reason: 'R', impact: 'I', operationDetails: 'O',
    updatedAt: '2026-12-01 09:30',
  };
  return SHEET_COLUMNS.map((column) => values[column] ?? '');
}

function sheetClient(rows: string[][] | Error): SheetsClient {
  return {
    async readRows() {
      if (rows instanceof Error) throw rows;
      return rows;
    },
  };
}

/** Sync giả: Sheet một dòng hợp lệ; upsert ghi thẳng vào bảng trong bộ nhớ để GET sau sync thấy thay đổi. */
function syncHandler(solutions: Row[], running = false) {
  return (sql: string, params: unknown[]): MockResult | undefined => {
    if (sql.includes("WHERE status = 'running' LIMIT 1")) return rowsResult(running ? [{ id: 1 }] : []);
    if (sql.includes('INSERT INTO sync_logs')) return rowsResult([{ id: 5 }]);
    if (sql.includes('sync_logs WHERE id = $1 FOR UPDATE')) return rowsResult([{ status: 'running' }]);
    if (sql.startsWith('SELECT id, is_archived FROM ai_solutions')) {
      return rowsResult(solutions.map((row) => ({ id: row.id, is_archived: row.is_archived })));
    }
    if (sql.startsWith('INSERT INTO ai_solutions')) {
      const [id, title] = params as [string, string];
      const existing = solutions.find((row) => row.id === id);
      if (existing) existing.title = title;
      else solutions.push(solutionRow({ id, title }));
      return emptyResult();
    }
    return undefined;
  };
}

/** Ghi lại độ dài `calls` tại mỗi lần `invalidate` (đã bọc để vẫn chạy bản gốc). */
function spyInvalidate(app: Awaited<ReturnType<typeof startApp>>, callsLength: () => number) {
  const cache = app.solutionCache;
  const real = cache.invalidate.bind(cache);
  const marks: number[] = [];
  vi.spyOn(cache, 'invalidate').mockImplementation(() => {
    marks.push(callsLength());
    real();
  });
  return marks;
}

describe('đồng bộ vô hiệu cache (POST /api/sync)', () => {
  it('thành công: GET kế tiếp thấy dữ liệu sync; hook vô hiệu nằm sau COMMIT Solutions và trước finishRun', async () => {
    const solutions = [solutionRow({ id: 'v1', title: 'Cũ' })];
    const db = createCacheDb(solutions, { extra: syncHandler(solutions) });
    const app = await startApp(db, { sheetsClient: sheetClient([HEADER, sheetRow('v1', 'Tiêu đề mới')]) });
    const before = await app.inject({ method: 'GET', url: LIST_PATH });
    expect(before.json().data[0].title).toBe('Cũ');

    const marks = spyInvalidate(app, () => db.calls.length);
    const sync = await app.inject({ method: 'POST', url: '/api/sync' });
    expect(sync.json().data.status).toBe('success');
    const after = await app.inject({ method: 'GET', url: LIST_PATH });
    await app.close();

    expect(after.json().data[0].title).toBe('Tiêu đề mới');
    const sql = db.calls.map((call) => call.sql);
    const finishAt = sql.findIndex((query) => query.startsWith('UPDATE sync_logs SET status = $2'));
    const solutionsCommitAt = sql.lastIndexOf('COMMIT', finishAt);
    expect(marks[0]).toBe(solutionsCommitAt + 1);
    expect(finishAt).toBeGreaterThanOrEqual(marks[0] ?? 0);
    expect(marks.at(-1)).toBeGreaterThan(finishAt);
  });

  it('thông báo Telegram: lượt vô hiệu cuối chạy sau UPDATE notified_at (dispatchPending) và sau finishRun', async () => {
    const solutions = [solutionRow({ id: 'v1', title: 'Cũ' })];
    const claimed = [{ id: 1, chat_id: '101', solution_id: 'v1', title: 'Bài v1', domain_label: 'Nông nghiệp', claim_token: 'tok' }];
    const sync = syncHandler(solutions);
    let claims = 0;
    const db = createCacheDb(solutions, {
      extra: (sql, params) => {
        if (sql.includes('WITH claimed')) {
          claims += 1;
          return rowsResult(claims === 1 ? claimed : []);
        }
        if (sql.includes('WITH invalid')) return rowsResult([]);
        return sync(sql, params);
      },
    });
    const notifier: Notifier = { client: { sendMessage: async () => ({ status: 'sent' as const }) }, webBaseUrl: 'https://example.invalid' };
    const app = await startApp(db, { sheetsClient: sheetClient([HEADER, sheetRow('v1', 'Mới')]), notifier });
    const marks = spyInvalidate(app, () => db.calls.length);
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();

    expect(response.json().data.status).toBe('success');
    const sql = db.calls.map((call) => call.sql);
    const finishAt = sql.findIndex((query) => query.startsWith('UPDATE sync_logs SET status = $2'));
    const notifiedAt = sql.findIndex((query) => query.includes('SET notified_at = NOW()'));
    expect(claims).toBeGreaterThan(0);
    expect(notifiedAt).toBeGreaterThan(finishAt);
    expect(marks).toHaveLength(2);
    expect(marks.at(-1)).toBeGreaterThan(notifiedAt);
  });

  it('thất bại (lỗi đọc Sheet) vẫn vô hiệu: GET kế tiếp đọc lại bảng', async () => {
    const solutions = [solutionRow({ id: 'v1' })];
    const db = createCacheDb(solutions, { extra: syncHandler(solutions) });
    const app = await startApp(db, { sheetsClient: sheetClient(new Error('mạng đứt')) });
    await app.inject({ method: 'GET', url: LIST_PATH });
    const sync = await app.inject({ method: 'POST', url: '/api/sync' });
    expect(sync.json().data.status).toBe('failed');
    await app.inject({ method: 'GET', url: LIST_PATH });
    await app.close();
    expect(db.reads.list).toBe(2);
  });

  it('409 SYNC_RUNNING không vô hiệu cache', async () => {
    const solutions = [solutionRow({ id: 'v1' })];
    const db = createCacheDb(solutions, { extra: syncHandler(solutions, true) });
    const app = await startApp(db, { sheetsClient: sheetClient([HEADER, sheetRow('v1', 'X')]) });
    await app.inject({ method: 'GET', url: LIST_PATH });
    const sync = await app.inject({ method: 'POST', url: '/api/sync' });
    expect(sync.statusCode).toBe(409);
    await app.inject({ method: 'GET', url: LIST_PATH });
    await app.close();
    expect(db.reads.list).toBe(1);
  });

  it('503 SYNC_NOT_CONFIGURED không vô hiệu cache', async () => {
    const saved = { json: process.env.GOOGLE_SERVICE_ACCOUNT_JSON, sheet: process.env.GOOGLE_SHEET_ID };
    delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    delete process.env.GOOGLE_SHEET_ID;
    try {
      const db = createCacheDb([solutionRow({ id: 'v1' })]);
      const app = await startApp(db);
      await app.inject({ method: 'GET', url: LIST_PATH });
      const sync = await app.inject({ method: 'POST', url: '/api/sync' });
      expect(sync.statusCode).toBe(503);
      await app.inject({ method: 'GET', url: LIST_PATH });
      await app.close();
      expect(db.reads.list).toBe(1);
    } finally {
      if (saved.json === undefined) delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
      else process.env.GOOGLE_SERVICE_ACCOUNT_JSON = saved.json;
      if (saved.sheet === undefined) delete process.env.GOOGLE_SHEET_ID;
      else process.env.GOOGLE_SHEET_ID = saved.sheet;
    }
  });
});

describe('ghi thẻ vô hiệu cache (POST/PATCH /api/tags, POST /api/tags/merge)', () => {
  function tagDb() {
    const tags = createFakeTagTable([
      { id: 1, group_key: 'custom_tag', slug: 'ai-ho-tro', display_label: 'AI hỗ trợ' },
      { id: 2, group_key: 'custom_tag', slug: 'tro-ly', display_label: 'Trợ lý' },
    ]);
    return { tags, db: createCacheDb([solutionRow({ id: 'a' })], { tags }) };
  }

  it('POST /api/tags: GET kế tiếp đọc lại cả bảng và thấy thẻ mới', async () => {
    const { db, tags } = tagDb();
    const app = await startApp(db);
    await app.inject({ method: 'GET', url: LIST_PATH });
    const created = await app.inject({
      method: 'POST', url: '/api/tags', payload: { group_key: 'custom_tag', display_label: 'Thẻ mới' },
    });
    expect(created.statusCode).toBe(201);
    const after = await app.inject({ method: 'GET', url: LIST_PATH });
    await app.close();
    expect(after.statusCode).toBe(200);
    expect(tags.rows.some((row) => row.display_label === 'Thẻ mới')).toBe(true);
    expect(db.reads).toEqual({ list: 2, detail: 0, tags: 2 });
  });

  it('PATCH /api/tags/:id: đổi nhãn thì bộ lọc theo nhãn mới trả đúng bài ở GET kế tiếp', async () => {
    const tags = createFakeTagTable([{ id: 1, group_key: 'custom_tag', slug: 'ai-ho-tro', display_label: 'AI hỗ trợ' }]);
    const db = createCacheDb([solutionRow({ id: 'a', custom_tags: ['ai-ho-tro'] })], { tags });
    const app = await startApp(db);
    const url = `${LIST_PATH}?tags=${encodeURIComponent('Trợ lý ảo')}`;
    expect((await app.inject({ method: 'GET', url })).json().data).toEqual([]);
    const patched = await app.inject({ method: 'PATCH', url: '/api/tags/1', payload: { display_label: 'Trợ lý ảo' } });
    expect(patched.statusCode).toBe(200);
    const after = await app.inject({ method: 'GET', url });
    await app.close();
    expect(after.json().data.map((item: { id: string }) => item.id)).toEqual(['a']);
  });

  it('POST /api/tags/merge: gộp rồi GET đọc lại', async () => {
    const { db, tags } = tagDb();
    const app = await startApp(db);
    await app.inject({ method: 'GET', url: LIST_PATH });
    const merged = await app.inject({ method: 'POST', url: '/api/tags/merge', payload: { sourceTagIds: [2], targetTagId: 1 } });
    expect(merged.statusCode).toBe(200);
    await app.inject({ method: 'GET', url: LIST_PATH });
    await app.close();
    expect(tags.rows.some((row) => row.id === 2)).toBe(false);
    expect(db.reads.list).toBe(2);
  });
});
