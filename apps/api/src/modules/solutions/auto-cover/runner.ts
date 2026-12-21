// Tác vụ nền tự lấy ảnh nguồn sau khi đồng bộ Solutions thành công (CR-069 giai đoạn 2).
// Chạy NGOÀI khóa sync và ngoài luồng trả kết quả: claim nguyên tử theo lượt (mốc thử cũ nhất,
// khoảng nghỉ24h), ngân sách8 nguồn/lượt,2 tải đồng thời, deadline8 giây; chỉ ghi URL khi tại
// lúc ghi Sheet vẫn thiếu ảnh và sources_json chưa đổi (re-check trong chính câu UPDATE).
import type { Pool } from 'pg';
import { fetchPageHtml, PER_SOURCE_TIMEOUT_MS, type Transport } from './fetch-page.ts';
import { extractCoverImageUrl } from './meta-image.ts';
import { normalizeSources } from './sources.ts';
import type { LookupAll } from './ssrf.ts';

export const AUTO_COVER_BUDGET = 8;
export const AUTO_COVER_CONCURRENCY = 2;
export const AUTO_COVER_RUN_DEADLINE_MS = 8_000;
// Khoảng nghỉ 24 giờ nằm trong CLAIM_SQL (`interval '24 hours'`) — nguồn sự thật duy nhất của SQL.

// Ảnh Sheet = bất kỳ chuỗi http(s) trong images_json (ingest đã validate; literal lỗi Sheet
// không khớp nên bài cũ vẫn được xét). Dùng trong cả claim lẫn re-check khi ghi.
const NO_SHEET_IMAGE = `NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(
  CASE WHEN jsonb_typeof(images_json) = 'array' THEN images_json ELSE '[]'::jsonb END
) AS image WHERE image ~* '^https?://')`;

/** Claim1 bài: đặt mốc thử NGAY để lượt khác không thử dồn, reset cursor khi nguồn đổi. */
const CLAIM_SQL = `UPDATE ai_solutions SET
  auto_cover_attempted_at = $1,
  auto_cover_sources_key = md5(sources_json::text),
  auto_cover_cursor = CASE WHEN auto_cover_sources_key = md5(sources_json::text)
    THEN COALESCE(auto_cover_cursor, 0) ELSE 0 END
WHERE id = (
  SELECT id FROM ai_solutions
  WHERE is_archived = FALSE
    AND auto_cover_url IS NULL
    AND (auto_cover_attempted_at IS NULL OR auto_cover_attempted_at <= ($1::timestamptz - interval '24 hours'))
    AND jsonb_typeof(sources_json) = 'array' AND jsonb_array_length(sources_json) > 0
    AND ${NO_SHEET_IMAGE}
  ORDER BY auto_cover_attempted_at ASC NULLS FIRST, added_date ASC, id ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
RETURNING id, sources_json, auto_cover_cursor, auto_cover_attempted_at`;

// Re-check: Sheet vẫn thiếu ảnh, nguồn chưa đổi (fingerprint khớp md5 hiện tại) và lượt này
// chưa bị claim khác thay thế (mốc thử trùng giá trị đã đọc).
const WRITE_URL_SQL = `UPDATE ai_solutions SET auto_cover_url = $2
WHERE id = $1 AND auto_cover_url IS NULL
  AND auto_cover_attempted_at = $3
  AND auto_cover_sources_key = md5(sources_json::text)
  AND ${NO_SHEET_IMAGE}
RETURNING id`;

const WRITE_CURSOR_SQL = `UPDATE ai_solutions SET auto_cover_cursor = $2
WHERE id = $1 AND auto_cover_attempted_at = $3
  AND auto_cover_sources_key = md5(sources_json::text)
RETURNING id`;

const WARNINGS_SQL = 'UPDATE sync_logs SET auto_cover_warnings = auto_cover_warnings + $2 WHERE id = $1';

export interface AutoCoverDeps {
  pool: Pool;
  /** Gọi sau khi một URL mới đã ghi xong — dùng để `solutionCache.invalidate()`. */
  onImageWritten?: () => void;
  /** Lỗi KHÔNG mong đợi (DB hỏng...); lỗi nguồn dự kiến chỉ tăng bộ đếm cảnh báo. */
  onError?: (error: unknown) => void;
  transport?: Transport;
  lookupAll?: LookupAll;
  now?: () => number;
  /** Số lần thử nguồn tối đa cho một lượt. */
  budget?: number;
  concurrency?: number;
  runDeadlineMs?: number;
  perSourceTimeoutMs?: number;
}

export interface AutoCoverSummary {
  claimed: number;
  fetches: number;
  written: number;
  warnings: number;
}

export interface AutoCoverRunner {
  /** Chạy nền một lượt; không ném ra ngoài (lỗi chỉ qua `onError` của deps). */
  run(syncId: number): Promise<AutoCoverSummary>;
}

interface ClaimedSolution {
  id: string;
  sources_json: unknown;
  auto_cover_cursor: number | string | null;
  auto_cover_attempted_at: Date;
}

interface RunState {
  deps: AutoCoverDeps;
  deadline: number;
  budget: number;
  summary: AutoCoverSummary;
  noMoreClaims: boolean;
}

const EMPTY_SUMMARY: AutoCoverSummary = { claimed: 0, fetches: 0, written: 0, warnings: 0 };

function hasTime(state: RunState, now: () => number): boolean {
  return state.budget >= 1 && now() < state.deadline;
}

async function claimNext(state: RunState): Promise<ClaimedSolution | null> {
  const now = state.deps.now ?? Date.now;
  const attemptedAt = new Date(now());
  const result = await state.deps.pool.query<ClaimedSolution>(CLAIM_SQL, [attemptedAt]);
  return result.rows[0] ?? null;
}

