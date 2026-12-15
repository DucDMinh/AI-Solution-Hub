export type SendResult =
  | { status: 'sent' }
  | { status: 'rate_limited' }
  | { status: 'timeout' }
  | { status: 'failed'; message: string };

export interface TelegramClient {
  sendMessage(text: string, timeoutMs: number): Promise<SendResult>;
}

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface TelegramClientOptions {
  token: string;
  chatId: string;
  fetchImpl?: FetchLike;
}

const TELEGRAM_API_ORIGIN = 'https://api.telegram.org';

// Token nằm trong URL Telegram nên mọi chuỗi ra log/last_error đi qua hàm này.
export function redactSecret(text: string, secret: string): string {
  return secret === '' ? text : text.split(secret).join('***');
}

export function createTelegramClient(options: TelegramClientOptions): TelegramClient {
  const { token, chatId, fetchImpl = fetch } = options;
  const endpoint = `${TELEGRAM_API_ORIGIN}/bot${token}/sendMessage`;
  return {
    async sendMessage(text, timeoutMs) {
      try {
        const response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            link_preview_options: { is_disabled: true },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        return await interpretResponse(response, token);
      } catch (error) {
        return interpretTransportError(error);
      }
    },
  };
}

async function interpretResponse(response: Response, token: string): Promise<SendResult> {
  if (response.status === 429) return { status: 'rate_limited' };
  if (response.ok) return { status: 'sent' };
  const description = await readDescription(response);
  const detail = description === '' ? '' : `: ${description}`;
  return { status: 'failed', message: redactSecret(`Telegram HTTP ${response.status}${detail}`, token) };
}

async function readDescription(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { description?: unknown } | null;
  return typeof body?.description === 'string' ? body.description : '';
}

// Không dùng error.message: message/cause của fetch có thể chứa URL kèm token.
function interpretTransportError(error: unknown): SendResult {
  const name = typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : '';
  if (name === 'TimeoutError') return { status: 'timeout' };
  return { status: 'failed', message: `Không gọi được Telegram (${name || 'lỗi mạng'})` };
}
