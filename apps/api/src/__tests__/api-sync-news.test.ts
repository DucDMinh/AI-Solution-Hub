// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gridToTable, SHEET_COLUMNS, type GridTable, type SheetCell, type SheetRowData } from '@aih/core';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.ts';
import type { SheetsClient } from '../modules/sync/sheets-client.ts';
import { CLUSTER_HEADER, DEAL_HEADER, DIGEST_DAY } from '../../../../packages/core/src/__tests__/news-digest-fixture.ts';
import { createMockPool, emptyResult, rowsResult, type MockResult } from './mock-pool.ts';

const SOLUTIONS_HEADER = [...SHEET_COLUMNS];
const DAY = 46365;
const IMAGE_HEADER = ['Ngay cap nhat', 'Nha cung cap', 'Model', 'Loai', 'Don gia', 'Chi phi du tinh', 'Uu dai', 'Dieu kien', 'Nguon'];
const CHAT_HEADER = ['Ngay cap nhat', 'Nha cung cap', 'Model', 'Loai', 'Gia Input', 'Gia Output', 'Chi phi', 'Uu dai', 'Luu y', 'Nguon'];
const TOTAL_ROW = ['Tổng cộng', 13];

/** Bảng giá (hai tab) đã thành lưới như `gridToTable`; số là số thật (UNFORMATTED_VALUE). */
interface PricingTabs {
  image: GridTable;
  chat: GridTable;
}

const cellOf = (value: string): SheetCell => ({ formattedValue: value, effectiveValue: { stringValue: value } });
const valueCell = (value: unknown): SheetCell => (typeof value === 'number'
  ? { formattedValue: String(value), effectiveValue: { numberValue: value } }
  : cellOf(String(value)));
/** Lưới bảng giá; hàng đầu là header, hàng rỗng là `[]`. */
const pricingGrid = (rows: unknown[][]): GridTable => gridToTable(rows.map((row) => ({ values: row.map(valueCell) })));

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

function tabsOf(images: unknown[][], chats: unknown[][]): PricingTabs {
  return {
    image: pricingGrid([IMAGE_HEADER, ...images, [], TOTAL_ROW]),
    chat: pricingGrid([CHAT_HEADER, ...chats, TOTAL_ROW]),
  };
}
const range = (count: number, build: (index: number) => unknown[]): unknown[][] => Array.from({ length: count }, (_, index) => build(index));
const goodTabs = (): PricingTabs => tabsOf(range(13, imageRow), range(12, chatRow));

/** Cụm tin + deal tối thiểu hợp lệ: một cụm, một deal (số dòng: 2). */
function digestTables(): { cluster: GridTable; deal: GridTable } {
  const row = (values: SheetCell[]): SheetRowData => ({ values });
  const date: SheetCell = { formattedValue: '09/12/2026', effectiveValue: { numberValue: DIGEST_DAY } };
  return {
    cluster: gridToTable([
      row(CLUSTER_HEADER.map(cellOf)),
      row([cellOf('Cum tin #1'), date, cellOf('Tieu de'), cellOf('1'), cellOf('a'), cellOf('b'), cellOf('c')]),
    ]),
    deal: gridToTable([
      row(DEAL_HEADER.map(cellOf)),
      row([cellOf('Cum tin #1'), date, cellOf('Anh (API)'), cellOf('Runware'), cellOf('Deal'), cellOf('$1'),
        cellOf('$0.5'), cellOf('50.0%'), cellOf('Cach'), cellOf('Dieu kien'), cellOf('')]),
    ]),
  };
}

interface Options {
  solutionsRows?: unknown[][] | Error;
  tabs?: PricingTabs | Error;
  failNewsInsert?: boolean;
  /** Chỉ INSERT của nhóm `chat` lỗi, nhóm `image` đã INSERT xong trước đó. */
  failChatInsert?: boolean;
  newsTableMissing?: boolean;
  failFinish?: boolean;
  /**
   * Số lần `FOR UPDATE` đầu tiên trả `running`; các lần sau trả `failed` (quá hạn).
   * Lượt Solutions chiếm lần khóa đầu tiên, nên muốn Tin tức bị quá hạn thì đặt 2 (cụm còn chạy được).
   */
  runningLocks?: number;
}

function undefinedTable(): Error {
  return Object.assign(new Error('relation "news_pricing_rows" does not exist'), { code: '42P01' });
}

