import type { Pool } from 'pg';
import type { TagDefinitionDTO } from '@aih/contracts';
import { solutionTagLabels, type RawSolutionRow } from './list-query.ts';
import type { SolutionRowForSerialize } from './serialize.ts';
import { LIST_INDEX_SQL, TAG_LABELS_SQL } from './solution-columns.ts';

// Cache ảnh chụp đọc chỉ mục nhẹ của `ai_solutions` (LIST_INDEX_SQL) và `tag_definitions` theo instance
// (CR-063, CR-062). Mỗi môi trường một instance (render.yaml: plan free). Ghi ngoài API (SQL tay, instance
// khác) chỉ hiện sau tối đa TTL. Dòng trả ra dùng chung giữa các request nên bị đóng băng: code sửa dòng
// sẽ ném TypeError thay vì làm hỏng cache.

export type SolutionRow = RawSolutionRow & SolutionRowForSerialize;

/** Hàng chỉ mục nhẹ đúng `LIST_INDEX_COLUMNS`; hàng đầy đủ cho trang hiện tại đi qua `PAGE_ROWS_SQL`. */
export type IndexRow = RawSolutionRow;

export type SolutionCacheReason = 'cold' | 'ttl' | 'invalidated' | 'disabled';

export interface SolutionCacheLoadStats {
  rows: number;
  tagDefinitions: number;
  ms: number;
  reason: SolutionCacheReason;
}

export interface SolutionCacheSnapshot {
  rows: IndexRow[];
  /** Toàn bộ `tag_definitions` theo thứ tự `GET /api/tags`; `/api/tags` đếm từ đây, không đọc lại DB. */
  definitions: readonly TagDefinitionDTO[];
  /** Map không đóng băng được bằng Object.freeze; mỗi lượt tải dựng Map riêng nên các lượt không chia sẻ. */
  tagLabels: Map<string, string[]>;
  loadedAt: number;
}

export interface SolutionCacheOptions {
  /** `<= 0` tắt cache: mỗi lượt gọi đọc lại, không gộp. */
  ttlMs: number;
  now?: () => number;
  /** Lượt bay lâu hơn ngưỡng này không còn được gộp; request sau tạo lượt mới. */
  loadTimeoutMs?: number;
  onLoad?: (stats: SolutionCacheLoadStats) => void;
}

export interface SolutionCache {
  snapshot(): Promise<SolutionCacheSnapshot>;
  invalidate(): void;
}

interface Tables {
  solutions: IndexRow[];
  definitions: TagDefinitionDTO[];
}

interface Flight {
  startedAt: number;
  generation: number;
  promise: Promise<SolutionCacheSnapshot>;
}

interface CacheState {
  generation: number;
  invalidated: boolean;
  stored: SolutionCacheSnapshot | null;
  inflight: Flight | null;
}

interface CacheDeps {
  pool: Pool;
  ttlMs: number;
  now: () => number;
  loadTimeoutMs: number;
  onLoad?: (stats: SolutionCacheLoadStats) => void;
}

const DEFAULT_TTL_MS = 300_000;
const DEFAULT_LOAD_TIMEOUT_MS = 30_000;

/** Đọc chỉ mục nhẹ và nhãn thẻ song song; pha 1 không đọc cột nặng (CR-062). */
async function readTables(pool: Pool): Promise<Tables> {
  const [solutions, definitions] = await Promise.all([
    pool.query<IndexRow>(LIST_INDEX_SQL),
    pool.query<TagDefinitionDTO>(TAG_LABELS_SQL),
  ]);
  return { solutions: solutions.rows, definitions: definitions.rows };
}

/** Copy từng dòng rồi đóng băng: không đóng băng mảng/dòng gốc của pg (có thể là fixture của test). */
function freezeRows(rows: IndexRow[]): IndexRow[] {
  return Object.freeze(rows.map((row) => Object.freeze({ ...row }))) as IndexRow[];
}

