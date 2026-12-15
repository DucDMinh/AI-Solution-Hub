import { createTelegramClient, type TelegramClient } from './telegram-client.ts';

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
