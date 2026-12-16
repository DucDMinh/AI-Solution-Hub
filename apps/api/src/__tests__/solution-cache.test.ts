import { describe, expect, it } from 'vitest';
import {
  createSolutionCache, parseSolutionCacheTtl, type SolutionCacheLoadStats,
} from '../modules/solutions/solution-cache.ts';
import { createMockPool, rowsResult, type MockHandler } from './mock-pool.ts';
import { LIST_INDEX_SQL, TAG_LABELS_SQL } from '../modules/solutions/solution-columns.ts';

const SOLUTIONS_SQL = LIST_INDEX_SQL;
// Chuỗi CR-063 cũ đã đổi sang TAG_LABELS_SQL (task-04): snapshot đọc đủ cột tag_definitions.
const TAGS_SQL = TAG_LABELS_SQL;

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function solution(id: string): Record<string, unknown> {
  return { id, title: `Bài ${id}`, domain: 'tourism', tags_json: ['AI'], custom_tags: [] };
}

/** Bảng giả: đếm số lần đọc mỗi bảng; `solutionsFor(n)` trả dữ liệu của lần đọc thứ n. */
function fakeTables(solutionsFor: (loadNumber: number) => Promise<Record<string, unknown>[]> | Record<string, unknown>[]) {
  const counts = { solutions: 0, tags: 0 };
  const handler: MockHandler = async (sql) => {
    if (sql === SOLUTIONS_SQL) {
      counts.solutions += 1;
      return rowsResult(await solutionsFor(counts.solutions));
    }
    if (sql === TAGS_SQL) {
      counts.tags += 1;
      return rowsResult([{ group_key: 'device_tag', slug: 'ai', display_label: 'AI', aliases: [] }]);
    }
    throw new Error(`SQL không ngờ tới: ${sql}`);
  };
  const { pool } = createMockPool(handler);
  return { pool, counts };
}

