// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PoolClient } from 'pg';
import type { Notifier } from '../modules/notifications/config.ts';
import { dispatchPending, enqueueNewSolutions } from '../modules/notifications/outbox.ts';
import {
  createTelegramClient,
  type SendResult,
  type TelegramClient,
} from '../modules/notifications/telegram-client.ts';
import { createMockPool, emptyResult, rowsResult, type MockHandler, type QueryCall } from './mock-pool.ts';

const WEB_BASE_URL = 'https://aihub.ntasolution.vn';
const TOKEN = '123456:ABC-secret-token';
const CHAT_ID = '-1001234567890';
const START_TIME = new Date('2026-12-15T08:00:00Z');
// Giá trị claimed_at::text như Postgres trả về; dùng làm token sở hữu của lượt.
const CLAIM_TOKEN = '2026-12-15 08:00:00.123456+00';

interface ClaimRow {
  id: number;
  solution_id: string;
  title: string;
  domain_label: string;
  claim_token: string;
}

interface SentCall {
  text: string;
  timeoutMs: number;
}

// Mỗi tin chứa 2 bài (tên 1500 ký tự) nên 6 bài → 3 tin: [1,2], [3,4], [5,6].
function claimRows(count: number): ClaimRow[] {
  return Array.from({ length: count }, (_value, index) => ({
    id: index + 1,
    solution_id: `sol-${index + 1}`,
    title: `${'A'.repeat(1500)}${index + 1}`,
    domain_label: 'Tourism & Hospitality',
    claim_token: CLAIM_TOKEN,
  }));
}

function dbHandler(rows: ClaimRow[]): MockHandler {
  return (sql) => (sql.includes('WITH claimed') ? rowsResult(rows) : emptyResult());
}

function fakeClient(
  respond: (call: SentCall, callIndex: number) => SendResult | Promise<SendResult>,
): { client: TelegramClient; calls: SentCall[] } {
  const calls: SentCall[] = [];
  const client: TelegramClient = {
    async sendMessage(text, timeoutMs) {
      const call = { text, timeoutMs };
      calls.push(call);
      return respond(call, calls.length - 1);
    },
  };
  return { client, calls };
}

function notifierWith(client: TelegramClient): Notifier {
  return { client, webBaseUrl: WEB_BASE_URL };
}

function callsMatching(calls: QueryCall[], marker: string): QueryCall[] {
  return calls.filter((call) => call.sql.includes(marker));
}

function sentDeliveryIds(calls: QueryCall[]): number[] {
  return callsMatching(calls, "SET state = 'sent'").flatMap((call) => call.params[0] as number[]);
}

function requeuedDeliveryIds(calls: QueryCall[]): number[] {
  return callsMatching(calls, "SET state = 'pending'").flatMap((call) => call.params[0] as number[]);
}

function failedUpdates(calls: QueryCall[]): QueryCall[] {
  return callsMatching(calls, 'retry_count = retry_count + 1');
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START_TIME);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('enqueueNewSolutions', () => {
  it('không có bài thì không chạy SQL nào', async () => {
    const { pool, calls } = createMockPool(() => emptyResult());

    await enqueueNewSolutions(pool as unknown as PoolClient, [], 9);

    expect(calls).toHaveLength(0);
  });

  it('chèn một dòng telegram cho mỗi bài, bỏ qua khi đã tồn tại (ON CONFLICT DO NOTHING)', async () => {
    const { pool, calls } = createMockPool(() => emptyResult());

    await enqueueNewSolutions(pool as unknown as PoolClient, ['sol-a', 'sol-b'], 9);

    expect(calls).toHaveLength(1);
    expect(calls[0].sql).toContain('INSERT INTO notification_deliveries');
    expect(calls[0].sql).toContain('ON CONFLICT (solution_id, channel) DO NOTHING');
    expect(calls[0].params).toEqual([['sol-a', 'sol-b'], 9]);
  });
});

