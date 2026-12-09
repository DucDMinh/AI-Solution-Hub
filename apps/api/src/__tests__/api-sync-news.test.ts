// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHEET_COLUMNS } from '@aih/core';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.ts';
import type { NewsSheetsClient } from '../modules/sync/news-sheets-client.ts';
import { SheetsError, type SheetsClient } from '../modules/sync/sheets-client.ts';
import { createMockPool, emptyResult, rowsResult, type MockResult } from './mock-pool.ts';

const SOLUTIONS_HEADER = [...SHEET_COLUMNS];
const DAY = 46365;
const IMAGE_HEADER = ['Ngay cap nhat', 'Nha cung cap', 'Model', 'Loai', 'Don gia', 'Chi phi du tinh', 'Uu dai', 'Dieu kien', 'Nguon'];
const CHAT_HEADER = ['Ngay cap nhat', 'Nha cung cap', 'Model', 'Loai', 'Gia Input', 'Gia Output', 'Chi phi', 'Uu dai', 'Luu y', 'Nguon'];
const TOTAL_ROW = ['Tổng cộng', 13];
type Tabs = Awaited<ReturnType<NewsSheetsClient['readTabs']>>;

function solutionRow(id: string): string[] {
  const values: Record<string, string> = {
    id, title: 'T', domain: 'Nông nghiệp', techType: 'software', status: 'archive', addedDate: '2026-12-01',
    location: 'Huế', summary: 'S', software: 'AI', reason: 'R', impact: 'I', operationDetails: 'O', updatedAt: '2026-12-01 09:30',
  };
  return SHEET_COLUMNS.map((column) => values[column] ?? '');
}

const imageRow = (index: number): unknown[] => [DAY, 'Runware', `Model ${index}`, 'API Pricing', 0.001 * (index + 1), 0.1, 'Ưu đãi', 'Lưu ý', 'Nguồn'];
const chatRow = (index: number): unknown[] => [DAY, 'Groq', `Chat ${index}`, 'API Token', 0.5, 1.5, 2, 'Ưu đãi', 'Lưu ý', 'Nguồn'];
/** Thiếu giá chính (cột E) → rowError. */
const badImageRow = (): unknown[] => [DAY, 'Runware', 'X', 'API Pricing', '', 0.1, '', '', ''];
const badChatRow = (): unknown[] => [DAY, 'Groq', 'X', 'API Token', '', 1, 1, '', '', ''];

function tabsOf(images: unknown[][], chats: unknown[][]): Tabs {
  return { image: [IMAGE_HEADER, ...images, [], TOTAL_ROW], chat: [CHAT_HEADER, ...chats, TOTAL_ROW] };
}
const range = (count: number, build: (index: number) => unknown[]): unknown[][] => Array.from({ length: count }, (_, index) => build(index));
const goodTabs = (): Tabs => tabsOf(range(13, imageRow), range(12, chatRow));

interface Options {
  solutionsRows?: unknown[][] | Error;
  tabs?: Tabs | Error;
  failNewsInsert?: boolean;
  /** Chỉ INSERT của nhóm `chat` lỗi, nhóm `image` đã INSERT xong trước đó. */
  failChatInsert?: boolean;
  newsTableMissing?: boolean;
  failFinish?: boolean;
  /** Số lần `FOR UPDATE` trả `running` trước khi trả `failed` (mô phỏng đợt bị coi quá hạn). */
  runningLocks?: number;
}

function undefinedTable(): Error {
  return Object.assign(new Error('relation "news_pricing_rows" does not exist'), { code: '42P01' });
}

