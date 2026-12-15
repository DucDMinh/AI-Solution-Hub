import { createTelegramClient, type TelegramClient } from './telegram-client.ts';
import { createTelegramBot, type TelegramBot } from './telegram-bot.ts';

export interface Notifier {
  client: TelegramClient;
  webBaseUrl: string;
}

const REQUIRED_ENV_NAMES = ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'WEB_BASE_URL'] as const;

// Trả null khi thiếu bất kỳ biến nào; cảnh báo chỉ nêu TÊN biến, không in giá trị.
export function notifierFromEnv(
  env: NodeJS.ProcessEnv,
  warn: (message: string) => void = console.warn,
): Notifier | null {
  const values = REQUIRED_ENV_NAMES.map((name) => (env[name] ?? '').trim());
  const missing = REQUIRED_ENV_NAMES.filter((_name, index) => values[index] === '');
  if (missing.length > 0) {
    warn(`[notifications] Thiếu biến môi trường ${missing.join(', ')}: tắt thông báo Telegram.`);
    return null;
  }

  const [token, chatId, webBaseUrl] = values;
  return {
    client: createTelegramClient({ token, chatId }),
    webBaseUrl: webBaseUrl.replace(/\/+$/, ''),
  };
}

export interface WebhookConfig {
  token: string;
  webhookSecret: string;
}

// Trả null khi thiếu biến; cảnh báo chỉ nêu TÊN biến, không in giá trị (token và secret).
export function botFromEnv(
  env: NodeJS.ProcessEnv,
  warn: (message: string) => void = console.warn,
): TelegramBot | null {
  const values = readRequiredEnvOrWarn(env, ['TELEGRAM_BOT_TOKEN'], 'tắt lệnh Telegram bot', warn);
  if (values === null) return null;

  const [token] = values;
  return createTelegramBot({ token });
}

export function webhookConfigFromEnv(
  env: NodeJS.ProcessEnv,
  warn: (message: string) => void = console.warn,
): WebhookConfig | null {
  const names = ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_WEBHOOK_SECRET'];
  const values = readRequiredEnvOrWarn(env, names, 'tắt nhận lệnh Telegram', warn);
  if (values === null) return null;

  const [token, webhookSecret] = values;
  return { token, webhookSecret };
}

function readRequiredEnvOrWarn(
  env: NodeJS.ProcessEnv,
  names: readonly string[],
  purpose: string,
  warn: (message: string) => void,
): string[] | null {
  const values = names.map((name) => (env[name] ?? '').trim());
  const missing = names.filter((_name, index) => values[index] === '');
  if (missing.length > 0) {
    warn(`[notifications] Thiếu biến môi trường ${missing.join(', ')}: ${purpose}.`);
    return null;
  }
  return values;
}
