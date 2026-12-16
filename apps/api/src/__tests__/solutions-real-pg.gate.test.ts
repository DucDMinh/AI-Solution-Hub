// @vitest-environment node
// Gate CR-062 task-05: đối chiếu đường đọc hai pha, Chi tiết, /api/tags và các đường ghi chạm cột mới
// trên Postgres THẬT (không mock). Mặc định bị bỏ qua; bật bằng AIH_PG_GATE_URL.
// Test TRUNCATE và ghi dữ liệu nên guard chỉ nhận đúng một đích: localhost, database `aih_gate`, không query/fragment.
// Cách chạy (container dùng xong thì `docker stop aih-solidx-gate`, không DB nào khác):
//   docker run --rm -d --name aih-solidx-gate -e POSTGRES_PASSWORD=gate -p 127.0.0.1:55433:5432 postgres:16
//   docker exec aih-solidx-gate psql -U postgres -c "CREATE DATABASE aih_gate"
//   cd packages/db && DATABASE_URL=postgresql://postgres:gate@127.0.0.1:55433/aih_gate pnpm exec tsx src/migrate.ts
//   cd <gốc repo> && AIH_PG_GATE_URL=postgresql://postgres:gate@127.0.0.1:55433/aih_gate pnpm exec vitest run apps/api/src/__tests__/solutions-real-pg.gate.test.ts
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TagCountQuerySchema, type TagDefinitionDTO } from '@aih/contracts';
import { buildApp } from '../app.ts';
import { navigation } from '../modules/solutions/detail.ts';
import { homeStatus } from '../modules/solutions/home-status.ts';
import {
  filterAndSortSolutions, paginate, parseListQuery, solutionTagLabels, type RawSolutionRow,
} from '../modules/solutions/list-query.ts';
import { serializeSolution, type SolutionRowForSerialize } from '../modules/solutions/serialize.ts';
import { LIST_INDEX_SQL, PAGE_ROWS_SQL, TAG_LABELS_SQL } from '../modules/solutions/solution-columns.ts';
import { buildTagGroups, type TagCountScope } from '../modules/tags/read.ts';
import { meterPool, previewSql, type QueryLog } from '../scripts/measure-db-egress.ts';

const GATE_URL = process.env.AIH_PG_GATE_URL ?? '';
const MIGRATIONS_DIR = fileURLToPath(new URL('../../../../packages/db/drizzle', import.meta.url));
const GATE_DATABASE = 'aih_gate';
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
// `pg` tách ngoặc vuông của IPv6 khi đọc host, nên so khớp sau khi phân tích dùng dạng không ngoặc.
const PG_LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);
// Cột jsonb trong fixture: mọi giá trị phải được mã hoá JSON, kể cả chuỗi vô hướng.
const JSONB_COLUMNS = new Set(['tags_json', 'custom_tags', 'metrics_json', 'sources_json', 'images_json', 'videos_json', 'aliases']);
const REQUIRED_COLUMNS = ['read_at', 'scrolled_at'] as const;

type FullRow = RawSolutionRow & SolutionRowForSerialize;
type Option = Record<string, string>;
type Body = { data?: unknown; pagination?: unknown; previousId?: unknown; nextId?: unknown };

interface Reference {
  rows: FullRow[];
  definitions: TagDefinitionDTO[];
  labels: Map<string, string[]>;
}