describe('dispatchPending: claim và hủy', () => {
  it('không có dòng chờ thì không gọi Telegram', async () => {
    const { client, calls } = fakeClient(() => ({ status: 'sent' }));
    const { pool } = createMockPool(dbHandler([]));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    expect(calls).toHaveLength(0);
  });

  it('chạy hủy bài archive trước khi claim', async () => {
    const { client } = fakeClient(() => ({ status: 'sent' }));
    const { pool, calls } = createMockPool(dbHandler(claimRows(1)));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    const cancelIndex = calls.findIndex((call) => call.sql.includes("SET state = 'cancelled'"));
    const claimIndex = calls.findIndex((call) => call.sql.includes('WITH claimed'));
    expect(cancelIndex).toBeGreaterThanOrEqual(0);
    expect(cancelIndex).toBeLessThan(claimIndex);
    expect(calls[cancelIndex].sql).toContain('s.is_archived = TRUE');
    expect(calls[cancelIndex].sql).not.toContain('notified_at');
  });

  it('claim chỉ nhận pending/failed hoặc sending đã quá lease 5 phút (kiểm bằng SQL, hành vi thật ở phase-2)', async () => {
    const { client } = fakeClient(() => ({ status: 'sent' }));
    const { pool, calls } = createMockPool(dbHandler([]));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    const claimSql = callsMatching(calls, 'WITH claimed')[0].sql;
    expect(claimSql).toContain("q.state IN ('pending', 'failed')");
    expect(claimSql).toContain("q.state = 'sending' AND q.claimed_at < NOW() - INTERVAL '5 minutes'");
    expect(claimSql).toContain('FOR UPDATE SKIP LOCKED');
  });

  it('claim bỏ qua bài đã archive, kể cả khi archive xảy ra sau câu hủy (kiểm bằng SQL)', async () => {
    const { client } = fakeClient(() => ({ status: 'sent' }));
    const { pool, calls } = createMockPool(dbHandler([]));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    const claimSql = callsMatching(calls, 'WITH claimed')[0].sql;
    expect(claimSql).toContain(
      'NOT EXISTS (SELECT 1 FROM ai_solutions a WHERE a.id = q.solution_id AND a.is_archived = TRUE)',
    );
  });
});

describe('dispatchPending: ghi kết quả', () => {
  it('gửi thành công: đánh sent đúng dòng đang giữ bằng token claim và set notified_at', async () => {
    const { client, calls: sent } = fakeClient(() => ({ status: 'sent' }));
    const { pool, calls } = createMockPool(dbHandler(claimRows(1)));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    expect(sent).toHaveLength(1);
    expect(sent[0].timeoutMs).toBe(10_000);
    expect(sent[0].text).toContain(`${WEB_BASE_URL}/solutions/sol-1`);
    expect(sentDeliveryIds(calls)).toEqual([1]);
    const markSent = callsMatching(calls, "SET state = 'sent'")[0];
    expect(markSent.sql).toContain("state = 'sending' AND claimed_at = $2::timestamptz");
    expect(markSent.params[1]).toBe(CLAIM_TOKEN);
    const notified = callsMatching(calls, 'SET notified_at = NOW()');
    expect(notified).toHaveLength(1);
    expect(notified[0].params[0]).toEqual(['sol-1']);
  });

  it('đánh sent và set notified_at nằm trong MỘT transaction: BEGIN trước, COMMIT sau', async () => {
    const { client } = fakeClient(() => ({ status: 'sent' }));
    const { pool, calls } = createMockPool(dbHandler(claimRows(1)));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    const sqls = calls.map((call) => call.sql.trim());
    const begin = sqls.indexOf('BEGIN');
    const commit = sqls.indexOf('COMMIT');
    const sentAt = sqls.findIndex((sql) => sql.includes("SET state = 'sent'"));
    const notifiedAt = sqls.findIndex((sql) => sql.includes('SET notified_at = NOW()'));
    expect(begin).toBeGreaterThanOrEqual(0);
    expect(begin).toBeLessThan(sentAt);
    expect(sentAt).toBeLessThan(notifiedAt);
    expect(notifiedAt).toBeLessThan(commit);
  });

  it('lỗi giữa transaction (set notified_at lỗi): ROLLBACK, không COMMIT, dispatch không ném và báo lỗi', async () => {
    const { client } = fakeClient(() => ({ status: 'sent' }));
    const { pool, calls } = createMockPool((sql) => {
      if (sql.includes('WITH claimed')) return rowsResult(claimRows(1));
      if (sql.includes('SET notified_at = NOW()')) throw new Error('db connection reset');
      return emptyResult();
    });
    const onError = vi.fn();

    await expect(dispatchPending(pool, notifierWith(client), onError)).resolves.toBeUndefined();

    const sqls = calls.map((call) => call.sql.trim());
    expect(sqls).toContain('ROLLBACK');
    expect(sqls).not.toContain('COMMIT');
    expect(onError.mock.calls.join(' ')).toContain('db connection reset');
  });

  it('một tin lỗi thì tin trước và sau vẫn sent, tin lỗi ghi failed và tăng retry kèm token', async () => {
    const { client } = fakeClient((_call, index) =>
      index === 1 ? { status: 'failed', message: 'Bad Request: chat not found' } : { status: 'sent' },
    );
    const { pool, calls } = createMockPool(dbHandler(claimRows(6)));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    expect(sentDeliveryIds(calls)).toEqual([1, 2, 5, 6]);
    const failed = failedUpdates(calls);
    expect(failed).toHaveLength(1);
    expect(failed[0].sql).toContain("state = 'sending' AND claimed_at = $3::timestamptz");
    expect(failed[0].params).toEqual([[3, 4], 'Bad Request: chat not found', CLAIM_TOKEN]);
    expect(requeuedDeliveryIds(calls)).toEqual([]);
  });

  it('timeout của một lời gọi (chưa hết ngân sách) ghi failed và vẫn gửi tin sau', async () => {
    const { client, calls: sent } = fakeClient((_call, index) =>
      index === 0 ? { status: 'timeout' } : { status: 'sent' },
    );
    const { pool, calls } = createMockPool(dbHandler(claimRows(4)));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    expect(sent).toHaveLength(2);
    expect(failedUpdates(calls)[0].params[0]).toEqual([1, 2]);
    expect(String(failedUpdates(calls)[0].params[1])).toContain('Quá thời gian chờ');
    expect(sentDeliveryIds(calls)).toEqual([3, 4]);
  });
});

