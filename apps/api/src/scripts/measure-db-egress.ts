// Đo số truy vấn, số hàng và byte DB → API của một lần mở Library (CR-062 task-01).
// Chạy trước và sau khi đổi code với cùng DATABASE_URL để có số trước/sau; `--cache-ttl 0` (mặc định) ra chi phí mỗi request lạnh.
// Byte là JSON.stringify của hàng đã parse: xấp xỉ để SO SÁNH, không phải số hoá đơn Supabase.
// Chỉ GET. Không in DATABASE_URL hay giá trị cột: chỉ in số liệu và câu SQL đã cắt.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { Pool, type PoolClient, type QueryConfig, type QueryResult } from 'pg';
import { buildApp } from '../app.ts';

export interface MeasuredQuery {
  sql: string;
  rows: number;
  bytes: number;
}

export type QueryLog = MeasuredQuery[];
export type MeasureGroup = 'library' | 'detail' | 'fetchAll';

export interface Totals {
  queries: number;
  rows: number;
  bytes: number;
}

export interface RequestMeasure extends Totals {
  group: MeasureGroup;
  label: string;
  path: string;
  sql: string[];
}

export interface EgressReport {
  cacheTtlMs: number;
  requests: RequestMeasure[];
  groups: Record<MeasureGroup, Totals>;
  total: Totals;
}

export interface ReplayOptions {
  detail: boolean;
  fetchAll: boolean;
}

export interface ScriptLogger {
  info(line: string): void;
  error(line: string): void;
}

interface RequestSpec {
  group: MeasureGroup;
  label: string;
  path: string;
  url: string;
}

interface ListShape {
  count: number;
  firstId: string | null;
  totalPages: number | null;
}

type QueryText = string | QueryConfig;

export class MeasureError extends Error {}

const DEFAULT_REPLAY: ReplayOptions = { detail: true, fetchAll: true };
const SQL_PREVIEW_CHARS = 120;
// DEFAULT_PAGE_SIZE của Library (library-query.ts, CR-029).
const LIBRARY_PAGE_SIZE = 10;
const FETCH_ALL_PAGE_SIZE = 100;
// Chặn cứng giống fetchAllSolutions phía web, phòng API trả trang đầy mãi.
const FETCH_ALL_MAX_PAGES = 1000;
const CACHE_FLAG = '--cache-ttl';
const USAGE = [
  'Cách dùng: pnpm --filter @aih/api run egress:measure -- [--cache-ttl <ms>] [--json]',
  '  --cache-ttl <ms>  TTL cache danh sách (mặc định 0 = tắt cache, chi phí mỗi request lạnh; 300000 = production)',
  '  --json            in kết quả dạng JSON để diff trước/sau',
  '  --help            in hướng dẫn này',
  'Cần biến môi trường DATABASE_URL trong shell (script không đọc file .env).',
].join('\n');
const MISSING_DB_MESSAGE = 'Thiếu biến môi trường DATABASE_URL. Đặt biến trong shell rồi chạy lại.';
const GROUP_LABELS: Record<MeasureGroup, string> = { library: 'Mở Library', detail: 'Chi tiết', fetchAll: 'Tải tất cả' };

// Đối chiếu từng URL với web (library-query.ts solutionsApiQueryString/libraryFacetParams, filter-counts.ts,
// picks-provider.tsx, use-tags.ts). Không import được vì các module kéo React nên là hằng số; web đổi thì sửa tại đây.
// `home=1` không đưa vào đây: sau CR-067 API nhận và bỏ qua tham số (web vẫn gửi), nên không đổi kết quả hay chi phí đọc.
const HOME_SCOPE = 'read=false&status=new%2Carchive';
const FACETS: ReadonlyArray<readonly [string, string]> = [
  ['techType', 'hybrid'], ['techType', 'software'],
  ['feasibility', 'feasible'], ['feasibility', 'pending'], ['feasibility', 'not_feasible'],
  ['scaleTier', 'small'], ['scaleTier', 'medium'], ['scaleTier', 'large'],
];

function sqlOf(text: QueryText): string {
  return typeof text === 'string' ? text : text.text;
}

/** Câu SQL như báo cáo ghi (đã gộp khoảng trắng và cắt 120 ký tự): so khớp với câu gốc phải đi qua hàm này. */
export function previewSql(sql: string): string {
  return sql.replace(/\s+/g, ' ').trim().slice(0, SQL_PREVIEW_CHARS);
}

