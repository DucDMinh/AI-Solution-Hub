import { describe, expect, it, vi } from 'vitest';
import { createCacheDb, DETAIL_SQL, LIST_SQL, solutionRow, startApp } from './solution-cache-fixture.ts';
import { createFakeTagTable } from './tag-table-fake.ts';

const LIST_PATH = '/api/solutions';

async function get(app: Awaited<ReturnType<typeof startApp>>, url: string) {
  return app.inject({ method: 'GET', url });
}

describe('cache đọc Solutions qua buildApp (CR-063)', () => {
  it('14 request đồng thời trên cache lạnh: đúng 1 lần đọc ai_solutions và 1 lần đọc tag_definitions', async () => {
    const db = createCacheDb([solutionRow({ id: 'a' }), solutionRow({ id: 'b' })], { listDelayMs: 20 });
    const app = await startApp(db);
    const responses = await Promise.all(Array.from({ length: 14 }, () => get(app, LIST_PATH)));
    await app.close();
    expect(responses.map((response) => response.statusCode)).toEqual(Array(14).fill(200));
    expect(db.reads).toEqual({ list: 1, detail: 0, tags: 1 });
  });

  it('trong TTL: danh sách và Chi tiết không đọc thêm bảng; Chi tiết chỉ thêm đúng 1 truy vấn dòng', async () => {
    const db = createCacheDb([solutionRow({ id: 'a' }), solutionRow({ id: 'b' })]);
    const app = await startApp(db);
    await get(app, LIST_PATH);
    await get(app, `${LIST_PATH}?page=2&pageSize=1`);
    const detail = await get(app, `${LIST_PATH}/a`);
    await app.close();
    expect(detail.statusCode).toBe(200);
    expect(detail.json()).toMatchObject({ data: { id: 'a' }, previousId: null, nextId: 'b' });
    expect(db.reads).toEqual({ list: 1, detail: 1, tags: 1 });
    expect(db.calls.filter((call) => call.sql === DETAIL_SQL)).toHaveLength(1);
  });

  it('Chi tiết: id không tồn tại trả 404, bài archived vẫn trả được', async () => {
    const db = createCacheDb([solutionRow({ id: 'a', is_archived: true })]);
    const app = await startApp(db);
    const archived = await get(app, `${LIST_PATH}/a`);
    const missing = await get(app, `${LIST_PATH}/khong-co`);
    await app.close();
    expect(archived.statusCode).toBe(200);
    expect(archived.json().data).toMatchObject({ id: 'a', isArchived: true });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error.code).toBe('SOLUTION_NOT_FOUND');
  });

  it('sau TTL (đồng hồ giả) đọc lại đúng một lần; trước đó không đọc', async () => {
    let clock = 0;
    const db = createCacheDb([solutionRow({ id: 'a' })]);
    const app = await startApp(db, { solutionCache: { now: () => clock } });
    await get(app, LIST_PATH);
    clock = 299_999;
    await get(app, LIST_PATH);
    expect(db.reads.list).toBe(1);
    clock = 300_000;
    await get(app, LIST_PATH);
    await get(app, LIST_PATH);
    await app.close();
    expect(db.reads).toEqual({ list: 2, detail: 0, tags: 2 });
  });

  it('SOLUTION_INDEX_TTL_MS=0 tắt cache; tham số ttlMs thắng env', async () => {
    const previous = process.env.SOLUTION_INDEX_TTL_MS;
    try {
      process.env.SOLUTION_INDEX_TTL_MS = '0';
      const off = createCacheDb([solutionRow({ id: 'a' })]);
      const offApp = await startApp(off, {});
      await get(offApp, LIST_PATH);
      await get(offApp, LIST_PATH);
      await offApp.close();
      expect(off.reads.list).toBe(2);

      const won = createCacheDb([solutionRow({ id: 'a' })]);
      const wonApp = await startApp(won, { solutionCache: { ttlMs: 300_000 } });
      await get(wonApp, LIST_PATH);
      await get(wonApp, LIST_PATH);
      await wonApp.close();
      expect(won.reads.list).toBe(1);
    } finally {
      if (previous === undefined) delete process.env.SOLUTION_INDEX_TTL_MS;
      else process.env.SOLUTION_INDEX_TTL_MS = previous;
    }
  });

  it('mỗi lượt tải ghi đúng một log solution_cache_load, không chứa dữ liệu dòng; cache ấm không ghi', async () => {
    const db = createCacheDb([solutionRow({ id: 'a', title: 'Tiêu đề bí mật' })]);
    const app = await startApp(db);
    const info = vi.spyOn(app.log, 'info');
    await get(app, LIST_PATH);
    await get(app, LIST_PATH);
    await app.close();
    // Fastify tự ghi log info cho mỗi request; chỉ đếm log của cache.
    const cacheLogs = info.mock.calls.map((call) => call[0] as Record<string, unknown>).filter((entry) => entry.event === 'solution_cache_load');
    expect(cacheLogs).toHaveLength(1);
    const payload = cacheLogs[0] as Record<string, unknown>;
    expect(Object.keys(payload).sort()).toEqual(['event', 'ms', 'reason', 'rows', 'tagDefinitions']);
    expect(payload).toMatchObject({ event: 'solution_cache_load', reason: 'cold', rows: 1, tagDefinitions: 0 });
    expect(JSON.stringify(payload)).not.toContain('Tiêu đề bí mật');
  });

  it('dữ liệu dùng chung không bị mutate qua ma trận request đọc', async () => {
    const solutions = [solutionRow({ id: 'a', is_shortlisted: true, tags_json: ['AI', 'Giáo dục'] }), solutionRow({ id: 'b', feasibility: 'feasible', title: 'Bài B' })];
    const before = structuredClone(solutions);
    const db = createCacheDb(solutions, { tags: createFakeTagTable([{ id: 1, group_key: 'device_tag', slug: 'ai', display_label: 'AI' }]) });
    const app = await startApp(db);
    const urls = [
      '', '?sort=newest', '?sort=oldest', '?sort=feasible_first', '?read=false', '?shortlisted=true', '?liked=true',
      '?search=AI', '?tags=AI', '?domain=tourism', '?updatedFrom=2026-01-01&updatedTo=2026-12-31', '?page=2&pageSize=1',
      `/a?sort=newest`, '/b?shortlisted=true',
    ];
    const statuses: number[] = [];
    for (const url of urls) {
      const response = await get(app, `${LIST_PATH}${url}`);
      statuses.push(response.statusCode);
    }
    await app.close();
    expect(statuses.every((status) => status === 200)).toBe(true);
    expect(db.solutions).toEqual(before);
  });
});

