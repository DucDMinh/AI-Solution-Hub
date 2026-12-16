// @vitest-environment node
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { SHEET_COLUMNS } from '@aih/core';
import { buildApp } from '../app.ts';
import { createSheetsClient, type SheetsClient } from '../modules/sync/sheets-client.ts';
import { createMockPool, emptyResult, rowsResult } from './mock-pool.ts';
import { createFakeTagTable } from './tag-table-fake.ts';

const HEADER = [...SHEET_COLUMNS];

function sheetRow(id: string, title = 'T', fields: { deployYear?: string; metrics?: string; status?: string; updatedAt?: string } = {}): string[] {
  const values: Record<string, string> = {
    id, title, domain: 'Nông nghiệp', techType: 'software', status: 'archive', addedDate: '2026-12-01',
    location: 'Huế', summary: 'S', software: 'AI', reason: 'R', impact: 'I', operationDetails: 'O',
    updatedAt: '2026-12-01 09:30', ...fields,
  };
  return SHEET_COLUMNS.map((column) => values[column] ?? '');
}

/** `valid` dòng hợp lệ + `invalid` dòng lỗi (thiếu title) để dựng tỷ lệ lỗi mong muốn. */
function sheetRows(valid: number, invalid: number): string[][] {
  const rows: string[][] = [HEADER];
  for (let index = 0; index < valid; index += 1) rows.push(sheetRow(`v${index}`));
  for (let index = 0; index < invalid; index += 1) rows.push(sheetRow(`bad${index}`, ''));
  return rows;
}

interface Options {
  rows?: unknown[][] | Error;
  running?: boolean;
  failUpsert?: boolean;
  existing?: Array<{ id: string; is_archived: boolean }>;
  /** Bảng tag_definitions giả: khi có, các câu lệnh tag đi qua nó để kiểm trạng thái sau ghi. */
  tags?: ReturnType<typeof createFakeTagTable>;
}

async function sync(options: Options) {
  const { pool, calls } = createMockPool((sql, params) => {
    const tagResult = options.tags?.handle(sql, params);
    if (tagResult) return tagResult;
    if (sql.includes("WHERE status = 'running' LIMIT 1")) return rowsResult(options.running ? [{ id: 1 }] : []);
    if (sql.includes('INSERT INTO sync_logs')) return rowsResult([{ id: 5 }]);
    if (sql.includes('FOR UPDATE')) return rowsResult([{ status: 'running' }]);
    if (sql.startsWith('SELECT id, is_archived')) {
      return rowsResult(options.existing ?? [{ id: 'old', is_archived: false }, { id: 'back', is_archived: true }]);
    }
    if (options.failUpsert && sql.startsWith('INSERT INTO ai_solutions')) throw new Error('db down');
    return emptyResult();
  });
  const sheetsClient: SheetsClient = {
    async readRows() {
      if (options.rows instanceof Error) throw options.rows;
      return options.rows ?? [];
    },
  };
  const app = await buildApp({ pool, sheetsClient });
  const response = await app.inject({ method: 'POST', url: '/api/sync' });
  await app.close();
  const sql = calls.map((call) => call.sql);
  return { response, calls, sql, archived: sql.some((query) => query.includes('SET is_archived = TRUE')) };
}

