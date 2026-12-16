import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.ts';
import { meterPool, measureEgress, parseMeasureArgs, previewSql, replayLibraryOpen, runMeasureEgress, type QueryLog } from '../scripts/measure-db-egress.ts';
import { createCacheDb, DETAIL_SQL, LIST_SQL, solutionRow } from './solution-cache-fixture.ts';
import { createMockPool, rowsResult } from './mock-pool.ts';

const SOLUTIONS = [solutionRow({ id: 'a' }), solutionRow({ id: 'b' })];

function injectedField(spy: { mock: { calls: unknown[][] } }, key: string): unknown[] {
  return spy.mock.calls.map(([options]) => (typeof options === 'object' && options !== null ? Reflect.get(options, key) : undefined));
}

function collector() {
  const info: string[] = [];
  const error: string[] = [];
  return { info, error, logger: { info: (line: string) => info.push(line), error: (line: string) => error.push(line) } };
}

describe('meterPool', () => {
  it('cộng đúng số hàng và byte cho pool.query và client của transaction', async () => {
    const rows = [{ id: 'a', title: 'Xin chào' }];
    const { pool } = createMockPool(() => rowsResult(rows));
    const log: QueryLog = [];
    const metered = meterPool(pool, log);

    await metered.query('SELECT * FROM ai_solutions');
    const client = await metered.connect();
    await client.query('SELECT 2');
    client.release();

    expect(log).toEqual([
      { sql: 'SELECT * FROM ai_solutions', rows: 1, bytes: Buffer.byteLength(JSON.stringify(rows)) },
      { sql: 'SELECT 2', rows: 1, bytes: Buffer.byteLength(JSON.stringify(rows)) },
    ]);
  });

  it('cắt câu SQL ghi nhận còn 120 ký tự và gộp khoảng trắng', async () => {
    const { pool } = createMockPool(() => rowsResult([]));
    const log: QueryLog = [];
    await meterPool(pool, log).query(`SELECT ${'x,\n  '.repeat(60)} FROM ai_solutions`);
    expect(log[0]?.sql).toHaveLength(120);
    expect(log[0]?.sql).not.toMatch(/\s{2}|\n/);
  });
});

describe('replayLibraryOpen', () => {
  it('phát đúng 14 request /api/solutions và 2 request /api/tags (không kèm Chi tiết và fetchAll)', async () => {
    const db = createCacheDb(SOLUTIONS);
    const log: QueryLog = [];
    const app = await buildApp({ pool: meterPool(db.pool, log), solutionCache: { ttlMs: 0 } });
    const inject = vi.spyOn(app, 'inject');
    const measures = await replayLibraryOpen(app, log, { detail: false, fetchAll: false });
    await app.close();

    const urls = injectedField(inject, 'url').map(String);
    expect(urls.filter((url) => url.startsWith('/api/solutions?'))).toHaveLength(14);
    expect(urls.filter((url) => url.startsWith('/api/tags'))).toHaveLength(2);
    expect(measures).toHaveLength(16);
  });

  it('thêm Chi tiết 1 bài và các trang fetchAll khi bật', async () => {
    const db = createCacheDb(SOLUTIONS);
    const log: QueryLog = [];
    const app = await buildApp({ pool: meterPool(db.pool, log), solutionCache: { ttlMs: 0 } });
    const measures = await replayLibraryOpen(app, log);
    await app.close();

    const detail = measures.filter((measure) => measure.group === 'detail');
    const fetchAll = measures.filter((measure) => measure.group === 'fetchAll');
    expect(detail).toHaveLength(1);
    // TTL 0: Chi tiết vừa đọc 1 dòng vừa đọc lại chỉ mục nhẹ để tính previousId/nextId.
    expect(detail[0]?.sql).toContain(DETAIL_SQL);
    expect(detail[0]?.queries).toBe(3);
    expect(fetchAll).toHaveLength(1);
    expect(fetchAll[0]?.label).toBe('Tải tất cả (1 trang)');
  });

  it('chỉ phát GET và không có câu SQL ghi nào', async () => {
    const db = createCacheDb(SOLUTIONS);
    const log: QueryLog = [];
    const app = await buildApp({ pool: meterPool(db.pool, log), solutionCache: { ttlMs: 0 } });
    const inject = vi.spyOn(app, 'inject');
    await replayLibraryOpen(app, log);
    await app.close();

    const methods = injectedField(inject, 'method');
    expect(methods.length).toBeGreaterThan(0);
    expect(methods.every((method) => method === 'GET')).toBe(true);
    expect(log.some((query) => /^\s*(INSERT|UPDATE|DELETE)\b/i.test(query.sql))).toBe(false);
  });
});

