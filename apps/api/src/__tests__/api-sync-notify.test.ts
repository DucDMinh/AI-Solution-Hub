// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import { SHEET_COLUMNS } from '@aih/core';
import { buildApp } from '../app.ts';
import type { Notifier } from '../modules/notifications/config.ts';
import { dispatchPending, enqueueNewSolutions } from '../modules/notifications/outbox.ts';
import type { BotResult as SendResult } from '../modules/notifications/telegram-bot.ts';
import { runSync } from '../modules/sync/service.ts';
import type { SheetsClient } from '../modules/sync/sheets-client.ts';
import { createMockPool, emptyResult, rowsResult, type QueryCall } from './mock-pool.ts';

const HEADER = [...SHEET_COLUMNS];

// Chặn mọi fetch thật: nếu guard ở route hỏng, test thất bại thay vì gọi api.telegram.org bằng token giả.
let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchSpy = vi.fn(() => Promise.reject(new Error('fetch bị chặn trong test')));
  vi.stubGlobal('fetch', fetchSpy);
});
afterEach(() => {
  vi.unstubAllGlobals();
});
const WEB_BASE_URL = 'https://aihub.ntasolution.vn';
const CLAIM_TOKEN = '2026-12-15 08:00:00.123456+00';

interface ClaimRow {
  id: number;
  chat_id: string;
  solution_id: string;
  title: string;
  domain_label: string;
  claim_token: string;
}

interface SentCall {
  chatId: string;
  text: string;
  timeoutMs: number;
}

type Responder = (call: SentCall, index: number) => SendResult | Promise<SendResult>;

function sheetRow(id: string, title = 'T', fields: { domain?: string } = {}): string[] {
  const values: Record<string, string> = {
    id, title, domain: fields.domain ?? 'Nông nghiệp', techType: 'software', status: 'archive', addedDate: '2026-12-01',
    location: 'Huế', summary: 'S', software: 'AI', reason: 'R', impact: 'I', operationDetails: 'O',
    updatedAt: '2026-12-01 09:30',
  };
  return SHEET_COLUMNS.map((column) => values[column] ?? '');
}

function claimRow(id: number, solutionId: string): ClaimRow {
  return { id, chat_id: '101', solution_id: solutionId, title: `Bài ${solutionId}`, domain_label: 'Nông nghiệp', claim_token: CLAIM_TOKEN };
}

interface Options {
  rows?: unknown[][] | Error;
  running?: boolean;
  existing?: Array<{ id: string; is_archived: boolean }>;
  notifier?: Notifier;
  claimRows?: ClaimRow[];
  enqueueFails?: boolean;
  finishFails?: boolean;
  respond?: Responder;
  cronToken?: string;
  cronHeader?: string;
  path?: string;
}

function fakeNotifier(respond: Responder = () => ({ status: 'sent' })): { notifier: Notifier; sent: SentCall[] } {
  const sent: SentCall[] = [];
  const client: Notifier['client'] = {
    async sendMessage(chatId, text, timeoutMs) {
      const call = { chatId, text, timeoutMs };
      sent.push(call);
      return respond(call, sent.length - 1);
    },
  };
  return { notifier: { client, webBaseUrl: WEB_BASE_URL }, sent };
}

function sheetsFrom(rows: unknown[][] | Error | undefined): SheetsClient {
  return {
    async readRows() {
      if (rows instanceof Error) throw rows;
      return rows ?? [];
    },
  };
}

/** Pool giả có trạng thái: `running` bật khi tạo sync_logs, tắt khi finishRun (như DB thật). */
function statefulHandler(options: Options): (sql: string, params: unknown[]) => ReturnType<typeof emptyResult> {
  let running = options.running ?? false;
  return (sql, params) => {
    if (sql.includes("WHERE status = 'running' LIMIT 1")) return rowsResult(running ? [{ id: 1 }] : []);
    if (sql.startsWith('INSERT INTO sync_logs')) {
      running = true;
      return rowsResult([{ id: 5 }]);
    }
    if (sql.startsWith('UPDATE sync_logs SET status = $2')) {
      if (options.finishFails) throw new Error('finish down');
      running = false;
      return emptyResult();
    }
    // Phải đứng trước nhánh FOR UPDATE: câu claim của thông báo cũng chứa chuỗi đó.
    if (sql.includes('WITH invalid')) return rowsResult((params[0] as number[]).map((id) => ({ id })));
    if (sql.includes('WITH claimed')) {
      const excluded = new Set((params[0] as string[] | undefined) ?? []);
      return rowsResult((options.claimRows ?? []).filter((row) => !excluded.has(row.chat_id)));
    }
    if (sql.includes('FOR UPDATE') && sql.includes('sync_logs')) return rowsResult([{ status: 'running' }]);
    if (sql.startsWith('SELECT id, is_archived')) {
      return rowsResult(options.existing ?? [{ id: 'old', is_archived: false }, { id: 'back', is_archived: true }]);
    }
    if (options.enqueueFails && sql.includes('INSERT INTO telegram_deliveries')) {
      throw new Error('relation "telegram_deliveries" does not exist');
    }
    return emptyResult();
  };
}

