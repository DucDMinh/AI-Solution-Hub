// @vitest-environment node
import { generateKeyPairSync } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  gridToTable, NEWS_DEFAULT_TABS, NEWS_DIGEST_DEFAULT_TABS, SHEET_COLUMNS, type GridTable, type SheetCell, type SheetRowData,
} from '@aih/core';
import { buildApp } from '../app.ts';
import type { NewsSheetsClient } from '../modules/sync/news-sheets-client.ts';
import { SheetsError, type SheetsClient } from '../modules/sync/sheets-client.ts';
import { CLUSTER_GRID, CLUSTER_HEADER, DEAL_GRID, DEAL_HEADER, DIGEST_DAY } from '../../../../packages/core/src/__tests__/news-digest-fixture.ts';
import { createNewsSheetsClient, type NewsTabNames } from '../modules/sync/news-sheets-client.ts';
import { syncNews } from '../modules/sync/news-sync.ts';
import { createMockPool, emptyResult, rowsResult, type MockResult, type QueryCall } from './mock-pool.ts';

/**
 * CR-035 (R-43, R-47): phần cụm tin + deal của đồng bộ Tin tức. Mỗi test dựng lưới giả đúng
 * hình `spreadsheets.get`, chạy `POST /api/sync` và assert các câu lệnh đã commit/rollback.
 */

const SOLUTIONS_HEADER = [...SHEET_COLUMNS];
const IMAGE_HEADER = ['Ngay cap nhat', 'Nha cung cap', 'Model', 'Loai', 'Don gia', 'Chi phi du tinh', 'Uu dai', 'Dieu kien', 'Nguon'];
const CHAT_HEADER = ['Ngay cap nhat', 'Nha cung cap', 'Model', 'Loai', 'Gia Input', 'Gia Output', 'Chi phi', 'Uu dai', 'Luu y', 'Nguon'];
const PRICING_DAY = 46365;
/** Dòng lỗi (và mọi chuỗi trong pg) không được lộ ra response. */
const PG_SECRET = 'secret-row-value';

const cell = (value: string): SheetCell => ({ formattedValue: value, effectiveValue: { stringValue: value } });
const dateCell = (): SheetCell => ({ formattedValue: '09/12/2026', effectiveValue: { numberValue: DIGEST_DAY } });
const rowOf = (...values: string[]): SheetRowData => ({ values: values.map(cell) });

function clusterRow(code: string, title = `Tieu de ${code}`): SheetRowData {
  return { values: [cell(code), dateCell(), cell(title), cell('1'), cell('Tong quan anh'), cell('Tong quan chat'), cell('Bai tong hop')] };
}

function dealRow(clusterCode: string, provider = 'Runware', group = 'Anh (API)'): SheetRowData {
  return {
    values: [cell(clusterCode), dateCell(), cell(group), cell(provider), cell(`Deal ${provider}`), cell('$1.00'),
      cell('$0.50'), cell('50.0%'), cell('Cach nhan'), cell('Dieu kien'), cell('')],
  };
}

/** Lưới cụm/deal: `sheetRows` là dòng dữ liệu, header được thêm vào đầu. */
function digestTables(clusters: SheetRowData[], deals: SheetRowData[]): { cluster: GridTable; deal: GridTable } {
  return {
    cluster: gridToTable([rowOf(...CLUSTER_HEADER), ...clusters]),
    deal: gridToTable([rowOf(...DEAL_HEADER), ...deals]),
  };
}

const valueCell = (value: unknown): SheetCell =>
  typeof value === 'number' ? { formattedValue: String(value), effectiveValue: { numberValue: value } } : cell(String(value));

/** Lưới bảng giá: hàng đầu là header, số là số thật (như UNFORMATTED_VALUE). */
function pricingGrid(rows: unknown[][]): GridTable {
  return gridToTable(rows.map((row) => ({ values: row.map(valueCell) })));
}

function pricingTables(): { image: GridTable; chat: GridTable } {
  return {
    image: pricingGrid([IMAGE_HEADER, [PRICING_DAY, 'Runware', 'Model 0', 'API', 0.001, 0.1, 'Ưu đãi', 'Lưu ý', 'Nguồn']]),
    chat: pricingGrid([CHAT_HEADER, [PRICING_DAY, 'Groq', 'Chat 0', 'Token', 0.5, 1.5, 2, 'Ưu đãi', 'Lưu ý', 'Nguồn']]),
  };
}

