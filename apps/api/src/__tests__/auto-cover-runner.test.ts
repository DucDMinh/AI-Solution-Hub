// @vitest-environment node
// Tác vụ nền tự lấy ảnh (CR-069): claim nguyên tử + khoảng nghỉ24h, ngân sách8 nguồn/lượt,
// tối đa2 tải đồng thời, deadline8 giây, cursor tiếp tục/ reset, ghi cảnh báo vào sync_logs.
import type { Pool } from 'pg';
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { AutoCoverError } from '../modules/solutions/auto-cover/errors.ts';
import type { Transport, TransportRequest, TransportResponse } from '../modules/solutions/auto-cover/fetch-page.ts';
import { runAutoCover, type AutoCoverDeps } from '../modules/solutions/auto-cover/runner.ts';
import { createMockPool, emptyResult, rowsResult, type MockResult } from './mock-pool.ts';

interface FakeSolution {
  id: string;
  added_date: string;
  is_archived: boolean;
  sources_json: unknown;
  images_json: unknown;
  auto_cover_url: string | null;
  auto_cover_attempted_at: Date | null;
  auto_cover_cursor: number | null;
  auto_cover_sources_key: string | null;
}

const COOLDOWN_MS = 24 * 60 * 60 * 1000;
const SYNC_ID = 42;

