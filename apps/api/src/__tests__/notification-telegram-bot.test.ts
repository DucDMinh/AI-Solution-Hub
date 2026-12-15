// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { botFromEnv, webhookConfigFromEnv } from '../modules/notifications/config.ts';
import { createTelegramBot, type FetchLike } from '../modules/notifications/telegram-bot.ts';

// Token và secret đều là giá trị giả, chỉ dùng trong test; không gọi Telegram thật.
const FAKE_TOKEN = '000000:FAKE-TEST-TOKEN';
const FAKE_WEBHOOK_SECRET = 'fake-webhook-secret-for-test';
const CHAT_ID = '-1001234567890';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

// Server không bao giờ trả lời: chỉ kết thúc khi signal bị abort (timeout).
function hangingFetch(): FetchLike {
  return (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
    });
}

function botWith(fetchImpl: FetchLike) {
  return createTelegramBot({ token: FAKE_TOKEN, fetchImpl });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createTelegramBot.sendMessage', () => {
  it('200 trả sent; request đúng hình: POST tới sendMessage, chat_id là chuỗi, không parse_mode, tắt link preview, có signal', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => jsonResponse(200, { ok: true }));
    const bot = botWith(fetchImpl);

    const result = await bot.sendMessage(CHAT_ID, 'Xin chào', 4_000);

    expect(result).toEqual({ status: 'sent' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`https://api.telegram.org/bot${FAKE_TOKEN}/sendMessage`);
    expect(init.method).toBe('POST');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.chat_id).toBe(CHAT_ID);
    expect(typeof body.chat_id).toBe('string');
    expect(body.text).toBe('Xin chào');
    expect(body.link_preview_options).toEqual({ is_disabled: true });
    expect('parse_mode' in body).toBe(false);
    expect('reply_markup' in body).toBe(false);
  });

  it('có replyMarkup thì gửi kèm reply_markup', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => jsonResponse(200, { ok: true }));
    const replyMarkup = { inline_keyboard: [[{ text: 'Tất cả', callback_data: 'all:on' }]] };

    await botWith(fetchImpl).sendMessage(CHAT_ID, 'x', 1_000, replyMarkup);

    const body = JSON.parse(String(fetchImpl.mock.calls[0][1].body)) as Record<string, unknown>;
    expect(body.reply_markup).toEqual(replyMarkup);
  });

  it('403 trả blocked', async () => {
    const bot = botWith(async () => jsonResponse(403, { ok: false, description: 'Forbidden: bot was blocked by the user' }));

    expect(await bot.sendMessage(CHAT_ID, 'x', 1_000)).toEqual({ status: 'blocked' });
  });

  it('400 mô tả "chat not found" trả blocked (không phân biệt hoa thường)', async () => {
    const bot = botWith(async () => jsonResponse(400, { ok: false, description: 'Bad Request: Chat Not Found' }));

    expect(await bot.sendMessage(CHAT_ID, 'x', 1_000)).toEqual({ status: 'blocked' });
  });

  it('400 mô tả khác trả failed kèm mã HTTP và mô tả', async () => {
    const bot = botWith(async () => jsonResponse(400, { ok: false, description: 'Bad Request: message is too long' }));

    expect(await bot.sendMessage(CHAT_ID, 'x', 1_000)).toEqual({
      status: 'failed',
      message: 'Telegram HTTP 400: Bad Request: message is too long',
    });
  });

  it('401 trả failed, không coi là blocked', async () => {
    const bot = botWith(async () => jsonResponse(401, { ok: false, description: 'Unauthorized' }));

    expect(await bot.sendMessage(CHAT_ID, 'x', 1_000)).toEqual({
      status: 'failed',
      message: 'Telegram HTTP 401: Unauthorized',
    });
  });

  it('429 có parameters.retry_after trả rate_limited kèm đúng số giây', async () => {
    const bot = botWith(async () =>
      jsonResponse(429, {
        ok: false,
        description: 'Too Many Requests: retry after 7',
        parameters: { retry_after: 7 },
      }),
    );

    expect(await bot.sendMessage(CHAT_ID, 'x', 1_000)).toEqual({
      status: 'rate_limited',
      retryAfterSeconds: 7,
    });
  });

  it.each([
    ['thiếu parameters', undefined],
    ['retry_after không phải số', 'soon'],
    ['retry_after bằng 0', 0],
    ['retry_after âm', -3],
    ['retry_after là null', null],
  ])('429 %s thì coi là lớn hơn ngân sách lượt 30 giây', async (_label, retryAfter) => {
    const parameters = retryAfter === undefined ? undefined : { retry_after: retryAfter };
    const bot = botWith(async () =>
      jsonResponse(429, { ok: false, description: 'Too Many Requests', parameters }),
    );

    const result = await bot.sendMessage(CHAT_ID, 'x', 1_000);

    expect(result.status).toBe('rate_limited');
    expect((result as { retryAfterSeconds: number }).retryAfterSeconds).toBeGreaterThan(30);
  });

  it('server không trả lời: signal timeout làm trả timeout (không treo)', async () => {
    const bot = botWith(hangingFetch());

    expect(await bot.sendMessage(CHAT_ID, 'x', 30)).toEqual({ status: 'timeout' });
  });

  it('fetch ném lỗi mạng: trả failed với tên lỗi, không đưa message/URL có token ra ngoài', async () => {
    const bot = botWith(async () => {
      throw new TypeError(`connect ECONNREFUSED https://api.telegram.org/bot${FAKE_TOKEN}/sendMessage`);
    });

    const result = await bot.sendMessage(CHAT_ID, 'x', 1_000);

    expect(result).toEqual({ status: 'failed', message: 'Không gọi được Telegram (TypeError)' });
    expect(JSON.stringify(result)).not.toContain(FAKE_TOKEN);
  });

  it('description của Telegram có token thì được lọc thành ***', async () => {
    const bot = botWith(async () =>
      jsonResponse(500, { ok: false, description: `oops ${FAKE_TOKEN} oops` }),
    );

    const result = await bot.sendMessage(CHAT_ID, 'x', 1_000);

    expect(result.status).toBe('failed');
    const message = (result as { message: string }).message;
    expect(message).toContain('***');
    expect(message).not.toContain(FAKE_TOKEN);
  });

  it('không ghi token ra console trên mọi nhánh lỗi', async () => {
    const consoleSpies = [
      vi.spyOn(console, 'log').mockImplementation(() => {}),
      vi.spyOn(console, 'warn').mockImplementation(() => {}),
      vi.spyOn(console, 'error').mockImplementation(() => {}),
    ];
    const bot = botWith(async () => {
      throw new TypeError(`fetch failed ${FAKE_TOKEN}`);
    });

    await bot.sendMessage(CHAT_ID, 'x', 1_000);

    for (const spy of consoleSpies) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain(FAKE_TOKEN);
    }
  });
});