function freezeDefinitions(definitions: TagDefinitionDTO[]): readonly TagDefinitionDTO[] {
  return Object.freeze(definitions.map((tag) => Object.freeze({ ...tag })));
}

/** Sắp theo id trước khi dựng nhãn để khi trùng khoá/alias, kết quả khớp đúng thứ tự tạo như `readTagGroups` cũ. */
function labelsById(definitions: TagDefinitionDTO[]): Map<string, string[]> {
  return solutionTagLabels([...definitions].sort((a, b) => a.id - b.id));
}

function reasonForLoad(state: CacheState, deps: CacheDeps): SolutionCacheReason {
  if (deps.ttlMs <= 0) return 'disabled';
  if (state.invalidated) return 'invalidated';
  return state.stored ? 'ttl' : 'cold';
}

/**
 * Chỉ lượt còn là bản ghi bay hiện tại và cùng thế hệ mới được lưu. Lượt đã bị vô hiệu hoặc bị bỏ
 * vì quá hạn vẫn trả kết quả cho người đã chờ, nhưng không ghi đè cache mới hơn.
 */
function settleFlight(
  state: CacheState, deps: CacheDeps, flight: Flight, tables: Tables, reason: SolutionCacheReason,
): SolutionCacheSnapshot {
  const loadedAt = deps.now();
  const snapshot: SolutionCacheSnapshot = {
    rows: freezeRows(tables.solutions),
    definitions: freezeDefinitions(tables.definitions),
    tagLabels: labelsById(tables.definitions),
    loadedAt,
  };
  deps.onLoad?.({ rows: snapshot.rows.length, tagDefinitions: tables.definitions.length, ms: loadedAt - flight.startedAt, reason });
  if (state.inflight === flight && flight.generation === state.generation) {
    state.stored = snapshot;
    state.inflight = null;
  }
  return snapshot;
}

function startFlight(state: CacheState, deps: CacheDeps): Promise<SolutionCacheSnapshot> {
  const reason = reasonForLoad(state, deps);
  state.invalidated = false;
  const flight: Flight = {
    startedAt: deps.now(),
    generation: state.generation,
    promise: readTables(deps.pool).then(
      (tables) => settleFlight(state, deps, flight, tables, reason),
      (error: unknown) => {
        // Lỗi không được lưu; chỉ gỡ con trỏ nếu vẫn là lượt này, tránh xoá lượt mới hơn.
        if (state.inflight === flight) state.inflight = null;
        throw error;
      },
    ),
  };
  if (deps.ttlMs > 0) state.inflight = flight;
  return flight.promise;
}

export function createSolutionCache(pool: Pool, options: SolutionCacheOptions): SolutionCache {
  const deps: CacheDeps = {
    pool,
    ttlMs: options.ttlMs,
    now: options.now ?? Date.now,
    loadTimeoutMs: options.loadTimeoutMs ?? DEFAULT_LOAD_TIMEOUT_MS,
    onLoad: options.onLoad,
  };
  const state: CacheState = { generation: 0, invalidated: false, stored: null, inflight: null };
  return {
    async snapshot() {
      if (deps.ttlMs <= 0) return startFlight(state, deps);
      if (state.stored && deps.now() - state.stored.loadedAt < deps.ttlMs) return state.stored;
      if (state.inflight && deps.now() - state.inflight.startedAt < deps.loadTimeoutMs) return state.inflight.promise;
      return startFlight(state, deps);
    },
    invalidate() {
      state.generation += 1;
      state.invalidated = true;
      state.stored = null;
      state.inflight = null;
    },
  };
}

/** Chuỗi số nguyên không âm (kể cả 0) là hợp lệ; mọi giá trị khác (rỗng, âm, thập phân, chữ) về mặc định. */
export function parseSolutionCacheTtl(raw: string | undefined): number {
  const text = raw?.trim() ?? '';
  if (!/^\d+$/.test(text)) return DEFAULT_TTL_MS;
  const value = Number(text);
  return Number.isSafeInteger(value) ? value : DEFAULT_TTL_MS;
}
