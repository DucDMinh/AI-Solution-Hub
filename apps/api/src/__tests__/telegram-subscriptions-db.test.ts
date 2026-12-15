// @vitest-environment node
import type { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.ts';
import type { TelegramBot } from '../modules/notifications/telegram-bot.ts';

const gateUrl = process.env.NOTIFY_GATE_DATABASE_URL ?? '';
const chatId = 9060001;
const otherChat = 9060002;
const prefix = 'tg-webhook-gate-';
const slugA = prefix + 'a';
const slugB = prefix + 'b';
const slugHidden = prefix + 'hidden';
const secret = 'scope-70-gate';
const chat = { id: chatId, type: 'private' };
const sent = { status: 'sent' } as const;
const bot = {
  sendMessage: vi.fn<TelegramBot['sendMessage']>(async () => sent),
  editMessageReplyMarkup: vi.fn<TelegramBot['editMessageReplyMarkup']>(async () => sent),
  answerCallbackQuery: vi.fn<TelegramBot['answerCallbackQuery']>(async () => sent),
  call: async () => ({ ...sent, result: null }),
};

describe.skipIf(!gateUrl)('webhook Telegram trên PostgreSQL thật', () => {
  let pool: Pool;
  let app: FastifyInstance;
  let ids = new Map<string, number>();

  async function clearFixtures(): Promise<void> {
    await pool.query('DELETE FROM telegram_subscribers WHERE chat_id = ANY($1::bigint[])', [[chatId, otherChat]]);
    await pool.query('DELETE FROM ai_solutions WHERE id LIKE $1', [prefix + '%']);
    await pool.query("DELETE FROM tag_definitions WHERE group_key = 'domain' AND slug LIKE $1", [prefix + '%']);
  }

  beforeAll(async () => {
    const { hostname } = new URL(gateUrl);
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
      throw new Error('NOTIFY_GATE_DATABASE_URL phải trỏ đến PostgreSQL thử nghiệm trên loopback.');
    }
    pool = new Pool({ connectionString: gateUrl });
  });

  beforeEach(async () => {
    app = await buildApp({ pool, telegramWebhook: { secret, bot } });
    await clearFixtures();
    const { rows } = await pool.query<{ id: number; slug: string }>(
      `INSERT INTO tag_definitions (group_key, slug, display_label, sort_order, is_active)
       VALUES ('domain', $1, $1, 20, true), ('domain', $2, $2, 10, true), ('domain', $3, $3, 30, false)
       RETURNING id, slug`, [slugA, slugB, slugHidden],
    );
    ids = new Map(rows.map(({ id, slug }) => [slug, id]));
  });

  afterEach(async () => {
    await app?.close();
  });

  afterAll(async () => {
    try {
      if (pool) await clearFixtures();
    } finally {
      await pool?.end();
    }
  });

  function post(payload: object) {
    return app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': secret },
      payload,
    });
  }

  async function command(text: string, id = chatId): Promise<void> {
    expect((await post({ message: { chat: { ...chat, id }, text } })).statusCode).toBe(200);
  }

  async function select(data: string, callbackId = 'gate-callback'): Promise<void> {
    expect((await post({ callback_query: { id: callbackId, message: { chat, message_id: 7 }, data } })).statusCode).toBe(200);
  }

  async function selected(id = chatId): Promise<string[]> {
    const { rows } = await pool.query<{ domain_slug: string }>(
      'SELECT domain_slug FROM telegram_subscriber_domains WHERE chat_id = $1 ORDER BY domain_slug', [id],
    );
    return rows.map(({ domain_slug }) => domain_slug);
  }

  async function queue(suffix: string, domain: string, state: string, id = chatId): Promise<void> {
    const solutionId = prefix + suffix;
    await pool.query(
      `INSERT INTO ai_solutions (id, title, domain, tech_type, status, added_date, location, summary, software, reason, impact,
        operation_details) VALUES ($1::varchar, $1::text, $2, 'software', 'new', '2026-12-01', 'Huế', 'S', 'AI', 'R', 'I', 'O')
        ON CONFLICT (id) DO NOTHING`, [solutionId, domain],
    );
    await pool.query('INSERT INTO telegram_deliveries (chat_id, solution_id, state) VALUES ($1, $2, $3)', [
      id, solutionId, state,
    ]);
  }

  it('giữ lựa chọn khi /start lặp và xoá cascade khi /stop lặp', async () => {
    await command('/start payload');
    await select(`d:${ids.get(slugA)}:0`);
    await command('/start@bot');
    expect(await selected()).toEqual([slugB]);
    await queue('cascade', slugB, 'pending');

    await command('/stop');
    await command('/stop');
    expect((await pool.query('SELECT chat_id FROM telegram_subscribers WHERE chat_id = $1', [chatId])).rowCount).toBe(0);
    expect((await pool.query('SELECT chat_id FROM telegram_deliveries WHERE chat_id = $1', [chatId])).rowCount).toBe(0);
    expect(await selected()).toEqual([]);
  });

  it('tuần tự hoá hai callback đồng thời và giữ nguyên khi phát lại hoặc chọn thẻ ẩn', async () => {
    await command('/start');
    await select('a:0');
    await Promise.all([select(`d:${ids.get(slugA)}:1`, 'a-on'), select(`d:${ids.get(slugB)}:1`, 'b-on')]);
    await select(`d:${ids.get(slugA)}:1`, 'a-on');
    await select(`d:${ids.get(slugHidden)}:1`);
    expect(await selected()).toEqual([slugA, slugB]);
    const { rows } = await pool.query('SELECT all_domains FROM telegram_subscribers WHERE chat_id = $1', [chatId]);
    expect(rows).toEqual([{ all_domains: false }]);
    await select('a:1');
    expect(await selected()).toEqual([]);
    expect((await pool.query('SELECT all_domains FROM telegram_subscribers WHERE chat_id = $1', [chatId])).rows)
      .toEqual([{ all_domains: true }]);
  });

  it('xoá delivery pending/failed của lĩnh vực bỏ chọn, giữ sent/sending và delivery chat khác', async () => {
    await command('/start');
    await command('/start', otherChat);
    await queue('pending-a', slugA, 'pending');
    await queue('failed-a', slugA, 'failed');
    await queue('sent-a', slugA, 'sent');
    await queue('sending-a', slugA, 'sending');
    await queue('pending-b', slugB, 'pending');
    await queue('pending-a', slugA, 'pending', otherChat);

    await select(`d:${ids.get(slugA)}:0`);
    const { rows } = await pool.query<{ state: string; solution_id: string }>(
      'SELECT state, solution_id FROM telegram_deliveries WHERE chat_id = $1 ORDER BY solution_id', [chatId],
    );
    expect(rows).toEqual([
      { state: 'pending', solution_id: prefix + 'pending-b' },
      { state: 'sending', solution_id: prefix + 'sending-a' },
      { state: 'sent', solution_id: prefix + 'sent-a' },
    ]);
    expect((await pool.query('SELECT chat_id FROM telegram_deliveries WHERE chat_id = $1', [otherChat])).rowCount).toBe(1);
  });

  it.each(['message', 'stop', 'callback'] as const)(
    'kết quả blocked đến muộn từ %s không xoá đăng ký sau khi đăng ký lại',
    async (source) => {
      await command('/start');
      let entered!: () => void;
      let complete!: (result: { status: 'blocked' }) => void;
      const telegramStarted = new Promise<void>((resolve) => { entered = resolve; });
      const telegramResult = new Promise<{ status: 'blocked' }>((resolve) => { complete = resolve; });
      const waitForTelegram = () => {
        entered();
        return telegramResult;
      };

      if (source === 'callback') bot.editMessageReplyMarkup.mockImplementationOnce(waitForTelegram);
      else bot.sendMessage.mockImplementationOnce(waitForTelegram);
      const late = source === 'callback'
        ? select('a:0')
        : command(source === 'stop' ? '/stop' : '/help');

      try {
        await Promise.race([
          telegramStarted,
          late.then(() => { throw new Error('Expected first Telegram reply to stay in flight'); }),
        ]);
        if (source !== 'stop') await command('/stop');
        await command('/start');
        const before = await pool.query('SELECT created_at::text FROM telegram_subscribers WHERE chat_id = $1', [chatId]);
        expect(before.rowCount).toBe(1);
        complete({ status: 'blocked' });
        await late;
        const after = await pool.query('SELECT created_at::text FROM telegram_subscribers WHERE chat_id = $1', [chatId]);
        expect(after.rows).toEqual(before.rows);
      } finally {
        complete({ status: 'blocked' });
        await late;
      }
    },
  );

  it('blocked xoá đúng đăng ký đang nhận phản hồi và các delivery của chat đó', async () => {
    await command('/start');
    await queue('blocked-current', slugA, 'pending');
    bot.sendMessage.mockResolvedValueOnce({ status: 'blocked' });
    await command('/help');
    expect((await pool.query('SELECT chat_id FROM telegram_subscribers WHERE chat_id = $1', [chatId])).rowCount).toBe(0);
    expect((await pool.query('SELECT chat_id FROM telegram_deliveries WHERE chat_id = $1', [chatId])).rowCount).toBe(0);
  });

  it('gộp tag domain và chuyển lựa chọn nguồn, kể cả khi đã chọn đích', async () => {
    await command('/start');
    await command('/start', otherChat);
    await pool.query('UPDATE telegram_subscribers SET all_domains = false WHERE chat_id = ANY($1::bigint[])', [[chatId, otherChat]]);
    await pool.query(
      'INSERT INTO telegram_subscriber_domains (chat_id, domain_slug) VALUES ($1, $3), ($1, $4), ($2, $3)',
      [chatId, otherChat, slugA, slugB],
    );
    const response = await app.inject({
      method: 'POST', url: '/api/tags/merge', payload: { sourceTagIds: [ids.get(slugA)], targetTagId: ids.get(slugB) },
    });
    expect(response.statusCode).toBe(200);
    expect(await selected()).toEqual([slugB]);
    expect(await selected(otherChat)).toEqual([slugB]);
  });
});