async function sync(options: Options = {}, during?: (app: FastifyInstance) => Promise<void>) {
  let active = false;
  let locks = 0;
  let clusterSeq = 0;
  const { pool, calls } = createMockPool((sql, params): MockResult => {
    if (sql.includes("WHERE status = 'running' LIMIT 1")) return rowsResult(active ? [{ id: 5 }] : []);
    if (sql.includes('INSERT INTO sync_logs')) { active = true; return rowsResult([{ id: 5 }]); }
    if (sql.includes('FOR UPDATE')) {
      locks += 1;
      return rowsResult([{ status: locks <= (options.runningLocks ?? Infinity) ? 'running' : 'failed' }]);
    }
    if (options.failChatInsert && sql.startsWith('INSERT INTO news_pricing_rows') && params[0] === 'chat') throw new Error('pg detail secret-row-value');
    if (sql.startsWith('SELECT id, is_archived')) return rowsResult([{ id: 'old', is_archived: false }]);
    if (sql.startsWith('INSERT INTO news_clusters')) {
      clusterSeq += 1;
      return rowsResult([{ id: 100 + clusterSeq }]);
    }
    if (sql.includes('news_') && (options.newsTableMissing || (options.failNewsInsert && sql.startsWith('INSERT INTO news_pricing_rows')))) {
      throw options.newsTableMissing ? undefinedTable() : new Error('pg detail secret-row-value');
    }
    if (sql.includes('SET status = $2')) {
      active = false;
      if (options.failFinish) throw new Error('db down at finish');
    }
    return emptyResult();
  });
  const readPricingTabs = vi.fn(async () => {
    await during?.(app);
    if (options.tabs instanceof Error) throw options.tabs;
    return options.tabs ?? goodTabs();
  });
  const readDigestTabs = vi.fn(async () => digestTables());
  const sheetsClient: SheetsClient = {
    async readRows() {
      if (options.solutionsRows instanceof Error) throw options.solutionsRows;
      return options.solutionsRows ?? [SOLUTIONS_HEADER, solutionRow('old'), solutionRow('fresh')];
    },
  };
  const app = await buildApp({ pool, sheetsClient, newsSheetsClient: { readPricingTabs, readDigestTabs } });
  const response = await app.inject({ method: 'POST', url: '/api/sync' });
  await app.close();
  const sql = calls.map((call) => call.sql);
  return { response, calls, sql, readPricingTabs, data: response.json().data };
}