async function meterQuery(run: Promise<QueryResult>, sql: string, log: QueryLog): Promise<QueryResult> {
  const result = await run;
  log.push({ sql: previewSql(sql), rows: result.rows.length, bytes: Buffer.byteLength(JSON.stringify(result.rows)) });
  return result;
}

/** Bọc pool để mọi truy vấn (kể cả client của transaction) ghi số hàng và byte vào `log`. */
export function meterPool(pool: Pool, log: QueryLog): Pool {
  const connect = async (): Promise<PoolClient> => {
    const client = await pool.connect();
    return {
      query: (text: QueryText, values?: unknown[]) => meterQuery(client.query(text, values), sqlOf(text), log),
      release: (error?: Error | boolean) => client.release(error),
    } as unknown as PoolClient;
  };
  return {
    query: (text: QueryText, values?: unknown[]) => meterQuery(pool.query(text, values), sqlOf(text), log),
    connect,
    end: () => pool.end(),
  } as unknown as Pool;
}

function libraryOpenSpecs(): RequestSpec[] {
  const list = (query: string): RequestSpec => ({
    group: 'library', label: 'Danh sách trang chủ', path: '/api/solutions', url: `/api/solutions?${query}`,
  });
  const facet = ([key, value]: readonly [string, string]): RequestSpec => ({
    group: 'library',
    label: `Đếm ${key}=${value}`,
    path: '/api/solutions',
    url: `/api/solutions?${key}=${value}&page=1&pageSize=1&${HOME_SCOPE}`,
  });
  const counter = (label: string, query: string): RequestSpec => ({
    group: 'library', label, path: '/api/solutions', url: `/api/solutions?${query}`,
  });
  return [
    list(`page=1&pageSize=${LIBRARY_PAGE_SIZE}&read=false&status=new`),
    ...FACETS.map(facet),
    counter('Tổng thanh công cụ', `page=1&pageSize=1&${HOME_SCOPE}`),
    counter('Tổng tab còn lại', 'page=1&pageSize=1&read=false&status=archive'),
    counter('Shortlist', 'shortlisted=true&pageSize=100'),
    counter('Đã thích', 'liked=true&pageSize=1'),
    counter('Đã đọc', 'read=true&pageSize=1'),
  ];
}

function tagSpecs(): RequestSpec[] {
  return [
    { group: 'library', label: 'Thẻ (không lọc)', path: '/api/tags', url: '/api/tags' },
    { group: 'library', label: 'Thẻ (trang chủ)', path: '/api/tags', url: `/api/tags?${HOME_SCOPE}` },
  ];
}

function fieldOf(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null) return undefined;
  return Reflect.get(value, key);
}

function listShape(body: unknown): ListShape {
  const data = fieldOf(body, 'data');
  const items: unknown[] = Array.isArray(data) ? data : [];
  const firstId = fieldOf(items[0], 'id');
  const totalPages = fieldOf(fieldOf(body, 'pagination'), 'totalPages');
  return {
    count: items.length,
    firstId: typeof firstId === 'string' ? firstId : null,
    totalPages: typeof totalPages === 'number' ? totalPages : null,
  };
}

function totalsOf(queries: QueryLog): Totals {
  let rows = 0;
  let bytes = 0;
  for (const query of queries) {
    rows += query.rows;
    bytes += query.bytes;
  }
  return { queries: queries.length, rows, bytes };
}

function accumulate(target: Totals, source: Totals): void {
  target.queries += source.queries;
  target.rows += source.rows;
  target.bytes += source.bytes;
}

async function measureRequest(
  app: FastifyInstance, log: QueryLog, spec: RequestSpec,
): Promise<{ measure: RequestMeasure; body: unknown }> {
  const start = log.length;
  const response = await app.inject({ method: 'GET', url: spec.url });
  if (response.statusCode >= 400) {
    throw new MeasureError(`Yêu cầu "${spec.label}" trả HTTP ${response.statusCode}.`);
  }
  const queries = log.slice(start);
  const body: unknown = response.json();
  const measure: RequestMeasure = {
    group: spec.group,
    label: spec.label,
    path: spec.path,
    ...totalsOf(queries),
    sql: queries.map((query) => query.sql),
  };
  return { measure, body };
}

