// @vitest-environment node
// Kịch bản đầu cuối đăng ký Telegram (R-36, CR-060): qua HTTP inject, PostgreSQL thật, bot giả ghi lại lời gọi.
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { SHEET_COLUMNS } from '@aih/core';
import { buildApp } from '../app.ts';
import type { InlineKeyboardMarkup, TelegramBot } from '../modules/notifications/telegram-bot.ts';
import type { SheetsClient } from '../modules/sync/sheets-client.ts';

// Chỉ chạy khi đặt NOTIFY_GATE_DATABASE_URL trỏ DB TẠM trên localhost (đã áp migration 0001–0009).
const GATE_URL = process.env.NOTIFY_GATE_DATABASE_URL ?? '';
const SECRET = 'e2e-secret_for-test';
const WEB_BASE_URL = 'https://web.example.test';
const ALICE = '9070001';
const BOB = '9070002';
const HEADER = [...SHEET_COLUMNS];

interface SentMessage {
  chatId: string;
  text: string;
  markup?: InlineKeyboardMarkup;
}

function assertLocalGateUrl(url: string): void {
  const host = new URL(url).hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') {
    throw new Error('NOTIFY_GATE_DATABASE_URL phải trỏ localhost/127.0.0.1 (DB tạm), không chạy gate trên host khác.');
  }
}

function sheetRow(id: string, title: string, domain: string): string[] {
  const values: Record<string, string> = {
    id, title, domain, techType: 'software', status: 'archive', addedDate: '2026-12-01',
    location: 'Huế', summary: 'S', software: 'AI', reason: 'R', impact: 'I', operationDetails: 'O',
    updatedAt: '2026-12-01 09:30',
  };
  return SHEET_COLUMNS.map((column) => values[column] ?? '');
}