async function writeUrl(state: RunState, claim: ClaimedSolution, url: string): Promise<boolean> {
  const result = await state.deps.pool.query(WRITE_URL_SQL, [claim.id, url, claim.auto_cover_attempted_at]);
  return (result.rowCount ?? 0) > 0;
}

async function writeCursor(state: RunState, claim: ClaimedSolution, cursor: number): Promise<void> {
  await state.deps.pool.query(WRITE_CURSOR_SQL, [claim.id, cursor, claim.auto_cover_attempted_at]);
}

/** Tải một trang nguồn và trích ảnh; mọi lỗi nguồn (chặn/404/timeout...) thành `null` + cảnh báo. */
async function findCoverImage(state: RunState, pageUrl: string, timeoutMs: number): Promise<string | null> {
  const { deps } = state;
  try {
    const page = await fetchPageHtml(pageUrl, {
      transport: deps.transport,
      lookupAll: deps.lookupAll,
      timeoutMs,
    });
    return extractCoverImageUrl(page.html, page.finalUrl);
  } catch {
    return null;
  }
}

/**
 * Thử các nguồn còn lại của một bài đã claim. Trả về `true` nếu đã xử lý xong bài này
 * (có ảnh hoặc trạng thái bài đã đổi → không thử tiếp).
 */
async function attemptSolution(state: RunState, claim: ClaimedSolution): Promise<number> {
  const now = state.deps.now ?? Date.now;
  const sources = normalizeSources(claim.sources_json);
  const stored = Number(claim.auto_cover_cursor ?? 0);
  const start = stored > 0 && stored < sources.length ? stored : 0;
  let used = 0;
  for (let index = start; index < sources.length; index += 1) {
    const source = sources[index];
    if (!source) break;
    if (now() >= state.deadline) break;
    if (used > 0) {
      if (state.budget < 1) break;
      state.budget -= 1;
    }
    used += 1;
    state.summary.fetches += 1;
    const timeoutMs = Math.min(state.deps.perSourceTimeoutMs ?? PER_SOURCE_TIMEOUT_MS, state.deadline - now());
    const image = await findCoverImage(state, source.url, timeoutMs);
    if (image) {
      const written = await writeUrl(state, claim, image);
      if (written) {
        state.summary.written += 1;
        state.deps.onImageWritten?.();
      }
      return used;
    }
    state.summary.warnings += 1;
  }
  if (used === 0) return 0;
  // Thử hết danh sách → lượt sau bắt đầu lại; chưa hết → giữ vị trí để tiếp tục phần chưa thử.
  const nextCursor = start + used >= sources.length ? 0 : start + used;
  await writeCursor(state, claim, nextCursor);
  return used;
}

async function attemptOne(state: RunState): Promise<void> {
  let claim: ClaimedSolution | null;
  try {
    claim = await claimNext(state);
  } catch (error) {
    // Lỗi DB khi claim: dừng nhận việc cho lượt này, KHÔNG hoàn ngân sách để tránh retry dồn dập.
    state.noMoreClaims = true;
    state.deps.onError?.(error);
    return;
  }
  if (!claim) {
    state.noMoreClaims = true;
    return;
  }
  state.summary.claimed += 1;
  const usedBefore = state.summary.fetches;
  try {
    const used = await attemptSolution(state, claim);
    if (used === 0 && state.summary.fetches === usedBefore) {
      // Claim nhưng chưa thử được lượt nào (hết giờ/duyệt hết nguồn rác): hoàn suất ngân sách.
      state.budget += 1;
    }
  } catch (error) {
    state.deps.onError?.(error);
    if (state.summary.fetches === usedBefore) state.budget += 1;
  }
}

/**
 * Một lượt nền hữu hạn. Trả summary để log; không ném lỗi (lỗi bất ngờ chỉ qua `onError`),
 * nên caller `void runner.run()` không cần catch.
 */
export async function runAutoCover(deps: AutoCoverDeps, syncId: number): Promise<AutoCoverSummary> {
  const now = deps.now ?? Date.now;
  const state: RunState = {
    deps,
    deadline: now() + (deps.runDeadlineMs ?? AUTO_COVER_RUN_DEADLINE_MS),
    budget: deps.budget ?? AUTO_COVER_BUDGET,
    summary: { ...EMPTY_SUMMARY },
    noMoreClaims: false,
  };
  const concurrency = Math.max(1, deps.concurrency ?? AUTO_COVER_CONCURRENCY);
  const inFlight = new Set<Promise<void>>();
  const pump = (): void => {
    while (!state.noMoreClaims && inFlight.size < concurrency && hasTime(state, now)) {
      // Giữ chỗ ngân sách đồng bộ trước khi claim để hai worker không cùng tiêu một suất.
      state.budget -= 1;
      const task = attemptOne(state).finally(() => {
        inFlight.delete(task);
        pump();
      });
      inFlight.add(task);
    }
  };
  pump();
  while (inFlight.size > 0) await Promise.all([...inFlight]);

  if (state.summary.warnings > 0) {
    try {
      await deps.pool.query(WARNINGS_SQL, [syncId, state.summary.warnings]);
    } catch (error) {
      deps.onError?.(error);
    }
  }
  return state.summary;
}

/** Runner mặc định cho production: pool thật, transport mặc định, không awaited bởi route. */
export function createAutoCoverRunner(deps: AutoCoverDeps): AutoCoverRunner {
  return {
    async run(syncId: number): Promise<AutoCoverSummary> {
      try {
        return await runAutoCover(deps, syncId);
      } catch (error) {
        deps.onError?.(error);
        return { ...EMPTY_SUMMARY };
      }
    },
  };
}
