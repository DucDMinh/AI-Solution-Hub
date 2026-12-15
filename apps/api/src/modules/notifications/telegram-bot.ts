// result là trường `result` của Telegram khi gửi thành công (undefined nếu không có); script đọc dữ liệu như getWebhookInfo.
export type BotResult =
  | { status: 'sent'; result: unknown }
  | { status: 'blocked' }
  | { status: 'rate_limited'; retryAfterSeconds: number }
  | { status: 'timeout' }
  | { status: 'failed'; message: string };

export interface InlineKeyboardButton {
  text: string;
  callback_data: string;
}

export interface InlineKeyboardMarkup {
  inline_keyboard: InlineKeyboardButton[][];
}

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface TelegramBotOptions {
  token: string;
  fetchImpl?: FetchLike;
}

// chatId luôn là chuỗi: pg trả bigint dưới dạng chuỗi, JSON không được đổi thành số.
export interface TelegramBot {
  sendMessage(
    chatId: string,
    text: string,
    timeoutMs: number,
    replyMarkup?: InlineKeyboardMarkup,
  ): Promise<BotResult>;
  editMessageReplyMarkup(
    chatId: string,
    messageId: number,
    replyMarkup: InlineKeyboardMarkup,
    timeoutMs: number,
  ): Promise<BotResult>;
  answerCallbackQuery(callbackId: string, text: string, timeoutMs: number): Promise<BotResult>;
  call(method: string, body: Record<string, unknown>, timeoutMs: number): Promise<BotResult>;
}

const TELEGRAM_API_ORIGIN = 'https://api.telegram.org';
// Ngân sách chờ rate limit của một lượt gửi (R-36): retry_after vượt mức này thì dừng lượt.
const RETRY_BUDGET_SECONDS = 30;
// Thiếu hoặc sai retry_after được coi là vượt ngân sách, để lượt gửi không chờ mù.
const UNKNOWN_RETRY_AFTER_SECONDS = RETRY_BUDGET_SECONDS + 1;

export function createTelegramBot(options: TelegramBotOptions): TelegramBot {
  const { token, fetchImpl = fetch } = options;

  async function post(method: string, body: Record<string, unknown>, timeoutMs: number): Promise<BotResult> {
    try {
      const response = await fetchImpl(`${TELEGRAM_API_ORIGIN}/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      return await interpretResponse(response, token);
    } catch (error) {
      return interpretTransportError(error);
    }
  }

  return {
    sendMessage(chatId, text, timeoutMs, replyMarkup) {
      return post(
        'sendMessage',
        {
          chat_id: chatId,
          text,
          link_preview_options: { is_disabled: true },
          reply_markup: replyMarkup,
        },
        timeoutMs,
      );
    },
    editMessageReplyMarkup(chatId, messageId, replyMarkup, timeoutMs) {
      return post(
        'editMessageReplyMarkup',
        { chat_id: chatId, message_id: messageId, reply_markup: replyMarkup },
        timeoutMs,
      );
    },
    answerCallbackQuery(callbackId, text, timeoutMs) {
      return post('answerCallbackQuery', { callback_query_id: callbackId, text }, timeoutMs);
    },
    call(method, body, timeoutMs) {
      return post(method, body, timeoutMs);
    },
  };
}

interface TelegramBody {
  description: string;
  result: unknown;
  retryAfter: unknown;
}

// Đọc body cho cả nhánh thành công: giải phóng kết nối và trả được result cho call().
async function interpretResponse(response: Response, token: string): Promise<BotResult> {
  const body = await readTelegramBody(response);
  if (response.ok) return { status: 'sent', result: body.result };
  if (response.status === 403) return { status: 'blocked' };
  if (response.status === 400 && body.description.toLowerCase().includes('chat not found')) {
    return { status: 'blocked' };
  }
  if (response.status === 429) {
    return { status: 'rate_limited', retryAfterSeconds: readRetryAfterSeconds(body.retryAfter) };
  }

  const detail = body.description === '' ? '' : `: ${body.description}`;
  return {
    status: 'failed',
    message: redactToken(`Telegram HTTP ${response.status}${detail}`, token),
  };
}

async function readTelegramBody(response: Response): Promise<TelegramBody> {
  const body = (await response.json().catch(() => null)) as {
    description?: unknown;
    result?: unknown;
    parameters?: { retry_after?: unknown };
  } | null;
  return {
    description: typeof body?.description === 'string' ? body.description : '',
    result: body?.result,
    retryAfter: body?.parameters?.retry_after,
  };
}

function readRetryAfterSeconds(retryAfter: unknown): number {
  if (typeof retryAfter === 'number' && Number.isFinite(retryAfter) && retryAfter > 0) {
    return Math.ceil(retryAfter);
  }
  return UNKNOWN_RETRY_AFTER_SECONDS;
}

// Token nằm trong URL Telegram nên mọi chuỗi trả ra đều đi qua hàm này.
function redactToken(text: string, token: string): string {
  return token === '' ? text : text.split(token).join('***');
}

// Không dùng error.message: message/cause của fetch có thể chứa URL kèm token.
function interpretTransportError(error: unknown): BotResult {
  const name = typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : '';
  if (name === 'TimeoutError') return { status: 'timeout' };
  return { status: 'failed', message: `Không gọi được Telegram (${name || 'lỗi mạng'})` };
}