describe('POST /api/sync', () => {
  it('ghi deployYear nguyên văn và thay cả hai dạng metrics khi cập nhật', async () => {
    const deployYear = '  2023 - nay  ';
    const metrics = '  5 ms  |  | 10 ms ';
    const { response, calls } = await sync({
      rows: [HEADER, sheetRow('old', 'T', { deployYear, metrics }), sheetRow('back')],
    });
    expect(response.json().data).toMatchObject({ status: 'success' });
    const upserts = calls.filter((call) => call.sql.startsWith('INSERT INTO ai_solutions'));
    expect(upserts).toHaveLength(2);
    expect(upserts[0]?.sql).toContain('metrics_raw = EXCLUDED.metrics_raw, metrics_json = EXCLUDED.metrics_json');
    expect(upserts[0]?.params?.[6]).toBe(deployYear);
    expect(upserts[0]?.params?.slice(13, 15)).toEqual([metrics, '["5 ms","10 ms"]']);
    expect(upserts[1]?.params?.[6]).toBeNull();
    expect(upserts[1]?.params?.slice(13, 15)).toEqual(['', '[]']);
  });

  it('UPSERT, đếm new/updated/restored, archive phần còn lại trong một transaction', async () => {
    const { response, calls, sql, archived } = await sync({
      rows: [HEADER, sheetRow('old'), sheetRow('back'), sheetRow('fresh'), sheetRow('bad', '')],
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toEqual({
      syncId: 5, status: 'success', totalRows: 4, newAdded: 1, updatedRows: 1, restoredRows: 1,
      errorMessage: '1 dòng lỗi. dòng 5: thiếu title',
    });
    const upsert = sql.find((query) => query.startsWith('INSERT INTO ai_solutions')) as string;
    for (const column of ['feasibility', 'internal_note', 'is_shortlisted', 'is_liked', 'is_read', 'read_at', 'custom_tags', 'evaluated_at', 'status_version']) {
      expect(upsert).not.toContain(column);
    }
    expect(archived).toBe(true);
    expect(calls.find((call) => call.sql.includes('SET is_archived = TRUE'))?.params).toEqual([['old', 'back', 'fresh']]);
    expect(calls.find((call) => call.sql.includes('INSERT INTO tag_definitions'))?.params).toEqual(['nong-nghiep', 'Nông nghiệp']);
    expect(sql.filter((query) => query === 'COMMIT')).toHaveLength(2);
  });

  it('thẻ Sheet mới có definition và màu ngay trong transaction đồng bộ', async () => {
    const tags = createFakeTagTable([], [{ tags_json: ['Trợ lý mới'], custom_tags: [] }]);
    const { response, sql } = await sync({ rows: [HEADER, sheetRow('fresh')], tags });
    expect(response.json().data).toMatchObject({ status: 'success' });
    const upsertAt = sql.findIndex((query) => query.startsWith('INSERT INTO ai_solutions'));
    const insertAt = sql.findIndex((query) => query.startsWith('INSERT INTO tag_definitions (group_key, slug, display_label, color_hex'));
    const colorAt = sql.findIndex((query, index) => index > insertAt && query.startsWith('UPDATE tag_definitions SET color_hex'));
    const commitAt = sql.indexOf('COMMIT', insertAt);
    expect(insertAt).toBeGreaterThan(upsertAt);
    expect(colorAt).toBeGreaterThan(insertAt);
    expect(colorAt).toBeLessThan(commitAt);
    const created = tags.rows.find((row) => row.slug === 'Trợ lý mới');
    expect(created).toMatchObject({ group_key: 'device_tag' });
    expect(created?.color_hex).toMatch(/^#[0-9a-f]{6}$/);
    // Domain mới của Sheet chèn bằng 3 cột trong writeSolutions: cũng phải có màu trước COMMIT.
    const domainAt = sql.findIndex((query) => query.startsWith("INSERT INTO tag_definitions (group_key, slug, display_label) VALUES ('domain'"));
    const domainColorAt = sql.findIndex((query, index) => index > domainAt && query.startsWith('UPDATE tag_definitions SET color_hex'));
    expect(domainAt).toBeGreaterThan(-1);
    expect(domainColorAt).toBeGreaterThan(domainAt);
    expect(domainColorAt).toBeLessThan(sql.indexOf('COMMIT', domainAt));
    expect(tags.rows.find((row) => row.slug === 'nong-nghiep')?.color_hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('UPSERT 21 cột A–U: SQL không chứa status_updated_at/by, đúng 22 params', async () => {
    expect(HEADER).toHaveLength(21);
    const { response, calls } = await sync({ rows: [HEADER, sheetRow('old'), sheetRow('fresh')] });
    expect(response.json().data).toMatchObject({ status: 'success' });
    const upserts = calls.filter((call) => call.sql.startsWith('INSERT INTO ai_solutions'));
    expect(upserts).toHaveLength(2);
    for (const upsert of upserts) {
      expect(upsert.sql).not.toContain('status_updated_at');
      expect(upsert.sql).not.toContain('status_updated_by');
      // ON CONFLICT DO UPDATE không set hai cột status → bản ghi đã có giữ nguyên.
      expect(upsert.sql.slice(upsert.sql.indexOf('ON CONFLICT'))).not.toContain('status_updated');
      // 21 cột nguồn + synced_at + is_archived là literal → 22 placeholder.
      expect(upsert.params).toHaveLength(22);
    }
    // Bản ghi mới: hai cột không có trong INSERT → DB để NULL.
    expect(upserts[0]?.sql).not.toMatch(/INSERT INTO ai_solutions \([^)]*status_updated/);
  });

  it('dòng legacy 23 ô vẫn đồng bộ, ô V/W bị bỏ qua', async () => {
    // Giá trị V/W cố tình sai định dạng: nếu parser còn đọc thì dòng sẽ thành rowError.
    const legacy = [...sheetRow('old'), 'không-phai-thoi-gian', 'khong-phai-nguon'];
    expect(legacy).toHaveLength(23);
    const { response, calls } = await sync({ rows: [HEADER, legacy] });
    expect(response.json().data).toMatchObject({ status: 'success', totalRows: 1, updatedRows: 1, newAdded: 0 });
    expect(response.json().data.errorMessage).toBeNull();
    const upsert = calls.find((call) => call.sql.startsWith('INSERT INTO ai_solutions'));
    expect(upsert?.params).toHaveLength(22);
  });

  it('updatedAt giờ một chữ số "2026-12-08 8:28" vẫn sync success, không row error — CR-014', async () => {
    const { response, calls } = await sync({
      rows: [HEADER, sheetRow('old', 'T', { updatedAt: '2026-12-08 8:28' })],
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ status: 'success', totalRows: 1, updatedRows: 1, newAdded: 0 });
    expect(response.json().data.errorMessage).toBeNull();
    const upsert = calls.find((call) => call.sql.startsWith('INSERT INTO ai_solutions'));
    expect(upsert).toBeDefined();
    // 8:28 giờ Việt Nam = 01:28 UTC.
    expect(upsert?.params).toContainEqual(new Date('2026-12-08T01:28:00.000Z'));
  });

  it('header sai một ô giữa A–U → fail-closed: failed, không ghi, không archive', async () => {
    const header: string[] = [...HEADER];
    header[10] = 'phần mềm sai';
    const { response, sql, archived } = await sync({ rows: [header, sheetRow('a')] });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ status: 'failed', newAdded: 0 });
    expect(response.json().data.errorMessage).toContain('21 cột A–U');
    expect(archived).toBe(false);
    expect(sql.some((query) => query.startsWith('INSERT INTO ai_solutions'))).toBe(false);
    expect(sql.at(-1)).toContain('UPDATE sync_logs SET status = $2');
  });

  it('cột E (status) vẫn update bản ghi đã có — không hồi quy R-13 một chiều', async () => {
    const { response, calls } = await sync({ rows: [HEADER, sheetRow('old', 'T', { status: 'new' })] });
    expect(response.json().data).toMatchObject({ status: 'success', updatedRows: 1 });
    const upsert = calls.find((call) => call.sql.startsWith('INSERT INTO ai_solutions'));
    expect(upsert?.sql).toContain('status = EXCLUDED.status');
    expect(upsert?.params?.[4]).toBe('new');
  });

  it.each([
    ['fetch lỗi', new Error('network secret-token')],
    ['header sai', [['id', 'title'], sheetRow('a')]],
    ['Sheet rỗng', []],
    ['0 dòng hợp lệ', [HEADER, sheetRow('a', '')]],
  ])('%s → failed, không archive, không ghi dữ liệu', async (_name, rows) => {
    const { response, sql, archived } = await sync({ rows });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ status: 'failed', newAdded: 0 });
    expect(response.body).not.toContain('secret-token');
    expect(archived).toBe(false);
    expect(sql.some((query) => query.startsWith('INSERT INTO ai_solutions'))).toBe(false);
    expect(sql.at(-1)).toContain('UPDATE sync_logs SET status = $2');
  });

  it('lỗi DB giữa chừng → rollback và đánh failed', async () => {
    const { response, sql } = await sync({ rows: [HEADER, sheetRow('a')], failUpsert: true });
    expect(response.json().data.status).toBe('failed');
    expect(sql).toContain('ROLLBACK');
    expect(response.body).not.toContain('db down');
  });

  it('đang có đợt chạy → 409 SYNC_RUNNING, khóa trước khi kiểm tra', async () => {
    const { response, sql } = await sync({ running: true });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('SYNC_RUNNING');
    expect(sql.findIndex((q) => q.includes('pg_advisory_xact_lock'))).toBeLessThan(sql.findIndex((q) => q.includes('LIMIT 1') && q.includes('running')));
    expect(sql.some((query) => query.includes('INSERT INTO sync_logs'))).toBe(false);
  });

  it('không cookie: thiếu env → 503, status trả idle', async () => {
    const saved = [process.env.GOOGLE_SERVICE_ACCOUNT_JSON, process.env.GOOGLE_SHEET_ID];
    delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    delete process.env.GOOGLE_SHEET_ID;
    const { pool } = createMockPool(() => emptyResult());
    const app = await buildApp({ pool });
    const missing = await app.inject({ method: 'POST', url: '/api/sync' });
    const status = await app.inject({ method: 'GET', url: '/api/sync/status' });
    await app.close();
    if (saved[0]) process.env.GOOGLE_SERVICE_ACCOUNT_JSON = saved[0];
    if (saved[1]) process.env.GOOGLE_SHEET_ID = saved[1];
    expect(missing.statusCode).toBe(503);
    expect(missing.json().error.code).toBe('SYNC_NOT_CONFIGURED');
    expect(status.statusCode).toBe(200);
    expect(status.json().data).toEqual({ status: 'idle', lastSyncAt: null, newAdded: 0, logs: [] });
  });
});

describe('POST /api/sync — R-14 guard tỷ lệ dòng lỗi', () => {
  it('31% dòng lỗi → failed, không upsert, không archive', async () => {
    // 4/13 ≈ 30.8% → vượt ngưỡng 30%.
    const { response, sql, archived } = await sync({ rows: sheetRows(9, 4) });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({
      status: 'failed', totalRows: 13, newAdded: 0, updatedRows: 0, restoredRows: 0,
    });
    expect(response.json().data.errorMessage).toContain('vượt ngưỡng 30%');
    expect(archived).toBe(false);
    expect(sql.some((query) => query.startsWith('INSERT INTO ai_solutions'))).toBe(false);
    expect(sql).toContain('ROLLBACK');
    expect(sql.at(-1)).toContain('UPDATE sync_logs SET status = $2');
  });

  it('đúng 30% dòng lỗi → chạy bình thường, vẫn upsert và archive', async () => {
    // 3/10 = 30% → không chặn.
    const { response, sql, archived } = await sync({ rows: sheetRows(7, 3) });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ status: 'success', totalRows: 10, newAdded: 7, updatedRows: 0, restoredRows: 0 });
    expect(response.json().data.errorMessage).toContain('3 dòng lỗi');
    expect(archived).toBe(true);
    expect(sql.filter((query) => query.startsWith('INSERT INTO ai_solutions'))).toHaveLength(7);
  });

  it('vượt 30% nhưng không có id nào cần archive → vẫn failed', async () => {
    // 2/3 ≈ 67%, bảng đích rỗng nên archive sẽ không đụng dòng nào.
    const { response, sql, archived } = await sync({ rows: sheetRows(1, 2), existing: [] });
    expect(response.json().data).toMatchObject({ status: 'failed', newAdded: 0 });
    expect(archived).toBe(false);
    expect(sql.some((query) => query.startsWith('INSERT INTO ai_solutions'))).toBe(false);
    expect(sql.at(-1)).toContain('UPDATE sync_logs SET status = $2');
  });
});