/**
 * Số DELETE bảng giá nằm trong transaction kết thúc bằng COMMIT. Đếm theo transaction để thấy
 * ROLLBACK của một phần đi kèm COMMIT của phần kia.
 */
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

  it('thành công: 13 + 12 dòng bảng giá và 1 cụm + 1 deal; mỗi phần một transaction; kết quả ghi sau cùng', async () => {
    const { data, calls, sql } = await sync();
    // Bảng giá 25 dòng + cụm tin 1 + deal 1.
    expect(data).toMatchObject({ status: 'success', newAdded: 1, updatedRows: 1, news: { status: 'success', totalRows: 27, importedRows: 27, errorMessage: null } });
    const inserts = calls.filter((call) => call.sql.startsWith('INSERT INTO news_pricing_rows'));
    expect(inserts).toHaveLength(25);
    expect(inserts.slice(0, 13).map((call) => [call.params[0], call.params[1]])).toEqual(range(13, (index) => ['image', index + 2]));
    expect(inserts[13]?.params.slice(0, 2)).toEqual(['chat', 2]);
    // Không có link trong lưới giả nên source_url là null.
    expect(inserts[0]?.params).toEqual(['image', 2, '2026-12-09', 'Runware', 'Model 0', 'API Pricing', '0.001', null, '0.1', 'Ưu đãi', 'Lưu ý', 'Nguồn', null]);
    expect(calls.filter((call) => call.sql.startsWith('DELETE FROM news_pricing_rows')).map((call) => call.params[0])).toEqual(['image', 'chat']);
    expect(committedNewsDeletes(sql)).toBe(2);
    // Kết quả tổng hợp chỉ ghi sau COMMIT của cả hai phần, và trước khi kết thúc lượt.
    const resultIndex = sql.findIndex((query) => query.startsWith('INSERT INTO news_sync_results'));
    expect(resultIndex).toBeGreaterThan(sql.lastIndexOf('COMMIT'));
    expect(resultIndex).toBeLessThan(finishIndex(sql));
    expect(sql.filter((query) => query.includes('SET status = $2'))).toHaveLength(1);
    expect(calls[resultIndex]?.params).toEqual([5, 'success', 27, 27, null]);
  });

  it('dòng lỗi ≤ 30% → success kèm errorMessage gắn tên nhóm (có tiền tố phần), chỉ nhập dòng hợp lệ', async () => {
    const tabs = tabsOf([...range(7, imageRow), ...range(3, badImageRow)], range(12, chatRow));
    const { data, calls } = await sync({ tabs });
    // Bảng giá 22 dòng (19 nhập) + cụm tin 1 + deal 1 (2 dòng, nhập 2).
    expect(data.news).toMatchObject({ status: 'success', totalRows: 22 + 2, importedRows: 19 + 2 });
    expect(data.news.errorMessage).toBe('Bảng giá: 3 dòng lỗi. Model Ảnh dòng 9: thiếu giá chính (cột E); Model Ảnh dòng 10: thiếu giá chính (cột E); Model Ảnh dòng 11: thiếu giá chính (cột E)');
    expect(calls.filter((call) => call.sql.startsWith('INSERT INTO news_pricing_rows'))).toHaveLength(19);
  });

  it('tối đa 20 dòng lỗi được liệt kê', async () => {
    const tabs = tabsOf([...range(80, imageRow), ...range(20, badImageRow)], range(12, chatRow));
    const { data } = await sync({ tabs });
    expect(data.news.status).toBe('success');
    expect(data.news.errorMessage).toMatch(/^Bảng giá: 20 dòng lỗi\. /);
    expect(data.news.errorMessage.match(/Model Ảnh dòng/g)).toHaveLength(20);
  });

  it('thông điệp dài của một phần bị cắt về 1000 ký tự, tiền tố vẫn còn, bản lưu trùng bản trả về', async () => {
    const badDate = (): unknown[] => [`ngay sai ${DAY}`, 'Runware', 'X', 'API Pricing', 0.1, 0.1, '', '', ''];
    const tabs = tabsOf([...range(75, imageRow), ...range(25, badDate)], range(12, chatRow));
    const { data, calls } = await sync({ tabs });
    const message = data.news.errorMessage as string;
    expect(message.length).toBe(1000);
    expect(message.startsWith('Bảng giá: 25 dòng lỗi. Model Ảnh dòng ')).toBe(true);
    expect(String(calls.find((call) => call.sql.startsWith('INSERT INTO news_sync_results'))?.params[4])).toBe(message);
  });

  it.each([
    ['header ảnh sai', { ...goodTabs(), image: pricingGrid([['sai'], ...range(5, imageRow)]) }],
    ['tab Chat 0 dòng hợp lệ', tabsOf(range(13, imageRow), range(4, badChatRow))],
    ['tab Ảnh >30% dòng lỗi', tabsOf([...range(6, imageRow), ...range(4, badImageRow)], range(12, chatRow))],
    ['tab Chat >30% dòng lỗi (Ảnh hợp lệ)', tabsOf(range(13, imageRow), [...range(7, chatRow), ...range(4, badChatRow)])],
  ])('bảng giá fail (%s) → phần bảng giá failed, không DELETE nào commit, cụm tin và Solutions vẫn success', async (_name, tabs) => {
    const { data, calls, sql } = await sync({ tabs });
    expect(data.status).toBe('success');
    // Cụm tin + deal (2 dòng) vẫn được nhập.
    expect(data.news).toMatchObject({ status: 'failed', importedRows: 2 });
    expect(data.news.errorMessage).toMatch(/^Bảng giá: /);
    expect(committedNewsDeletes(sql)).toBe(0);
    expect(sql.some((query) => query.startsWith('DELETE FROM news_pricing_rows') || query.startsWith('INSERT INTO news_pricing_rows'))).toBe(false);
    expect(sql.some((query) => query.includes('SET is_archived = TRUE'))).toBe(true);
    const failure = calls.find((call) => call.sql.startsWith('INSERT INTO news_sync_results'));
    expect(failure?.params[1]).toBe('failed');
    expect(sql.at(-1)).toContain('SET status = $2');
  });

  it('lỗi DB giữa lúc ghi bảng giá → rollback phần giá, cụm tin vẫn commit, không lộ chi tiết pg', async () => {
    const { data, sql, response } = await sync({ failNewsInsert: true });
    expect(data.status).toBe('success');
    expect(data.news).toEqual({
      status: 'failed', totalRows: 25 + 2, importedRows: 2, errorMessage: 'Bảng giá: Lỗi hệ thống khi ghi dữ liệu.',
    });
    expect(response.body).not.toContain('secret-row-value');
    expect(sql.some((query) => query.startsWith('DELETE FROM news_pricing_rows'))).toBe(true);
    expect(committedNewsDeletes(sql)).toBe(0);
    expect(sql).toContain('ROLLBACK');
  });

  it('INSERT nhóm chat lỗi sau khi nhóm image đã INSERT xong → ROLLBACK, không DELETE nào commit', async () => {
    const { data, calls, sql, response } = await sync({ failChatInsert: true });
    const groups = calls.filter((call) => call.sql.startsWith('INSERT INTO news_pricing_rows')).map((call) => call.params[0]);
    expect(groups).toEqual([...Array(13).fill('image'), 'chat']);
    expect(data).toMatchObject({ status: 'success', news: { status: 'failed', importedRows: 2, errorMessage: 'Bảng giá: Lỗi hệ thống khi ghi dữ liệu.' } });
    expect(response.body).not.toContain('secret-row-value');
    expect(sql).toContain('ROLLBACK');
    expect(committedNewsDeletes(sql)).toBe(0);
  });

  it('bảng news_* chưa tồn tại (42P01) → news failed, Solutions success, lượt vẫn trả 200', async () => {
    const { response, data } = await sync({ newsTableMissing: true });
    expect(response.statusCode).toBe(200);
    expect(data).toMatchObject({ status: 'success', news: { status: 'failed' } });
  });

  it('lượt quá hạn trước khi bảng giá ghi → chỉ phần bảng giá báo quá hạn, không ghi đè dữ liệu', async () => {
    const { data, sql } = await sync({ runningLocks: 2 });
    expect(data.news).toMatchObject({ status: 'failed', errorMessage: 'Bảng giá: Quá 5 phút không hoàn tất.' });
    expect(committedNewsDeletes(sql)).toBe(0);
  });

  it('Solutions fail → không ghi/archive Solutions, Tin tức vẫn chạy và success', async () => {
    const { data, calls, sql } = await sync({ solutionsRows: new Error('network secret-token') });
    expect(data).toMatchObject({ status: 'failed', newAdded: 0, news: { status: 'success', importedRows: 27 } });
    expect(JSON.stringify(data)).not.toContain('secret-token');
    expect(sql.some((query) => query.startsWith('INSERT INTO ai_solutions') || query.includes('SET is_archived = TRUE'))).toBe(false);
    expect(calls.filter((call) => call.sql.startsWith('INSERT INTO news_pricing_rows'))).toHaveLength(25);
    expect(committedNewsDeletes(sql)).toBe(2);
  });

  it('lỗi không phải SheetsError từ client Tin tức → thông điệp chung, không lộ nội dung', async () => {
    const { data, response } = await sync({ tabs: new Error('private_key=SECRET-KEY') });
    expect(data.news).toMatchObject({ status: 'failed', errorMessage: 'Bảng giá: Lỗi hệ thống khi ghi dữ liệu.' });
    expect(response.body).not.toContain('SECRET-KEY');
  });

  it('log còn running suốt lúc Tin tức đang chạy → lượt POST thứ hai nhận 409 SYNC_RUNNING', async () => {
    let second: Awaited<ReturnType<FastifyInstance['inject']>> | undefined;
    await sync({}, async (app) => { second = await app.inject({ method: 'POST', url: '/api/sync' }); });
    expect(second?.statusCode).toBe(409);
    expect(second?.json().error.code).toBe('SYNC_RUNNING');
  });

  it('409 khi đang chạy: không gọi client Tin tức', async () => {
    const { pool } = createMockPool((sql) => (sql.includes('LIMIT 1') ? rowsResult([{ id: 1 }]) : emptyResult()));
    const readPricingTabs = vi.fn();
    const readDigestTabs = vi.fn();
    const app = await buildApp({ pool, sheetsClient: { readRows: async () => [] }, newsSheetsClient: { readPricingTabs, readDigestTabs } });
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();
    expect(response.statusCode).toBe(409);
    expect(readPricingTabs).not.toHaveBeenCalled();
    expect(readDigestTabs).not.toHaveBeenCalled();
  });

  it('finishRun cuối lỗi → vẫn trả kết quả thật cho client', async () => {
    const { response, data } = await sync({ failFinish: true });
    expect(response.statusCode).toBe(200);
    expect(data).toMatchObject({ syncId: 5, status: 'success', news: { status: 'success', importedRows: 27 } });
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
