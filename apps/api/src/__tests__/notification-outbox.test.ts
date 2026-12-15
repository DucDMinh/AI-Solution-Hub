// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import type { PoolClient } from 'pg';
import { notifierFromEnv, type Notifier } from '../modules/notifications/config.ts';
import { dispatchPending, enqueueNewSolutions } from '../modules/notifications/outbox.ts';
import type { BotResult } from '../modules/notifications/telegram-bot.ts';
import { createMockPool, emptyResult, rowsResult } from './mock-pool.ts';

const WEB_URL = 'https://aihub.ntasolution.vn';
const CLAIM_TOKEN = '2026-12-15 08:00:00.123456+00';

function deliveries(chat: number, count: number, long = false) {
  return Array.from({ length: count }, (_, index) => ({
    id: chat * 100 + index,
    chat_id: String(chat),
    solution_id: `solution-${chat}-${index}`,
    title: long ? 'A'.repeat(3000) : 'Bài mới',
    domain_label: 'Nông nghiệp',
    claim_token: CLAIM_TOKEN,
  }));
}

function setup(
  rows: ReturnType<typeof deliveries>,
  response: (chat: string, attempt: number, remaining: number) => BotResult | Promise<BotResult> = () => ({ status: 'sent' }),
) {
  let time = 0;
  const starts: Array<{ chat: string; time: number; timeout: number }> = [];
  const notices: string[] = [];
  const attempts = new Map<string, number>();
  const { pool, calls } = createMockPool((sql, params) => {
    if (sql.includes('WITH invalid')) return rowsResult((params[0] as number[]).map((id) => ({ id })));
    if (!sql.includes('WITH claimed_chats')) return emptyResult();
    const excluded = new Set(params[0] as string[]);
    const chats = Array.from(new Set(rows.map((row) => row.chat_id))).filter((chat) => !excluded.has(chat)).slice(0, 20);
    return rowsResult(rows.filter((row) => chats.includes(row.chat_id)));
  });
  const notifier: Notifier = {
    webBaseUrl: WEB_URL,
    client: {
      async sendMessage(chat, _text, timeout) {
        starts.push({ chat, time, timeout });
        const attempt = (attempts.get(chat) ?? 0) + 1;
        attempts.set(chat, attempt);
        return response(chat, attempt, timeout);
      },
    },
  };
  const clock = {
    now: () => time,
    sleep: async (ms: number) => { time += ms; },
  };
  return {
    starts, calls, notices,
    run: () => dispatchPending(pool, notifier, (message) => notices.push(message), clock),
  };
}

describe('enqueueNewSolutions', () => {
  it('skips empty batches and locks subscription rows for a deduplicated fan-out', async () => {
    const { pool, calls } = createMockPool(() => emptyResult());
    await enqueueNewSolutions(pool as unknown as PoolClient, [], 9);
    expect(calls).toHaveLength(0);
    await enqueueNewSolutions(pool as unknown as PoolClient, ['s1', 's2'], 9);
    expect(calls[0]?.sql).toContain('FOR KEY SHARE OF subscriber');
    expect(calls[0]?.sql).toContain('ON CONFLICT (chat_id, solution_id) DO NOTHING');
    expect(calls[0]?.params).toEqual([['s1', 's2'], 9]);
  });
});

describe('notifierFromEnv', () => {
  it('requires only bot token and web URL and warns by variable name', () => {
    const warn = vi.fn();
    expect(notifierFromEnv({ TELEGRAM_BOT_TOKEN: 'fake-token' }, warn)).toBeNull();
    expect(warn.mock.calls[0]?.[0]).toContain('WEB_BASE_URL');
    expect(warn.mock.calls[0]?.[0]).not.toContain('fake-token');
    expect(notifierFromEnv({ TELEGRAM_BOT_TOKEN: 'fake-token', WEB_BASE_URL: WEB_URL + '/' }, warn)?.webBaseUrl).toBe(WEB_URL);
  });
});

