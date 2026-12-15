// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { CallResult } from '../modules/notifications/telegram-bot.ts';
import {
  pickWebhookInfo, redact, runTelegramWebhookScript, webhookUrlFrom, type ScriptLogger, type WebhookScriptBot,
} from '../scripts/telegram-webhook.ts';

// Giá trị giả, rõ ràng là giả: không phải token hay secret thật.
const FAKE_TOKEN = '111111:FAKE-TOKEN-FOR-TEST';
const FAKE_SECRET = 'fake_secret-for-test_123';
const API_URL = 'https://api.example.test/';
const WEBHOOK_URL = 'https://api.example.test/api/telegram/webhook';
const ENV = { TELEGRAM_BOT_TOKEN: FAKE_TOKEN, TELEGRAM_WEBHOOK_SECRET: FAKE_SECRET };

interface Call {
  method: string;
  body: Record<string, unknown>;
  timeoutMs: number;
}

interface Harness {
  calls: Call[];
  stdout: string[];
  stderr: string[];
  bot: WebhookScriptBot;
  logger: ScriptLogger;
}

const sent = (result: unknown = true): CallResult => ({ status: 'sent', result });

function harness(respond: (call: Call) => CallResult = () => sent()): Harness {
  const calls: Call[] = [];
  const stdout: string[] = [];
  const stderr: string[] = [];
  const bot: WebhookScriptBot = {
    async call(method, body, timeoutMs) {
      const call = { method, body, timeoutMs };
      calls.push(call);
      return respond(call);
    },
  };
  const logger: ScriptLogger = {
    info: (line) => stdout.push(line),
    error: (line) => stderr.push(line),
  };
  return { calls, stdout, stderr, bot, logger };
}

async function run(
  argv: string[],
  env: NodeJS.ProcessEnv,
  options: { respond?: (call: Call) => CallResult } = {},
) {
  const h = harness(options.respond);
  const code = await runTelegramWebhookScript({
    argv,
    env,
    logger: h.logger,
    createBot: () => h.bot,
  });
  return { code, ...h };
}

// Mọi chữ đã in ra (stdout lẫn stderr) để kiểm tra không lộ bí mật.
const printed = (h: { stdout: string[]; stderr: string[] }) => [...h.stdout, ...h.stderr].join('\n');

describe('telegram:webhook: đầu vào và biến môi trường', () => {
  it('thiếu env báo đúng TÊN biến và không gọi Telegram', async () => {
    const none = await run(['set', '--url', API_URL], {});
    expect(none.code).toBe(1);
    expect(none.stderr).toEqual(['Thiếu biến môi trường TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET.']);
    expect(none.calls).toHaveLength(0);

    const onlySecret = await run(['set', '--url', API_URL], { TELEGRAM_WEBHOOK_SECRET: FAKE_SECRET });
    expect(onlySecret.stderr).toEqual(['Thiếu biến môi trường TELEGRAM_BOT_TOKEN.']);
    expect(printed(onlySecret)).not.toContain(FAKE_SECRET);
  });

  it('info và delete chỉ cần TELEGRAM_BOT_TOKEN', async () => {
    const info = await run(['info'], { TELEGRAM_BOT_TOKEN: FAKE_TOKEN }, {
      respond: () => sent({ url: '' }),
    });
    expect(info.code).toBe(0);
    expect(info.calls[0]?.method).toBe('getWebhookInfo');
  });

  it('URL http bị từ chối trước khi gọi mạng', async () => {
    const result = await run(['set', '--url', 'http://api.example.test'], ENV);
    expect(result.code).toBe(1);
    expect(result.stderr).toEqual(['URL phải dùng https://.']);
    expect(result.calls).toHaveLength(0);
  });

  it('URL có thông tin đăng nhập, query hoặc fragment bị từ chối, không echo URL', async () => {
    for (const raw of ['https://user:pw@api.example.test', 'https://api.example.test/?key=fake', 'https://api.example.test/#x']) {
      const result = await run(['set', '--url', raw], ENV);
      expect(result.code).toBe(1);
      expect(result.calls).toHaveLength(0);
      expect(printed(result)).not.toContain('fake');
      expect(printed(result)).not.toContain('pw');
    }
  });

  it.each([
    ['chứa khoảng trắng', 'bad secret'],
    ['chứa ký tự Unicode', 'bí-mật'],
    ['chứa dấu chấm', 'a.b'],
    ['dài 257 ký tự', 'a'.repeat(257)],
  ])('secret %s bị từ chối trước khi gọi mạng', async (_label, secret) => {
    const result = await run(['set', '--url', API_URL], { ...ENV, TELEGRAM_WEBHOOK_SECRET: secret });
    expect(result.code).toBe(1);
    expect(result.calls).toHaveLength(0);
    expect(result.stderr[0]).toContain('TELEGRAM_WEBHOOK_SECRET');
    expect(printed(result)).not.toContain(secret);
  });

  it('secret rỗng (chỉ khoảng trắng) báo thiếu biến, không gọi mạng', async () => {
    const result = await run(['set', '--url', API_URL], { ...ENV, TELEGRAM_WEBHOOK_SECRET: '   ' });
    expect(result.stderr).toEqual(['Thiếu biến môi trường TELEGRAM_WEBHOOK_SECRET.']);
    expect(result.calls).toHaveLength(0);
  });

  it('secret 256 ký tự hợp lệ vẫn được chấp nhận', async () => {
    const secret = 'a'.repeat(256);
    const result = await run(['set', '--url', API_URL], { ...ENV, TELEGRAM_WEBHOOK_SECRET: secret });
    expect(result.code).toBe(0);
  });

  it('thiếu --url, thừa tham số hoặc lệnh lạ đều báo cách dùng', async () => {
    expect((await run(['set'], ENV)).stderr[0]).toContain('Thiếu --url');
    expect((await run(['set', '--url', API_URL, 'extra'], ENV)).code).toBe(1);
    expect((await run(['wipe'], ENV)).code).toBe(1);
    expect((await run([], ENV)).code).toBe(1);
    expect((await run(['info', 'extra'], ENV)).code).toBe(1);
  });

  it('chấp nhận --url=<giá trị>', async () => {
    const result = await run(['set', `--url=${API_URL}`], ENV);
    expect(result.code).toBe(0);
    expect(result.calls[0]?.body.url).toBe(WEBHOOK_URL);
  });
});

