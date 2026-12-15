// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { notifierFromEnv } from '../modules/notifications/config.ts';
import {
  createTelegramClient,
  redactSecret,
  type FetchLike,
} from '../modules/notifications/telegram-client.ts';

const WEB_BASE_URL = 'https://aihub.ntasolution.vn';
const TOKEN = '123456:ABC-secret-token';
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

describe('redactSecret', () => {
  it('thay mọi lần xuất hiện của secret bằng ***', () => {
    expect(redactSecret(`a ${TOKEN} b ${TOKEN}`, TOKEN)).toBe('a *** b ***');
  });

  it('secret rỗng thì giữ nguyên chuỗi', () => {
    expect(redactSecret('abc', '')).toBe('abc');
  });
});

describe('createTelegramClient với fetch giả', () => {
  it('200 trả sent, và request đúng hình: POST, URL có token, body không parse_mode, tắt link preview, có signal', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => jsonResponse(200, { ok: true }));
    const client = createTelegramClient({ token: TOKEN, chatId: CHAT_ID, fetchImpl });

    const result = await client.sendMessage('Xin chào', 4_000);

    expect(result).toEqual({ status: 'sent' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(init.method).toBe('POST');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.chat_id).toBe(CHAT_ID);
    expect(body.text).toBe('Xin chào');
    expect(body.link_preview_options).toEqual({ is_disabled: true });
    expect('parse_mode' in body).toBe(false);
  });

  it('HTTP 429 trả rate_limited', async () => {
    const client = createTelegramClient({
      token: TOKEN,
      chatId: CHAT_ID,
      fetchImpl: async () => jsonResponse(429, { ok: false, description: 'Too Many Requests' }),
    });

    expect(await client.sendMessage('x', 1_000)).toEqual({ status: 'rate_limited' });
  });

  it('HTTP 400 trả failed kèm description đã lọc token', async () => {
    const client = createTelegramClient({
      token: TOKEN,
      chatId: CHAT_ID,
      fetchImpl: async () => jsonResponse(400, { ok: false, description: `bad ${TOKEN} chat` }),
    });

    const result = await client.sendMessage('x', 1_000);

    expect(result.status).toBe('failed');
    const message = (result as { message: string }).message;
    expect(message).toContain('Telegram HTTP 400');
    expect(message).toContain('***');
    expect(message).not.toContain(TOKEN);
  });

  it('HTTP 500 không có JSON vẫn trả failed với mã HTTP', async () => {
    const client = createTelegramClient({
      token: TOKEN,
      chatId: CHAT_ID,
      fetchImpl: async () => new Response('<html>oops</html>', { status: 500 }),
    });

    expect(await client.sendMessage('x', 1_000)).toEqual({
      status: 'failed',
      message: 'Telegram HTTP 500',
    });
  });

  it('server không trả lời: signal timeout làm sendMessage trả timeout (không treo)', async () => {
    const client = createTelegramClient({ token: TOKEN, chatId: CHAT_ID, fetchImpl: hangingFetch() });

    expect(await client.sendMessage('x', 30)).toEqual({ status: 'timeout' });
  });

  it('fetch ném lỗi mạng: trả failed với tên lỗi, không đưa message/URL có token ra ngoài', async () => {
    const client = createTelegramClient({
      token: TOKEN,
      chatId: CHAT_ID,
      fetchImpl: async () => {
        throw new TypeError(`connect ECONNREFUSED https://api.telegram.org/bot${TOKEN}/sendMessage`);
      },
    });

    const result = await client.sendMessage('x', 1_000);

    expect(result).toEqual({ status: 'failed', message: 'Không gọi được Telegram (TypeError)' });
    expect(JSON.stringify(result)).not.toContain(TOKEN);
  });
});