describe('createTelegramBot các method khác', () => {
  it('editMessageReplyMarkup gọi đúng method, gửi chat_id, message_id và reply_markup', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => jsonResponse(200, { ok: true }));
    const replyMarkup = { inline_keyboard: [[{ text: 'Stop', callback_data: 'stop' }]] };

    const result = await botWith(fetchImpl).editMessageReplyMarkup(CHAT_ID, 42, replyMarkup, 2_000);

    expect(result).toEqual({ status: 'sent' });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`https://api.telegram.org/bot${FAKE_TOKEN}/editMessageReplyMarkup`);
    expect(JSON.parse(String(init.body))).toEqual({
      chat_id: CHAT_ID,
      message_id: 42,
      reply_markup: replyMarkup,
    });
  });

  it('answerCallbackQuery gọi đúng method với callback_query_id và text', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => jsonResponse(200, { ok: true }));

    const result = await botWith(fetchImpl).answerCallbackQuery('cb-1', 'Đã cập nhật', 2_000);

    expect(result).toEqual({ status: 'sent' });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`https://api.telegram.org/bot${FAKE_TOKEN}/answerCallbackQuery`);
    expect(JSON.parse(String(init.body))).toEqual({ callback_query_id: 'cb-1', text: 'Đã cập nhật' });
  });

  it('call gửi body tùy ý tới method chỉ định và trả kết quả cùng kiểu', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => jsonResponse(200, { ok: true, result: true }));

    const result = await botWith(fetchImpl).call('setWebhook', { url: 'https://example.test/hook' }, 3_000);

    expect(result).toEqual({ status: 'sent', result: true });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`https://api.telegram.org/bot${FAKE_TOKEN}/setWebhook`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ url: 'https://example.test/hook' });
  });

  it('call trả nguyên result của Telegram để script đọc được dữ liệu như getWebhookInfo', async () => {
    const webhookInfo = { url: 'https://example.test/api/telegram/webhook', pending_update_count: 0 };
    const bot = botWith(async () => jsonResponse(200, { ok: true, result: webhookInfo }));

    expect(await bot.call('getWebhookInfo', {}, 2_000)).toEqual({ status: 'sent', result: webhookInfo });
  });

  it('call hết thời gian chờ trả timeout', async () => {
    expect(await botWith(hangingFetch()).call('getMe', {}, 30)).toEqual({ status: 'timeout' });
  });
});