async function sync(options: Options = {}, during?: (app: FastifyInstance) => Promise<void>) {
  let active = false;
  let locks = 0;
  const { pool, calls } = createMockPool((sql, params): MockResult => {
    if (sql.includes("WHERE status = 'running' LIMIT 1")) return rowsResult(active ? [{ id: 5 }] : []);
    if (sql.includes('INSERT INTO sync_logs')) { active = true; return rowsResult([{ id: 5 }]); }
    if (sql.includes('FOR UPDATE')) {
      locks += 1;
      return rowsResult([{ status: locks <= (options.runningLocks ?? Infinity) ? 'running' : 'failed' }]);
    }
    if (options.failChatInsert && sql.startsWith('INSERT INTO news_pricing_rows') && params[0] === 'chat') throw new Error('pg detail secret-row-value');
    if (sql.startsWith('SELECT id, is_archived')) return rowsResult([{ id: 'old', is_archived: false }]);
    if (sql.includes('news_') && (options.newsTableMissing || (options.failNewsInsert && sql.startsWith('INSERT INTO news_pricing_rows')))) {
      throw options.newsTableMissing ? undefinedTable() : new Error('pg detail secret-row-value');
    }
    if (sql.includes('SET status = $2')) {
      active = false;
      if (options.failFinish) throw new Error('db down at finish');
    }
    return emptyResult();
  });
  const readTabs = vi.fn(async () => {
    await during?.(app);
    if (options.tabs instanceof Error) throw options.tabs;
    return options.tabs ?? goodTabs();
  });
  const sheetsClient: SheetsClient = {
    async readRows() {
      if (options.solutionsRows instanceof Error) throw options.solutionsRows;
      return options.solutionsRows ?? [SOLUTIONS_HEADER, solutionRow('old'), solutionRow('fresh')];
    },
  };
  const app = await buildApp({ pool, sheetsClient, newsSheetsClient: { readTabs } });
  const response = await app.inject({ method: 'POST', url: '/api/sync' });
  await app.close();
  const sql = calls.map((call) => call.sql);
  return { response, calls, sql, readTabs, data: response.json().data };
}

/** DELETE chỉ tính khi transaction chứa nó kết thúc bằng COMMIT. */
function committedNewsDeletes(sql: string[]): number {
  let pending = 0;
  let committed = 0;
  for (const query of sql) {
    if (query === 'BEGIN') pending = 0;
    else if (query.startsWith('DELETE FROM news_pricing_rows')) pending += 1;
    else if (query === 'COMMIT') { committed += pending; pending = 0; }
  }
  return committed;
}