describe.skipIf(GATE_URL === '')('gate Postgres thật: đăng ký Telegram đầu cuối', () => {
  let pool: Pool;
  let sheetRows: unknown[][] = [];
  let sent: SentMessage[] = [];

  const bot: TelegramBot = {
    async sendMessage(chatId, text, _timeoutMs, markup) {
      sent.push({ chatId, text, markup });
      return { status: 'sent' };
    },
    async editMessageReplyMarkup() {
      return { status: 'sent' };
    },
    async answerCallbackQuery() {
      return { status: 'sent' };
    },
    async call() {
      return { status: 'sent', result: null };
    },
  };
  const sheetsClient: SheetsClient = {
    async readRows() {
      return sheetRows;
    },
  };

  beforeAll(() => {
    assertLocalGateUrl(GATE_URL);
    pool = new Pool({ connectionString: GATE_URL });
  });

  beforeEach(async () => {
    sent = [];
    sheetRows = [HEADER];
    await pool.query(
      'TRUNCATE telegram_subscribers, telegram_deliveries, ai_solutions, sync_logs, tag_definitions RESTART IDENTITY CASCADE',
    );
  });

  afterAll(async () => {
    // Dọn dữ liệu để file gate chạy sau không thấy lĩnh vực hay người đăng ký còn sót.
    await pool.query('TRUNCATE telegram_subscribers, telegram_deliveries, ai_solutions, sync_logs, tag_definitions RESTART IDENTITY CASCADE');
    await pool.end();
  });

  async function startApp(): Promise<FastifyInstance> {
    return buildApp({
      pool,
      sheetsClient,
      notifier: { client: bot, webBaseUrl: WEB_BASE_URL },
      telegramWebhook: { bot, secret: SECRET },
    });
  }

  async function postUpdate(app: FastifyInstance, payload: object): Promise<void> {
    const response = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET },
      payload,
    });
    expect(response.statusCode).toBe(200);
  }

  function command(app: FastifyInstance, chatId: string, text: string) {
    return postUpdate(app, { message: { chat: { id: Number(chatId), type: 'private' }, text } });
  }

  function tap(app: FastifyInstance, chatId: string, data: string) {
    return postUpdate(app, {
      callback_query: { id: `cb-${chatId}-${data}`, data, message: { chat: { id: Number(chatId), type: 'private' }, message_id: 7 } },
    });
  }

  // Nút lĩnh vực lấy từ tin /linhvuc gần nhất, đúng như người dùng thấy trên Telegram.
  function latestKeyboard(chatId: string): InlineKeyboardMarkup {
    const markup = sent.filter((message) => message.chatId === chatId && message.markup).at(-1)?.markup;
    if (!markup) throw new Error(`chat ${chatId} chưa nhận bàn phím`);
    return markup;
  }

  function solutionTextsFor(chatId: string): string {
    return sent
      .filter((message) => message.chatId === chatId && message.text.includes('/solutions/'))
      .map((message) => message.text)
      .join('\n');
  }

  async function countRows(sql: string, params: string[]): Promise<number> {
    const { rows } = await pool.query<{ n: string }>(sql, params);
    return Number(rows[0]?.n ?? 0);
  }

  it('hai người /start, một người chọn riêng, đồng bộ có bài mới hai lĩnh vực, /stop thì không nhận và không còn dòng nào', async () => {
    const app = await startApp();
    try {
      // Đồng bộ nền: bài có sẵn không được gửi cho ai.
      sheetRows = [HEADER, sheetRow('base', 'Bài nền', 'Nông nghiệp')];
      expect((await app.inject({ method: 'POST', url: '/api/sync' })).statusCode).toBe(200);

      await command(app, ALICE, '/start');
      await command(app, BOB, '/start');

      // Bob chỉ chọn Nông nghiệp: tắt "Tất cả" rồi bật đúng lĩnh vực đó qua nút.
      await command(app, BOB, '/linhvuc');
      await tap(app, BOB, 'a:0');
      const domainButton = latestKeyboard(BOB).inline_keyboard.flat().find((button) => button.callback_data.startsWith('d:'));
      const tagId = domainButton?.callback_data.split(':')[1];
      expect(tagId).toMatch(/^\d+$/);
      await tap(app, BOB, `d:${tagId}:1`);
      expect(await countRows('SELECT COUNT(*) AS n FROM telegram_subscriber_domains WHERE chat_id = $1 AND domain_slug = $2', [BOB, 'nong-nghiep']))
        .toBe(1);

      // Bài mới thuộc hai lĩnh vực: Nông nghiệp (đã có) và Y tế (tạo ở lượt này).
      sheetRows = [
        HEADER,
        sheetRow('base', 'Bài nền', 'Nông nghiệp'),
        sheetRow('a1', 'Bài nông nghiệp', 'Nông nghiệp'),
        sheetRow('b1', 'Bài y tế', 'Y tế'),
      ];
      expect((await app.inject({ method: 'POST', url: '/api/sync' })).statusCode).toBe(200);
      expect(solutionTextsFor(ALICE)).toContain('Bài nông nghiệp');
      expect(solutionTextsFor(ALICE)).toContain('Bài y tế');
      expect(solutionTextsFor(BOB)).toContain('Bài nông nghiệp');
      expect(solutionTextsFor(BOB)).not.toContain('Bài y tế');
      expect(solutionTextsFor(BOB)).not.toContain('Bài nền');

      // Bob dừng: lượt đồng bộ sau không gửi cho Bob và không còn dòng nào của Bob.
      await command(app, BOB, '/stop');
      const bobBefore = solutionTextsFor(BOB);
      sheetRows = [...sheetRows, sheetRow('c1', 'Bài mới sau khi dừng', 'Nông nghiệp')];
      expect((await app.inject({ method: 'POST', url: '/api/sync' })).statusCode).toBe(200);

      expect(solutionTextsFor(ALICE)).toContain('Bài mới sau khi dừng');
      expect(solutionTextsFor(BOB)).toBe(bobBefore);
      expect(await countRows('SELECT COUNT(*) AS n FROM telegram_subscribers WHERE chat_id = $1', [BOB])).toBe(0);
      expect(await countRows('SELECT COUNT(*) AS n FROM telegram_subscriber_domains WHERE chat_id = $1', [BOB])).toBe(0);
      expect(await countRows('SELECT COUNT(*) AS n FROM telegram_deliveries WHERE chat_id = $1', [BOB])).toBe(0);
      expect(await countRows('SELECT COUNT(*) AS n FROM telegram_subscribers WHERE chat_id = $1', [ALICE])).toBe(1);
    } finally {
      await app.close();
    }
  });
});