describe('createSheetsClient', () => {
  it('ký JWT RS256, đổi token rồi đọc range; lỗi không lộ nội dung', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const json = JSON.stringify({ client_email: 'sa@example.test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
    const requests: Array<{ url: string; body: string }> = [];
    const fetcher = (async (url: string, init?: RequestInit) => {
      requests.push({ url, body: String(init?.body ?? '') });
      return new Response(JSON.stringify(url.includes('oauth2') ? { access_token: 't' } : { values: [['id']] }));
    }) as typeof fetch;
    expect(await createSheetsClient(json, 'sheet-1', fetcher).readRows()).toEqual([['id']]);
    const form = new URLSearchParams(requests[0]?.body ?? '');
    const [header = '', claims = '', signature = ''] = (form.get('assertion') ?? '').split('.');
    expect(createVerify('RSA-SHA256').update(`${header}.${claims}`).verify(publicKey, signature, 'base64url')).toBe(true);
    expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toMatchObject({ alg: 'RS256' });
    expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toMatchObject({
      iss: 'sa@example.test', aud: 'https://oauth2.googleapis.com/token',
      scope: 'https://www.googleapis.com/auth/spreadsheets.readonly',
    });
    expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    expect(requests[1]?.url).toBe('https://sheets.googleapis.com/v4/spreadsheets/sheet-1/values/Solutions!A%3AU');
    await expect(createSheetsClient('{"private_key": "SECRET', 'x', fetcher).readRows()).rejects.toThrow(
      'GOOGLE_SERVICE_ACCOUNT_JSON không phải JSON hợp lệ.',
    );
  });
});