describe('telegram:webhook: set', () => {
  it('chuẩn hoá URL: bỏ dấu / cuối và nối đúng đường dẫn webhook', () => {
    expect(webhookUrlFrom('https://api.example.test')).toEqual({ ok: true, value: WEBHOOK_URL });
    expect(webhookUrlFrom('https://api.example.test///')).toEqual({ ok: true, value: WEBHOOK_URL });
    expect(webhookUrlFrom('https://api.example.test/prefix/')).toEqual({
      ok: true, value: 'https://api.example.test/prefix/api/telegram/webhook',
    });
    expect(webhookUrlFrom('not a url').ok).toBe(false);
  });

  it('gửi setWebhook rồi setMyCommands đúng body và phạm vi', async () => {
    const result = await run(['set', '--url', API_URL], ENV);
    expect(result.code).toBe(0);
    expect(result.calls.map((call) => call.method)).toEqual(['setWebhook', 'setMyCommands']);

    const [webhook, commands] = result.calls;
    expect(webhook?.body).toEqual({
      url: WEBHOOK_URL,
      secret_token: FAKE_SECRET,
      allowed_updates: ['message', 'callback_query', 'my_chat_member'],
    });
    expect(commands?.body).toEqual({
      commands: [
        { command: 'start', description: expect.any(String) },
        { command: 'linhvuc', description: expect.any(String) },
        { command: 'stop', description: expect.any(String) },
        { command: 'help', description: expect.any(String) },
      ],
      scope: { type: 'all_private_chats' },
    });
    expect(webhook?.timeoutMs).toBeGreaterThan(0);
  });

  it('dừng khi setWebhook lỗi và không gọi setMyCommands', async () => {
    const result = await run(['set', '--url', API_URL], ENV, {
      respond: (call) => (call.method === 'setWebhook'
        ? { status: 'failed', message: 'Telegram HTTP 400: Bad Request' }
        : sent()),
    });
    expect(result.code).toBe(1);
    expect(result.calls.map((call) => call.method)).toEqual(['setWebhook']);
    expect(result.stderr).toEqual(['Telegram HTTP 400: Bad Request']);
  });

  it('báo rate limit và timeout từ Telegram khi setMyCommands lỗi', async () => {
    const limited = await run(['set', '--url', API_URL], ENV, {
      respond: (call) => (call.method === 'setMyCommands' ? { status: 'rate_limited', retryAfterSeconds: 31 } : sent()),
    });
    expect(limited.code).toBe(1);
    expect(limited.stderr[0]).toContain('31');

    const timedOut = await run(['set', '--url', API_URL], ENV, {
      respond: (call) => (call.method === 'setMyCommands' ? { status: 'timeout' } : sent()),
    });
    expect(timedOut.stderr[0]).toContain('Hết thời gian chờ');
  });
});