function solutionRow(id: string): string[] {
  const values: Record<string, string> = {
    id, title: 'T', domain: 'Nông nghiệp', techType: 'software', status: 'archive', addedDate: '2026-12-01',
    location: 'Huế', summary: 'S', software: 'AI', reason: 'R', impact: 'I', operationDetails: 'O', updatedAt: '2026-12-01 09:30',
  };
  return SHEET_COLUMNS.map((column) => values[column] ?? '');
}

function undefinedTable(table: string): Error {
  return Object.assign(new Error(`relation "${table}" does not exist`), { code: '42P01' });
}

interface Options {
  digest?: { cluster: GridTable; deal: GridTable } | Error;
  pricing?: { image: GridTable; chat: GridTable } | Error;
  /** `news_clusters` chưa có bảng (chưa áp migration). */
  newsTableMissing?: boolean;
  /** Pricing INSERT thiếu cột `source_url` (chưa áp migration). */
  sourceUrlMissing?: boolean;
  /** INSERT news_clusters không trả id. */
  clusterIdMissing?: boolean;
  /** INSERT news_deals lỗi giữa chừng. */
  failDealInsert?: boolean;
  /** Số lần `FOR UPDATE` đầu tiên trả `running`; các lần sau trả `failed` (coi như quá hạn). */
  runningLocks?: number;
}

/** Chạy một lượt đồng bộ với client giả và DB giả; trả về mọi câu lệnh theo thứ tự. */
async function sync(options: Options = {}) {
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
    if (sql.startsWith('SELECT id, is_archived')) return rowsResult([{ id: 'old', is_archived: false }]);
    if (options.newsTableMissing && sql.includes('news_clusters')) throw undefinedTable('news_clusters');
    if (options.sourceUrlMissing && sql.startsWith('INSERT INTO news_pricing_rows')) {
      throw Object.assign(new Error('column "source_url" does not exist'), { code: '42703' });
    }
    if (sql.startsWith('INSERT INTO news_clusters')) {
      if (options.clusterIdMissing) return emptyResult();
      clusterSeq += 1;
      return rowsResult([{ id: 100 + clusterSeq }]);
    }
    if (options.failDealInsert && sql.startsWith('INSERT INTO news_deals')) throw new Error(`pg detail ${PG_SECRET} ${params.length}`);
    if (sql.includes('SET status = $2')) active = false;
    return emptyResult();
  });
  const sheetsClient: SheetsClient = { readRows: async () => [SOLUTIONS_HEADER, solutionRow('a')] };
  const newsSheetsClient: NewsSheetsClient = {
    readDigestTabs: async () => {
      if (options.digest instanceof Error) throw options.digest;
      return options.digest ?? digestTables([clusterRow('Cum tin #1')], [dealRow('Cum tin #1')]);
    },
    readPricingTabs: async () => {
      if (options.pricing instanceof Error) throw options.pricing;
      return options.pricing ?? pricingTables();
    },
  };
  const app = await buildApp({ pool, sheetsClient, newsSheetsClient });
  const response = await app.inject({ method: 'POST', url: '/api/sync' });
  await app.close();
  const sql = calls.map((call) => call.sql);
  return { response, calls, sql, data: response.json().data };
}

/** Số câu lệnh khớp `match` nằm trong transaction kết thúc bằng COMMIT (ROLLBACK thì bỏ). */
function committedCount(sql: string[], match: (query: string) => boolean): number {
  let pending = 0;
  let committed = 0;
  for (const query of sql) {
    if (query === 'BEGIN') pending = 0;
    else if (query === 'COMMIT') { committed += pending; pending = 0; }
    else if (query === 'ROLLBACK') pending = 0;
    else if (match(query)) pending += 1;
  }
  return committed;
}