describe('ghi đánh giá vô hiệu cache (PATCH /api/solutions/:id/evaluation)', () => {
  it('PATCH rồi GET danh sách thấy dữ liệu mới ngay (shortlist)', async () => {
    const db = createCacheDb([solutionRow({ id: 'a' }), solutionRow({ id: 'b' })]);
    const app = await startApp(db);
    const before = await get(app, `${LIST_PATH}?shortlisted=true`);
    expect(before.json().data).toEqual([]);

    const patch = await app.inject({ method: 'PATCH', url: `${LIST_PATH}/a/evaluation`, payload: { is_shortlisted: true } });
    expect(patch.statusCode).toBe(200);
    const after = await get(app, `${LIST_PATH}?shortlisted=true`);
    await app.close();
    expect(after.json().data.map((item: { id: string }) => item.id)).toEqual(['a']);
  });

  it('PATCH lỗi NOTE_REQUIRED (400, lỗi trong updateEvaluation) vẫn vô hiệu cache', async () => {
    const db = createCacheDb([solutionRow({ id: 'a' })]);
    const app = await startApp(db);
    await get(app, LIST_PATH);
    const patch = await app.inject({ method: 'PATCH', url: `${LIST_PATH}/a/evaluation`, payload: { feasibility: 'not_feasible' } });
    expect(patch.statusCode).toBe(400);
    expect(patch.json().error.code).toBe('NOTE_REQUIRED');
    await get(app, LIST_PATH);
    await app.close();
    expect(db.reads.list).toBe(2);
  });

  it('PATCH trả 404 vẫn vô hiệu cache', async () => {
    const db = createCacheDb([solutionRow({ id: 'a' })]);
    const app = await startApp(db);
    await get(app, LIST_PATH);
    const patch = await app.inject({ method: 'PATCH', url: `${LIST_PATH}/khong-co/evaluation`, payload: { is_liked: true } });
    expect(patch.statusCode).toBe(404);
    await get(app, LIST_PATH);
    await app.close();
    expect(db.reads.list).toBe(2);
  });

  it('PATCH rồi Chi tiết: điều hướng lấy từ cache thấy shortlist mới, dòng Chi tiết đọc tươi', async () => {
    const db = createCacheDb([solutionRow({ id: 'a' }), solutionRow({ id: 'b' })]);
    const app = await startApp(db);
    const before = await get(app, `${LIST_PATH}/a?shortlisted=true`);
    expect(before.json()).toMatchObject({ previousId: null, nextId: null });

    await app.inject({ method: 'PATCH', url: `${LIST_PATH}/a/evaluation`, payload: { is_shortlisted: true } });
    await app.inject({ method: 'PATCH', url: `${LIST_PATH}/b/evaluation`, payload: { is_shortlisted: true, is_read: true } });
    const after = await get(app, `${LIST_PATH}/a?shortlisted=true`);
    await app.close();
    const neighbours = [after.json().previousId, after.json().nextId].filter((id) => id !== null);
    expect(neighbours).toEqual(['b']);
    expect(after.json().data).toMatchObject({ id: 'a', isShortlisted: true });
  });
});

describe('lỗi tải và mẫu đọc của web (CR-063)', () => {
  it('lỗi tải trả 500 như lỗi DB cũ; request sau thử lại và thành công', async () => {
    let failNext = true;
    const db = createCacheDb([solutionRow({ id: 'a' })], {
      extra: (sql) => {
        if (sql !== LIST_SQL || !failNext) return undefined;
        failNext = false;
        throw new Error('db down');
      },
    });
    const app = await startApp(db);
    const failed = await get(app, LIST_PATH);
    const retried = await get(app, LIST_PATH);
    await app.close();
    expect(failed.statusCode).toBe(500);
    expect(retried.statusCode).toBe(200);
    expect(retried.json().data).toHaveLength(1);
    expect(db.reads.list).toBe(1);
  });

  it('web fetchAll (5 trang × pageSize 100) trong TTL chỉ đọc bảng một lần', async () => {
    const rows = Array.from({ length: 5 }, (_, index) => solutionRow({ id: `s${index}` }));
    const db = createCacheDb(rows);
    const app = await startApp(db);
    const pages = [];
    for (let page = 1; page <= 5; page += 1) {
      pages.push(await get(app, `${LIST_PATH}?pageSize=100&page=${page}`));
    }
    await app.close();
    expect(pages.every((response) => response.statusCode === 200)).toBe(true);
    expect(db.reads.list).toBe(1);
  });
});