describe('createSolutionCache', () => {
  it('nhiều lượt gọi đồng thời trên cache lạnh chỉ đọc mỗi bảng một lần', async () => {
    const { pool, counts } = fakeTables(() => [solution('a'), solution('b')]);
    const cache = createSolutionCache(pool, { ttlMs: 300_000, now: () => 0 });
    const results = await Promise.all(Array.from({ length: 14 }, () => cache.snapshot()));
    expect(counts).toEqual({ solutions: 1, tags: 1 });
    expect(results.every((result) => result.rows.length === 2)).toBe(true);
  });

  it('trong TTL không đọc lại; hết TTL đọc lại đúng một lần', async () => {
    let clock = 1_000;
    const { pool, counts } = fakeTables(() => [solution('a')]);
    const cache = createSolutionCache(pool, { ttlMs: 60_000, now: () => clock });
    await cache.snapshot();
    clock += 59_999;
    await cache.snapshot();
    expect(counts.solutions).toBe(1);
    clock += 1;
    await cache.snapshot();
    await cache.snapshot();
    expect(counts).toEqual({ solutions: 2, tags: 2 });
  });

  it('invalidate lúc đang bay: lượt cũ không được lưu, người đến sau nhận dữ liệu mới', async () => {
    const gate = deferred<void>();
    const { pool, counts } = fakeTables(async (loadNumber) => {
      if (loadNumber === 1) {
        await gate.promise;
        return [solution('cu')];
      }
      return [solution('moi')];
    });
    const cache = createSolutionCache(pool, { ttlMs: 300_000, now: () => 0 });
    const oldFlight = cache.snapshot();
    cache.invalidate();
    const newest = await cache.snapshot();
    expect(newest.rows.map((row) => row.id)).toEqual(['moi']);

    gate.resolve();
    const oldResult = await oldFlight;
    expect(oldResult.rows.map((row) => row.id)).toEqual(['cu']);

    const after = await cache.snapshot();
    expect(after.rows.map((row) => row.id)).toEqual(['moi']);
    expect(counts.solutions).toBe(2);
  });

  it('invalidate rồi gọi lại thì đọc lại', async () => {
    const { pool, counts } = fakeTables(() => [solution('a')]);
    const cache = createSolutionCache(pool, { ttlMs: 300_000, now: () => 0 });
    await cache.snapshot();
    cache.invalidate();
    await cache.snapshot();
    expect(counts.solutions).toBe(2);
  });

  it('lỗi tải không được lưu, mọi người đang chờ nhận cùng lỗi, lượt sau thử lại và thành công', async () => {
    const { pool, counts } = fakeTables((loadNumber) => {
      if (loadNumber === 1) throw new Error('db down');
      return [solution('a')];
    });
    const cache = createSolutionCache(pool, { ttlMs: 300_000, now: () => 0 });
    const failures = await Promise.allSettled([cache.snapshot(), cache.snapshot()]);
    expect(failures.map((result) => result.status)).toEqual(['rejected', 'rejected']);
    expect(counts.solutions).toBe(1);

    const recovered = await cache.snapshot();
    expect(recovered.rows.map((row) => row.id)).toEqual(['a']);
    expect(counts.solutions).toBe(2);
  });

  it('ttlMs = 0 tắt cache: mỗi lượt gọi đọc lại và không gộp lượt đang bay', async () => {
    const { pool, counts } = fakeTables(() => [solution('a')]);
    const cache = createSolutionCache(pool, { ttlMs: 0, now: () => 0 });
    await Promise.all([cache.snapshot(), cache.snapshot()]);
    await cache.snapshot();
    expect(counts.solutions).toBe(3);
  });

  it('lượt bay quá loadTimeoutMs không chặn request sau, kết quả lượt cũ không được lưu', async () => {
    let clock = 0;
    const gate = deferred<void>();
    const { pool, counts } = fakeTables(async (loadNumber) => {
      if (loadNumber === 1) {
        await gate.promise;
        return [solution('treo')];
      }
      return [solution('moi')];
    });
    const cache = createSolutionCache(pool, { ttlMs: 300_000, now: () => clock, loadTimeoutMs: 30_000 });
    const hung = cache.snapshot();
    clock = 29_999;
    const stillJoined = cache.snapshot();
    clock = 30_000;
    const fresh = await cache.snapshot();
    expect(fresh.rows.map((row) => row.id)).toEqual(['moi']);

    gate.resolve();
    expect((await hung).rows.map((row) => row.id)).toEqual(['treo']);
    expect((await stillJoined).rows.map((row) => row.id)).toEqual(['treo']);
    const cached = await cache.snapshot();
    expect(cached.rows.map((row) => row.id)).toEqual(['moi']);
    expect(counts.solutions).toBe(2);
  });

  it('dữ liệu trả ra đã đóng băng và không đổi mảng fixture gốc', async () => {
    const fixture = [solution('a')];
    const { pool } = createMockPool(async (sql) => (
      sql === SOLUTIONS_SQL ? rowsResult(fixture) : rowsResult([])
    ));
    const cache = createSolutionCache(pool, { ttlMs: 300_000, now: () => 0 });
    const { rows } = await cache.snapshot();
    expect(Object.isFrozen(rows)).toBe(true);
    expect(Object.isFrozen(rows[0])).toBe(true);
    expect(() => rows.push(solution('x') as never)).toThrow(TypeError);
    expect(() => { (rows[0] as { title: string }).title = 'đổi'; }).toThrow(TypeError);
    expect(Object.isFrozen(fixture)).toBe(false);
    expect(fixture[0]?.title).toBe('Bài a');
  });

  it('onLoad đúng một lần mỗi lượt tải, không gọi khi cache ấm, kèm lý do', async () => {
    let clock = 0;
    const loads: SolutionCacheLoadStats[] = [];
    const { pool } = fakeTables(() => [solution('a'), solution('b')]);
    const cache = createSolutionCache(pool, { ttlMs: 10, now: () => clock, onLoad: (stats) => loads.push(stats) });
    await cache.snapshot();
    await cache.snapshot();
    clock += 10;
    await cache.snapshot();
    cache.invalidate();
    await cache.snapshot();
    expect(loads.map((stats) => stats.reason)).toEqual(['cold', 'ttl', 'invalidated']);
    expect(loads[0]).toMatchObject({ rows: 2, tagDefinitions: 1 });
  });

  it('ttlMs = 0 ghi lý do disabled cho mỗi lượt', async () => {
    const loads: SolutionCacheLoadStats[] = [];
    const { pool } = fakeTables(() => [solution('a')]);
    const cache = createSolutionCache(pool, { ttlMs: 0, now: () => 0, onLoad: (stats) => loads.push(stats) });
    await cache.snapshot();
    await cache.snapshot();
    expect(loads.map((stats) => stats.reason)).toEqual(['disabled', 'disabled']);
  });
});

describe('parseSolutionCacheTtl', () => {
  it('chuỗi số nguyên không âm được dùng, 0 hợp lệ', () => {
    expect(parseSolutionCacheTtl('0')).toBe(0);
    expect(parseSolutionCacheTtl('60000')).toBe(60_000);
    expect(parseSolutionCacheTtl(' 120000 ')).toBe(120_000);
  });

  it('thiếu, rỗng, âm, thập phân hoặc chữ đều về mặc định 300000', () => {
    for (const raw of [undefined, '', '   ', '-5', '1.5', 'abc', '12abc', '1e3', '+5']) {
      expect(parseSolutionCacheTtl(raw)).toBe(300_000);
    }
  });
});
