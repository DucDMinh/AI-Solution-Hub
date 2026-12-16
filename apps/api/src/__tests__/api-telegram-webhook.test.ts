// @vitest-environment node
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.ts';
import type { BotResult } from '../modules/notifications/telegram-bot.ts';
import { createMockPool, emptyResult, rowsResult, type MockHandler } from './mock-pool.ts';

const secret = 'test-webhook-secret';
const chat = { id: 9001200, type: 'private' };
const apps: FastifyInstance[] = [];

function fakeBot() {
  const sent: BotResult = { status: 'sent' };
  return {
    sendMessage: vi.fn(async (): Promise<BotResult> => sent),
    editMessageReplyMarkup: vi.fn(async (): Promise<BotResult> => sent),
    answerCallbackQuery: vi.fn(async (): Promise<BotResult> => sent),
    call: vi.fn(async () => ({ status: 'sent' as const, result: null })),
  };
}

async function setup(handler: MockHandler = emptyResult, configured = true, now = Date.now) {
  const bot = fakeBot();
  const database = createMockPool(handler);
  const app = await buildApp({
    pool: database.pool,
    telegramWebhook: configured ? { secret, bot, now } : undefined,
  });
  apps.push(app);
  return { app, bot, calls: database.calls };
}

function post(app: FastifyInstance, payload: object, auth: string | null = secret) {
  return app.inject({
    method: 'POST', url: '/api/telegram/webhook', payload,
    headers: auth === null ? {} : { 'x-telegram-bot-api-secret-token': auth },
  });
}

function message(text: string, type = 'private', id = chat.id) {
  return { message: { chat: { id, type }, text } };
}