function hasMorePages(shape: ListShape, page: number): boolean {
  if (shape.count === 0) return false;
  if (shape.count === FETCH_ALL_PAGE_SIZE) return true;
  return shape.totalPages !== null && page < shape.totalPages;
}

/** Gộp mọi trang thành một dòng báo cáo; đúng vòng lặp của fetchAllSolutions phía web. */
async function measureFetchAll(app: FastifyInstance, log: QueryLog): Promise<RequestMeasure> {
  const pages: RequestMeasure[] = [];
  for (let page = 1; page <= FETCH_ALL_MAX_PAGES; page += 1) {
    const spec: RequestSpec = {
      group: 'fetchAll',
      label: `Trang ${page}`,
      path: '/api/solutions',
      url: `/api/solutions?pageSize=${FETCH_ALL_PAGE_SIZE}&page=${page}`,
    };
    const { measure, body } = await measureRequest(app, log, spec);
    pages.push(measure);
    if (!hasMorePages(listShape(body), page)) break;
  }
  const total: Totals = { queries: 0, rows: 0, bytes: 0 };
  for (const page of pages) accumulate(total, page);
  return {
    group: 'fetchAll',
    label: `Tải tất cả (${pages.length} trang)`,
    path: '/api/solutions?pageSize=100&page=…',
    ...total,
    sql: pages.flatMap((page) => page.sql),
  };
}

/** Phát lại chuỗi request của một lần mở Library; mọi request là GET và tuần tự để số đo từng request không lẫn nhau. */
export async function replayLibraryOpen(
  app: FastifyInstance, log: QueryLog, options: ReplayOptions = DEFAULT_REPLAY,
): Promise<RequestMeasure[]> {
  const specs = [...libraryOpenSpecs(), ...tagSpecs()];
  const measures: RequestMeasure[] = [];
  let firstId: string | null = null;
  for (const [index, spec] of specs.entries()) {
    const { measure, body } = await measureRequest(app, log, spec);
    measures.push(measure);
    if (index === 0) firstId = listShape(body).firstId;
  }
  if (options.detail && firstId !== null) {
    const spec: RequestSpec = {
      group: 'detail',
      label: 'Chi tiết 1 bài (bài đầu trang)',
      path: '/api/solutions/:id',
      url: `/api/solutions/${encodeURIComponent(firstId)}`,
    };
    measures.push((await measureRequest(app, log, spec)).measure);
  }
  if (options.fetchAll) measures.push(await measureFetchAll(app, log));
  return measures;
}

export function buildReport(cacheTtlMs: number, requests: RequestMeasure[]): EgressReport {
  const groups: Record<MeasureGroup, Totals> = {
    library: { queries: 0, rows: 0, bytes: 0 },
    detail: { queries: 0, rows: 0, bytes: 0 },
    fetchAll: { queries: 0, rows: 0, bytes: 0 },
  };
  const total: Totals = { queries: 0, rows: 0, bytes: 0 };
  for (const request of requests) {
    accumulate(groups[request.group], request);
    accumulate(total, request);
  }
  return { cacheTtlMs, requests, groups, total };
}

export async function measureEgress(
  app: FastifyInstance, log: QueryLog, cacheTtlMs: number, options: ReplayOptions = DEFAULT_REPLAY,
): Promise<EgressReport> {
  return buildReport(cacheTtlMs, await replayLibraryOpen(app, log, options));
}

function formatCells(label: string, queries: string, rows: string, bytes: string): string {
  return `${label.padEnd(36)} ${queries.padStart(8)} ${rows.padStart(8)} ${bytes.padStart(12)}`;
}

function formatTotals(label: string, totals: Totals): string {
  return formatCells(label, String(totals.queries), String(totals.rows), String(totals.bytes));
}