// Ma trận giống task-02 (solution-columns.test.ts). Trên Postgres thật mỗi tổ hợp là một round trip nên gate
// chỉ chạy tổ hợp có tối đa hai chiều không mặc định; tổ hợp đầy đủ vẫn được kiểm trên hàng trong bộ nhớ.
const DIMENSIONS: Option[][] = [
  [{}, { sort: 'newest' }, { sort: 'oldest' }, { sort: 'feasible_first' }],
  [{}, { read: 'true' }, { read: 'false' }],
  [{}, { shortlisted: 'true' }, { shortlisted: 'false' }],
  [{}, { liked: 'true' }],
  [{}, { home: '1' }],
  [{}, { status: 'new' }, { status: 'archive' }],
  [{}, { search: 'nhận diện' }, { search: 'camera' }, { search: 'Hà Nội' }, { search: 'cà phê' }],
  [{}, { tags: 'camera' }, { tags: 'camera,indoor' }, { tags: 'sensor' }],
  [{}, { updatedFrom: '2026-01-02', updatedTo: '2026-01-05' }, { updatedFrom: '2026-01-05', updatedTo: '2026-01-02' }],
];
const PAGINGS: Option[] = [{}, { page: '2', pageSize: '1' }];
const DETAIL_FILTERS: Option[] = [{}, { home: '1', status: 'new' }, { read: 'false' }, { tags: 'camera' }];
const TAG_QUERIES: Option[] = [
  {}, { home: '1' }, { read: 'false' }, { read: 'true' }, { status: 'new,archive' },
  { home: '1', read: 'false', status: 'new,archive' }, { shortlisted: 'true' }, { liked: 'true' },
];

const pad = (n: number) => String(n).padStart(2, '0');
const DOMAINS = ['tourism', 'fnb', 'health', 'education'];
const SCALE_TIERS = ['small', 'medium', 'large', null];
const FEASIBILITY = [null, 'feasible', 'pending', 'not_feasible'];
const TAG_SHAPES: unknown[] = [['camera'], 'sensor|camera', ['Camera AI'], ['Vision'], [1, null, 'indoor'], [], ['Mô hình ngôn ngữ']];
const CUSTOM_TAG_SHAPES: unknown[] = [[], ['Nội bộ'], ['Internal']];
const TITLES = [
  'Nhận diện khuôn mặt', 'Cà phê thông minh', 'Đánh giá nhà hàng', 'Cảm biến nhiệt độ', 'Ghi chú sản xuất',
  'Bài đã lưu trữ', 'Trợ lý du lịch', 'Chatbot tư vấn', 'Phân tích video', 'Dự báo nhu cầu', 'Quản lý kho',
  'Đo lường năng lượng', 'Hỗ trợ khám bệnh', 'Dịch thuật tài liệu', 'Kiểm định chất lượng',
];
// Id lẫn hoa/thường, gạch ngang và dấu gạch dưới, để kiểm `id = ANY($1::text[])` và `$1::varchar[]` trên cột varchar.
const IDS = [
  'Sol-01', 'sol_02', 'SOL-03-a', 'sol-04', 'Sol_05', 's-06', 'S07', 'sol-08-b', 'sol-09', 'Sol-10',
  'sol_11', 'SOL-12', 'sol-13-x', 's-14', 'Sol-15',
];