async function runSyncApp(options: Options, notifierOverride?: Notifier | null) {
  const { pool, calls } = createMockPool(statefulHandler(options));
  const notifier = notifierOverride === undefined ? options.notifier : (notifierOverride ?? undefined);
  const app = await buildApp({
    pool,
    sheetsClient: sheetsFrom(options.rows ?? [HEADER]),
    notifier,
    syncCronToken: options.cronToken,
  });
  const response = await app.inject({
    method: 'POST',
    url: options.path ?? '/api/sync',
    headers: options.cronHeader ? { 'x-sync-token': options.cronHeader } : undefined,
  });
  await app.close();
  return { response, calls };
}

interface NotifyLog {
  message: string;
  level: 'warn' | 'error';
}

/** Gọi runSync trực tiếp để đọc đúng kênh log: lỗi thông báo không được rơi vào onError của đồng bộ. */
async function runSyncWithNotifyLog(options: Options) {
  const { pool, calls } = createMockPool(statefulHandler(options));
  const errors: unknown[] = [];
  const notifyLogs: NotifyLog[] = [];
  const result = await runSync(
    pool,
    sheetsFrom(options.rows ?? [HEADER]),
    (error) => { errors.push(error); },
    null,
    'manual',
    {
      notifier: options.notifier ?? fakeNotifier().notifier,
      onNotifyError: (message, level) => { notifyLogs.push({ message, level }); },
    },
  );
  return { result, errors, notifyLogs, calls };
}

function indexOfSql(calls: QueryCall[], predicate: (sql: string) => boolean): number {
  return calls.findIndex((call) => predicate(call.sql));
}

function finishParams(calls: QueryCall[]): unknown[] | undefined {
  return calls.find((call) => call.sql.startsWith('UPDATE sync_logs SET status = $2'))?.params;
}

function enqueueCalls(calls: QueryCall[]): QueryCall[] {
  return calls.filter((call) => call.sql.includes('INSERT INTO telegram_deliveries'));
}

