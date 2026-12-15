// Kết quả chung cho mọi method. `sent` không mang dữ liệu Telegram: tin nhắn có chat id, tên, nội dung.
export type BotResult =
  | { status: 'sent' }
  | { status: 'blocked' }
  | { status: 'rate_limited'; retryAfterSeconds: number }
  | { status: 'timeout' }
  | { status: 'failed'; message: string };

// Chỉ call() trả trường `result` thô của Telegram (ví dụ getWebhookInfo); script đọc dữ liệu từ đây.
export type CallResult = { status: 'sent'; result: unknown } | Exclude<BotResult, { status: 'sent' }>;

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
  call(method: string, body: Record<string, unknown>, timeoutMs: number): Promise<CallResult>;
}

interface PostOptions {
  // Chỉ editMessageReplyMarkup bật: bấm lại cùng trạng thái đích làm Telegram báo "message is not modified".
  acceptNotModified?: boolean;
}

const TELEGRAM_API_ORIGIN = 'https://api.telegram.org';
// Ngân sách chờ rate limit của một lượt gửi (R-36): retry_after vượt mức này thì dừng lượt.
const RETRY_BUDGET_SECONDS = 30;
// Thiếu hoặc sai retry_after được coi là vượt ngân sách, để lượt gửi không chờ mù.
const UNKNOWN_RETRY_AFTER_SECONDS = RETRY_BUDGET_SECONDS + 1;

export function createTelegramBot(options: TelegramBotOptions): TelegramBot {
  const { token, fetchImpl = fetch } = options;

  async function post(
    method: string,
    body: Record<string, unknown>,
    timeoutMs: number,
    postOptions: PostOptions = {},
  ): Promise<CallResult> {
    try {
      const response = await fetchImpl(`${TELEGRAM_API_ORIGIN}/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(normalizeTimeoutMs(timeoutMs)),
      });
      return await interpretResponse(response, token, postOptions);
    } catch (error) {
      return interpretTransportError(error);
    }
  }

  return {
    sendMessage(chatId, text, timeoutMs, replyMarkup) {
      return withoutResult(
        post(
          'sendMessage',
          {
            chat_id: chatId,
            text,
            link_preview_options: { is_disabled: true },
            reply_markup: replyMarkup,
          },
          timeoutMs,
        ),
      );
    },
    editMessageReplyMarkup(chatId, messageId, replyMarkup, timeoutMs) {
      return withoutResult(
        post(
          'editMessageReplyMarkup',
          { chat_id: chatId, message_id: messageId, reply_markup: replyMarkup },
          timeoutMs,
          { acceptNotModified: true },
        ),
      );
    },
    answerCallbackQuery(callbackId, text, timeoutMs) {
      return withoutResult(post('answerCallbackQuery', { callback_query_id: callbackId, text }, timeoutMs));
    },
    call(method, body, timeoutMs) {
      return post(method, body, timeoutMs);
    },
  };
}

// Bỏ trường result để caller không thấy dữ liệu thô của Telegram.
async function withoutResult(outcome: Promise<CallResult>): Promise<BotResult> {
  const settled = await outcome;
  return settled.status === 'sent' ? { status: 'sent' } : settled;
}

// AbortSignal.timeout chỉ nhận số nguyên dương; làm tròn lên để caller truyền số lẻ không bị lỗi.
function normalizeTimeoutMs(timeoutMs: number): number {
  return Math.max(1, Math.ceil(timeoutMs));
}

interface TelegramPayload {
  isJson: boolean;
  confirmedOk: boolean;
  description: string;
  result: unknown;
  retryAfter: unknown;
}

interface TelegramJson {
  ok?: unknown;
  description?: unknown;
  result?: unknown;
  parameters?: { retry_after?: unknown };
}

async function readTelegramPayload(response: Response): Promise<TelegramPayload> {
  const json = parseJsonObject(await response.text());
  return {
    isJson: json !== null,
    confirmedOk: json?.ok === true,
    description: typeof json?.description === 'string' ? json.description : '',
    result: json?.result,
    retryAfter: json?.parameters?.retry_after,
  };
}

function parseJsonObject(text: string): TelegramJson | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null ? (parsed as TelegramJson) : null;
  } catch {
    return null;
  }
}

async function interpretResponse(response: Response, token: string, options: PostOptions): Promise<CallResult> {
  if (response.status === 403) {
    // Chỉ mã HTTP đã đủ xác định chat bị chặn.
    void response.body?.cancel().catch(() => undefined);
    return { status: 'blocked' };
  }
  if (response.status === 429) {
    // Khi không đọc được retry_after, vẫn dừng lượt gửi theo mã 429.
    const payload = await readTelegramPayload(response).catch(() => undefined);
    return { status: 'rate_limited', retryAfterSeconds: readRetryAfterSeconds(payload?.retryAfter) };
  }

  const payload = await readTelegramPayload(response);
  if (response.ok) return interpretSuccess(response.status, payload, token);
  if (response.status === 400 && payload.description.toLowerCase().includes('chat not found')) {
    return { status: 'blocked' };
  }
  if (response.status === 400 && options.acceptNotModified && isNotModified(payload.description)) {
    return { status: 'sent', result: undefined };
  }

  const detail = payload.description === '' ? '' : `: ${payload.description}`;
  return failed(redactToken(`Telegram HTTP ${response.status}${detail}`, token));
}

// HTTP 2xx chỉ là sent khi body là JSON có ok=true; sent nghĩa là không bao giờ gửi lại.
function interpretSuccess(status: number, payload: TelegramPayload, token: string): CallResult {
  if (!payload.isJson) return failed(`Telegram HTTP ${status}: phản hồi không phải JSON`);
  if (!payload.confirmedOk) {
    const detail = payload.description === '' ? '' : `: ${payload.description}`;
    return failed(redactToken(`Telegram HTTP ${status} nhưng không xác nhận ok${detail}`, token));
  }
  return { status: 'sent', result: payload.result };
}

function isNotModified(description: string): boolean {
  return description.toLowerCase().includes('message is not modified');
}

function failed(message: string): { status: 'failed'; message: string } {
  return { status: 'failed', message };
}

function readRetryAfterSeconds(retryAfter: unknown): number {
  if (typeof retryAfter === 'number' && Number.isFinite(retryAfter) && retryAfter > 0) {
    return Math.ceil(retryAfter);
  }
  return UNKNOWN_RETRY_AFTER_SECONDS;
}

// Token nằm trong URL Telegram nên mọi chuỗi đưa vào message kết quả (kể cả description) đều đi qua hàm này.
function redactToken(text: string, token: string): string {
  return token === '' ? text : text.split(token).join('***');
}

// Lỗi transport có thể chứa URL kèm token, kể cả trong tên lỗi.
function interpretTransportError(error: unknown): CallResult {
  if (typeof error === 'object' && error !== null && 'name' in error && error.name === 'TimeoutError') {
    return { status: 'timeout' };
  }
  return failed('Không gọi được Telegram');
}
