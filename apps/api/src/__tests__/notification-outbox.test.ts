// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PoolClient } from 'pg';
import { notifierFromEnv, type Notifier } from '../modules/notifications/config.ts';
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

interface ClaimRow {
  id: number;
  solution_id: string;
  title: string;
  domain_label: string;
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

describe('notifierFromEnv', () => {
  const fullEnv = {
    TELEGRAM_BOT_TOKEN: TOKEN,
    TELEGRAM_CHAT_ID: CHAT_ID,
    WEB_BASE_URL: `${WEB_BASE_URL}/`,
  };

  it.each(['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'WEB_BASE_URL'])(
    'thiếu %s thì trả null và cảnh báo nêu đúng tên biến, không in giá trị',
    (missingName) => {
      const warn = vi.fn();
      const env = { ...fullEnv, [missingName]: undefined };

      expect(notifierFromEnv(env, warn)).toBeNull();
      expect(warn).toHaveBeenCalledTimes(1);
      const message = String(warn.mock.calls[0][0]);
      expect(message).toContain(missingName);
      expect(message).not.toContain(TOKEN);
    },
  );

  it('giá trị toàn khoảng trắng coi như thiếu', () => {
    const warn = vi.fn();

    expect(notifierFromEnv({ ...fullEnv, TELEGRAM_CHAT_ID: '   ' }, warn)).toBeNull();
    expect(String(warn.mock.calls[0][0])).toContain('TELEGRAM_CHAT_ID');
  });

  it('đủ cấu hình thì trả notifier và bỏ dấu / cuối của WEB_BASE_URL', () => {
    const warn = vi.fn();

    const notifier = notifierFromEnv(fullEnv, warn);

    expect(notifier).not.toBeNull();
    expect(notifier?.webBaseUrl).toBe(WEB_BASE_URL);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('dispatchPending', () => {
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

  it('gửi thành công: đánh sent đúng dòng và set notified_at cho bài', async () => {
    const { client, calls: sent } = fakeClient(() => ({ status: 'sent' }));
    const { pool, calls } = createMockPool(dbHandler(claimRows(1)));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    expect(sent).toHaveLength(1);
    expect(sent[0].timeoutMs).toBe(10_000);
    expect(sent[0].text).toContain(`${WEB_BASE_URL}/solutions/sol-1`);
    expect(sentDeliveryIds(calls)).toEqual([1]);
    const notified = callsMatching(calls, 'SET notified_at = NOW()');
    expect(notified).toHaveLength(1);
    expect(notified[0].params[0]).toEqual(['sol-1']);
  });

  it('một tin lỗi thì tin trước và sau vẫn sent, tin lỗi ghi failed và tăng retry', async () => {
    const { client } = fakeClient((_call, index) =>
      index === 1 ? { status: 'failed', message: 'Bad Request: chat not found' } : { status: 'sent' },
    );
    const { pool, calls } = createMockPool(dbHandler(claimRows(6)));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    expect(sentDeliveryIds(calls)).toEqual([1, 2, 5, 6]);
    const failed = failedUpdates(calls);
    expect(failed).toHaveLength(1);
    expect(failed[0].params).toEqual([[3, 4], 'Bad Request: chat not found']);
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

  it('HTTP 429 dừng lượt, trả mọi dòng chưa gửi về chờ và không tăng retry_count', async () => {
    const { client, calls: sent } = fakeClient(() => ({ status: 'rate_limited' }));
    const { pool, calls } = createMockPool(dbHandler(claimRows(6)));

    await dispatchPending(pool, notifierWith(client), vi.fn());

    expect(sent).toHaveLength(1);
    expect(requeuedDeliveryIds(calls)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(failedUpdates(calls)).toHaveLength(0);
    expect(sentDeliveryIds(calls)).toEqual([]);
  });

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

  it('timeout thật của fetch (TimeoutError) được xử lý như quá thời gian chờ', async () => {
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