describe('dispatchPending: ngân sách 30 giây', () => {
  it('mỗi lời gọi có timeout = min(10 giây, ngân sách còn lại); hết ngân sách giữa lượt thì trả dòng về chờ không tăng retry', async () => {
    const { client, calls: sent } = fakeClient((_call, index) => {
      if (index === 0) {
        vi.setSystemTime(new Date(START_TIME.getTime() + 25_000));
        return { status: 'sent' };
      }
      return { status: 'timeout' };
    });
    const { pool, calls } = createMockPool(dbHandler(claimRows(6)));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    expect(sent.map((call) => call.timeoutMs)).toEqual([10_000, 5_000]);
    expect(sentDeliveryIds(calls)).toEqual([1, 2]);
    expect(failedUpdates(calls)).toHaveLength(0);
    expect(requeuedDeliveryIds(calls)).toEqual([3, 4, 5, 6]);
    expect(sent).toHaveLength(2);
  });

  it('hết 30 giây giữa lượt thì không gọi tin kế tiếp và trả các dòng còn lại về chờ', async () => {
    const { client, calls: sent } = fakeClient(() => {
      vi.setSystemTime(new Date(START_TIME.getTime() + 31_000));
      return { status: 'sent' };
    });
    const { pool, calls } = createMockPool(dbHandler(claimRows(6)));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    expect(sent).toHaveLength(1);
    expect(sentDeliveryIds(calls)).toEqual([1, 2]);
    expect(requeuedDeliveryIds(calls)).toEqual([3, 4, 5, 6]);
    expect(failedUpdates(calls)).toHaveLength(0);
  });

  it('ngân sách còn dưới 1 giây thì không gọi Telegram, trả dòng còn lại về chờ', async () => {
    const { client, calls: sent } = fakeClient(() => {
      vi.setSystemTime(new Date(START_TIME.getTime() + 29_500));
      return { status: 'sent' };
    });
    const { pool, calls } = createMockPool(dbHandler(claimRows(6)));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    expect(sent).toHaveLength(1);
    expect(requeuedDeliveryIds(calls)).toEqual([3, 4, 5, 6]);
  });

  it('ngân sách còn đúng 1 giây thì vẫn gọi, với timeout 1000 ms', async () => {
    const { client, calls: sent } = fakeClient(() => {
      vi.setSystemTime(new Date(START_TIME.getTime() + 29_000));
      return { status: 'sent' };
    });
    const { pool } = createMockPool(dbHandler(claimRows(4)));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    expect(sent.map((call) => call.timeoutMs)).toEqual([10_000, 1_000]);
  });

  it('HTTP 429 dừng lượt, trả mọi dòng chưa gửi về chờ và không tăng retry_count', async () => {
    const { client, calls: sent } = fakeClient(() => ({ status: 'rate_limited' }));
    const { pool, calls } = createMockPool(dbHandler(claimRows(6)));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    expect(sent).toHaveLength(1);
    expect(requeuedDeliveryIds(calls)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(failedUpdates(calls)).toHaveLength(0);
    expect(sentDeliveryIds(calls)).toEqual([]);
  });
});

describe('dispatchPending: lỗi và an toàn', () => {
  it('client ném lỗi thì dispatchPending không ném, dòng ghi failed với thông điệp chung', async () => {
    const { client } = fakeClient(() => {
      throw new Error(`connect failed https://api.telegram.org/bot${TOKEN}/sendMessage`);
    });
    const { pool, calls } = createMockPool(dbHandler(claimRows(1)));
    const onError = vi.fn();

    await expect(dispatchPending(pool, notifierWith(client), onError)).resolves.toBeUndefined();

    const failed = failedUpdates(calls);
    expect(failed).toHaveLength(1);
    expect(String(failed[0].params[1])).not.toContain(TOKEN);
    expect(onError.mock.calls.join(' ')).not.toContain(TOKEN);
  });

  it('lỗi DB hoặc onError ném thì dispatchPending vẫn không ném', async () => {
    const { client } = fakeClient(() => ({ status: 'sent' }));
    const { pool } = createMockPool(() => {
      throw new Error('db down');
    });
    const onError = vi.fn(() => {
      throw new Error('logger down');
    });

    await expect(dispatchPending(pool, notifierWith(client), onError)).resolves.toBeUndefined();
    expect(onError).toHaveBeenCalled();
  });

  it('lỗi chứa token từ Telegram được lọc khỏi last_error và onError (client thật, fetch giả)', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ ok: false, description: `bad request for ${TOKEN}` }), {
        status: 400,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const client = createTelegramClient({ token: TOKEN, chatId: CHAT_ID, fetchImpl });
    const { pool, calls } = createMockPool(dbHandler(claimRows(1)));
    const onError = vi.fn();

    await dispatchPending(pool, notifierWith(client), onError);

    const failed = failedUpdates(calls);
    expect(failed).toHaveLength(1);
    expect(String(failed[0].params[1])).toContain('***');
    expect(String(failed[0].params[1])).not.toContain(TOKEN);
    expect(onError.mock.calls.join(' ')).not.toContain(TOKEN);
    expect(JSON.stringify(calls)).not.toContain(TOKEN);
  });

  it('lỗi mạng chứa URL có token (fetch ném) không lộ token vào last_error', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError(`fetch failed: https://api.telegram.org/bot${TOKEN}/sendMessage`);
    });
    const client = createTelegramClient({ token: TOKEN, chatId: CHAT_ID, fetchImpl });
    const { pool, calls } = createMockPool(dbHandler(claimRows(1)));
    const onError = vi.fn();

    await dispatchPending(pool, notifierWith(client), onError);

    expect(JSON.stringify(calls)).not.toContain(TOKEN);
    expect(onError.mock.calls.join(' ')).not.toContain(TOKEN);
    expect(failedUpdates(calls)).toHaveLength(1);
  });

  it('TimeoutError từ fetch (giả lập) được dispatch coi là quá thời gian chờ, không requeue', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new DOMException('The operation timed out.', 'TimeoutError');
    });
    const client = createTelegramClient({ token: TOKEN, chatId: CHAT_ID, fetchImpl });
    const { pool, calls } = createMockPool(dbHandler(claimRows(1)));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(failedUpdates(calls)[0].params[1])).toContain('Quá thời gian chờ');
    expect(requeuedDeliveryIds(calls)).toEqual([]);
  });
});