const isClusterDelete = (query: string): boolean => query.startsWith('DELETE FROM news_clusters');
const isPricingDelete = (query: string): boolean => query.startsWith('DELETE FROM news_pricing_rows');
const insertsOf = (calls: QueryCall[], table: string): QueryCall[] =>
  calls.filter((call) => call.sql.startsWith(`INSERT INTO ${table}`));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/sync — phần cụm tin và deal (CR-035)', () => {
  it('thành công: cụm ghi trước, deal trỏ đúng id cụm, deal mồ côi nằm trong errorMessage, phần vẫn success', async () => {
    const digest = digestTables(
      [clusterRow('Cum tin #1'), clusterRow('Cum tin #2')],
      [dealRow('Cum tin #1'), dealRow('cum TIN #2', 'Groq', 'Chat & Sub'), dealRow('Cum tin #9')],
    );
    const { data, calls, sql } = await sync({ digest });
    expect(data.news).toEqual({
      status: 'success', totalRows: 7, importedRows: 6, errorMessage: 'Cụm tin: 1 dòng lỗi. Deal dòng 4: không tìm thấy cụm Cum tin #9',
    });
    const clusters = insertsOf(calls, 'news_clusters');
    expect(clusters.map((call) => call.params[0])).toEqual(['cum tin #1', 'cum tin #2']);
    // Dòng 2 của tab (dòng 1 là header): position là số dòng thật trên Sheet.
    expect(clusters[0]?.params.slice(1)).toEqual(['Cum tin #1', 2, '2026-12-09', 'Tieu de Cum tin #1', 'Tong quan anh', 'Tong quan chat', 'Bai tong hop']);
    const deals = insertsOf(calls, 'news_deals');
    expect(deals).toHaveLength(2);
    expect(deals.map((call) => call.params[0])).toEqual([101, 102]);
    expect(committedCount(sql, isClusterDelete)).toBe(1);
    // Hai transaction (cụm rồi bảng giá) đều commit trước khi ghi một dòng kết quả tổng hợp.
    const resultIndex = sql.findIndex((query) => query.startsWith('INSERT INTO news_sync_results'));
    const lastCommit = sql.lastIndexOf('COMMIT');
    expect(resultIndex).toBeGreaterThan(lastCommit);
    expect(sql.filter((query) => query.startsWith('INSERT INTO news_sync_results'))).toHaveLength(1);
    expect(calls[resultIndex]?.params).toEqual([5, 'success', 7, 6, 'Cụm tin: 1 dòng lỗi. Deal dòng 4: không tìm thấy cụm Cum tin #9']);
  });

  it('deal mồ côi không tính vào mẫu số: 2 hợp lệ + 1 mồ côi + 1 lỗi → 1/(4−1) = 33% → phần cụm failed', async () => {
    const digest = digestTables([clusterRow('Cum tin #1')], [
      dealRow('Cum tin #1'), dealRow('Cum tin #1', 'Mage'), dealRow('Cum tin #9'), dealRow('Cum tin #1', 'Khac', 'Nhom la'),
    ]);
    const { data, sql } = await sync({ digest });
    expect(data.news.status).toBe('failed');
    expect(data.news.errorMessage).toMatch(/^Cụm tin: Tab Deal: Tỷ lệ dòng lỗi 33% vượt ngưỡng 30%, giữ nguyên dữ liệu\./);
    expect(sql.some(isClusterDelete)).toBe(false);
  });

  it('đúng 30% dòng lỗi vẫn chạy (ngưỡng R-14 là vượt quá 30%)', async () => {
    const deals = [...Array.from({ length: 7 }, (_, index) => dealRow('Cum tin #1', `NCC ${index}`)),
      ...Array.from({ length: 3 }, () => dealRow('Cum tin #1', 'Sai', 'Nhom la'))];
    const { data, calls } = await sync({ digest: digestTables([clusterRow('Cum tin #1')], deals) });
    expect(data.news).toMatchObject({ status: 'success', importedRows: 7 + 1 + 2 });
    expect(insertsOf(calls, 'news_deals')).toHaveLength(7);
  });

  it('tab cụm chỉ còn header → phần failed, không DELETE nào trên news_clusters', async () => {
    const { data, sql } = await sync({ digest: digestTables([], [dealRow('Cum tin #1')]) });
    // Phần bảng giá vẫn ghi 2 dòng; phần cụm (0 dòng) failed.
    expect(data.news).toMatchObject({ status: 'failed', importedRows: 2 });
    expect(data.news.errorMessage).toBe('Cụm tin: Tab Cụm tin không có dòng hợp lệ nào, giữ nguyên dữ liệu.');
    expect(sql.some(isClusterDelete)).toBe(false);
    expect(committedCount(sql, isPricingDelete)).toBe(2);
  });

  it('header tab cụm sai → cụm failed; bảng giá vẫn success và commit', async () => {
    const badHeader = { cluster: gridToTable([rowOf('Sai', 'Sai'), clusterRow('Cum tin #1')]), deal: digestTables([], [dealRow('Cum tin #1')]).deal };
    const { data, sql } = await sync({ digest: badHeader });
    expect(data.news.errorMessage).toBe('Cụm tin: Dòng header của tab Cụm tin không đúng (A:G).');
    expect(data.news.status).toBe('failed');
    expect(sql.some(isClusterDelete)).toBe(false);
  });

  it('tab deal không còn deal hợp lệ nào (toàn mồ côi) → phần failed, cụm không được ghi', async () => {
    const { data, sql } = await sync({ digest: digestTables([clusterRow('Cum tin #1')], [dealRow('Cum tin #7')]) });
    expect(data.news.errorMessage).toMatch(/^Cụm tin: Tab Deal không có dòng hợp lệ nào, giữ nguyên dữ liệu\./);
    expect(sql.some(isClusterDelete)).toBe(false);
    expect(committedCount(sql, isPricingDelete)).toBe(2);
  });

  it('trùng mã cụm: giữ dòng đầu, dòng sau là lỗi tính trong ngưỡng', async () => {
    const clusters = [...Array.from({ length: 4 }, (_, index) => clusterRow(`Cum tin #${index + 1}`)), clusterRow('CUM TIN #1')];
    const { data, calls } = await sync({ digest: digestTables(clusters, [dealRow('Cum tin #1')]) });
    // 4 cụm + 1 deal + 2 dòng bảng giá.
    expect(data.news).toMatchObject({ status: 'success', importedRows: 4 + 1 + 2 });
    expect(data.news.errorMessage).toBe('Cụm tin: 1 dòng lỗi. Cụm tin dòng 6: trùng mã cụm CUM TIN #1 (đã có ở dòng 2)');
    expect(insertsOf(calls, 'news_clusters')).toHaveLength(4);
  });

  it('ngoài 20 dòng lỗi: chỉ liệt kê 20 dòng mỗi phần, phần còn lại gộp thành "và N dòng khác"', async () => {
    const valid = Array.from({ length: 100 }, (_, index) => clusterRow(`Cum tin #${index + 1}`));
    const broken = Array.from({ length: 25 }, (_, index) => ({ values: [cell(`Loi #${index}`), dateCell(), cell('')] }));
    const { data } = await sync({ digest: digestTables([...valid, ...broken], [dealRow('Cum tin #1')]) });
    expect(data.news.status).toBe('success');
    expect(data.news.errorMessage).toMatch(/^Cụm tin: 25 dòng lỗi\. /);
    expect(data.news.errorMessage.match(/Cụm tin dòng/g)).toHaveLength(20);
    expect(data.news.errorMessage).toContain('; và 5 dòng khác');
  });

  it('lỗi ghi DB giữa chừng (INSERT deal): rollback phần cụm, bảng giá vẫn commit, không lộ chi tiết pg', async () => {
    const { data, sql, response } = await sync({ failDealInsert: true });
    expect(data.news.errorMessage).toBe('Cụm tin: Lỗi hệ thống khi ghi dữ liệu.');
    expect(data.news.status).toBe('failed');
    expect(response.body).not.toContain(PG_SECRET);
    expect(sql).toContain('ROLLBACK');
    expect(committedCount(sql, isClusterDelete)).toBe(0);
    expect(committedCount(sql, isPricingDelete)).toBe(2);
  });

  it('INSERT news_clusters không trả id → lỗi, không ghi deal với cluster_id rỗng', async () => {
    const { data, calls, sql } = await sync({ clusterIdMissing: true });
    expect(data.news.status).toBe('failed');
    expect(insertsOf(calls, 'news_deals')).toHaveLength(0);
    expect(committedCount(sql, isClusterDelete)).toBe(0);
  });

  it('bảng news_clusters chưa có → cụm failed, bảng giá vẫn success', async () => {
    const { data, sql } = await sync({ newsTableMissing: true });
    expect(data.news).toMatchObject({ status: 'failed', errorMessage: 'Cụm tin: Lỗi hệ thống khi ghi dữ liệu.' });
    expect(data.news.status).toBe('failed');
    expect(committedCount(sql, isPricingDelete)).toBe(2);
  });

  it('chưa áp migration (thiếu bảng cụm và cột source_url) → cả hai phần failed, không DELETE nào commit, Solutions vẫn success', async () => {
    const { response, data, sql } = await sync({ newsTableMissing: true, sourceUrlMissing: true });
    expect(response.statusCode).toBe(200);
    expect(data).toMatchObject({ status: 'success', news: { status: 'failed', importedRows: 0 } });
    expect(data.news.errorMessage).toBe('Cụm tin: Lỗi hệ thống khi ghi dữ liệu. Bảng giá: Lỗi hệ thống khi ghi dữ liệu.');
    expect(committedCount(sql, (query) => isClusterDelete(query) || isPricingDelete(query))).toBe(0);
  });

  it('lượt quá hạn: cụm còn running ghi được, bảng giá bị coi quá hạn → chỉ bảng giá báo lỗi', async () => {
    // Khóa đầu tiên là của Solutions (applySheet trong service.ts), nên Tin tức bắt đầu từ lần thứ hai.
    const { data, sql } = await sync({ runningLocks: 2 });
    // Cụm 1 + deal 1 (ghi được) và bảng giá 2 dòng (đã đọc, bị chặn khi khóa): tổng 4 dòng, nhập 2.
    expect(data.news).toEqual({ status: 'failed', totalRows: 4, importedRows: 2, errorMessage: 'Bảng giá: Quá 5 phút không hoàn tất.' });
    expect(committedCount(sql, isClusterDelete)).toBe(1);
    expect(committedCount(sql, isPricingDelete)).toBe(0);
  });

  it('cả hai phần quá hạn → không phần nào được ghi, thông điệp nêu đủ hai phần', async () => {
    const { data, sql } = await sync({ runningLocks: 0 });
    expect(data.news.errorMessage).toBe('Cụm tin: Quá 5 phút không hoàn tất. Bảng giá: Quá 5 phút không hoàn tất.');
    expect(committedCount(sql, (query) => isClusterDelete(query) || isPricingDelete(query))).toBe(0);
  });

  it('hai phần đều nhiều dòng lỗi (thông điệp > 1000 ký tự) → tổng đúng 1000, giữ cả hai tiền tố', async () => {
    // Lỗi do guard của chính module sync tạo. Theo hiểu biết hiện tại, SheetsError ném từ test qua buildApp
    // không khớp instanceof (@fastify/autoload nạp routes bằng loader native, ngoài đồ thị module của vitest),
    // nên test này không dùng SheetsError.
    const digest = digestTables(
      [...Array.from({ length: 100 }, (_, index) => clusterRow(`Cum tin #${index + 1}`)),
        ...Array.from({ length: 25 }, (_, index) => ({ values: [cell(`Loi cum ${index}`), dateCell(), cell('')] }))],
      [dealRow('Cum tin #1')],
    );
    const pricing = {
      image: pricingGrid([IMAGE_HEADER,
        ...Array.from({ length: 60 }, () => [PRICING_DAY, 'Runware', 'Model', 'API', 0.001, 0.1, '', '', 'Nguồn']),
        ...Array.from({ length: 25 }, () => [PRICING_DAY, 'Runware', 'Model', 'API', '', 0.1, '', '', '']),
      ]),
      chat: pricingTables().chat,
    };
    const { data, calls } = await sync({ digest, pricing });
    const message = data.news.errorMessage as string;
    // Hai phần dài cùng chia ngân sách 1000 (499 + khoảng trắng + 500), tiền tố còn nguyên.
    expect(message.length).toBe(1000);
    expect(message.startsWith('Cụm tin: 25 dòng lỗi. Cụm tin dòng 102: ')).toBe(true);
    expect(message).toContain(' Bảng giá: 25 dòng lỗi. Model Ảnh dòng 62: ');
    expect(String(calls.find((call) => call.sql.startsWith('INSERT INTO news_sync_results'))?.params[4])).toBe(message);
  });

  it('Solutions fail → không ghi Solutions, phần Tin tức vẫn chạy đủ cả hai', async () => {
    const { pool, calls } = createMockPool((sql) => {
      if (sql.includes('INSERT INTO sync_logs')) return rowsResult([{ id: 5 }]);
      if (sql.includes('FOR UPDATE')) return rowsResult([{ status: 'running' }]);
      if (sql.startsWith('INSERT INTO news_clusters')) return rowsResult([{ id: 101 }]);
      return emptyResult();
    });
    const newsSheetsClient: NewsSheetsClient = {
      readDigestTabs: async () => digestTables([clusterRow('Cum tin #1')], [dealRow('Cum tin #1')]),
      readPricingTabs: async () => pricingTables(),
    };
    const app = await buildApp({ pool, sheetsClient: { readRows: async () => { throw new SheetsError('mạng hỏng'); } }, newsSheetsClient });
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();
    expect(response.json().data.news).toMatchObject({ status: 'success', importedRows: 4 });
    expect(insertsOf(calls, 'news_clusters')).toHaveLength(1);
  });
});

