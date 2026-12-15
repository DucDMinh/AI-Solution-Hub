// CLI đăng ký webhook Telegram: `set --url <URL API https>` | `info` | `delete` (R-36, CR-060).
// Mọi dòng in ra đều đi qua redact: token và secret không xuất hiện trong stdout/stderr, kể cả khi Telegram lỗi.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTelegramBot, type CallResult, type TelegramBot } from '../modules/notifications/telegram-bot.ts';

export type WebhookScriptBot = Pick<TelegramBot, 'call'>;

export interface ScriptLogger {
  info(line: string): void;
  error(line: string): void;
}

export interface WebhookScriptInput {
  argv: readonly string[];
  env: NodeJS.ProcessEnv;
  logger: ScriptLogger;
  createBot?: (token: string) => WebhookScriptBot;
}

type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

const CALL_TIMEOUT_MS = 10_000;
const WEBHOOK_PATH = '/api/telegram/webhook';
const ALLOWED_UPDATES = ['message', 'callback_query', 'my_chat_member'];
const SECRET_PATTERN = /^[A-Za-z0-9_-]{1,256}$/;
const USAGE = 'Cách dùng: telegram:webhook set --url <https://URL-API> | info | delete';
const URL_FLAG = '--url';

// Mô tả tiếng Việt ngắn; Telegram chỉ nhận tên lệnh chữ thường, số và dấu gạch dưới.
export const BOT_COMMANDS = [
  { command: 'start', description: 'Đăng ký nhận thông báo giải pháp mới' },
  { command: 'linhvuc', description: 'Chọn lĩnh vực nhận thông báo' },
  { command: 'stop', description: 'Huỷ đăng ký nhận thông báo' },
  { command: 'help', description: 'Xem hướng dẫn sử dụng' },
];

export async function runTelegramWebhookScript(input: WebhookScriptInput): Promise<number> {
  const { logger } = input;
  const [command, ...args] = input.argv;
  if (command !== 'set' && command !== 'info' && command !== 'delete') {
    logger.error(USAGE);
    return 1;
  }
  const target = command === 'set' ? parseSetArgs(args) : parseNoArgs(args);
  if (!target.ok) {
    logger.error(target.message);
    return 1;
  }
  const names = command === 'set' ? ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_WEBHOOK_SECRET'] : ['TELEGRAM_BOT_TOKEN'];
  const values = readRequiredEnv(input.env, names, logger);
  if (values === null) return 1;

  const [token, secret = ''] = values;
  if (command === 'set' && !SECRET_PATTERN.test(secret)) {
    logger.error('TELEGRAM_WEBHOOK_SECRET phải dài 1–256 ký tự, chỉ gồm A-Z, a-z, 0-9, _ và -.');
    return 1;
  }
  const output = createOutput(logger, [token, secret]);
  const bot = (input.createBot ?? defaultBot)(token);

  if (command === 'set') return setWebhook(bot, target.value, secret, output);
  if (command === 'info') return showWebhookInfo(bot, output);
  return deleteWebhook(bot, output);
}

// Chuẩn hoá URL API thành địa chỉ webhook; không echo URL thô vì có thể chứa thông tin nhạy cảm.
export function webhookUrlFrom(raw: string): Parsed<string> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, message: 'URL không hợp lệ.' };
  }
  if (url.protocol !== 'https:') return { ok: false, message: 'URL phải dùng https://.' };
  if (url.username !== '' || url.password !== '') {
    return { ok: false, message: 'URL không được chứa thông tin đăng nhập.' };
  }
  if (url.search !== '' || url.hash !== '') {
    return { ok: false, message: 'URL không được có query hoặc fragment.' };
  }
  const basePath = url.pathname.replace(/\/+$/, '');
  return { ok: true, value: `${url.origin}${basePath}${WEBHOOK_PATH}` };
}

function parseSetArgs(args: readonly string[]): Parsed<string> {
  const [first, ...rest] = args;
  let raw: string | undefined;
  let extra: string[];
  if (first === URL_FLAG) {
    [raw, ...extra] = rest;
  } else if (first?.startsWith(`${URL_FLAG}=`)) {
    raw = first.slice(URL_FLAG.length + 1);
    extra = rest;
  } else {
    return { ok: false, message: `Thiếu ${URL_FLAG} <URL API https>. ${USAGE}` };
  }
  if (raw === undefined || raw === '' || extra.length > 0) return { ok: false, message: USAGE };
  return webhookUrlFrom(raw);
}