const finishIndex = (sql: string[]): number => sql.findIndex((query) => query.includes('SET status = $2'));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('POST /api/sync — Tin tức độc lập (CR-023)', () => {
  it('không có client Tin tức → hành vi Solutions cũ, không có trường news, không chạm bảng news_*', async () => {
    const { pool, calls } = createMockPool((sql) => (sql.includes('INSERT INTO sync_logs') ? rowsResult([{ id: 5 }]) : sql.includes('FOR UPDATE') ? rowsResult([{ status: 'running' }]) : emptyResult()));
    const sheetsClient: SheetsClient = { readRows: async () => [SOLUTIONS_HEADER, solutionRow('a')] };
    const app = await buildApp({ pool, sheetsClient });
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();
    expect(response.json().data).toEqual({ syncId: 5, status: 'success', totalRows: 1, newAdded: 1, updatedRows: 0, restoredRows: 0, errorMessage: null });
    expect(calls.some((call) => call.sql.includes('news_'))).toBe(false);
  });

  it('thành công: 13 + 12 dòng, bỏ dòng Tổng cộng/trống, ghi kết quả trong cùng transaction rồi mới finishRun', async () => {
    const { data, calls, sql } = await sync();
    expect(data).toMatchObject({ status: 'success', newAdded: 1, updatedRows: 1, news: { status: 'success', totalRows: 25, importedRows: 25, errorMessage: null } });
    const inserts = calls.filter((call) => call.sql.startsWith('INSERT INTO news_pricing_rows'));
    expect(inserts).toHaveLength(25);
    expect(inserts.slice(0, 13).map((call) => [call.params[0], call.params[1]])).toEqual(range(13, (index) => ['image', index + 2]));
    expect(inserts[13]?.params.slice(0, 2)).toEqual(['chat', 2]);
    expect(inserts[0]?.params).toEqual(['image', 2, '2026-12-09', 'Runware', 'Model 0', 'API Pricing', '0.001', null, '0.1', 'Ưu đãi', 'Lưu ý', 'Nguồn']);
    expect(calls.filter((call) => call.sql.startsWith('DELETE FROM news_pricing_rows')).map((call) => call.params[0])).toEqual(['image', 'chat']);
    expect(committedNewsDeletes(sql)).toBe(2);
    const resultIndex = sql.findIndex((query) => query.startsWith('INSERT INTO news_sync_results'));
    expect(sql.slice(resultIndex + 1, finishIndex(sql))).toEqual(['COMMIT']);
    expect(sql.at(-1)).toContain('SET status = $2');
    expect(sql.filter((query) => query.includes('SET status = $2'))).toHaveLength(1);
    expect(calls[resultIndex]?.params).toEqual([5, 'success', 25, 25, null]);
  });

  it('dòng lỗi ≤ 30% → success kèm errorMessage gắn tên nhóm, chỉ nhập dòng hợp lệ', async () => {
    const tabs = tabsOf([...range(7, imageRow), ...range(3, badImageRow)], range(12, chatRow));
    const { data, calls } = await sync({ tabs });
    expect(data.news).toMatchObject({ status: 'success', totalRows: 22, importedRows: 19 });
    expect(data.news.errorMessage).toBe('3 dòng lỗi. Model Ảnh dòng 9: thiếu giá chính (cột E); Model Ảnh dòng 10: thiếu giá chính (cột E); Model Ảnh dòng 11: thiếu giá chính (cột E)');
    expect(calls.filter((call) => call.sql.startsWith('INSERT INTO news_pricing_rows'))).toHaveLength(19);
  });

  it('tối đa 20 dòng lỗi được liệt kê', async () => {
    const tabs = tabsOf([...range(80, imageRow), ...range(20, badImageRow)], range(12, chatRow));
    const { data } = await sync({ tabs });
    expect(data.news.status).toBe('success');
    expect(data.news.errorMessage).toMatch(/^20 dòng lỗi\. /);
    expect(data.news.errorMessage.match(/Model Ảnh dòng/g)).toHaveLength(20);
  });

  it.each([
    ['HTTP 403', new SheetsError('Đọc tab "Model Anh (API)" thất bại (HTTP 403).')],
    ['header ảnh sai', { ...goodTabs(), image: [['sai'], ...range(5, imageRow)] }],
    ['tab Chat 0 dòng hợp lệ', tabsOf(range(13, imageRow), range(4, badChatRow))],
    ['tab Ảnh >30% dòng lỗi', tabsOf([...range(6, imageRow), ...range(4, badImageRow)], range(12, chatRow))],
    ['tab Chat >30% dòng lỗi (Ảnh hợp lệ)', tabsOf(range(13, imageRow), [...range(7, chatRow), ...range(4, badChatRow)])],
  ])('Tin tức fail (%s) → failed, không DELETE nào commit, Solutions vẫn success', async (_name, tabs) => {
    const { data, calls, sql } = await sync({ tabs });
    expect(data.status).toBe('success');
    expect(data.news).toMatchObject({ status: 'failed', importedRows: 0 });
    expect(data.news.errorMessage).toBeTruthy();
    expect(committedNewsDeletes(sql)).toBe(0);
    expect(sql.some((query) => query.startsWith('DELETE FROM news_pricing_rows') || query.startsWith('INSERT INTO news_pricing_rows'))).toBe(false);
    expect(sql.some((query) => query.includes('SET is_archived = TRUE'))).toBe(true);
    const failure = calls.find((call) => call.sql.startsWith('INSERT INTO news_sync_results'));
    expect(failure?.params[1]).toBe('failed');
    expect(sql.at(-1)).toContain('SET status = $2');
  });

  it('lỗi DB giữa lúc ghi → rollback toàn bộ, message chung, không lộ chi tiết pg; Solutions vẫn success', async () => {
    const { data, sql, response } = await sync({ failNewsInsert: true });
    expect(data.status).toBe('success');
    expect(data.news).toEqual({ status: 'failed', totalRows: 25, importedRows: 0, errorMessage: 'Lỗi hệ thống khi ghi dữ liệu Tin tức.' });
    expect(response.body).not.toContain('secret-row-value');
    expect(sql.some((query) => query.startsWith('DELETE FROM news_pricing_rows'))).toBe(true);
    expect(committedNewsDeletes(sql)).toBe(0);
    expect(sql).toContain('ROLLBACK');
  });

  it('INSERT nhóm chat lỗi sau khi nhóm image đã INSERT xong → ROLLBACK, không DELETE nào commit', async () => {
    const { data, calls, sql, response } = await sync({ failChatInsert: true });
    const groups = calls.filter((call) => call.sql.startsWith('INSERT INTO news_pricing_rows')).map((call) => call.params[0]);
    expect(groups).toEqual([...Array(13).fill('image'), 'chat']);
    expect(data).toMatchObject({ status: 'success', news: { status: 'failed', importedRows: 0, errorMessage: 'Lỗi hệ thống khi ghi dữ liệu Tin tức.' } });
    expect(response.body).not.toContain('secret-row-value');
    expect(sql).toContain('ROLLBACK');
    expect(committedNewsDeletes(sql)).toBe(0);
  });

  it('bảng news_* chưa tồn tại (42P01) → news failed, Solutions success, lượt vẫn trả 200', async () => {
    const { response, data } = await sync({ newsTableMissing: true });
    expect(response.statusCode).toBe(200);
    expect(data).toMatchObject({ status: 'success', news: { status: 'failed' } });
  });

  it('lượt bị coi quá hạn trước khi Tin tức ghi → không ghi đè dữ liệu', async () => {
    const { data, sql } = await sync({ runningLocks: 1 });
    expect(data.news).toMatchObject({ status: 'failed', errorMessage: 'Quá 5 phút không hoàn tất.' });
    expect(committedNewsDeletes(sql)).toBe(0);
  });

  it('Solutions fail → không ghi/archive Solutions, Tin tức vẫn chạy và success', async () => {
    const { data, calls, sql } = await sync({ solutionsRows: new Error('network secret-token') });
    expect(data).toMatchObject({ status: 'failed', newAdded: 0, news: { status: 'success', importedRows: 25 } });
    expect(JSON.stringify(data)).not.toContain('secret-token');
    expect(sql.some((query) => query.startsWith('INSERT INTO ai_solutions') || query.includes('SET is_archived = TRUE'))).toBe(false);
    expect(calls.filter((call) => call.sql.startsWith('INSERT INTO news_pricing_rows'))).toHaveLength(25);
    expect(committedNewsDeletes(sql)).toBe(2);
  });

  it('lỗi không phải SheetsError từ client Tin tức → thông điệp chung, không lộ nội dung', async () => {
    const { data, response } = await sync({ tabs: new Error('private_key=SECRET-KEY') });
    expect(data.news).toMatchObject({ status: 'failed', errorMessage: 'Lỗi hệ thống khi ghi dữ liệu Tin tức.' });
    expect(response.body).not.toContain('SECRET-KEY');
  });

  it('thông điệp lỗi quá dài bị cắt khi lưu log', async () => {
    const { data, calls } = await sync({ tabs: new SheetsError(`Đọc tab "${'x'.repeat(5000)}" thất bại (HTTP 400).`) });
    expect(data.news.errorMessage.length).toBeLessThanOrEqual(1000);
    expect(String(calls.find((call) => call.sql.startsWith('INSERT INTO news_sync_results'))?.params[4]).length).toBeLessThanOrEqual(1000);
  });

  it('log còn running suốt lúc Tin tức đang chạy → lượt POST thứ hai nhận 409 SYNC_RUNNING', async () => {
    let second: Awaited<ReturnType<FastifyInstance['inject']>> | undefined;
    await sync({}, async (app) => { second = await app.inject({ method: 'POST', url: '/api/sync' }); });
    expect(second?.statusCode).toBe(409);
    expect(second?.json().error.code).toBe('SYNC_RUNNING');
  });

  it('409 khi đang chạy: không gọi client Tin tức', async () => {
    const { pool } = createMockPool((sql) => (sql.includes("LIMIT 1") ? rowsResult([{ id: 1 }]) : emptyResult()));
    const readTabs = vi.fn();
    const app = await buildApp({ pool, sheetsClient: { readRows: async () => [] }, newsSheetsClient: { readTabs } });
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();
    expect(response.statusCode).toBe(409);
    expect(readTabs).not.toHaveBeenCalled();
  });

  it('finishRun cuối lỗi → vẫn trả kết quả thật cho client', async () => {
    const { response, data } = await sync({ failFinish: true });
    expect(response.statusCode).toBe(200);
    expect(data).toMatchObject({ syncId: 5, status: 'success', news: { status: 'success', importedRows: 25 } });
  });

  it('test inject sheetsClient không bao giờ gọi client Tin tức từ env', async () => {
    vi.stubEnv('GOOGLE_NEWS_SHEET_ID', 'fake-news-sheet');
    vi.stubEnv('GOOGLE_SERVICE_ACCOUNT_JSON', '{"client_email":"a@b.test","private_key":"x"}');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { pool } = createMockPool((sql) => (sql.includes('INSERT INTO sync_logs') ? rowsResult([{ id: 5 }]) : sql.includes('FOR UPDATE') ? rowsResult([{ status: 'running' }]) : emptyResult()));
    const app = await buildApp({ pool, sheetsClient: { readRows: async () => [SOLUTIONS_HEADER, solutionRow('a')] } });
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();
    expect(response.json().data).not.toHaveProperty('news');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('GET /api/sync/status — kết quả Tin tức', () => {
  const logRow = { id: 5, trigger_type: 'manual', started_at: new Date(), finished_at: new Date(), status: 'success', total_rows: 2, new_added: 1, updated_rows: 1, restored_rows: 0, error_message: null };

  async function status(newsQuery: () => MockResult) {
    const { pool, calls } = createMockPool((sql) => (sql.includes('FROM sync_logs') ? rowsResult([logRow]) : sql.includes('news_sync_results') ? newsQuery() : emptyResult()));
    const app = await buildApp({ pool });
    const response = await app.inject({ method: 'GET', url: '/api/sync/status' });
    await app.close();
    return { response, calls };
  }

  it('gắn news theo từng log', async () => {
    const { response, calls } = await status(() => rowsResult([{ sync_id: 5, status: 'failed', total_rows: 25, imported_rows: 0, error_message: 'Lỗi' }]));
    expect(response.json().data.logs[0].news).toEqual({ status: 'failed', totalRows: 25, importedRows: 0, errorMessage: 'Lỗi' });
    expect(calls.find((call) => call.sql.includes('news_sync_results'))?.params).toEqual([[5]]);
  });

  it('log chưa có kết quả Tin tức → news null', async () => {
    const { response } = await status(() => emptyResult());
    expect(response.json().data.logs[0].news).toBeNull();
  });

  it('bảng news_sync_results chưa có (42P01) → vẫn 200, news null', async () => {
    const { response } = await status(() => { throw undefinedTable(); });
    expect(response.statusCode).toBe(200);
    expect(response.json().data.logs[0]).toMatchObject({ id: 5, status: 'success', news: null });
  });

  it('không có log → không query news_sync_results', async () => {
    const { pool, calls } = createMockPool(() => emptyResult());
    const app = await buildApp({ pool });
    const response = await app.inject({ method: 'GET', url: '/api/sync/status' });
    await app.close();
    expect(response.json().data).toEqual({ status: 'idle', lastSyncAt: null, newAdded: 0, logs: [] });
    expect(calls.some((call) => call.sql.includes('news_sync_results'))).toBe(false);
  });
});
