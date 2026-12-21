// @vitest-environment node
// Gate CR-069 giai đoạn 2 trên Postgres THẬT (không mock): migration 0012 áp được, claim/write SQL
// chạy đúng trên PG, khoảng nghỉ 24h, re-check chặn ghi, cảnh báo vào sync_logs và DTO đọc được
// auto_cover_url. Mặc định bỏ qua; bật bằng AIH_PG_AUTO_COVER_GATE_URL.
// Guard TÁCH database `aih_autocover_gate` (không dùng chung aih_gate của CR-062) để hai gate
// không TRUNCATE lẫn nhau khi chạy song song.
// Cách chạy (container dùng xong thì `docker stop aih-autocover-gate`):
//   docker run --rm -d --name aih-autocover-gate -e POSTGRES_PASSWORD=gate -p 127.0.0.1:55436:5432 postgres:16
//   docker exec aih-autocover-gate psql -U postgres -c "CREATE DATABASE aih_autocover_gate"
//   cd <gốc repo> && AIH_PG_AUTO_COVER_GATE_URL=postgresql://postgres:gate@127.0.0.1:55436/aih_autocover_gate \
//     pnpm exec vitest run apps/api/src/__tests__/auto-cover-real-pg.gate.test.ts
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import type { Pool } from 'pg';
import { Client, Pool as PgPool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import type { Transport, TransportRequest, TransportResponse } from '../modules/solutions/auto-cover/fetch-page.ts';
import { runAutoCover, type AutoCoverDeps } from '../modules/solutions/auto-cover/runner.ts';

const GATE_URL = process.env.AIH_PG_AUTO_COVER_GATE_URL ?? '';
const MIGRATIONS_DIR = fileURLToPath(new URL('../../../../packages/db/drizzle', import.meta.url));
const GATE_DATABASE = 'aih_autocover_gate';
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const PG_LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

/** Chỉ nhận localhost + đúng database gate; thông báo không in URL (chứa mật khẩu). */
function gateUrlRejection(raw: string): string | null {
  if (raw.trim() === '') return 'AIH_PG_AUTO_COVER_GATE_URL đang rỗng.';
  if (raw.split('@').length !== 2) return 'Phải có đúng một ký tự @ (chặn userinfo lạ).';
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return 'Không phải URL hợp lệ.';
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') return 'Phải dùng giao thức postgres:.';
  if (url.search !== '' || url.hash !== '') return 'Không được có query string hoặc fragment.';
  if (!LOCAL_HOSTS.has(url.hostname)) return 'Phải trỏ vào 127.0.0.1, localhost hoặc [::1].';
  if (url.pathname !== `/${GATE_DATABASE}`) return `Phải trỏ vào database ${GATE_DATABASE}.`;
  try {
    const client = new Client({ connectionString: raw });
    if (!PG_LOCAL_HOSTS.has(client.host) || client.database !== GATE_DATABASE) {
      return 'Parser của pg đọc chuỗi kết nối ra đích khác, từ chối.';
    }
  } catch {
    return 'Không phân tích được bằng pg.';
  }
  return null;
}

async function insertSolution(pool: Pool, id: string, overrides: Record<string, unknown> = {}): Promise<void> {
  const row: Record<string, unknown> = {
    id, title: `Bài ${id}`, domain: 'tourism', tech_type: 'software', status: 'new',
    added_date: '2026-01-01', location: 'HCMC', summary: 'Tóm tắt', software: 'AI',
    reason: 'Lý do', impact: 'Hiệu quả', operation_details: 'Bước 1',
    sources_json: [{ name: 'Trang chủ', url: `https://${id}.test/` }],
    images_json: [], ...overrides,
  };
  const columns = Object.keys(row);
  const placeholders = columns.map((_, index) => `$${index + 1}`);
  const values = columns.map((column) => (['sources_json', 'images_json'].includes(column) ? JSON.stringify(row[column]) : row[column]));
  await pool.query(`INSERT INTO ai_solutions (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`, values);
}

function imagePage(url = 'https://cdn.test/og.jpg'): TransportResponse {
  return {
    statusCode: 200,
    headers: {},
    body: Readable.from([Buffer.from(`<meta property="og:image" content="${url}">`)]),
  };
}

function depsOf(pool: Pool, handler: (request: TransportRequest) => TransportResponse | Promise<TransportResponse>): AutoCoverDeps {
  const transport: Transport = async (request) => handler(request);
  // DNS giả → không chạm mạng hệ thống (chủ nghĩa xác định); IP công khai để qua SSRF check.
  const lookupAll = async () => [{ address: '93.184.216.34', family: 4 as const }];
  return { pool, transport, lookupAll };
}

describe.skipIf(GATE_URL === '')('Postgres thật: gate auto-cover CR-069', () => {
  let pool: Pool | null = null;

  function db(): Pool {
    if (!pool) throw new Error('Chưa kết nối gate Postgres.');
    return pool;
  }

  beforeAll(async () => {
    const rejection = gateUrlRejection(GATE_URL);
    if (rejection) throw new Error(rejection);
    pool = new PgPool({ connectionString: GATE_URL });
    // Áp toàn bộ migration (kể cả 0012) trên PG thật — lần đầu có thể cần vài giây.
    await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS_DIR });
  }, 120_000);

  afterAll(async () => {
    await pool?.end();
  });

  beforeEach(async () => {
    // Hai bảng delivery tham chiếu ai_solutions qua FK nên phải liệt kê để TRUNCATE (không CASCADE).
    await db().query('TRUNCATE ai_solutions, sync_logs, news_sync_results, notification_deliveries, telegram_deliveries RESTART IDENTITY');
  });

  it('migration 0012 tạo đủ4 cột ai_solutions + auto_cover_warnings trên sync_logs', async () => {
    const result = await db().query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name FROM information_schema.columns
       WHERE table_schema = 'public'
         AND ((table_name = 'ai_solutions' AND column_name LIKE 'auto_cover%')
           OR (table_name = 'sync_logs' AND column_name = 'auto_cover_warnings'))`,
    );
    const found = new Set(result.rows.map((row) => `${row.table_name}.${row.column_name}`));
    for (const expected of [
      'ai_solutions.auto_cover_url', 'ai_solutions.auto_cover_attempted_at',
      'ai_solutions.auto_cover_cursor', 'ai_solutions.auto_cover_sources_key',
      'sync_logs.auto_cover_warnings',
    ]) expect(found, expected).toContain(expected);
  });

  it('claim → fetch → ghi auto_cover_url trên PG thật; lượt kế tiếp trong24h claim0 bài', async () => {
    await insertSolution(db(), 'gate-a');
    const summary = await runAutoCover(depsOf(db(), () => imagePage()), 7);
    expect(summary).toMatchObject({ claimed: 1, fetches: 1, written: 1, warnings: 0 });

    const row = (await db().query<{ auto_cover_url: string | null; auto_cover_attempted_at: Date | null }>(
      'SELECT auto_cover_url, auto_cover_attempted_at FROM ai_solutions WHERE id = $1', ['gate-a'],
    )).rows[0];
    expect(row?.auto_cover_url).toBe('https://cdn.test/og.jpg');
    expect(row?.auto_cover_attempted_at).toBeInstanceOf(Date);

    // Khoảng nghỉ 24h: chạy lại ngay lập tức không claim/ fetch gì.
    const second = await runAutoCover(depsOf(db(), () => imagePage()), 7);
    expect(second).toMatchObject({ claimed: 0, fetches: 0 });
  });

  it('bài đã có ảnh Sheet hoặc archived hoặc đã có URL → không claim (SQL thật)', async () => {
    await insertSolution(db(), 'with-image', { images_json: ['https://sheet.test/x.jpg'] });
    await insertSolution(db(), 'archived', { is_archived: true });
    await insertSolution(db(), 'done', { auto_cover_url: 'https://cdn.test/old.jpg' });
    let fetches = 0;
    const summary = await runAutoCover(depsOf(db(), () => { fetches += 1; return imagePage(); }), 7);
    expect(summary).toMatchObject({ claimed: 0, fetches: 0 });
    expect(fetches).toBe(0);
  });

  it('re-check trong câu UPDATE chặn ghi khi Sheet có ảnh/URL nguồn đổi giữa chừng (PG thật)', async () => {
    await insertSolution(db(), 'gate-race');
    const summary = await runAutoCover(depsOf(db(), async () => {
      // Sheet về ảnh NGAY trong lúc fetch → re-check phải chặn.
      await db().query("UPDATE ai_solutions SET images_json = $1::jsonb WHERE id = 'gate-race'", [JSON.stringify(['https://sheet.test/late.jpg'])]);
      return imagePage();
    }), 7);

    expect(summary.written).toBe(0);
    const row = (await db().query<{ auto_cover_url: string | null }>(
      "SELECT auto_cover_url FROM ai_solutions WHERE id = 'gate-race'",
    )).rows[0];
    expect(row?.auto_cover_url).toBeNull();
    // Mốc thử vẫn đặt → lượt sau đủ khoảng nghỉ mới xét lại.
    const attempted = (await db().query<{ auto_cover_attempted_at: Date | null }>(
      "SELECT auto_cover_attempted_at FROM ai_solutions WHERE id = 'gate-race'",
    )).rows[0];
    expect(attempted?.auto_cover_attempted_at).toBeInstanceOf(Date);
  });

  it('nguồn lỗi → tăng auto_cover_warnings của đúng sync_logs (PG thật)', async () => {
    await insertSolution(db(), 'gate-warn', {
      sources_json: [{ name: '1', url: 'https://warn.test/1' }, { name: '2', url: 'https://warn.test/2' }],
    });
    const log = (await db().query<{ id: number }>(
      "INSERT INTO sync_logs (trigger_type, status) VALUES ('manual', 'success') RETURNING id",
    )).rows[0];
    expect(log).toBeDefined();

    const summary = await runAutoCover(depsOf(db(), () => { throw new Error('mạng chết'); }), log!.id);
    expect(summary).toMatchObject({ fetches: 2, written: 0, warnings: 2 });

    const updated = (await db().query<{ auto_cover_warnings: number }>(
      'SELECT auto_cover_warnings FROM sync_logs WHERE id = $1', [log!.id],
    )).rows[0];
    expect(updated?.auto_cover_warnings).toBe(2);
    // Cảnh báo KHÔNG nằm trong error_message (DTO sync không nhận cột này).
    const logRow = (await db().query<{ error_message: string | null }>(
      'SELECT error_message FROM sync_logs WHERE id = $1', [log!.id],
    )).rows[0];
    expect(logRow?.error_message).toBeNull();
  });

  it('GET /api/solutions/:id đọc auto_cover_url từ SELECT * thật (DTO nhận, imageUrl giữ ảnh Sheet)', async () => {
    await insertSolution(db(), 'gate-dto', {
      auto_cover_url: 'https://cdn.test/dto.jpg',
      images_json: ['https://sheet.test/dto.jpg'],
    });
    const app = await buildApp({ pool: db(), solutionCache: { ttlMs: 0 } });
    try {
      const response = await app.inject({ method: 'GET', url: '/api/solutions/gate-dto' });
      expect(response.statusCode).toBe(200);
      expect(response.json().data).toMatchObject({
        autoCoverUrl: 'https://cdn.test/dto.jpg',
        imageUrl: 'https://sheet.test/dto.jpg',
      });
    } finally {
      await app.close();
    }
  });
});