// info và delete không nhận tham số; value rỗng vì không dùng.
function parseNoArgs(args: readonly string[]): Parsed<string> {
  return args.length === 0 ? { ok: true, value: '' } : { ok: false, message: USAGE };
}

function readRequiredEnv(env: NodeJS.ProcessEnv, names: readonly string[], logger: ScriptLogger): string[] | null {
  const values = names.map((name) => (env[name] ?? '').trim());
  const missing = names.filter((_name, index) => values[index] === '');
  if (missing.length > 0) {
    logger.error(`Thiếu biến môi trường ${missing.join(', ')}.`);
    return null;
  }
  return values;
}

function defaultBot(token: string): WebhookScriptBot {
  return createTelegramBot({ token });
}

interface Output {
  say(line: string): void;
  fail(outcome: Exclude<CallResult, { status: 'sent' }>): number;
}

function createOutput(logger: ScriptLogger, secrets: readonly string[]): Output {
  return {
    say: (line) => logger.info(redact(line, secrets)),
    fail: (outcome) => {
      logger.error(redact(describeFailure(outcome), secrets));
      return 1;
    },
  };
}

// Thay mọi bản sao của token/secret (kể cả trong mô tả lỗi Telegram) bằng ***.
export function redact(text: string, secrets: readonly string[]): string {
  let result = text;
  for (const secret of secrets) {
    if (secret !== '') result = result.split(secret).join('***');
  }
  return result;
}

function describeFailure(outcome: Exclude<CallResult, { status: 'sent' }>): string {
  switch (outcome.status) {
    case 'blocked':
      return 'Telegram từ chối yêu cầu (bot bị chặn).';
    case 'rate_limited':
      return `Telegram giới hạn tần suất, thử lại sau ${outcome.retryAfterSeconds} giây.`;
    case 'timeout':
      return 'Hết thời gian chờ Telegram.';
    case 'failed':
      return outcome.message;
  }
}

async function setWebhook(bot: WebhookScriptBot, webhookUrl: string, secret: string, output: Output): Promise<number> {
  const webhook = await bot.call('setWebhook', {
    url: webhookUrl,
    secret_token: secret,
    allowed_updates: ALLOWED_UPDATES,
  }, CALL_TIMEOUT_MS);
  if (webhook.status !== 'sent') return output.fail(webhook);

  const commands = await bot.call('setMyCommands', {
    commands: BOT_COMMANDS,
    scope: { type: 'all_private_chats' },
  }, CALL_TIMEOUT_MS);
  if (commands.status !== 'sent') return output.fail(commands);

  output.say(`Đã đặt webhook: ${webhookUrl}`);
  output.say(`Đã đặt lệnh: ${BOT_COMMANDS.map(({ command }) => command).join(', ')}`);
  return 0;
}

async function showWebhookInfo(bot: WebhookScriptBot, output: Output): Promise<number> {
  const info = await bot.call('getWebhookInfo', {}, CALL_TIMEOUT_MS);
  if (info.status !== 'sent') return output.fail(info);
  output.say(JSON.stringify(pickWebhookInfo(info.result)));
  return 0;
}

// Chỉ giữ các trường vận hành cần xem; payload đầy đủ có thể chứa dữ liệu không cần thiết.
export function pickWebhookInfo(result: unknown): Record<string, unknown> {
  const source: Record<string, unknown> = typeof result === 'object' && result !== null ? { ...result } : {};
  const picked: Record<string, unknown> = {};
  for (const key of ['url', 'pending_update_count', 'last_error_date', 'last_error_message', 'allowed_updates']) {
    if (source[key] !== undefined) picked[key] = source[key];
  }
  return picked;
}

async function deleteWebhook(bot: WebhookScriptBot, output: Output): Promise<number> {
  const outcome = await bot.call('deleteWebhook', {}, CALL_TIMEOUT_MS);
  if (outcome.status !== 'sent') return output.fail(outcome);
  output.say('Đã xoá webhook.');
  return 0;
}

// Chỉ chạy khi file được gọi trực tiếp (tsx ...); test import module thì không chạy CLI.
const isEntry = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  const logger: ScriptLogger = {
    info: (line) => console.log(line),
    error: (line) => console.error(line),
  };
  void runTelegramWebhookScript({ argv: process.argv.slice(2), env: process.env, logger }).then((code) => {
    process.exitCode = code;
  });
}