/** Tên tab mặc định của bốn nguồn (đã đủ để client đọc đúng tab). */
const TAB_NAMES: NewsTabNames = {
  image: NEWS_DEFAULT_TABS.image,
  chat: NEWS_DEFAULT_TABS.chat,
  cluster: NEWS_DIGEST_DEFAULT_TABS.cluster,
  deal: NEWS_DIGEST_DEFAULT_TABS.deal,
};
const SHEET_ID = 'news-sheet-ID-123';
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const JSON_KEY = JSON.stringify({ client_email: 'sa@example.test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });

/** Ô của lưới Sheets thật: số là `numberValue`, còn lại là `stringValue`. */
function sheetRows(rows: unknown[][]): SheetRowData[] {
  return rows.map((row) => ({
    values: row.map((value): SheetCell => (typeof value === 'number'
      ? { formattedValue: String(value), effectiveValue: { numberValue: value } }
      : { formattedValue: String(value), effectiveValue: { stringValue: String(value) } })),
  }));
}
const PRICING_IMAGE = sheetRows([IMAGE_HEADER, [DIGEST_DAY, 'Runware', 'Model 0', 'API', 0.001, 0.1, 'Ưu đãi', 'Lưu ý', 'Nguồn']]);
const PRICING_CHAT = sheetRows([CHAT_HEADER, [DIGEST_DAY, 'Groq', 'Chat 0', 'Token', 0.5, 1.5, 2, 'Ưu đãi', 'Lưu ý', 'Nguồn']]);

/** Tên tab trong các range của URL (đã decode). */
function rangeTitles(url: string): string[] {
  return [...decodeURIComponent(url).matchAll(/ranges='((?:[^']|'')*)'!/g)].map((match) => (match[1] ?? '').replaceAll("''", "'"));
}

/**
 * Fetcher giả cho Sheets. `status`: tab nào trả HTTP lỗi (cả request chứa tab đó lỗi).
 * `omit`: tab nào vắng khỏi phản hồi. Mọi tab khác trả đúng dữ liệu hợp lệ.
 */
function fakeSheets(options: { status?: Record<string, number>; omit?: string[] } = {}): typeof fetch {
  const rowsByTitle: Record<string, SheetRowData[]> = {
    [TAB_NAMES.image]: PRICING_IMAGE,
    [TAB_NAMES.chat]: PRICING_CHAT,
    [TAB_NAMES.cluster]: CLUSTER_GRID,
    [TAB_NAMES.deal]: DEAL_GRID,
  };
  return (async (url: string) => {
    if (url.includes('oauth2')) return new Response(JSON.stringify({ access_token: 'tok-abc' }));
    const titles = rangeTitles(url);
    const failing = titles.find((title) => options.status?.[title] !== undefined);
    if (failing !== undefined) return new Response('{"error":"secret"}', { status: options.status?.[failing] });
    const sheets = titles
      .filter((title) => !options.omit?.includes(title))
      .map((title) => ({ properties: { title }, data: [{ rowData: rowsByTitle[title] ?? [] }] }));
    return new Response(JSON.stringify({ sheets }));
  }) as typeof fetch;
}

/** Chạy `syncNews` trực tiếp (không qua buildApp) để lỗi đọc giữ đúng lớp `SheetsError`. */
async function syncWith(fetcher: typeof fetch) {
  let locks = 0;
  let clusterSeq = 0;
  const { pool, calls } = createMockPool((sql) => {
    if (sql.includes('FOR UPDATE')) { locks += 1; return rowsResult([{ status: 'running' }]); }
    if (sql.startsWith('INSERT INTO news_clusters')) { clusterSeq += 1; return rowsResult([{ id: clusterSeq }]); }
    return emptyResult();
  });
  const onError = vi.fn();
  const client = createNewsSheetsClient(JSON_KEY, SHEET_ID, TAB_NAMES, fetcher);
  const outcome = await syncNews(pool, client, 5, onError);
  return { outcome, onError, sql: calls.map((call) => call.sql), calls, locks };
}

describe('syncNews — lỗi đọc Sheet ở từng phần', () => {
  it('cụm tin đọc lỗi HTTP 403 → "Cụm tin: ...", không DELETE cụm nào, bảng giá vẫn commit, onError không gọi', async () => {
    const { outcome, onError, sql, calls } = await syncWith(fakeSheets({ status: { [TAB_NAMES.cluster]: 403 } }));
    expect(outcome.status).toBe('failed');
    expect(outcome.errorMessage).toBe('Cụm tin: Đọc tab "Cum Tin Tong Hop" và "Deal Giam Gia Chi Tiet" thất bại (HTTP 403).');
    expect(onError).not.toHaveBeenCalled();
    expect(sql).not.toContain('DELETE FROM news_clusters');
    expect(committedCount(sql, isPricingDelete)).toBe(2);
    expect(sql).not.toContain('ROLLBACK');
    expect(calls.find((call) => call.sql.startsWith('INSERT INTO news_sync_results'))?.params[1]).toBe('failed');
  });

  it('bảng giá đọc lỗi HTTP 400 → "Bảng giá: ...", không ghi bảng giá, cụm tin vẫn commit, onError không gọi', async () => {
    const { outcome, onError, sql } = await syncWith(fakeSheets({ status: { [TAB_NAMES.image]: 400 } }));
    expect(outcome.status).toBe('failed');
    expect(outcome.errorMessage).toContain('Bảng giá: Đọc tab "Model Anh (API)" thất bại (HTTP 400).');
    expect(outcome.errorMessage?.startsWith('Cụm tin: 1 dòng lỗi.')).toBe(true);
    expect(onError).not.toHaveBeenCalled();
    expect(committedCount(sql, isClusterDelete)).toBe(1);
    expect(sql.some(isPricingDelete)).toBe(false);
    expect(outcome.importedRows).toBe(5);
  });

  it('bảng giá thiếu tab Chat (vắng trong phản hồi) → "Bảng giá: Không thấy tab ...", không DELETE bảng giá', async () => {
    const { outcome, onError, sql } = await syncWith(fakeSheets({ omit: [TAB_NAMES.chat] }));
    expect(outcome.errorMessage).toContain('Bảng giá: Không thấy tab "Model Chat & Sub" trong Sheet Tin tức.');
    expect(onError).not.toHaveBeenCalled();
    expect(sql.some(isPricingDelete)).toBe(false);
    expect(committedCount(sql, isClusterDelete)).toBe(1);
  });

  it('cụm tin thiếu tab (vắng trong phản hồi) → "Cụm tin: Không thấy tab ...", bảng giá vẫn commit', async () => {
    const { outcome, onError, sql } = await syncWith(fakeSheets({ omit: [TAB_NAMES.cluster] }));
    expect(outcome.errorMessage).toBe('Cụm tin: Không thấy tab "Cum Tin Tong Hop" trong Sheet Tin tức.');
    expect(onError).not.toHaveBeenCalled();
    expect(sql).not.toContain('DELETE FROM news_clusters');
    expect(committedCount(sql, isPricingDelete)).toBe(2);
  });
});