const keyOf = (sources: unknown): string => JSON.stringify(sources);
const hasSheetImage = (images: unknown): boolean =>
  Array.isArray(images) && images.some((value) => typeof value === 'string' && /^https?:\/\//i.test(value));

function solution(id: string, overrides: Partial<FakeSolution> = {}): FakeSolution {
  return {
    id,
    added_date: '2026-01-01',
    is_archived: false,
    sources_json: [{ name: 'Trang chủ', url: `https://${id}.test/` }],
    images_json: [],
    auto_cover_url: null,
    auto_cover_attempted_at: null,
    auto_cover_cursor: null,
    auto_cover_sources_key: null,
    ...overrides,
  };
}

interface FakeDb {
  pool: Pool;
  rows: FakeSolution[];
  warnings: Array<{ syncId: number; count: number }>;
}

/**
 * Pool giả cho đúng4 câu lệnh của runner. Giả lập cả phần re-check của SQL
 * (Sheet vẫn thiếu ảnh, nguồn chưa đổi, mốc thử chưa bị lượt khác đè) để kiểm hành vi ghi có điều kiện.
 */
function createFakeDb(rows: FakeSolution[]): FakeDb & { calls: Array<{ sql: string; params: unknown[] }> } {  const warnings: Array<{ syncId: number; count: number }> = [];
  const { pool, calls } = createMockPool((sql, params): MockResult => {
    if (sql.includes('SET auto_cover_url = $2')) {
      const [id, url, attemptedAt] = params as [string, string, Date];
      const row = rows.find((item) => item.id === id);
      if (!row || row.auto_cover_url !== null) return emptyResult();
      if (row.auto_cover_attempted_at?.getTime() !== attemptedAt.getTime()) return emptyResult();
      if (row.auto_cover_sources_key !== keyOf(row.sources_json)) return emptyResult();
      if (hasSheetImage(row.images_json)) return emptyResult();
      row.auto_cover_url = url;
      return rowsResult([{ id }]);
    }
    if (sql.includes('SET auto_cover_cursor = $2')) {
      const [id, cursor, attemptedAt] = params as [string, number, Date];
      const row = rows.find((item) => item.id === id);
      if (!row || row.auto_cover_attempted_at?.getTime() !== attemptedAt.getTime()) return emptyResult();
      if (row.auto_cover_sources_key !== keyOf(row.sources_json)) return emptyResult();
      row.auto_cover_cursor = cursor;
      return rowsResult([{ id }]);
    }
    if (sql.startsWith('UPDATE ai_solutions SET') && sql.includes('RETURNING id, sources_json')) {
      const [attemptedAt] = params as [Date];
      const candidates = rows.filter((row) =>
        !row.is_archived
        && row.auto_cover_url === null
        && (row.auto_cover_attempted_at === null || row.auto_cover_attempted_at.getTime() <= attemptedAt.getTime() - COOLDOWN_MS)
        && Array.isArray(row.sources_json) && row.sources_json.length > 0
        && !hasSheetImage(row.images_json));
      candidates.sort((a, b) => {
        const attempted = (a.auto_cover_attempted_at?.getTime() ?? Number.NEGATIVE_INFINITY)
          - (b.auto_cover_attempted_at?.getTime() ?? Number.NEGATIVE_INFINITY);
        if (attempted !== 0) return attempted;
        return a.added_date.localeCompare(b.added_date) || a.id.localeCompare(b.id);
      });
      const row = candidates[0];
      if (!row) return emptyResult();
      const key = keyOf(row.sources_json);
      const unchanged = row.auto_cover_sources_key === key;
      row.auto_cover_attempted_at = attemptedAt;
      row.auto_cover_cursor = unchanged ? (row.auto_cover_cursor ?? 0) : 0;
      row.auto_cover_sources_key = key;
      return rowsResult([{
        id: row.id,
        sources_json: row.sources_json,
        auto_cover_cursor: row.auto_cover_cursor,
        auto_cover_attempted_at: attemptedAt,
      }]);
    }
    if (sql.includes('auto_cover_warnings = auto_cover_warnings +')) {
      const [syncId, count] = params as [number, number];
      warnings.push({ syncId, count });
      return { rows: [], rowCount: 1 };
    }
    return emptyResult();
  });
  return { pool, rows, warnings, calls };
}

function responseWithImage(url = 'https://cdn.test/og.jpg'): TransportResponse {
  return {
    statusCode: 200,
    headers: {},
    body: Readable.from([Buffer.from(`<meta property="og:image" content="${url}">`)]),
  };
}

function transportOf(
  handler: (request: TransportRequest, index: number) => TransportResponse | Promise<TransportResponse>,
): { transport: Transport; requests: TransportRequest[] } {
  const requests: TransportRequest[] = [];
  const transport: Transport = async (request) => {
    requests.push(request);
    return handler(request, requests.length - 1);
  };
  return { transport, requests };
}

function depsOf(db: FakeDb, transport: Transport, extra: Partial<AutoCoverDeps> = {}): AutoCoverDeps {
  // DNS giả cho mọi hostname → test không bao giờ chạm DNS hệ thống (chủ nghĩa xác định).
  const lookupAll = async (): Promise<Array<{ address: string; family: number }>> =>
    [{ address: '93.184.216.34', family: 4 }];
  return { pool: db.pool, transport, lookupAll, ...extra };
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => { setTimeout(resolve, ms); });

describe('runAutoCover — lấy được ảnh', () => {
  it('claim → fetch → ghi auto_cover_url, gọi onImageWritten, không ghi cảnh báo', async () => {
    const row = solution('a');
    const db = createFakeDb([row]);
    const { transport, requests } = transportOf(() => responseWithImage());
    let invalidated = 0;
    const summary = await runAutoCover(depsOf(db, transport, { onImageWritten: () => { invalidated += 1; } }), SYNC_ID);

    expect(summary).toMatchObject({ claimed: 1, fetches: 1, written: 1, warnings: 0 });
    expect(row.auto_cover_url).toBe('https://cdn.test/og.jpg');
    expect(row.auto_cover_attempted_at).toBeInstanceOf(Date);
    expect(invalidated).toBe(1);
    expect(db.warnings).toEqual([]);
    expect(requests[0]?.url.toString()).toBe('https://a.test/');
    const write = db.calls.find((call) => call.sql.includes('SET auto_cover_url = $2'));
    expect(write?.sql.startsWith('UPDATE ai_solutions SET auto_cover_url = $2')).toBe(true);
    expect(write?.sql).toContain('auto_cover_url IS NULL');
    expect(write?.sql).toContain('auto_cover_sources_key = md5(sources_json::text)');
    expect(write?.sql).toContain('NOT EXISTS');
  });

  it('claim dùng UPDATE ... RETURNING với cooldown24h, ưu tiên lượt cũ nhất và SKIP LOCKED', async () => {
    const db = createFakeDb([solution('a')]);
    const { transport } = transportOf(() => responseWithImage());
    await runAutoCover(depsOf(db, transport), SYNC_ID);
    const claim = db.calls.find((call) => call.sql.includes('RETURNING id, sources_json'));
    expect(claim?.sql).toContain('interval \'24 hours\'');
    expect(claim?.sql).toContain('ORDER BY auto_cover_attempted_at ASC NULLS FIRST');
    expect(claim?.sql).toContain('FOR UPDATE SKIP LOCKED');
    expect(claim?.sql).toContain('auto_cover_url IS NULL');
    expect(claim?.sql).toContain('is_archived = FALSE');
    expect(claim?.sql).toContain('NOT EXISTS'); // chỉ bài thiếu ảnh Sheet
    expect(claim?.params).toHaveLength(1);
  });

  it('dữ liệu cũ dạng chuỗi "Tên::URL" vẫn được duyệt và fetch đúng URL', async () => {
    const row = solution('legacy', { sources_json: ['Bài viết::https://legacy.test/post'] });
    const db = createFakeDb([row]);
    const { transport, requests } = transportOf(() => responseWithImage('https://cdn.test/legacy.jpg'));
    const summary = await runAutoCover(depsOf(db, transport), SYNC_ID);
    expect(summary.written).toBe(1);
    expect(requests[0]?.url.toString()).toBe('https://legacy.test/post');
    expect(row.auto_cover_url).toBe('https://cdn.test/legacy.jpg');
  });
});

describe('runAutoCover — không có ảnh / lỗi nguồn', () => {
  it('nguồn lỗi hoặc không có ảnh → không set URL, vẫn ghi mốc thử + số cảnh báo vào sync_logs', async () => {
    const row = solution('a', {
      sources_json: [
        { name: '1', url: 'https://a.test/1' },
        { name: '2', url: 'https://a.test/2' },
        { name: '3', url: 'https://a.test/3' },
      ],
    });
    const db = createFakeDb([row]);
    const { transport } = transportOf((_request, index) => {
      if (index === 0) throw new AutoCoverError('http_status', '403');
      return { statusCode: 200, headers: {}, body: Readable.from([]) };
    });
    const summary = await runAutoCover(depsOf(db, transport), SYNC_ID);

    expect(summary).toMatchObject({ fetches: 3, written: 0, warnings: 3 });
    expect(row.auto_cover_url).toBeNull();
    expect(row.auto_cover_attempted_at).toBeInstanceOf(Date);
    expect(db.warnings).toEqual([{ syncId: SYNC_ID, count: 3 }]);
  });

  it('chặn SSRF (blocked_address) cũng chỉ tăng cảnh báo, không làm hỏng lượt', async () => {
    const row = solution('a', { sources_json: [{ name: '1', url: 'http://127.0.0.1/x' }] });
    const db = createFakeDb([row]);
    const { transport } = transportOf(() => responseWithImage());
    const summary = await runAutoCover(depsOf(db, transport), SYNC_ID);
    expect(summary).toMatchObject({ fetches: 1, written: 0, warnings: 1 });
    expect(row.auto_cover_url).toBeNull();
  });

  it('Sheet có ảnh trong lúc fetch → re-check chặn ghi, không gọi onImageWritten', async () => {
    const row = solution('a');
    const db = createFakeDb([row]);
    let invalidated = 0;
    const { transport } = transportOf(() => {
      row.images_json = ['https://sheet.test/anh.jpg'];
      return responseWithImage();
    });
    const summary = await runAutoCover(depsOf(db, transport, { onImageWritten: () => { invalidated += 1; } }), SYNC_ID);
    expect(summary.written).toBe(0);
    expect(row.auto_cover_url).toBeNull();
    expect(invalidated).toBe(0);
  });

  it('nguồn đổi trong lúc fetch → re-check chặn ghi URL của nguồn cũ', async () => {
    const row = solution('a');
    const db = createFakeDb([row]);
    const { transport } = transportOf(() => {
      row.sources_json = [{ name: 'Mới', url: 'https://moi.test/' }];
      return responseWithImage();
    });
    const summary = await runAutoCover(depsOf(db, transport), SYNC_ID);
    expect(summary.written).toBe(0);
    expect(row.auto_cover_url).toBeNull();
  });
});

describe('runAutoCover — ngân sách, đồng thời, deadline', () => {
  it('tối đa8 lần thử nguồn mỗi lượt; hết ngân sách giữa danh sách thì lưu cursor', async () => {
    const many = (prefix: string): unknown[] => Array.from({ length: 5 }, (_unused, index) => ({
      name: `${prefix}${index}`,
      url: `https://${prefix}.test/${index}`,
    }));
    const first = solution('a', { sources_json: many('a') });
    const second = solution('b', { sources_json: many('b') });
    const db = createFakeDb([first, second]);
    const { transport, requests } = transportOf(() => ({
      statusCode: 200,
      headers: {},
      body: Readable.from([]),
    }));
    const summary = await runAutoCover(depsOf(db, transport, { concurrency: 1 }), SYNC_ID);
    expect(summary.fetches).toBe(8);
    expect(requests).toHaveLength(8);
    // Bài 'a' thử hết5 nguồn → lượt sau bắt đầu lại từ đầu (cursor0); bài 'b' dừng ở3/5 → tiếp tục ở3.
    expect(first.auto_cover_cursor).toBe(0);
    expect(second.auto_cover_cursor).toBe(3);
    expect(db.warnings).toEqual([{ syncId: SYNC_ID, count: 8 }]);
  });

  it('lượt sau tiếp tục từ cursor đã lưu thay vì thử lại phần đã thử', async () => {
    const row = solution('a', {
      sources_json: Array.from({ length: 6 }, (_unused, index) => ({ name: `${index}`, url: `https://a.test/${index}` })),
      auto_cover_cursor: 4,
      auto_cover_sources_key: keyOf(Array.from({ length: 6 }, (_unused, index) => ({ name: `${index}`, url: `https://a.test/${index}` }))),
      auto_cover_attempted_at: new Date(Date.now() - COOLDOWN_MS - 60_000),
    });
    const db = createFakeDb([row]);
    const { transport, requests } = transportOf(() => ({
      statusCode: 200,
      headers: {},
      body: Readable.from([]),
    }));
    await runAutoCover(depsOf(db, transport), SYNC_ID);
    expect(requests.map((request) => request.url.toString())).toEqual(['https://a.test/4', 'https://a.test/5']);
    expect(row.auto_cover_cursor).toBe(0); // thử hết phần còn lại → lượt sau bắt đầu lại
  });

  it('nguồn đổi thì cursor reset về0, bắt đầu từ nguồn đầu tiên', async () => {
    const sources = [{ name: 'x', url: 'https://x.test/' }, { name: 'y', url: 'https://y.test/' }];
    const row = solution('a', {
      sources_json: sources,
      auto_cover_cursor: 1,
      auto_cover_sources_key: keyOf([{ name: 'cũ', url: 'https://cu.test/' }]),
      auto_cover_attempted_at: new Date(Date.now() - COOLDOWN_MS - 60_000),
    });
    const db = createFakeDb([row]);
    const { transport, requests } = transportOf(() => ({
      statusCode: 200,
      headers: {},
      body: Readable.from([]),
    }));
    await runAutoCover(depsOf(db, transport), SYNC_ID);
    expect(requests[0]?.url.toString()).toBe('https://x.test/');
  });

  it('không tải quá2 trang cùng lúc', { timeout: 5000 }, async () => {
    const rows = ['a', 'b', 'c', 'd'].map((id) => solution(id, {
      sources_json: [{ name: '1', url: `https://${id}.test/1` }, { name: '2', url: `https://${id}.test/2` }],
    }));
    const db = createFakeDb(rows);
    let active = 0;
    let maxActive = 0;
    const { transport } = transportOf(async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await sleep(20);
      active -= 1;
      return responseWithImage();
    });
    const summary = await runAutoCover(depsOf(db, transport), SYNC_ID);
    expect(summary.written).toBe(4);
    expect(maxActive).toBe(2);
  });

  it('hết8 giây tổng → dừng, không claim/ fetch thêm', { timeout: 5000 }, async () => {
    const rows = Array.from({ length: 6 }, (_unused, index) => solution(`r${index}`, {
      sources_json: [{ name: '1', url: `https://r${index}.test/1` }, { name: '2', url: `https://r${index}.test/2` }],
    }));
    const db = createFakeDb(rows);
    const { transport, requests } = transportOf(async () => {
      await sleep(80);
      return responseWithImage();
    });
    const started = Date.now();
    const summary = await runAutoCover(depsOf(db, transport, { runDeadlineMs: 60 }), SYNC_ID);
    const elapsed = Date.now() - started;
    expect(elapsed).toBeLessThan(500);
    expect(summary.fetches).toBeLessThan(8);
    // Lượt tải được đếm trước khi gửi: sát deadline có thể hết giờ ở bước DNS nên không có request.
    expect(requests.length).toBeLessThanOrEqual(summary.fetches);
    expect(summary.claimed).toBeLessThanOrEqual(3);
  });

  it('transport treo → timeout theo ngân sách mỗi nguồn, vẫn ghi cảnh báo và hoàn tất lượt', { timeout: 5000 }, async () => {
    const row = solution('a');
    const db = createFakeDb([row]);
    const { transport } = transportOf(() => new Promise<TransportResponse>(() => { /* không bao giờ trả lời */ }));
    const summary = await runAutoCover(depsOf(db, transport, { perSourceTimeoutMs: 40 }), SYNC_ID);
    expect(summary).toMatchObject({ fetches: 1, written: 0, warnings: 1 });
    expect(row.auto_cover_url).toBeNull();
  });
});