describe('--cache-ttl', () => {
  async function countListReads(cacheTtlMs: number): Promise<number> {
    const db = createCacheDb(SOLUTIONS);
    const log: QueryLog = [];
    const app = await buildApp({ pool: meterPool(db.pool, log), solutionCache: { ttlMs: cacheTtlMs } });
    await measureEgress(app, log, cacheTtlMs);
    await app.close();
    return log.filter((query) => query.sql === previewSql(LIST_SQL)).length;
  }

  it('TTL 0 đọc bảng nhiều lần hơn TTL 300000 trên cùng chuỗi request', async () => {
    const cold = await countListReads(0);
    const cached = await countListReads(300_000);
    // 14 danh sách + 2 thẻ + 1 Chi tiết + 1 trang fetchAll; `/api/tags` đi qua cùng snapshot, nên TTL 0 đọc lại cả hai (task-04).
    expect(cold).toBe(18);
    expect(cached).toBe(1);
  });

  it('đường CLI: --cache-ttl 0 đọc ai_solutions 18 lần (gồm 2 lần thẻ), --cache-ttl 300000 chỉ 1 lần', async () => {
    const countCliListReads = async (cacheTtl: string): Promise<number> => {
      const db = createCacheDb(SOLUTIONS);
      const code = await runMeasureEgress({
        argv: ['--cache-ttl', cacheTtl],
        env: { DATABASE_URL: 'postgres://user:pw@localhost:5432/db' },
        logger: collector().logger,
        openPool: () => db.pool,
      });
      expect(code).toBe(0);
      return db.reads.list;
    };
    // Khoá dây TTL của runMeasureEgress: bỏ solutionCache khỏi buildApp thì mặc định 300000 làm TTL 0 không còn lạnh.
    expect(await countCliListReads('0')).toBe(18);
    expect(await countCliListReads('300000')).toBe(1);
  });

  it('URL lần mở Library khớp web: trang chủ, đếm thanh công cụ, tab còn lại, thẻ', async () => {
    const db = createCacheDb(SOLUTIONS);
    const log: QueryLog = [];
    const app = await buildApp({ pool: meterPool(db.pool, log), solutionCache: { ttlMs: 0 } });
    const inject = vi.spyOn(app, 'inject');
    await replayLibraryOpen(app, log, { detail: false, fetchAll: false });
    await app.close();

    const urls = injectedField(inject, 'url').map(String);
    expect(urls).toContain('/api/solutions?page=1&pageSize=10&read=false&status=new');
    expect(urls).toContain('/api/solutions?page=1&pageSize=1&read=false&status=new%2Carchive');
    expect(urls).toContain('/api/solutions?page=1&pageSize=1&read=false&status=archive');
    expect(urls).toContain('/api/tags?read=false&status=new%2Carchive');
  });

  it('báo cáo ghi TTL đã dùng trong JSON', async () => {
    const db = createCacheDb(SOLUTIONS);
    const out = collector();
    const code = await runMeasureEgress({
      argv: ['--json'],
      env: { DATABASE_URL: 'postgres://user:sup3r-secret@localhost:5432/db' },
      logger: out.logger,
      openPool: () => db.pool,
    });
    expect(code).toBe(0);
    const report = JSON.parse(out.info.join('\n')) as { cacheTtlMs: number; groups: { library: { queries: number } } };
    expect(report.cacheTtlMs).toBe(0);
    expect(report.groups.library.queries).toBeGreaterThan(0);
    expect(out.info.join('\n')).not.toContain('sup3r-secret');
  });
});

describe('CLI', () => {
  it('--help in cách dùng và thoát 0 mà không cần DATABASE_URL', async () => {
    const out = collector();
    const code = await runMeasureEgress({ argv: ['--help'], env: {}, logger: out.logger, openPool: () => { throw new Error('không được mở pool'); } });
    expect(code).toBe(0);
    expect(out.info.join('\n')).toContain('egress:measure');
  });

  it('thiếu DATABASE_URL thoát 1 với thông báo tiếng Việt, không mở pool', async () => {
    const out = collector();
    const openPool = vi.fn();
    const code = await runMeasureEgress({ argv: [], env: {}, logger: out.logger, openPool });
    expect(code).toBe(1);
    expect(openPool).not.toHaveBeenCalled();
    expect(out.error.join('\n')).toContain('DATABASE_URL');
  });

  it('--cache-ttl không hợp lệ thoát 1', async () => {
    const out = collector();
    const code = await runMeasureEgress({ argv: ['--cache-ttl', '-5'], env: { DATABASE_URL: 'postgres://x' }, logger: out.logger, openPool: () => createCacheDb(SOLUTIONS).pool });
    expect(code).toBe(1);
  });

  it('parseMeasureArgs mặc định TTL 0 và nhận dạng dạng --cache-ttl=<ms>', () => {
    expect(parseMeasureArgs([])).toEqual({ kind: 'run', options: { cacheTtlMs: 0, json: false } });
    expect(parseMeasureArgs(['--', '--cache-ttl=300000', '--json'])).toEqual({ kind: 'run', options: { cacheTtlMs: 300000, json: true } });
  });
});