function solutionFixture(): Record<string, unknown>[] {
  return IDS.map((id, i) => ({
    id,
    title: TITLES[i],
    domain: DOMAINS[i % DOMAINS.length],
    tech_type: i % 2 === 0 ? 'software' : 'hybrid',
    status: i % 3 === 2 ? 'archive' : 'new',
    added_date: `2026-01-${pad(i + 1)}`,
    location: i % 2 === 1 ? 'Hà Nội' : 'TP. Hồ Chí Minh',
    summary: `Tóm tắt nặng số ${i}. `.repeat(20),
    software: 'AI',
    reason: `Lý do nặng số ${i}. `.repeat(20),
    impact: 'Hiệu quả',
    hardware: i % 4 === 0 ? null : 'Camera',
    operation_details: `Bước nặng số ${i}. `.repeat(15),
    metrics_raw: `raw nặng ${i} `.repeat(40),
    metrics_json: [{ name: 'Độ chính xác', value: i }],
    sources_json: [{ name: 'Nguồn', url: `https://example.test/${i}` }],
    images_json: [`img-${i}.png`],
    videos_json: [],
    tags_json: TAG_SHAPES[i % TAG_SHAPES.length],
    custom_tags: CUSTOM_TAG_SHAPES[i % CUSTOM_TAG_SHAPES.length],
    scale_tier: SCALE_TIERS[i % SCALE_TIERS.length],
    sheet_updated_at: i % 5 === 4 ? null : `2026-01-${pad(i + 1)}T00:00:00Z`,
    feasibility: FEASIBILITY[i % FEASIBILITY.length],
    internal_note: i % 5 === 0 ? 'Ghi chú nội bộ' : null,
    is_shortlisted: i % 4 === 0,
    is_liked: i % 6 === 1,
    // i = 9: đã đọc nhưng read_at NULL (dữ liệu cũ trước CR-061).
    is_read: i % 3 === 0 || i === 9,
    read_at: i % 3 === 0 && i !== 9 ? `2026-03-${pad(i + 1)}T08:00:00Z` : null,
    scrolled_at: i % 4 === 1 ? `2026-02-${pad(i + 1)}T00:00:00Z` : null,
    is_archived: i === 6 || i === 13,
    synced_at: '2026-01-01T00:00:00Z',
  }));
}

const TAG_DEFINITIONS: Record<string, unknown>[] = [
  { group_key: 'device_tag', slug: 'camera', display_label: 'Camera AI', color_hex: '#1F6FEB', sort_order: 1, is_active: true, aliases: ['Vision', 'Thị giác máy tính'] },
  { group_key: 'device_tag', slug: 'sensor', display_label: 'Cảm biến', color_hex: null, sort_order: 2, is_active: true, aliases: [] },
  { group_key: 'device_tag', slug: 'llm', display_label: 'LLM', color_hex: null, sort_order: 3, is_active: false, aliases: ['Mô hình ngôn ngữ'] },
  { group_key: 'custom_tag', slug: 'noi-bo', display_label: 'Nội bộ', color_hex: null, sort_order: 1, is_active: true, aliases: ['Internal'] },
  { group_key: 'domain', slug: 'tourism', display_label: 'Du lịch', color_hex: null, sort_order: 1, is_active: true, aliases: [] },
  { group_key: 'domain', slug: 'fnb', display_label: 'Ẩm thực', color_hex: null, sort_order: 2, is_active: true, aliases: ['F&B'] },
  { group_key: 'domain', slug: 'health', display_label: 'Y tế', color_hex: null, sort_order: 3, is_active: true, aliases: [] },
  { group_key: 'domain', slug: 'education', display_label: 'Giáo dục', color_hex: null, sort_order: 4, is_active: true, aliases: [] },
  { group_key: 'tech_type', slug: 'software', display_label: 'Phần mềm', color_hex: null, sort_order: 1, is_active: true, aliases: [] },
  { group_key: 'tech_type', slug: 'hybrid', display_label: 'Kết hợp', color_hex: null, sort_order: 2, is_active: true, aliases: [] },
  { group_key: 'scale_tier', slug: 'small', display_label: 'Nhỏ', color_hex: null, sort_order: 1, is_active: true, aliases: [] },
  { group_key: 'scale_tier', slug: 'medium', display_label: 'Vừa', color_hex: null, sort_order: 2, is_active: true, aliases: [] },
  { group_key: 'scale_tier', slug: 'large', display_label: 'Lớn', color_hex: null, sort_order: 3, is_active: true, aliases: [] },
];

/**
 * Lý do từ chối chuỗi kết nối gate, hoặc null nếu được nhận. Không bao giờ trả về URL (có mật khẩu).
 * Gate TRUNCATE nên chỉ nhận đúng một đích: localhost, database `aih_gate`, không query/fragment, một ký tự @.
 */