describe('runAutoCover — lỗi DB khi claim', () => {
  it('claim lỗi DB không retry dồn dập, không gọi onError hàng loạt', async () => {
    const { pool, calls } = createMockPool(() => {
      throw new Error('db down');
    });
    const errors: unknown[] = [];
    const started = Date.now();
    const summary = await runAutoCover({
      pool,
      onError: (error) => { errors.push(error); },
      runDeadlineMs: 5_000,
      concurrency: 2,
    }, SYNC_ID);
    expect(summary).toEqual({ claimed: 0, fetches: 0, written: 0, warnings: 0 });
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.length).toBeLessThanOrEqual(2);
    expect(errors.length).toBe(calls.length);
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});

describe('runAutoCover — claim và khoảng nghỉ', () => {
  it('bài đã có auto_cover_url thì không claim lại (Sheet thắng, giữ URL cũ)', async () => {
    const done = solution('done', { auto_cover_url: 'https://cdn.test/old.jpg' });
    const fresh = solution('fresh');
    const db = createFakeDb([done, fresh]);
    const { transport, requests } = transportOf(() => responseWithImage());
    const summary = await runAutoCover(depsOf(db, transport), SYNC_ID);
    expect(summary.claimed).toBe(1);
    expect(done.auto_cover_attempted_at).toBeNull();
    expect(done.auto_cover_url).toBe('https://cdn.test/old.jpg');
    expect(requests).toHaveLength(1);
  });

  it('bài đã có ảnh Sheet thì không claim', async () => {
    const row = solution('a', { images_json: ['https://sheet.test/anh.jpg'] });
    const db = createFakeDb([row]);
    const { transport, requests } = transportOf(() => responseWithImage());
    const summary = await runAutoCover(depsOf(db, transport), SYNC_ID);
    expect(summary.claimed).toBe(0);
    expect(requests).toHaveLength(0);
  });

  it('mốc thử còn trong24h → không claim; quá24h thì thử lại', async () => {
    const recent = solution('recent', { auto_cover_attempted_at: new Date(Date.now() - 60 * 60 * 1000) });
    const stale = solution('stale', { auto_cover_attempted_at: new Date(Date.now() - COOLDOWN_MS - 60_000) });
    const db = createFakeDb([recent, stale]);
    const { transport, requests } = transportOf(() => responseWithImage());
    const summary = await runAutoCover(depsOf(db, transport), SYNC_ID);
    expect(summary.claimed).toBe(1);
    expect(requests).toHaveLength(1);
    expect(recent.auto_cover_url).toBeNull();
    expect(stale.auto_cover_url).toBe('https://cdn.test/og.jpg');
  });

  it('không có bài nào cần thử → không fetch, không ghi cảnh báo', async () => {
    const db = createFakeDb([solution('a', { is_archived: true })]);
    const { transport, requests } = transportOf(() => responseWithImage());
    const summary = await runAutoCover(depsOf(db, transport), SYNC_ID);
    expect(summary).toEqual({ claimed: 0, fetches: 0, written: 0, warnings: 0 });
    expect(requests).toHaveLength(0);
    expect(db.warnings).toEqual([]);
  });
});