describe('dispatchPending', () => {
  it('does not send with an empty queue and evaluates notified_at before cleanup', async () => {
    const task = setup([]);
    await task.run();
    expect(task.starts).toHaveLength(0);
    expect(task.calls.at(-2)?.sql).toContain("sent.state = 'sent'");
    expect(task.calls.at(-1)?.sql).toContain("INTERVAL '30 days'");
  });

  it('starts at most 25 requests per rolling second across more than one claim batch', async () => {
    const task = setup(Array.from({ length: 50 }, (_, i) => deliveries(i + 1, 1)).flat());
    await task.run();
    expect(task.starts).toHaveLength(50);
    expect(task.starts.slice(0, 25).every(({ time }) => time === 0)).toBe(true);
    expect(task.starts[25]?.time).toBeGreaterThanOrEqual(1_000);
  });

  it('measures 750 starts within the fake 30-second window with instantaneous bot and DB', async () => {
    const task = setup(Array.from({ length: 760 }, (_, i) => deliveries(i + 1, 1)).flat());
    await task.run();
    expect(task.starts).toHaveLength(750);
    expect(task.starts.at(-1)?.time).toBe(29_000);
  });

  it('shares retry_after across chats and retains work with no extra retry when it exceeds the budget', async () => {
    const task = setup([1, 2, 3, 4, 5, 6].flatMap((chat) => deliveries(chat, 2, true)), (chat) =>
      chat === '1' ? { status: 'rate_limited', retryAfterSeconds: 31 } : { status: 'sent' });
    await task.run();
    expect(task.starts.map(({ chat }) => chat)).toEqual(['1', '2', '3', '4', '5']);
    const requeued = task.calls.flatMap(({ sql, params }) => sql.includes("SET state = 'pending'") ? (params[0] as number[]) : []);
    expect(requeued.sort((left, right) => left - right)).toEqual([100, 101, 201, 301, 401, 501, 600, 601]);
  });

  it('limits concurrency to five and spaces split messages by at least one second per chat', async () => {
    let inFlight = 0;
    let peak = 0;
    const task = setup(Array.from({ length: 8 }, (_, i) => deliveries(i + 1, 2, true)).flat(), async () => {
      peak = Math.max(peak, ++inFlight);
      await Promise.resolve();
      inFlight--;
      return { status: 'sent' };
    });
    await task.run();
    expect(peak).toBe(5);
    for (const chat of new Set(task.starts.map((start) => start.chat))) {
      const times = task.starts.flatMap((start) => start.chat === chat ? [start.time] : []);
      expect(times).toHaveLength(2);
      expect(times[1] - times[0]).toBeGreaterThanOrEqual(1_000);
    }
  });

  it('retries a rate-limited message after retry_after, without marking a failure', async () => {
    const task = setup(deliveries(1, 1), (_chat, attempt) =>
      attempt === 1 ? { status: 'rate_limited', retryAfterSeconds: 3 } : { status: 'sent' });
    await task.run();
    expect(task.starts.map((start) => start.time)).toEqual([0, 3_000]);
    expect(task.calls.some(({ sql }) => sql.includes('retry_count = retry_count + 1'))).toBe(false);
  });

  it('releases remaining rows without a retry count when 429 exceeds the budget', async () => {
    const task = setup(deliveries(1, 2, true), () => ({ status: 'rate_limited', retryAfterSeconds: 31 }));
    await task.run();
    expect(task.starts).toHaveLength(1);
    const requeue = task.calls.find(({ sql }) => sql.includes("SET state = 'pending'"));
    expect(requeue?.params).toEqual([[100, 101], CLAIM_TOKEN]);
    expect(task.notices.join(' ')).toContain('HTTP 429');
  });

  it('only sends messages that fit the 30-second budget and restores the remainder', async () => {
    const task = setup(deliveries(1, 35, true));
    await task.run();
    expect(task.starts.map(({ time }) => time)).toEqual(Array.from({ length: 30 }, (_, i) => i * 1_000));
    expect(task.starts.at(-1)?.timeout).toBe(1_000);
    expect(task.calls.find(({ sql }) => sql.includes("SET state = 'pending'"))?.params[0]).toEqual([130, 131, 132, 133, 134]);
  });

  it('isolates blocked, failed and timed out chats and keeps log and last_error generic', async () => {
    const task = setup([1, 2, 3, 4].flatMap((chat) => deliveries(chat, 2, true)), (chat) => {
      if (chat === '1') return { status: 'blocked' };
      if (chat === '2') return { status: 'failed', message: 'private-chat-or-token' };
      if (chat === '3') return { status: 'timeout' };
      return { status: 'sent' };
    });
    await task.run();
    expect(task.starts.filter(({ chat }) => chat === '4')).toHaveLength(2);
    expect(task.starts.filter(({ chat }) => chat !== '4')).toHaveLength(3);
    expect(task.calls.some(({ sql }) => sql.includes('DELETE FROM telegram_subscribers'))).toBe(true);
    expect(JSON.stringify(task.calls)).not.toContain('private-chat-or-token');
    expect(task.notices.join(' ')).not.toContain('private-chat-or-token');
    expect(task.calls.filter(({ sql }) => sql.includes('retry_count = retry_count + 1'))).toHaveLength(2);
  });
});