export function gateUrlRejection(raw: string): string | null {
  if (raw.trim() === '') return 'AIH_PG_GATE_URL đang rỗng.';
  if (raw.split('@').length !== 2) return 'AIH_PG_GATE_URL phải có đúng một ký tự @ (chặn userinfo lạ).';
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return 'AIH_PG_GATE_URL không phải URL hợp lệ.';
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    return 'AIH_PG_GATE_URL phải dùng giao thức postgres: hoặc postgresql:.';
  }
  if (url.search !== '' || url.hash !== '') {
    return 'AIH_PG_GATE_URL không được có query string hoặc fragment (pg đọc được host từ ?host=).';
  }
  if (!LOCAL_HOSTS.has(url.hostname)) return 'AIH_PG_GATE_URL phải trỏ vào 127.0.0.1, localhost hoặc [::1].';
  if (url.pathname !== `/${GATE_DATABASE}`) return `AIH_PG_GATE_URL phải trỏ vào database ${GATE_DATABASE}.`;
  return pgSeesSameTarget(raw);
}

/**
 * Kiểm chéo bằng chính parser của pg: `Client` đọc chuỗi kết nối trong constructor, không mở kết nối.
 * Nếu pg thấy host hoặc database khác URL đã kiểm thì từ chối.
 */
function pgSeesSameTarget(raw: string): string | null {
  try {
    const client = new Client({ connectionString: raw });
    if (!PG_LOCAL_HOSTS.has(client.host) || client.database !== GATE_DATABASE) {
      return 'Parser của pg đọc chuỗi AIH_PG_GATE_URL ra đích khác, từ chối.';
    }
    return null;
  } catch {
    return 'AIH_PG_GATE_URL không phân tích được bằng pg.';
  }
}

async function assertRequiredColumns(pool: Pool): Promise<void> {
  const result = await pool.query<{ column_name: string }>(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'ai_solutions'",
  );
  const names = new Set(result.rows.map((row) => row.column_name));
  const missing = REQUIRED_COLUMNS.filter((column) => !names.has(column));
  if (missing.length > 0) {
    throw new Error(`Thiếu cột ${missing.join(', ')} trong ai_solutions: áp migration 0010 và 0011 trước khi chạy gate.`);
  }
}