describe('POST /api/sync: thông báo Telegram (mock)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('bài mới được enqueue đúng id theo thứ tự sheet, trong transaction trước COMMIT, gửi sau khi finishRun', async () => {
    const { notifier, sent } = fakeNotifier();
    const { response, calls } = await runSyncApp({
      notifier,
      rows: [HEADER, sheetRow('old'), sheetRow('fresh-b'), sheetRow('back'), sheetRow('fresh-a')],
      claimRows: [claimRow(1, 'fresh-b')],
    });

    expect(response.json().data).toMatchObject({ status: 'success', newAdded: 2 });
    const enqueue = enqueueCalls(calls);
    expect(enqueue).toHaveLength(1);
    expect(enqueue[0]?.params).toEqual([['fresh-b', 'fresh-a'], 5]);

    const savepointAt = indexOfSql(calls, (sql) => sql === 'SAVEPOINT notify_enqueue');
    const enqueueAt = indexOfSql(calls, (sql) => sql.includes('INSERT INTO telegram_deliveries'));
    // COMMIT đầu tiên là của claimRun; cần COMMIT của transaction ghi Solutions (sau enqueue).
    const commitAt = calls.findIndex((call, index) => index > enqueueAt && call.sql === 'COMMIT');
    const finishAt = indexOfSql(calls, (sql) => sql.startsWith('UPDATE sync_logs SET status = $2'));
    const claimAt = indexOfSql(calls, (sql) => sql.includes('WITH claimed'));
    expect(savepointAt).toBeGreaterThan(-1);
    expect(enqueueAt).toBeGreaterThan(savepointAt);
    expect(commitAt).toBeGreaterThan(enqueueAt);
    expect(finishAt).toBeGreaterThan(commitAt);
    expect(claimAt).toBeGreaterThan(finishAt);
    expect(sent).toHaveLength(1);
  });

  it('bài cập nhật, bài khôi phục hoặc DB trống thì không enqueue dù có notifier', async () => {
    const { notifier } = fakeNotifier();
    const updateOnly = await runSyncApp({
      notifier,
      rows: [HEADER, sheetRow('old'), sheetRow('back')],
    });
    expect(enqueueCalls(updateOnly.calls)).toHaveLength(0);

    const emptyDb = await runSyncApp({
      notifier,
      rows: [HEADER, sheetRow('fresh')],
      existing: [],
    });
    expect(emptyDb.response.json().data).toMatchObject({ status: 'success', newAdded: 1 });
    expect(enqueueCalls(emptyDb.calls)).toHaveLength(0);
    expect(indexOfSql(emptyDb.calls, (sql) => sql.includes('SAVEPOINT'))).toBe(-1);
  });

  it('không có notifier thì không chạm telegram_deliveries và không gọi claim', async () => {
    const { response, calls } = await runSyncApp({
      rows: [HEADER, sheetRow('old'), sheetRow('fresh')],
      claimRows: [claimRow(1, 'fresh')],
    }, null);

    expect(response.json().data).toMatchObject({ status: 'success', newAdded: 1 });
    expect(calls.some((call) => call.sql.includes('telegram_deliveries'))).toBe(false);
    expect(calls.some((call) => call.sql.includes('SAVEPOINT'))).toBe(false);
  });

  it('enqueue lỗi: response và tham số finishRun y như không có thông báo, dữ liệu vẫn commit', async () => {
    const rows = [HEADER, sheetRow('old'), sheetRow('fresh')];
    const baseline = await runSyncApp({ rows }, null);
    const { notifier } = fakeNotifier();
    const failing = await runSyncApp({ rows, notifier, enqueueFails: true });

    expect(failing.response.statusCode).toBe(200);
    expect(failing.response.json()).toEqual(baseline.response.json());
    expect(finishParams(failing.calls)).toEqual(finishParams(baseline.calls));
    const sql = failing.calls.map((call) => call.sql);
    expect(sql).toContain('ROLLBACK TO SAVEPOINT notify_enqueue');
    expect(sql.filter((query) => query === 'COMMIT')).toHaveLength(2);
    expect(failing.calls.filter((call) => call.sql.startsWith('INSERT INTO ai_solutions'))).toHaveLength(2);
  });

  it.each([
    ['Telegram trả lỗi', (): SendResult => ({ status: 'failed', message: 'Telegram HTTP 400' })],
    ['Telegram timeout', (): SendResult => ({ status: 'timeout' })],
    ['Telegram ném lỗi', (): never => { throw new Error('boom'); }],
  ])('%s: response và tham số finishRun y như không có thông báo', async (_label, respond) => {
    const rows = [HEADER, sheetRow('fresh')];
    const baseline = await runSyncApp({ rows }, null);
    const { notifier } = fakeNotifier(respond as Responder);
    const failing = await runSyncApp({ rows, notifier, claimRows: [claimRow(1, 'fresh')] });

    expect(failing.response.statusCode).toBe(200);
    expect(failing.response.json()).toEqual(baseline.response.json());
    expect(finishParams(failing.calls)).toEqual(finishParams(baseline.calls));
  });

  it('đợt không có bài mới vẫn gửi phần tồn từ đợt trước', async () => {
    const { notifier, sent } = fakeNotifier();
    const { response } = await runSyncApp({
      notifier,
      rows: [HEADER, sheetRow('old')],
      claimRows: [claimRow(1, 'pending-1')],
    });

    expect(response.json().data).toMatchObject({ status: 'success', newAdded: 0 });
    expect(sent).toHaveLength(1);
  });

  it('Solutions thất bại vẫn gửi phần tồn và trả status failed', async () => {
    const { notifier, sent } = fakeNotifier();
    const { response } = await runSyncApp({
      notifier,
      rows: new Error('sheet down'),
      claimRows: [claimRow(1, 'pending-1')],
    });

    expect(response.json().data).toMatchObject({ status: 'failed' });
    expect(sent).toHaveLength(1);
  });

  it('finishRun lỗi thì không gửi gì', async () => {
    const { notifier, sent } = fakeNotifier();
    const { response, calls } = await runSyncApp({
      notifier,
      rows: [HEADER, sheetRow('fresh')],
      claimRows: [claimRow(1, 'fresh')],
      finishFails: true,
    });

    expect(response.statusCode).toBe(200);
    expect(calls.some((call) => call.sql.includes('WITH claimed'))).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it('lượt bị 409 SYNC_RUNNING không enqueue, không gửi', async () => {
    const { notifier, sent } = fakeNotifier();
    const { response, calls } = await runSyncApp({
      notifier,
      running: true,
      rows: [HEADER, sheetRow('fresh')],
      claimRows: [claimRow(1, 'fresh')],
    });

    expect(response.statusCode).toBe(409);
    expect(response.json().error?.code).toBe('SYNC_RUNNING');
    expect(calls.some((call) => call.sql.includes('telegram_deliveries'))).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it('POST /api/sync/cron: cùng luồng, trigger cron, enqueue và gửi giống route thủ công', async () => {
    const { notifier, sent } = fakeNotifier();
    const { response, calls } = await runSyncApp({
      notifier,
      path: '/api/sync/cron',
      cronToken: 'cron-secret',
      cronHeader: 'cron-secret',
      rows: [HEADER, sheetRow('old'), sheetRow('fresh')],
      claimRows: [claimRow(1, 'fresh')],
    });

    expect(response.statusCode).toBe(200);
    const insertLog = calls.find((call) => call.sql.startsWith('INSERT INTO sync_logs'));
    expect(insertLog?.params[0]).toBe('cron');
    expect(enqueueCalls(calls)).toHaveLength(1);
    expect(sent).toHaveLength(1);
  });

  it('POST /api/sync/cron sai token thì không đụng tới sync, không enqueue, không gửi', async () => {
    const { notifier, sent } = fakeNotifier();
    const { response, calls } = await runSyncApp({
      notifier,
      path: '/api/sync/cron',
      cronToken: 'cron-secret',
      cronHeader: 'wrong',
      rows: [HEADER, sheetRow('fresh')],
      claimRows: [claimRow(1, 'fresh')],
    });

    expect(response.statusCode).toBe(403);
    expect(response.json().error?.code).toBe('SYNC_CRON_FORBIDDEN');
    expect(calls.some((call) => call.sql.startsWith('INSERT INTO sync_logs'))).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it('G6: POST thứ hai trong lúc đang gửi không bị 409 vì dispatch chạy sau khi nhả khóa', async () => {
    let releaseFirstSend: () => void = () => undefined;
    const holdFirstSend = new Promise<void>((resolve) => {
      releaseFirstSend = resolve;
    });
    let markFirstSendStarted: () => void = () => undefined;
    const firstSendStarted = new Promise<void>((resolve) => {
      markFirstSendStarted = resolve;
    });
    const respond: Responder = async (_call, index) => {
      if (index === 0) {
        markFirstSendStarted();
        await holdFirstSend;
      }
      return { status: 'sent' };
    };
    const { notifier } = fakeNotifier(respond);
    const { pool } = createMockPool(statefulHandler({ claimRows: [claimRow(1, 'fresh')] }));
    const app = await buildApp({
      pool,
      sheetsClient: sheetsFrom([HEADER, sheetRow('fresh')]),
      notifier,
    });

    const firstRequest = app.inject({ method: 'POST', url: '/api/sync' });
    await firstSendStarted;
    const secondResponse = await app.inject({ method: 'POST', url: '/api/sync' });
    expect(secondResponse.statusCode).toBe(200);
    expect(secondResponse.json().data).toMatchObject({ status: 'success' });

    releaseFirstSend();
    const firstResponse = await firstRequest;
    expect(firstResponse.statusCode).toBe(200);
    await app.close();
  });

  it('route không inject notifier thì không đọc env Telegram (test không gọi Telegram thật)', async () => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '123:fake');
    vi.stubEnv('WEB_BASE_URL', WEB_BASE_URL);
    const { response, calls } = await runSyncApp({
      rows: [HEADER, sheetRow('fresh')],
      claimRows: [claimRow(1, 'fresh')],
    }, null);

    expect(response.statusCode).toBe(200);
    expect(calls.some((call) => call.sql.includes('telegram_deliveries'))).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('thông báo lỗi (429, ghi hàng chờ) đi qua nhãn riêng của thông báo, không qua onError của đồng bộ', async () => {
    const { notifier } = fakeNotifier(() => ({ status: 'rate_limited', retryAfterSeconds: 31 }));
    const { result, errors, notifyLogs } = await runSyncWithNotifyLog({
      notifier,
      rows: [HEADER, sheetRow('fresh')],
      claimRows: [claimRow(1, 'fresh')],
    });

    expect(result.status).toBe('success');
    expect(errors).toHaveLength(0);
    expect(notifyLogs).toHaveLength(1);
    expect(notifyLogs[0]).toMatchObject({ level: 'warn' });
    expect(notifyLogs[0]?.message).toContain('HTTP 429');
  });

  it('ghi hàng chờ thông báo lỗi: log mức error qua nhãn thông báo, đợt đồng bộ vẫn success', async () => {
    const { notifier } = fakeNotifier();
    const { result, errors, notifyLogs } = await runSyncWithNotifyLog({
      notifier,
      enqueueFails: true,
      rows: [HEADER, sheetRow('fresh')],
    });

    expect(result.status).toBe('success');
    expect(errors).toHaveLength(0);
    expect(notifyLogs).toEqual([{ level: 'error', message: expect.stringContaining('Ghi hàng chờ thông báo') }]);
  });
});

// ── Gate Postgres thật (CR-060 phase-2) ───────────────────────────────────────
// Chỉ chạy khi đặt NOTIFY_GATE_DATABASE_URL trỏ tới DB TẠM trên localhost (đã áp migration 0001–0009).
// Không dùng DATABASE_URL: biến đó có thể đang trỏ staging/prod trong shell của người chạy.
const GATE_URL = process.env.NOTIFY_GATE_DATABASE_URL ?? '';

function assertLocalGateUrl(url: string): void {
  const host = new URL(url).hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') {
    throw new Error('NOTIFY_GATE_DATABASE_URL phải trỏ localhost/127.0.0.1 (DB tạm), không chạy gate trên host khác.');
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function recordingNotifier(delayMs = 0): { notifier: Notifier; texts: string[] } {
  const texts: string[] = [];
  const client: Notifier['client'] = {
    async sendMessage(_chatId, text) {
      if (delayMs > 0) await sleep(delayMs);
      texts.push(text);
      return { status: 'sent' };
    },
  };
  return { notifier: { client, webBaseUrl: WEB_BASE_URL }, texts };
}

async function insertSolution(pool: Pool, id: string, title: string, archived = false): Promise<void> {
  await pool.query(
    `INSERT INTO ai_solutions (id, title, domain, tech_type, status, added_date, location, summary, software, reason, impact,
       operation_details, is_archived)
     VALUES ($1, $2, 'nong-nghiep', 'software', 'archive', '2026-12-01', 'Huế', 'S', 'AI', 'R', 'I', 'O', $3)`,
    [id, title, archived],
  );
}

async function enqueueOn(pool: Pool, ids: string[]): Promise<void> {
  const client = await pool.connect();
  try {
    await enqueueNewSolutions(client, ids, 1);
  } finally {
    client.release();
  }
}

describe.skipIf(GATE_URL === '')('gate Postgres thật: thông báo Telegram', () => {
  let pool: Pool;

  const syncRows = (...ids: string[]): unknown[][] => [HEADER, ...ids.map((id) => sheetRow(id, `Bài ${id}`))];

  async function syncOnce(rows: unknown[][], notifier: Notifier) {
    const app = await buildApp({ pool, sheetsClient: sheetsFrom(rows), notifier });
    const response = await app.inject({ method: 'POST', url: '/api/sync' });
    await app.close();
    return response;
  }

  async function count(sql: string, params: unknown[] = []): Promise<number> {
    const result = await pool.query<{ n: string }>(sql, params);
    return Number(result.rows[0]?.n ?? 0);
  }

  beforeAll(() => {
    assertLocalGateUrl(GATE_URL);
    pool = new Pool({ connectionString: GATE_URL });
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE telegram_subscribers, ai_solutions, sync_logs, tag_definitions RESTART IDENTITY CASCADE');
    await pool.query('INSERT INTO telegram_subscribers (chat_id) VALUES (101)');
  });

  afterAll(async () => {
    // Dọn dữ liệu để file gate chạy sau không thấy lĩnh vực hay người đăng ký còn sót.
    await pool.query('TRUNCATE telegram_subscribers, telegram_deliveries, ai_solutions, sync_logs, tag_definitions RESTART IDENTITY CASCADE');
    await pool.end();
  });

  it('POST /api/sync thật: DB trống không gửi, lượt sau chỉ gửi bài mới, nhãn lĩnh vực rơi về slug khi display_label rỗng', async () => {
    const first = recordingNotifier();
    expect((await syncOnce(syncRows('a1'), first.notifier)).json().data).toMatchObject({ status: 'success' });
    expect(first.texts).toHaveLength(0);
    expect(await count('SELECT COUNT(*) AS n FROM telegram_deliveries')).toBe(0);

    await pool.query("UPDATE tag_definitions SET display_label = '' WHERE slug = 'nong-nghiep'");
    const second = recordingNotifier();
    const response = await syncOnce(syncRows('a1', 'b1'), second.notifier);
    expect(response.json().data).toMatchObject({ status: 'success', newAdded: 1 });

    expect(second.texts).toHaveLength(1);
    expect(second.texts[0]).toContain('Bài b1');
    expect(second.texts[0]).toContain('Lĩnh vực: nong-nghiep');
    expect(second.texts[0]).toContain(`${WEB_BASE_URL}/solutions/b1`);
    expect(second.texts[0]).not.toContain('/solutions/a1');
    expect(await count("SELECT COUNT(*) AS n FROM ai_solutions WHERE id = 'b1' AND notified_at IS NOT NULL")).toBe(1);
    expect(await count("SELECT COUNT(*) AS n FROM ai_solutions WHERE id = 'a1' AND notified_at IS NULL")).toBe(1);
  });

  it('hai dispatchPending đồng thời không gửi trùng bài nào', async () => {
    const longTitle = 'A'.repeat(1500);
    const ids = ['g-1', 'g-2', 'g-3', 'g-4', 'g-5', 'g-6'];
    for (const id of ids) await insertSolution(pool, id, `${longTitle}${id}`);
    await enqueueOn(pool, ids);

    const slow = recordingNotifier(20);
    await Promise.all([
      dispatchPending(pool, slow.notifier, () => undefined),
      dispatchPending(pool, slow.notifier, () => undefined),
    ]);

    const allText = slow.texts.join('\n');
    for (const id of ids) {
      expect(allText.split(`/solutions/${id}`).length - 1).toBe(1);
    }
    expect(await count("SELECT COUNT(*) AS n FROM telegram_deliveries WHERE state = 'sent'")).toBe(ids.length);
  });

  it('skip chat đã /stop và bài archive sau claim nhưng trước khi worker gửi', async () => {
    await pool.query('INSERT INTO telegram_subscribers (chat_id) SELECT generate_series(102, 107)');
    await insertSolution(pool, 'before-stop', 'Chờ gửi');
    await insertSolution(pool, 'before-archive', 'Sắp archive');
    await pool.query(`
      INSERT INTO telegram_deliveries (chat_id, solution_id)
      SELECT chat_id, 'before-stop' FROM telegram_subscribers WHERE chat_id < 107 ORDER BY chat_id
    `);
    await pool.query("INSERT INTO telegram_deliveries (chat_id, solution_id) VALUES (107, 'before-archive')");
    let signalFive: () => void = () => undefined;
    let release: () => void = () => undefined;
    const fiveSent = new Promise<void>((resolve) => { signalFive = resolve; });
    const hold = new Promise<void>((resolve) => { release = resolve; });
    const { notifier, sent } = fakeNotifier(async (_call, index) => {
      if (index === 4) signalFive();
      if (index < 5) await hold;
      return { status: 'sent' };
    });
    const sending = dispatchPending(pool, notifier, () => undefined);
    try {
      await Promise.race([fiveSent, sending]);
      expect(sent).toHaveLength(5);
      await pool.query('DELETE FROM telegram_subscribers WHERE chat_id = 106');
      await pool.query("UPDATE ai_solutions SET is_archived = true WHERE id = 'before-archive'");
    } finally {
      release();
      await sending;
    }
    expect(sent).toHaveLength(5);
    expect(await count("SELECT COUNT(*) AS n FROM telegram_deliveries WHERE chat_id = 107 AND state = 'cancelled'")).toBe(1);
  });

  it('lease quá hạn được claim lại; lease còn hạn thì không bị nhận', async () => {
    await insertSolution(pool, 'lease-1', 'Bài lease cũ');
    await insertSolution(pool, 'lease-2', 'Bài đang gửi');
    await enqueueOn(pool, ['lease-1']);
    await pool.query('INSERT INTO telegram_subscribers (chat_id) VALUES (102)');
    await pool.query("INSERT INTO telegram_deliveries (chat_id, solution_id) VALUES (102, 'lease-2')");
    await pool.query(
      `UPDATE telegram_deliveries SET state = 'sending', claimed_at = NOW() - INTERVAL '6 minutes'
       WHERE solution_id = 'lease-1'`,
    );
    await pool.query(
      `UPDATE telegram_deliveries SET state = 'sending', claimed_at = NOW()
       WHERE solution_id = 'lease-2'`,
    );

    const { notifier, texts } = recordingNotifier();
    await dispatchPending(pool, notifier, () => undefined);

    expect(texts.join('\n')).toContain('/solutions/lease-1');
    expect(texts.join('\n')).not.toContain('/solutions/lease-2');
    expect(await count("SELECT COUNT(*) AS n FROM telegram_deliveries WHERE solution_id = 'lease-1' AND state = 'sent'")).toBe(1);
    expect(await count("SELECT COUNT(*) AS n FROM telegram_deliveries WHERE solution_id = 'lease-2' AND state = 'sending'")).toBe(1);
  });

  it('bài archive sau khi enqueue thành cancelled và không được gửi', async () => {
    await insertSolution(pool, 'arch-1', 'Bài sẽ archive');
    await enqueueOn(pool, ['arch-1']);
    await pool.query("UPDATE ai_solutions SET is_archived = TRUE WHERE id = 'arch-1'");

    const { notifier, texts } = recordingNotifier();
    await dispatchPending(pool, notifier, () => undefined);

    expect(texts).toHaveLength(0);
    expect(await count("SELECT COUNT(*) AS n FROM telegram_deliveries WHERE solution_id = 'arch-1' AND state = 'cancelled'")).toBe(1);
  });

  it('fan-out khớp lĩnh vực, tất cả nhận lĩnh vực mới, không gửi bù cho đăng ký sau enqueue', async () => {
    await pool.query("INSERT INTO telegram_subscribers (chat_id, all_domains) VALUES (102, false), (103, false)");
    await pool.query("INSERT INTO telegram_subscriber_domains (chat_id, domain_slug) VALUES (102, 'nong-nghiep')");
    await insertSolution(pool, 'agri', 'Nông nghiệp');
    await insertSolution(pool, 'new-domain', 'Lĩnh vực mới');
    await pool.query("UPDATE ai_solutions SET domain = 'linh-vuc-moi' WHERE id = 'new-domain'");
    await enqueueOn(pool, ['agri', 'new-domain']);
    await enqueueOn(pool, ['agri', 'new-domain']);
    await pool.query('INSERT INTO telegram_subscribers (chat_id) VALUES (104)');
    const { notifier, sent } = fakeNotifier();

    await dispatchPending(pool, notifier, () => undefined);

    expect(sent.map(({ chatId }) => chatId).sort()).toEqual(['101', '102']);
    expect(sent.find(({ chatId }) => chatId === '101')?.text).toContain('/solutions/new-domain');
    expect(sent.find(({ chatId }) => chatId === '102')?.text).not.toContain('/solutions/new-domain');
    expect(await count("SELECT COUNT(*) AS n FROM telegram_deliveries WHERE state = 'sent'")).toBe(3);
  });

  it('không có người đăng ký thì không tạo dòng và notified_at giữ NULL', async () => {
    await pool.query('DELETE FROM telegram_subscribers');
    await insertSolution(pool, 'no-receiver', 'Không người nhận');
    await enqueueOn(pool, ['no-receiver']);
    const { notifier, sent } = fakeNotifier();

    await dispatchPending(pool, notifier, () => undefined);

    expect(sent).toHaveLength(0);
    expect(await count('SELECT COUNT(*) AS n FROM telegram_deliveries')).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM ai_solutions WHERE notified_at IS NOT NULL")).toBe(0);
  });

  it('/stop đồng thời với enqueue không làm mất hàng chờ của người khác', async () => {
    await pool.query('INSERT INTO telegram_subscribers (chat_id) VALUES (102)');
    await insertSolution(pool, 'stop-race', 'Race');
    const stop = await pool.connect();
    const queue = await pool.connect();
    let enqueue: Promise<void> | undefined;
    try {
      await stop.query('BEGIN');
      await stop.query('DELETE FROM telegram_subscribers WHERE chat_id = 102');
      const { rows } = await queue.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
      const background = enqueueNewSolutions(queue, ['stop-race'], 1);
      void background.catch(() => undefined);
      enqueue = background;
      let blocked = 0;
      for (let attempt = 0; attempt < 25 && blocked === 0; attempt++) {
        blocked = await count('SELECT cardinality(pg_blocking_pids($1)) AS n', [rows[0].pid]);
        if (blocked === 0) await sleep(10);
      }
      expect(blocked).toBeGreaterThan(0);
      await stop.query('COMMIT');
      await enqueue;

      const deliveries = await pool.query<{ chat_id: string }>("SELECT chat_id FROM telegram_deliveries WHERE solution_id = 'stop-race'");
      expect(deliveries.rows).toEqual([{ chat_id: '101' }]);
    } finally {
      await stop.query('ROLLBACK');
      await enqueue?.catch(() => undefined);
      stop.release();
      queue.release();
    }
  });

  it('blocked xoá đăng ký rồi cascade phần chờ của chat đó', async () => {
    await pool.query('INSERT INTO telegram_subscribers (chat_id) VALUES (102)');
    await insertSolution(pool, 'blocked', 'Có một chat chặn bot');
    await enqueueOn(pool, ['blocked']);
    const { notifier } = fakeNotifier((call) => ({ status: call.chatId === '101' ? 'blocked' : 'sent' }));

    await dispatchPending(pool, notifier, () => undefined);

    expect(await count('SELECT COUNT(*) AS n FROM telegram_subscribers WHERE chat_id = 101')).toBe(0);
    expect(await count('SELECT COUNT(*) AS n FROM telegram_deliveries WHERE chat_id = 101')).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM telegram_deliveries WHERE chat_id = 102 AND state = 'sent'")).toBe(1);
    expect(await count("SELECT COUNT(*) AS n FROM ai_solutions WHERE id = 'blocked' AND notified_at IS NOT NULL")).toBe(1);
  });

  it('hết hạn chờ sau 7 ngày và dọn sent/cancelled sau 30 ngày sau khi xét notified_at', async () => {
    for (const id of ['expired', 'sent-old', 'cancelled-old']) await insertSolution(pool, id, id);
    await pool.query(`
      INSERT INTO telegram_deliveries (chat_id, solution_id, state, created_at, updated_at)
      VALUES (101, 'expired', 'pending', NOW() - INTERVAL '8 days', NOW() - INTERVAL '8 days'),
        (101, 'sent-old', 'sent', NOW() - INTERVAL '40 days', NOW() - INTERVAL '31 days'),
        (101, 'cancelled-old', 'cancelled', NOW() - INTERVAL '40 days', NOW() - INTERVAL '31 days')
    `);
    const { notifier, sent } = fakeNotifier();

    await dispatchPending(pool, notifier, () => undefined);

    expect(sent).toHaveLength(0);
    expect(await count("SELECT COUNT(*) AS n FROM telegram_deliveries WHERE solution_id = 'expired' AND state = 'cancelled'")).toBe(1);
    expect(await count("SELECT COUNT(*) AS n FROM telegram_deliveries WHERE solution_id IN ('sent-old', 'cancelled-old')")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM ai_solutions WHERE id = 'sent-old' AND notified_at IS NOT NULL")).toBe(1);
    expect(await count("SELECT COUNT(*) AS n FROM ai_solutions WHERE id IN ('expired', 'cancelled-old') AND notified_at IS NULL")).toBe(2);
  });

  it('sau khi người nhận bỏ lĩnh vực hoặc /stop, lượt tiếp theo xét lại các bài không được claim', async () => {
    for (const id of ['domain-removed', 'stopped']) await insertSolution(pool, id, id);
    await pool.query('INSERT INTO telegram_subscribers (chat_id) VALUES (102), (103)');
    await enqueueOn(pool, ['domain-removed', 'stopped']);
    await pool.query("UPDATE telegram_deliveries SET state = 'sent' WHERE chat_id = 101");
    await pool.query("DELETE FROM telegram_deliveries WHERE (chat_id, solution_id) IN ((102, 'domain-removed'), (103, 'domain-removed'), (103, 'stopped'))");
    await pool.query('DELETE FROM telegram_subscribers WHERE chat_id = 102');
    const { notifier, sent } = fakeNotifier();

    await dispatchPending(pool, notifier, () => undefined);

    expect(sent).toHaveLength(0);
    expect(await count("SELECT COUNT(*) AS n FROM ai_solutions WHERE id IN ('domain-removed', 'stopped') AND notified_at IS NOT NULL")).toBe(2);
  });

  it('bảng telegram_deliveries chưa có: đợt đồng bộ vẫn success và commit dữ liệu', async () => {
    const warm = recordingNotifier();
    await syncOnce(syncRows('a1'), warm.notifier);

    await pool.query('ALTER TABLE telegram_deliveries RENAME TO telegram_deliveries_hidden');
    try {
      const { notifier, texts } = recordingNotifier();
      const response = await syncOnce(syncRows('a1', 'b1'), notifier);

      expect(response.statusCode).toBe(200);
      expect(response.json().data).toMatchObject({ status: 'success', newAdded: 1 });
      expect(texts).toHaveLength(0);
      expect(await count("SELECT COUNT(*) AS n FROM ai_solutions WHERE id = 'b1'")).toBe(1);
      expect(await count("SELECT COUNT(*) AS n FROM sync_logs WHERE status = 'success'")).toBe(2);
    } finally {
      await pool.query('ALTER TABLE telegram_deliveries_hidden RENAME TO telegram_deliveries');
    }
    expect(await count("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_name = 'telegram_deliveries'")).toBe(1);
  });
});