export function formatReport(report: EgressReport): string[] {
  const cacheNote = report.cacheTtlMs === 0 ? ' (tắt cache: mỗi request đọc lại DB)' : '';
  const lines = [
    `Cache TTL: ${report.cacheTtlMs} ms${cacheNote}`,
    '',
    formatCells('Yêu cầu', 'Truy vấn', 'Hàng', 'Byte'),
  ];
  for (const request of report.requests) {
    lines.push(formatTotals(`[${GROUP_LABELS[request.group]}] ${request.label}`, request));
  }
  lines.push('');
  lines.push('Lưu ý: "Tải tất cả" thuộc Analytics/Portfolio (fetchAllSolutions), không thuộc lần mở Library; "Tổng cộng" gồm cả nhóm này.');
  lines.push('');
  for (const group of Object.keys(GROUP_LABELS) as MeasureGroup[]) {
    lines.push(formatTotals(`Tổng ${GROUP_LABELS[group]}`, report.groups[group]));
  }
  lines.push(formatTotals('Tổng cộng', report.total));
  return lines;
}

export interface MeasureOptions {
  cacheTtlMs: number;
  json: boolean;
}

export type ParsedMeasureArgs =
  | { kind: 'help' }
  | { kind: 'run'; options: MeasureOptions }
  | { kind: 'error'; message: string };

function parseCacheTtl(raw: string | undefined): number | null {
  if (raw === undefined || !/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

export function parseMeasureArgs(argv: readonly string[]): ParsedMeasureArgs {
  let cacheTtlMs = 0;
  let json = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? '';
    if (arg === '--') continue;
    if (arg === '--help' || arg === '-h') return { kind: 'help' };
    if (arg === '--json') {
      json = true;
      continue;
    }
    const inline = arg.startsWith(`${CACHE_FLAG}=`) ? arg.slice(CACHE_FLAG.length + 1) : undefined;
    if (arg !== CACHE_FLAG && inline === undefined) {
      return { kind: 'error', message: `Tham số không hợp lệ: ${arg}\n${USAGE}` };
    }
    const raw = inline ?? argv[index + 1];
    if (inline === undefined) index += 1;
    const ttl = parseCacheTtl(raw);
    if (ttl === null) return { kind: 'error', message: `${CACHE_FLAG} phải là số nguyên không âm (ms).` };
    cacheTtlMs = ttl;
  }
  return { kind: 'run', options: { cacheTtlMs, json } };
}

function describeFailure(error: unknown): string {
  if (error instanceof MeasureError) return error.message;
  const code = fieldOf(error, 'code');
  const detail = typeof code === 'string' ? ` (mã lỗi ${code})` : '';
  return `Đo thất bại${detail}. Kiểm tra DATABASE_URL và kết nối tới DB.`;
}

function openDefaultPool(connectionString: string): Pool {
  return new Pool({ connectionString });
}

export interface MeasureInput {
  argv: readonly string[];
  env: NodeJS.ProcessEnv;
  logger: ScriptLogger;
  openPool?: (connectionString: string) => Pool;
}

export async function runMeasureEgress(input: MeasureInput): Promise<number> {
  const parsed = parseMeasureArgs(input.argv);
  if (parsed.kind === 'help') {
    input.logger.info(USAGE);
    return 0;
  }
  if (parsed.kind === 'error') {
    input.logger.error(parsed.message);
    return 1;
  }
  const url = (input.env.DATABASE_URL ?? '').trim();
  if (url === '') {
    input.logger.error(MISSING_DB_MESSAGE);
    return 1;
  }
  const { cacheTtlMs, json } = parsed.options;
  const pool = (input.openPool ?? openDefaultPool)(url);
  try {
    const log: QueryLog = [];
    const app = await buildApp({ pool: meterPool(pool, log), solutionCache: { ttlMs: cacheTtlMs } });
    try {
      const report = await measureEgress(app, log, cacheTtlMs);
      const lines = json ? [JSON.stringify(report, null, 2)] : formatReport(report);
      for (const line of lines) input.logger.info(line);
    } finally {
      await app.close();
    }
    return 0;
  } catch (error) {
    input.logger.error(describeFailure(error));
    return 1;
  } finally {
    await pool.end();
  }
}

// Chỉ chạy khi file được gọi trực tiếp (tsx ...); test import module thì không chạy CLI.
const isEntry = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  const logger: ScriptLogger = {
    info: (line) => console.log(line),
    error: (line) => console.error(line),
  };
  void runMeasureEgress({ argv: process.argv.slice(2), env: process.env, logger })
    .then((code) => {
      process.exitCode = code;
    })
    .catch(() => {
      // Không in message: lỗi đóng pool có thể mang chuỗi kết nối.
      console.error('Đo thất bại khi đóng kết nối DB.');
      process.exitCode = 1;
    });
}