async function insertAll(pool: Pool, table: 'ai_solutions' | 'tag_definitions', rows: Record<string, unknown>[]): Promise<void> {
  for (const row of rows) {
    const columns = Object.keys(row);
    const placeholders = columns.map((_, index) => `$${index + 1}`);
    const values = columns.map((column) => (JSONB_COLUMNS.has(column) ? JSON.stringify(row[column]) : row[column]));
    await pool.query(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`, values);
  }
}

// Hai bảng delivery tham chiếu ai_solutions qua FK nên phải liệt kê để TRUNCATE (không CASCADE).
async function resetFixture(pool: Pool): Promise<void> {
  await pool.query('TRUNCATE ai_solutions, tag_definitions, notification_deliveries, telegram_deliveries RESTART IDENTITY');
  await insertAll(pool, 'tag_definitions', TAG_DEFINITIONS);
  await insertAll(pool, 'ai_solutions', solutionFixture());
}

/** Tham chiếu: `SELECT *` đầy đủ + nhãn dựng như `labelsById` (sắp theo id). */
async function loadReference(pool: Pool): Promise<Reference> {
  const rows = (await pool.query<FullRow>('SELECT * FROM ai_solutions')).rows;
  const definitions = (await pool.query<TagDefinitionDTO>(
    'SELECT * FROM tag_definitions ORDER BY group_key, sort_order, display_label',
  )).rows;
  const byId = [...definitions].sort((a, b) => a.id - b.id);
  return { rows, definitions, labels: solutionTagLabels(byId) };
}

/** Mirror `serializeForScope` của routes.ts: khi home=1 trạng thái hiển thị là homeStatus. */
function serializeForScope(row: FullRow, home: boolean) {
  return serializeSolution(home ? { ...row, status: homeStatus(row) } : row);
}

function normalize(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value)) as unknown;
}

function expectedList(ref: Reference, raw: Option) {
  const query = parseListQuery(raw);
  const page = paginate(filterAndSortSolutions(ref.rows, query, ref.labels), query.page, query.pageSize);
  return normalize({
    data: page.items.map((row) => serializeForScope(row, query.home === '1')),
    pagination: { page: query.page, pageSize: query.pageSize, total: page.total, totalPages: page.totalPages },
  });
}

function expectedDetail(ref: Reference, id: string, raw: Option) {
  const row = ref.rows.find((item) => item.id === id);
  if (!row) throw new Error(`Thiếu bài ${id} trong fixture.`);
  const query = parseListQuery(raw);
  const nav = navigation(filterAndSortSolutions(ref.rows, query, ref.labels), row.id);
  return normalize({ data: serializeForScope(row, query.home === '1'), previousId: nav.previousId, nextId: nav.nextId });
}

function expectedTags(ref: Reference, raw: Option) {
  const parsed = TagCountQuerySchema.parse(raw);
  const scope: TagCountScope = {
    read: parsed.read,
    statuses: parsed.status,
    shortlisted: parsed.shortlisted,
    liked: parsed.liked,
    home: parsed.home === '1',
  };
  return normalize({ data: buildTagGroups({ definitions: ref.definitions, rows: ref.rows }, scope) });
}

function toQuery(raw: Option): string {
  return new URLSearchParams(raw).toString();
}

async function getJson(app: FastifyInstance, url: string): Promise<{ statusCode: number; body: Body }> {
  const response = await app.inject({ method: 'GET', url });
  return { statusCode: response.statusCode, body: response.json() as Body };
}

function idsOf(body: Body): string[] {
  return (body.data as { id: string }[]).map((row) => row.id);
}

async function scrolledAt(pool: Pool, id: string): Promise<Date | null> {
  const result = await pool.query<{ scrolled_at: Date | null }>('SELECT scrolled_at FROM ai_solutions WHERE id = $1', [id]);
  return result.rows[0]?.scrolled_at ?? null;
}

/** Tích các tổ hợp có tối đa `maxActive` chiều không mặc định. */
function combosUpTo(dimensions: Option[][], maxActive: number): Option[] {
  const out: Option[] = [];
  const walk = (index: number, picked: Option, active: number): void => {
    if (index === dimensions.length) {
      out.push(picked);
      return;
    }
    for (const option of dimensions[index] ?? []) {
      const isActive = Object.keys(option).length > 0;
      if (isActive && active >= maxActive) continue;
      walk(index + 1, { ...picked, ...option }, active + (isActive ? 1 : 0));
    }
  };
  walk(0, {}, 0);
  return out;
}

function bytesOf(log: QueryLog, sqls: string[]): number {
  const wanted = new Set(sqls.map((sql) => previewSql(sql)));
  return log.filter((query) => wanted.has(query.sql)).reduce((sum, query) => sum + query.bytes, 0);
}

// Guard nằm ngoài describe.skipIf nên `pnpm run test` mặc định luôn khoá các ca này; không mở kết nối mạng.
describe('guard AIH_PG_GATE_URL (không cần DB)', () => {
  const ACCEPTED: Array<[string, string]> = [
    ['127.0.0.1', 'postgresql://postgres:gate@127.0.0.1:55433/aih_gate'],
    ['localhost', 'postgres://postgres:gate@localhost:55433/aih_gate'],
    ['[::1]', 'postgresql://postgres:gate@[::1]:55433/aih_gate'],
  ];
  const REJECTED: Array<[string, string]> = [
    ['chuỗi rỗng', ''],
    ['không phải URL', 'khong phai url'],
    ['giao thức khác', 'mysql://postgres:gate@127.0.0.1:55433/aih_gate'],
    ['?host= trỏ xa', 'postgresql://postgres:gate@127.0.0.1:55433/aih_gate?host=db.example.invalid'],
    ['?hostaddr=', 'postgresql://postgres:gate@127.0.0.1:55433/aih_gate?hostaddr=203.0.113.10'],
    ['fragment', 'postgresql://postgres:gate@127.0.0.1:55433/aih_gate#x'],
    ['host từ xa', 'postgresql://postgres:gate@db.example.invalid:5432/aih_gate'],
    ['IP ngoài localhost', 'postgresql://postgres:gate@10.0.0.5:55433/aih_gate'],
    ['localhost.evil.com', 'postgresql://postgres:gate@localhost.evil.com:55433/aih_gate'],
    ['userinfo @evil.com', 'postgresql://postgres:gate@evil.com@127.0.0.1:55433/aih_gate'],
    ['database postgres (DB dev)', 'postgresql://postgres:gate@127.0.0.1:55433/postgres'],
    ['database khác aih_gate', 'postgresql://postgres:gate@127.0.0.1:55433/aih_dev'],
  ];

  it.each(ACCEPTED)('nhận đích local %s', (_label, url) => {
    expect(gateUrlRejection(url)).toBeNull();
  });

  it.each(REJECTED)('từ chối %s, thông báo không in URL', (_label, url) => {
    const reason = gateUrlRejection(url);
    expect(reason).toEqual(expect.any(String));
    // Chuỗi rỗng không có nội dung để lộ; các ca khác thông báo không được chứa URL gốc.
    if (url !== '') expect(reason).not.toContain(url);
    expect(reason).not.toMatch(/:\/\//);
  });
});

describe.skipIf(GATE_URL === '')('Postgres thật: gate CR-062 task-05', () => {
  let pool: Pool | null = null;

  function db(): Pool {
    if (!pool) throw new Error('Chưa kết nối gate Postgres.');
    return pool;
  }

  beforeAll(async () => {
    const rejection = gateUrlRejection(GATE_URL);
    if (rejection) throw new Error(rejection);
    pool = new Pool({ connectionString: GATE_URL });
    await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS_DIR });
    await assertRequiredColumns(pool);
  }, 120_000);

  afterAll(async () => {
    await pool?.end();
  });

  beforeEach(async () => {
    await resetFixture(db());
  });

  it('ma trận lọc (tối đa hai chiều không mặc định) × trang 1 và trang 2 pageSize=1: data và pagination bằng tham chiếu SELECT *', async () => {
    const ref = await loadReference(db());
    const app = await buildApp({ pool: db(), syncSchedulePool: db(),solutionCache: { ttlMs: 0 } });
    const mismatches: string[] = [];
    let checked = 0;
    try {
      for (const options of combosUpTo(DIMENSIONS, 2)) {
        for (const paging of PAGINGS) {
          const raw = { ...options, ...paging };
          const url = `/api/solutions?${toQuery(raw)}`;
          const actual = await getJson(app, url);
          checked += 1;
          if (actual.statusCode !== 200 || !isDeepStrictEqual(normalize(actual.body), expectedList(ref, raw))) {
            mismatches.push(`${url} -> HTTP ${actual.statusCode}`);
          }
        }
      }
    } finally {
      await app.close();
    }
    expect(mismatches).toEqual([]);
    expect(checked).toBeGreaterThan(300);
  }, 300_000);

  it('Chi tiết: data, previousId, nextId bằng tham chiếu cho mọi bài với bốn bộ lọc', async () => {
    const ref = await loadReference(db());
    const app = await buildApp({ pool: db(), syncSchedulePool: db(),solutionCache: { ttlMs: 0 } });
    const mismatches: string[] = [];
    try {
      for (const row of ref.rows) {
        for (const raw of DETAIL_FILTERS) {
          const url = `/api/solutions/${encodeURIComponent(row.id)}?${toQuery(raw)}`;
          const actual = await getJson(app, url);
          if (actual.statusCode !== 200 || !isDeepStrictEqual(normalize(actual.body), expectedDetail(ref, row.id, raw))) {
            mismatches.push(`${url} -> HTTP ${actual.statusCode}`);
          }
        }
      }
    } finally {
      await app.close();
    }
    expect(mismatches).toEqual([]);
  }, 120_000);

  it('GET /api/tags bằng buildTagGroups trên SELECT * và tag_definitions đầy đủ (ORDER BY nhóm, thứ tự, nhãn)', async () => {
    const ref = await loadReference(db());
    const app = await buildApp({ pool: db(), syncSchedulePool: db(),solutionCache: { ttlMs: 0 } });
    const mismatches: string[] = [];
    try {
      for (const raw of TAG_QUERIES) {
        const url = `/api/tags?${toQuery(raw)}`;
        const actual = await getJson(app, url);
        if (actual.statusCode !== 200 || !isDeepStrictEqual(normalize(actual.body), expectedTags(ref, raw))) {
          mismatches.push(`${url} -> HTTP ${actual.statusCode}`);
        }
      }
    } finally {
      await app.close();
    }
    expect(mismatches).toEqual([]);
  });

  it('pha 1 của một request đọc ít byte hơn SELECT * cùng hàng', async () => {
    const log: QueryLog = [];
    const app = await buildApp({ pool: meterPool(db(), log), syncSchedulePool: db(), solutionCache: { ttlMs: 0 } });
    try {
      const response = await app.inject({ method: 'GET', url: '/api/solutions?pageSize=1' });
      expect(response.statusCode).toBe(200);
      const phase1 = bytesOf(log, [LIST_INDEX_SQL, TAG_LABELS_SQL]);
      const phase2 = bytesOf(log, [PAGE_ROWS_SQL]);
      const selectStar = Buffer.byteLength(JSON.stringify((await db().query('SELECT * FROM ai_solutions')).rows));
      console.info(`[gate] byte: pha1=${phase1} pha2(1 dòng)=${phase2} SELECT*=${selectStar}`);
      // Khẳng định cả hai pha đã được đo: nếu bytesOf không khớp câu nào thì phase1 = 0 sẽ qua bất đẳng thức.
      expect(phase1).toBeGreaterThan(0);
      expect(phase2).toBeGreaterThan(0);
      expect(phase1).toBeLessThan(selectStar);
    } finally {
      await app.close();
    }
  });

  it('ghi ngoài API: danh sách cũ tối đa một TTL, Chi tiết đọc tươi ngay; sau TTL danh sách thấy', async () => {
    let clock = 1_000_000;
    const app = await buildApp({ pool: db(), syncSchedulePool: db(),solutionCache: { ttlMs: 300_000, now: () => clock } });
    try {
      const before = await getJson(app, '/api/solutions?read=true&pageSize=100');
      await db().query("UPDATE ai_solutions SET is_read = true, read_at = NOW() WHERE id = 'SOL-12'");

      const stale = await getJson(app, '/api/solutions?read=true&pageSize=100');
      expect(idsOf(stale.body)).toEqual(idsOf(before.body));
      expect(idsOf(stale.body)).not.toContain('SOL-12');

      const ref = await loadReference(db());
      const detail = await getJson(app, `/api/solutions/${encodeURIComponent('SOL-12')}`);
      expect(normalize(detail.body)).toEqual(expectedDetail(ref, 'SOL-12', {}));

      clock += 300_001;
      const fresh = await getJson(app, '/api/solutions?read=true&pageSize=100');
      expect(idsOf(fresh.body)).toContain('SOL-12');
      expect(normalize(fresh.body)).toEqual(expectedList(ref, { read: 'true', pageSize: '100' }));
    } finally {
      await app.close();
    }
  });

  it('POST /api/solutions/scrolled ($1::varchar[]): ghi đúng bài đủ điều kiện, cache vô hiệu, home=1 thấy trạng thái mới', async () => {
    const app = await buildApp({ pool: db(), syncSchedulePool: db(),solutionCache: { ttlMs: 300_000, now: () => 1_000_000 } });
    try {
      await getJson(app, '/api/solutions?home=1&status=new&pageSize=100');
      const scrolledBefore = await scrolledAt(db(), 'sol_02');
      expect(scrolledBefore).not.toBeNull();
      const response = await app.inject({
        method: 'POST',
        url: '/api/solutions/scrolled',
        payload: { ids: ['Sol_05', 'sol-08-b', 'sol_02', 'SOL-03-a', 'khong-co'] },
      });
      expect(response.statusCode).toBe(200);
      // sol_02 đã có scrolled_at (giữ nguyên), SOL-03-a đang archive, khong-co không tồn tại: chỉ hai bài được ghi.
      expect(response.json()).toEqual({ data: { updated: 2 } });
      expect(await scrolledAt(db(), 'sol_02')).toEqual(scrolledBefore);

      const ref = await loadReference(db());
      const newScope = await getJson(app, '/api/solutions?home=1&status=new&pageSize=100');
      expect(normalize(newScope.body)).toEqual(expectedList(ref, { home: '1', status: 'new', pageSize: '100' }));
      expect(idsOf(newScope.body)).not.toContain('Sol_05');

      const archiveScope = await getJson(app, '/api/solutions?home=1&status=archive&pageSize=100');
      expect(idsOf(archiveScope.body)).toEqual(expect.arrayContaining(['Sol_05', 'sol-08-b']));
    } finally {
      await app.close();
    }
  });

  it('PATCH đánh giá: ghi qua API vô hiệu cache ngay trong TTL, danh sách và Chi tiết thấy giá trị mới', async () => {
    const app = await buildApp({ pool: db(), syncSchedulePool: db(),solutionCache: { ttlMs: 300_000, now: () => 1_000_000 } });
    try {
      await getJson(app, '/api/solutions?liked=true&pageSize=100');
      const patch = await app.inject({
        method: 'PATCH',
        url: '/api/solutions/sol_11/evaluation',
        payload: { is_liked: true, is_read: true },
      });
      expect(patch.statusCode).toBe(200);

      const ref = await loadReference(db());
      const liked = await getJson(app, '/api/solutions?liked=true&pageSize=100');
      expect(idsOf(liked.body)).toContain('sol_11');
      expect(normalize(liked.body)).toEqual(expectedList(ref, { liked: 'true', pageSize: '100' }));

      const detail = await getJson(app, `/api/solutions/${encodeURIComponent('sol_11')}`);
      expect(normalize(detail.body)).toEqual(expectedDetail(ref, 'sol_11', {}));
    } finally {
      await app.close();
    }
  });

  it('PATCH không đúng quy tắc trả 400 và không ghi', async () => {
    const app = await buildApp({ pool: db(), syncSchedulePool: db(),solutionCache: { ttlMs: 300_000, now: () => 1_000_000 } });
    try {
      const patch = await app.inject({
        method: 'PATCH',
        // sol_02 không có internal_note (NULL): not_feasible không có ghi chú phải bị NOTE_REQUIRED.
        url: '/api/solutions/sol_02/evaluation',
        payload: { feasibility: 'not_feasible' },
      });
      expect(patch.statusCode).toBe(400);
      expect((patch.json() as { error?: { code?: string } }).error?.code).toBe('NOTE_REQUIRED');
      // Giá trị gốc của sol_02 là 'feasible' (fixture): lỗi 400 không được ghi đè.
      const stored = await db().query<{ feasibility: string | null }>("SELECT feasibility FROM ai_solutions WHERE id = 'sol_02'");
      expect(stored.rows[0]?.feasibility).toBe('feasible');
    } finally {
      await app.close();
    }
  });
});