describe('botFromEnv và webhookConfigFromEnv', () => {
  it('botFromEnv thiếu TELEGRAM_BOT_TOKEN thì trả null và cảnh báo nêu đúng tên biến', () => {
    const warn = vi.fn();

    expect(botFromEnv({ TELEGRAM_BOT_TOKEN: '   ' }, warn)).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('TELEGRAM_BOT_TOKEN');
  });

  it('botFromEnv đủ token thì trả bot dùng được', () => {
    const warn = vi.fn();

    const bot = botFromEnv({ TELEGRAM_BOT_TOKEN: FAKE_TOKEN }, warn);

    expect(bot).not.toBeNull();
    expect(typeof bot?.sendMessage).toBe('function');
    expect(warn).not.toHaveBeenCalled();
  });

  it('webhookConfigFromEnv thiếu TELEGRAM_WEBHOOK_SECRET thì trả null và cảnh báo chỉ nêu tên biến', () => {
    const warn = vi.fn();

    expect(webhookConfigFromEnv({ TELEGRAM_BOT_TOKEN: FAKE_TOKEN }, warn)).toBeNull();
    const message = String(warn.mock.calls[0][0]);
    expect(message).toContain('TELEGRAM_WEBHOOK_SECRET');
    expect(message).not.toContain(FAKE_TOKEN);
  });

  it('webhookConfigFromEnv thiếu TELEGRAM_BOT_TOKEN thì trả null', () => {
    const warn = vi.fn();

    expect(webhookConfigFromEnv({ TELEGRAM_WEBHOOK_SECRET: FAKE_WEBHOOK_SECRET }, warn)).toBeNull();
    expect(String(warn.mock.calls[0][0])).toContain('TELEGRAM_BOT_TOKEN');
  });

  it('webhookConfigFromEnv đủ cấu hình thì trả token và secret đã cắt khoảng trắng', () => {
    const warn = vi.fn();

    const config = webhookConfigFromEnv(
      { TELEGRAM_BOT_TOKEN: ` ${FAKE_TOKEN} `, TELEGRAM_WEBHOOK_SECRET: FAKE_WEBHOOK_SECRET },
      warn,
    );

    expect(config).toEqual({ token: FAKE_TOKEN, webhookSecret: FAKE_WEBHOOK_SECRET });
    expect(warn).not.toHaveBeenCalled();
  });
});