function callback(data: string) {
  return { callback_query: { id: 'cb-1', message: { chat, message_id: 19 }, data } };
}

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe('Telegram webhook', () => {
  it.each([
    [false, secret, 503, 'TELEGRAM_WEBHOOK_NOT_CONFIGURED'],
    [true, null, 401, 'TELEGRAM_WEBHOOK_UNAUTHORIZED'],
    [true, 'wrong-webhook-secret', 403, 'TELEGRAM_WEBHOOK_FORBIDDEN'],
  ] as const)('rejects unauthorized requests before touching the database (%s, %s)', async (configured, header, status, code) => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '');
    vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', '');
    const { app, calls, bot } = await setup(undefined, configured);
    const reply = await post(app, message('/start'), header);
    expect(reply.statusCode).toBe(status);
    expect(reply.json().error.code).toBe(code);
    expect(calls).toEqual([]);
    expect(bot.sendMessage).not.toHaveBeenCalled();
  });

  it.each([
    message('/start', 'group'),
    message('/start', 'supergroup'),
    message('/start', 'channel'),
    { callback_query: { id: 'cb', data: 'a:1' } },
    { my_chat_member: { chat, new_chat_member: { status: 'member' } } },
    { message: { chat: { id: 'invalid', type: 'private' } } },
    { inline_query: {} },
  ])('ignores unsupported update %j', async (update) => {
    const { app, calls, bot } = await setup();
    expect((await post(app, update)).statusCode).toBe(200);
    expect(calls).toEqual([]);
    expect(bot.sendMessage).not.toHaveBeenCalled();
    expect(bot.answerCallbackQuery).not.toHaveBeenCalled();
  });

  it('authenticates before JSON parsing, acknowledges malformed JSON and enforces the 64 KiB limit', async () => {
    const { app, calls } = await setup();
    const url = '/api/telegram/webhook';
    const authHeaders = { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': secret };
    expect((await app.inject({
      method: 'POST', url, payload: '{', headers: { 'content-type': 'application/json' },
    })).statusCode).toBe(401);
    expect((await app.inject({
      method: 'POST', url, payload: '{', headers: authHeaders,
    })).statusCode).toBe(200);
    expect((await app.inject({
      method: 'POST', url, payload: JSON.stringify(message('x'.repeat(65536))), headers: authHeaders,
    })).statusCode).toBe(413);
    expect(calls).toEqual([]);
  });

  it('registers commands with arguments and bot mentions before welcoming the chat once per update', async () => {
    const { app, bot, calls } = await setup();
    bot.sendMessage.mockImplementation(async () => {
      expect(calls.at(-2)?.sql).toContain('ON CONFLICT');
      return { status: 'sent' };
    });
    expect((await post(app, message('/start payload'))).statusCode).toBe(200);
    expect((await post(app, message('/start@hub_bot'))).statusCode).toBe(200);
    expect(calls.filter(({ sql }) => sql.startsWith('INSERT')).map(({ params }) => params))
      .toEqual([[String(chat.id)], [String(chat.id)]]);
    expect(bot.sendMessage).toHaveBeenCalledTimes(2);
    expect(bot.sendMessage).toHaveBeenCalledWith(String(chat.id), expect.stringContaining('/linhvuc'), 10000);
  });

  it('does not register on /linhvuc, and acknowledges kicked without responding', async () => {
    const { app, bot, calls } = await setup();
    await post(app, message('/linhvuc'));
    expect(bot.sendMessage).toHaveBeenCalledWith(String(chat.id), expect.stringContaining('/start'), 10000);
    bot.sendMessage.mockClear();
    await post(app, { my_chat_member: { chat, new_chat_member: { status: 'kicked' } } });
    expect(calls.some(({ sql }) => sql.startsWith('INSERT'))).toBe(false);
    expect(calls.at(-1)?.sql).toMatch(/^DELETE FROM telegram_subscribers/);
    expect(bot.sendMessage).not.toHaveBeenCalled();
  });

  it('returns 500 on database error without exposing details, and 200 when sending throws', async () => {
    let fail = true;
    const { app, bot } = await setup(() => {
      if (fail) throw new Error('private database detail');
      return emptyResult();
    });
    const rejection = await post(app, message('/start'));
    expect(rejection.statusCode).toBe(500);
    expect(rejection.body).not.toContain('private database detail');
    expect(bot.sendMessage).not.toHaveBeenCalled();
    fail = false;
    bot.sendMessage.mockRejectedValueOnce(new Error('secret in transport failure'));
    expect((await post(app, message('/start'))).statusCode).toBe(200);
  });

  it('removes a chat whose bot reply indicates it has blocked the bot', async () => {
    const registeredAt = '2026-12-15 03:04:05.123456+00';
    const { app, bot, calls } = await setup((sql) => sql.startsWith('SELECT created_at::text')
      ? rowsResult([{ registered_at: registeredAt }])
      : emptyResult());
    bot.sendMessage.mockResolvedValueOnce({ status: 'blocked' });
    expect((await post(app, message('/start'))).statusCode).toBe(200);
    expect(calls.at(-1)?.sql).toContain('AND created_at = ');
    expect(calls.at(-1)?.params).toEqual([String(chat.id), registeredAt]);
  });

  it('đọc token và secret từ env của từng request khi không inject bot', async () => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '');
    vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', '');
    const { app, calls } = await setup(undefined, false);
    expect((await post(app, { inline_query: {} })).statusCode).toBe(503);
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'test-bot-token');
    vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', secret);
    expect((await post(app, { inline_query: {} })).statusCode).toBe(200);
    vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', 'new-test-secret');
    expect((await post(app, { inline_query: {} })).statusCode).toBe(403);
    expect(calls).toEqual([]);
  });

  it('hiện nút tất cả, lĩnh vực đang hiển thị và trạng thái đích theo lựa chọn hiện tại', async () => {
    const { app, bot, calls } = await setup((sql) => {
      if (sql.startsWith('SELECT all_domains')) return rowsResult([{ all_domains: false }]);
      if (sql.includes('FROM tag_definitions')) {
        return rowsResult([
          { id: 70, slug: 'energy', display_label: 'Năng lượng' },
          { id: 74, slug: 'agriculture', display_label: 'Nông nghiệp' },
        ]);
      }
      if (sql.startsWith('SELECT domain_slug')) return rowsResult([{ domain_slug: 'agriculture' }]);
      return emptyResult();
    });
    expect((await post(app, message('/linhvuc'))).statusCode).toBe(200);
    expect(calls.find(({ sql }) => sql.includes('FROM tag_definitions'))?.sql)
      .toContain('AND is_active ORDER BY sort_order');
    expect(bot.sendMessage).toHaveBeenCalledWith(String(chat.id), expect.any(String), 10000, {
      inline_keyboard: [
        [{ text: '⬜ Tất cả lĩnh vực', callback_data: 'a:1' }],
        [{ text: '⬜ Năng lượng', callback_data: 'd:70:1' }],
        [{ text: '✅ Nông nghiệp', callback_data: 'd:74:0' }],
      ],
    });
  });

  it('luôn answer callback, kể cả khi lỗi Telegram hoặc giao dịch thất bại', async () => {
    let fail = false;
    const { app, bot } = await setup((sql) => {
      if (fail && sql.includes('SELECT all_domains')) throw new Error('private failure detail');
      if (sql.includes('SELECT all_domains')) return rowsResult([{ all_domains: false }]);
      return emptyResult();
    });
    bot.editMessageReplyMarkup.mockRejectedValueOnce(new Error('private Telegram failure detail'));
    expect((await post(app, callback('a:0'))).statusCode).toBe(200);
    expect(bot.answerCallbackQuery).toHaveBeenCalledTimes(1);

    fail = true;
    const response = await post(app, callback('a:1'));
    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain('private failure detail');
    expect(bot.answerCallbackQuery).toHaveBeenLastCalledWith('cb-1', expect.stringContaining('Chưa lưu được'), 10000);
  });

  it('rate-limits only sends, still commits /stop and answers callbacks', async () => {
    let now = 0;
    const { app, bot, calls } = await setup((sql) => {
      if (sql.includes('SELECT all_domains')) return rowsResult([{ all_domains: false }]);
      return emptyResult();
    }, true, () => now);

    for (let index = 0; index < 10; index += 1) {
      now = index * 1000;
      await post(app, message('/help'));
    }
    expect(bot.sendMessage).toHaveBeenCalledTimes(10);
    await post(app, message('/stop'));
    expect(calls.at(-1)?.sql).toMatch(/^DELETE FROM telegram_subscribers/);
    expect(bot.sendMessage).toHaveBeenCalledTimes(10);

    await post(app, callback('a:0'));
    expect(bot.editMessageReplyMarkup).toHaveBeenCalledTimes(1);
    expect(bot.answerCallbackQuery).toHaveBeenCalledWith('cb-1', expect.stringContaining('không nhận'), 10000);
    await post(app, callback('d:999:1'));
    expect(bot.editMessageReplyMarkup).toHaveBeenCalledTimes(1);
    expect(bot.answerCallbackQuery).toHaveBeenLastCalledWith('cb-1', expect.stringContaining('/linhvuc'), 10000);

    now = 60001;
    await post(app, message('/help'));
    expect(bot.sendMessage).toHaveBeenCalledTimes(11);
  });

  it('caps sends in the same window after concurrent subscriber reads finish', async () => {
    let now = 0;
    let reads = 0;
    let firstBatchReady!: () => void;
    let secondBatchReady!: () => void;
    let releaseReads!: () => void;
    const firstReads = new Promise<void>((resolve) => { firstBatchReady = resolve; });
    const secondReads = new Promise<void>((resolve) => { secondBatchReady = resolve; });
    const dbGate = new Promise<void>((resolve) => { releaseReads = resolve; });

    const { app, bot } = await setup(async (sql) => {
      if (sql.startsWith('SELECT created_at::text')) {
        reads += 1;
        if (reads === 5) firstBatchReady();
        if (reads === 10) secondBatchReady();
        await dbGate;
      }
      return emptyResult();
    }, true, () => now);

    const sendStarts: number[] = [];
    bot.sendMessage.mockImplementation(async () => {
      sendStarts.push(now);
      return { status: 'sent' };
    });

    const messages = (offset: number) => Array.from({ length: 5 }, (_, index) =>
      post(app, message('hello', 'private', chat.id + offset + index)),
    );
    const requests = [...messages(0)];
    try {
      await firstReads;
      now = 1001;
      requests.push(...messages(5));
      await secondReads;
    } finally {
      releaseReads();
    }
    const responses = await Promise.all(requests);
    expect(responses.map(({ statusCode }) => statusCode)).toEqual(Array(10).fill(200));
    expect(sendStarts).toEqual(Array(5).fill(1001));
  });


  it('limits guidance for ordinary messages per chat and five sends per second globally', async () => {
    let now = 0;
    const { app, bot } = await setup(undefined, true, () => now);
    await post(app, message('hi'));
    await post(app, message('hi again'));
    expect(bot.sendMessage).toHaveBeenCalledTimes(1);
    for (let index = 1; index <= 5; index += 1) {
      await post(app, message('/help', 'private', chat.id + index));
    }
    expect(bot.sendMessage).toHaveBeenCalledTimes(5);
    now = 1001;
    await post(app, message('still limited'));
    await post(app, message('/help', 'private', chat.id + 5));
    expect(bot.sendMessage).toHaveBeenCalledTimes(6);
  });
});
