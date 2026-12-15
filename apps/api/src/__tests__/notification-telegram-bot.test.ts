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

// Header đã về nhưng body chỉ kết thúc khi timeout.
function bodyHangingFetch(status: number): FetchLike {
  return async (_url, init) =>
    new Response(
      new ReadableStream({
        start(controller) {
          init.signal?.addEventListener('abort', () => controller.error(init.signal?.reason));
        },
      }),
      { status },
    );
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

    expect(result).toStrictEqual({ status: 'sent' });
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

  it('thành công không trả khoá result dù Telegram trả Message (chat id, tên, nội dung tin)', async () => {
    const message = {
      message_id: 9,
      chat: { id: -1001234567890, title: 'Nhóm thử' },
      text: 'Xin chào',
    };
    const bot = botWith(async () => jsonResponse(200, { ok: true, result: message }));

    const result = await bot.sendMessage(CHAT_ID, 'Xin chào', 1_000);

    expect(result).toStrictEqual({ status: 'sent' });
    expect('result' in result).toBe(false);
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

    expect(await bot.sendMessage(CHAT_ID, 'x', 1_000)).toStrictEqual({ status: 'blocked' });
  });

  it('400 mô tả "chat not found" trả blocked (không phân biệt hoa thường)', async () => {
    const bot = botWith(async () => jsonResponse(400, { ok: false, description: 'Bad Request: Chat Not Found' }));

    expect(await bot.sendMessage(CHAT_ID, 'x', 1_000)).toStrictEqual({ status: 'blocked' });
  });

  it('400 mô tả khác trả failed kèm mã HTTP và mô tả', async () => {
    const bot = botWith(async () => jsonResponse(400, { ok: false, description: 'Bad Request: message is too long' }));

    expect(await bot.sendMessage(CHAT_ID, 'x', 1_000)).toStrictEqual({
      status: 'failed',
      message: 'Telegram HTTP 400: Bad Request: message is too long',
    });
  });

  it('401 trả failed, không coi là blocked', async () => {
    const bot = botWith(async () => jsonResponse(401, { ok: false, description: 'Unauthorized' }));

    expect(await bot.sendMessage(CHAT_ID, 'x', 1_000)).toStrictEqual({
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

    expect(await bot.sendMessage(CHAT_ID, 'x', 1_000)).toStrictEqual({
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

    expect(await bot.sendMessage(CHAT_ID, 'x', 30)).toStrictEqual({ status: 'timeout' });
  });

  it('fetch ném lỗi mạng: trả failed mà không lộ URL có token', async () => {
    const bot = botWith(async () => {
      throw new TypeError(`connect ECONNREFUSED https://api.telegram.org/bot${FAKE_TOKEN}/sendMessage`);
    });

    const result = await bot.sendMessage(CHAT_ID, 'x', 1_000);

    expect(result).toStrictEqual({ status: 'failed', message: 'Không gọi được Telegram' });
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

describe('createTelegramBot: phản hồi thiếu xác nhận và lỗi transport', () => {
  it('200 với ok:false thì failed, không phải sent', async () => {
    const bot = botWith(async () => jsonResponse(200, { ok: false, description: 'Bad Request: something' }));

    expect(await bot.sendMessage(CHAT_ID, 'x', 1_000)).toStrictEqual({
      status: 'failed',
      message: 'Telegram HTTP 200 nhưng không xác nhận ok: Bad Request: something',
    });
  });

  it('200 với ok:false và description chứa token thì token được lọc', async () => {
    const bot = botWith(async () => jsonResponse(200, { ok: false, description: `leak ${FAKE_TOKEN}` }));

    const result = await bot.sendMessage(CHAT_ID, 'x', 1_000);

    expect(result.status).toBe('failed');
    expect(JSON.stringify(result)).not.toContain(FAKE_TOKEN);
  });

  it('200 với body không phải JSON thì failed', async () => {
    const bot = botWith(async () => new Response('<html>proxy</html>', { status: 200 }));

    expect(await bot.sendMessage(CHAT_ID, 'x', 1_000)).toStrictEqual({
      status: 'failed',
      message: 'Telegram HTTP 200: phản hồi không phải JSON',
    });
  });

  it('200 mà body treo tới timeout thì trả timeout, không trả sent', async () => {
    const bot = botWith(bodyHangingFetch(200));

    expect(await bot.sendMessage(CHAT_ID, 'x', 30)).toStrictEqual({ status: 'timeout' });
  });

  it('403 vẫn trả blocked khi body hết thời gian đọc', async () => {
    const bot = botWith(bodyHangingFetch(403));

    expect(await bot.sendMessage(CHAT_ID, 'x', 30)).toStrictEqual({ status: 'blocked' });
  });

  it('429 dùng thời gian chờ vượt ngân sách khi body hết thời gian đọc', async () => {
    const bot = botWith(bodyHangingFetch(429));

    expect(await bot.sendMessage(CHAT_ID, 'x', 30)).toStrictEqual({
      status: 'rate_limited',
      retryAfterSeconds: 31,
    });
  });

  it('lỗi transport không lộ token dù token nằm trong tên lỗi', async () => {
    const bot = botWith(async () => {
      throw new DOMException(`Bot URL chứa ${FAKE_TOKEN}`, FAKE_TOKEN);
    });

    const result = await bot.sendMessage(CHAT_ID, 'x', 30);

    expect(result.status).toBe('failed');
    expect(JSON.stringify(result)).not.toContain(FAKE_TOKEN);
  });

  it('5xx với body HTML (không JSON) vẫn trả failed chỉ với mã HTTP', async () => {
    const bot = botWith(async () => new Response('<html>bad gateway</html>', { status: 502 }));

    expect(await bot.sendMessage(CHAT_ID, 'x', 1_000)).toStrictEqual({
      status: 'failed',
      message: 'Telegram HTTP 502',
    });
  });
});

describe('createTelegramBot: timeoutMs', () => {
  it.each([0, 0.2, 29.5])('timeoutMs %s không ném lỗi và vẫn trả timeout', async (timeoutMs) => {
    const bot = botWith(hangingFetch());

    expect(await bot.sendMessage(CHAT_ID, 'x', timeoutMs)).toStrictEqual({ status: 'timeout' });
  });
});

describe('createTelegramBot.editMessageReplyMarkup', () => {
  const replyMarkup = { inline_keyboard: [[{ text: 'Stop', callback_data: 'stop' }]] };

  it('thành công gọi đúng method, gửi chat_id, message_id và reply_markup, không trả result', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => jsonResponse(200, { ok: true, result: { message_id: 42 } }));

    const result = await botWith(fetchImpl).editMessageReplyMarkup(CHAT_ID, 42, replyMarkup, 2_000);

    expect(result).toStrictEqual({ status: 'sent' });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`https://api.telegram.org/bot${FAKE_TOKEN}/editMessageReplyMarkup`);
    expect(JSON.parse(String(init.body))).toEqual({
      chat_id: CHAT_ID,
      message_id: 42,
      reply_markup: replyMarkup,
    });
  });

  it('400 "message is not modified" trả sent (bấm lại cùng trạng thái đích là lành tính)', async () => {
    const bot = botWith(async () =>
      jsonResponse(400, { ok: false, description: 'Bad Request: message is not modified' }),
    );

    expect(await bot.editMessageReplyMarkup(CHAT_ID, 42, replyMarkup, 1_000)).toStrictEqual({ status: 'sent' });
  });

  it('"message is not modified" không phân biệt hoa thường', async () => {
    const bot = botWith(async () =>
      jsonResponse(400, { ok: false, description: 'Bad Request: MESSAGE IS NOT MODIFIED' }),
    );

    expect(await bot.editMessageReplyMarkup(CHAT_ID, 42, replyMarkup, 1_000)).toStrictEqual({ status: 'sent' });
  });

  it('"message is not modified" ở HTTP khác 400 vẫn là failed', async () => {
    const bot = botWith(async () =>
      jsonResponse(500, { ok: false, description: 'message is not modified' }),
    );

    expect(await bot.editMessageReplyMarkup(CHAT_ID, 42, replyMarkup, 1_000)).toStrictEqual({
      status: 'failed',
      message: 'Telegram HTTP 500: message is not modified',
    });
  });

  it('400 lỗi khác (message to edit not found) trả failed kèm mô tả', async () => {
    const bot = botWith(async () =>
      jsonResponse(400, { ok: false, description: 'Bad Request: message to edit not found' }),
    );

    expect(await bot.editMessageReplyMarkup(CHAT_ID, 42, replyMarkup, 1_000)).toStrictEqual({
      status: 'failed',
      message: 'Telegram HTTP 400: Bad Request: message to edit not found',
    });
  });

  it('403 trả blocked', async () => {
    const bot = botWith(async () => jsonResponse(403, { ok: false, description: 'Forbidden' }));

    expect(await bot.editMessageReplyMarkup(CHAT_ID, 42, replyMarkup, 1_000)).toStrictEqual({ status: 'blocked' });
  });

  it('429 trả rate_limited kèm retry_after', async () => {
    const bot = botWith(async () =>
      jsonResponse(429, { ok: false, description: 'Too Many Requests', parameters: { retry_after: 4 } }),
    );

    expect(await bot.editMessageReplyMarkup(CHAT_ID, 42, replyMarkup, 1_000)).toStrictEqual({
      status: 'rate_limited',
      retryAfterSeconds: 4,
    });
  });

  it('server không trả lời trả timeout', async () => {
    expect(await botWith(hangingFetch()).editMessageReplyMarkup(CHAT_ID, 42, replyMarkup, 30)).toStrictEqual({
      status: 'timeout',
    });
  });
});

describe('createTelegramBot.answerCallbackQuery', () => {
  it('thành công gọi đúng method với callback_query_id và text, không trả result', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => jsonResponse(200, { ok: true, result: true }));

    const result = await botWith(fetchImpl).answerCallbackQuery('cb-1', 'Đã cập nhật', 2_000);

    expect(result).toStrictEqual({ status: 'sent' });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`https://api.telegram.org/bot${FAKE_TOKEN}/answerCallbackQuery`);
    expect(JSON.parse(String(init.body))).toEqual({ callback_query_id: 'cb-1', text: 'Đã cập nhật' });
  });

  it('400 lỗi (query is too old) trả failed', async () => {
    const bot = botWith(async () =>
      jsonResponse(400, { ok: false, description: 'Bad Request: query is too old' }),
    );

    expect(await bot.answerCallbackQuery('cb-1', 'x', 1_000)).toStrictEqual({
      status: 'failed',
      message: 'Telegram HTTP 400: Bad Request: query is too old',
    });
  });

  it('"message is not modified" chỉ được ngoại lệ với editMessageReplyMarkup, ở đây vẫn failed', async () => {
    const bot = botWith(async () =>
      jsonResponse(400, { ok: false, description: 'Bad Request: message is not modified' }),
    );

    expect((await bot.answerCallbackQuery('cb-1', 'x', 1_000)).status).toBe('failed');
  });

  it('429 trả rate_limited kèm retry_after', async () => {
    const bot = botWith(async () =>
      jsonResponse(429, { ok: false, description: 'Too Many Requests', parameters: { retry_after: 2 } }),
    );

    expect(await bot.answerCallbackQuery('cb-1', 'x', 1_000)).toStrictEqual({
      status: 'rate_limited',
      retryAfterSeconds: 2,
    });
  });

  it('server không trả lời trả timeout', async () => {
    expect(await botWith(hangingFetch()).answerCallbackQuery('cb-1', 'x', 30)).toStrictEqual({ status: 'timeout' });
  });
});

describe('createTelegramBot.call', () => {
  it('gửi body tùy ý tới method chỉ định và trả nguyên result của Telegram', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => jsonResponse(200, { ok: true, result: true }));

    const result = await botWith(fetchImpl).call('setWebhook', { url: 'https://example.test/hook' }, 3_000);

    expect(result).toStrictEqual({ status: 'sent', result: true });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`https://api.telegram.org/bot${FAKE_TOKEN}/setWebhook`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ url: 'https://example.test/hook' });
  });

  it('trả nguyên result của getWebhookInfo để script đọc được dữ liệu', async () => {
    const webhookInfo = { url: 'https://example.test/api/telegram/webhook', pending_update_count: 0 };
    const bot = botWith(async () => jsonResponse(200, { ok: true, result: webhookInfo }));

    expect(await bot.call('getWebhookInfo', {}, 2_000)).toStrictEqual({ status: 'sent', result: webhookInfo });
  });

  it('400 lỗi khác trả failed kèm mô tả đã lọc token', async () => {
    const bot = botWith(async () =>
      jsonResponse(400, { ok: false, description: `Bad Request: bad url ${FAKE_TOKEN}` }),
    );

    const result = await bot.call('setWebhook', { url: 'https://example.test/hook' }, 1_000);

    expect(result.status).toBe('failed');
    expect(JSON.stringify(result)).not.toContain(FAKE_TOKEN);
    expect((result as { message: string }).message).toContain('Telegram HTTP 400: Bad Request: bad url ***');
  });

  it('403 trả blocked', async () => {
    const bot = botWith(async () => jsonResponse(403, { ok: false, description: 'Forbidden' }));

    expect(await bot.call('setMyCommands', { commands: [] }, 1_000)).toStrictEqual({ status: 'blocked' });
  });

  it('429 trả rate_limited kèm retry_after', async () => {
    const bot = botWith(async () =>
      jsonResponse(429, { ok: false, description: 'Too Many Requests', parameters: { retry_after: 3 } }),
    );

    expect(await bot.call('getWebhookInfo', {}, 1_000)).toStrictEqual({
      status: 'rate_limited',
      retryAfterSeconds: 3,
    });
  });

  it('"message is not modified" ở call vẫn là failed', async () => {
    const bot = botWith(async () =>
      jsonResponse(400, { ok: false, description: 'Bad Request: message is not modified' }),
    );

    expect((await bot.call('editMessageText', {}, 1_000)).status).toBe('failed');
  });

  it('200 với ok:false thì failed ngay cả khi gọi qua call', async () => {
    const bot = botWith(async () => jsonResponse(200, { ok: false, description: 'nope' }));

    expect(await bot.call('getWebhookInfo', {}, 1_000)).toStrictEqual({
      status: 'failed',
      message: 'Telegram HTTP 200 nhưng không xác nhận ok: nope',
    });
  });

  it('call hết thời gian chờ trả timeout', async () => {
    expect(await botWith(hangingFetch()).call('getMe', {}, 30)).toStrictEqual({ status: 'timeout' });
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

    expect(config).toStrictEqual({ token: FAKE_TOKEN, webhookSecret: FAKE_WEBHOOK_SECRET });
    expect(warn).not.toHaveBeenCalled();
  });
});