describe('telegram:webhook: không lộ token và secret', () => {
  it('mô tả lỗi Telegram chứa token và secret đều bị che', async () => {
    const leaky = `Forbidden: bot ${FAKE_TOKEN} secret=${FAKE_SECRET} rejected`;
    const result = await run(['set', '--url', API_URL], ENV, {
      respond: () => ({ status: 'failed', message: leaky }),
    });
    expect(result.code).toBe(1);
    expect(result.stderr).toEqual(['Forbidden: bot *** secret=*** rejected']);
    expect(printed(result)).not.toContain(FAKE_TOKEN);
    expect(printed(result)).not.toContain(FAKE_SECRET);
  });

  it('thành công cũng không in token hay secret', async () => {
    const result = await run(['set', '--url', API_URL], ENV);
    expect(printed(result)).not.toContain(FAKE_TOKEN);
    expect(printed(result)).not.toContain(FAKE_SECRET);
    expect(result.stdout).toEqual([
      `Đã đặt webhook: ${WEBHOOK_URL}`,
      'Đã đặt lệnh: start, linhvuc, stop, help',
    ]);
  });

  it('redact không đổi chuỗi khi không có bí mật và bỏ qua chuỗi rỗng', () => {
    expect(redact('không có gì', ['', 'x'])).toBe('không có gì');
    expect(redact('a-b-a', ['a'])).toBe('***-b-***');
  });
});

describe('telegram:webhook: info và delete', () => {
  it('info chỉ in các trường cho phép và che token trong last_error_message', async () => {
    const payload = {
      url: WEBHOOK_URL,
      has_custom_certificate: false,
      pending_update_count: 3,
      ip_address: '203.0.113.7',
      last_error_date: 1_765_800_000,
      last_error_message: `Wrong response from ${FAKE_TOKEN}`,
      max_connections: 40,
      allowed_updates: ['message', 'callback_query', 'my_chat_member'],
    };
    const result = await run(['info'], ENV, { respond: () => sent(payload) });
    expect(result.code).toBe(0);
    expect(result.stdout).toHaveLength(1);

    const line = result.stdout[0] ?? '';
    expect(JSON.parse(line)).toEqual({
      url: WEBHOOK_URL,
      pending_update_count: 3,
      last_error_date: 1_765_800_000,
      last_error_message: 'Wrong response from ***',
      allowed_updates: ['message', 'callback_query', 'my_chat_member'],
    });
    expect(line).not.toContain('203.0.113.7');
    expect(line).not.toContain('has_custom_certificate');
    expect(printed(result)).not.toContain(FAKE_TOKEN);
  });

  it('pickWebhookInfo bỏ qua trường không có và payload không phải object', () => {
    expect(pickWebhookInfo({ url: '' })).toEqual({ url: '' });
    expect(pickWebhookInfo(null)).toEqual({});
    expect(pickWebhookInfo('chuỗi lạ')).toEqual({});
  });

  it('info báo lỗi Telegram qua stderr và exit khác 0', async () => {
    const result = await run(['info'], ENV, {
      respond: () => ({ status: 'failed', message: `Unauthorized ${FAKE_TOKEN}` }),
    });
    expect(result.code).toBe(1);
    expect(result.stderr).toEqual(['Unauthorized ***']);
  });

  it('delete gọi deleteWebhook và báo thành công', async () => {
    const result = await run(['delete'], ENV);
    expect(result.code).toBe(0);
    expect(result.calls.map((call) => call.method)).toEqual(['deleteWebhook']);
    expect(result.stdout).toEqual(['Đã xoá webhook.']);
  });

  it('delete báo blocked/timeout là lỗi, không báo thành công', async () => {
    const result = await run(['delete'], ENV, { respond: () => ({ status: 'timeout' }) });
    expect(result.code).toBe(1);
    expect(result.stdout).toHaveLength(0);
  });
});
