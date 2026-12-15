import type { BotResult, InlineKeyboardMarkup, TelegramBot } from './telegram-bot.ts';
import type { Preferences } from './subscriptions.ts';

const TELEGRAM_TIMEOUT_MS = 10_000;

export const START_REPLY = 'Bạn đã đăng ký nhận thông báo giải pháp mới. Gõ /linhvuc để chọn lĩnh vực hoặc /stop để dừng.';
export const STOP_REPLY = 'Bạn đã huỷ đăng ký nhận thông báo.';
export const REGISTER_REPLY = 'Bạn chưa đăng ký. Gõ /start để nhận thông báo.';
export const HELP_REPLY = '/start để đăng ký, /linhvuc để chọn lĩnh vực, /stop để dừng nhận thông báo.';
export const REFRESH_REPLY = 'Lựa chọn không còn hợp lệ. Gõ lại /linhvuc để xem các lĩnh vực.';
export const EMPTY_REPLY = 'Bạn chưa chọn lĩnh vực nào và sẽ không nhận thông báo.';
export const DB_FAILURE_REPLY = 'Chưa lưu được lựa chọn. Vui lòng thử lại.';

export function selectionKeyboard(preferences: Preferences): InlineKeyboardMarkup {
  const { allDomains, selected, domains } = preferences;
  const label = (text: string, enabled: boolean) => (enabled ? '✅ ' : '⬜ ') + text;
  return {
    inline_keyboard: [
      [{ text: label('Tất cả lĩnh vực', allDomains), callback_data: allDomains ? 'a:0' : 'a:1' }],
      ...domains.map(({ id, slug, display_label }) => {
        const enabled = allDomains || selected.has(slug);
        return [{ text: label(display_label, enabled), callback_data: `d:${id}:${enabled ? 0 : 1}` }];
      }),
    ],
  };
}

// Telegram hoặc client inject có thể ném. Chỉ trạng thái blocked ảnh hưởng tới DB.
async function wasBlocked(send: () => Promise<BotResult>): Promise<boolean> {
  try {
    return (await send()).status === 'blocked';
  } catch {
    return false;
  }
}

export function sendReply(bot: TelegramBot, chatId: string, text: string, markup?: InlineKeyboardMarkup): Promise<boolean> {
  return wasBlocked(() => markup
    ? bot.sendMessage(chatId, text, TELEGRAM_TIMEOUT_MS, markup)
    : bot.sendMessage(chatId, text, TELEGRAM_TIMEOUT_MS));
}

export function editReply(bot: TelegramBot, chatId: string, messageId: number, markup: InlineKeyboardMarkup): Promise<boolean> {
  return wasBlocked(() => bot.editMessageReplyMarkup(chatId, messageId, markup, TELEGRAM_TIMEOUT_MS));
}

export function answerReply(bot: TelegramBot, callbackId: string, text: string): Promise<boolean> {
  return wasBlocked(() => bot.answerCallbackQuery(callbackId, text, TELEGRAM_TIMEOUT_MS));
}
