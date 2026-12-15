import type { Pool } from 'pg';
import { z } from 'zod';
import {
  answerReply, DB_FAILURE_REPLY, editReply, EMPTY_REPLY, HELP_REPLY, REFRESH_REPLY, REGISTER_REPLY,
  selectionKeyboard, sendReply, START_REPLY, STOP_REPLY,
} from './replies.ts';
import { applySelection, observedRegistration, preferencesFor, subscribe, unsubscribe, unsubscribeObserved, type Selection } from './subscriptions.ts';
import type { InlineKeyboardMarkup, TelegramBot } from './telegram-bot.ts';

const chat = z.object({ id: z.number().int().positive().safe(), type: z.literal('private') });
const message = z.object({ message: z.object({ chat, text: z.string().optional() }) });
const callback = z.object({
  callback_query: z.object({
    id: z.string().min(1),
    data: z.string().optional(),
    message: z.object({ chat, message_id: z.number().int().positive().safe() }),
  }),
});
const kicked = z.object({
  my_chat_member: z.object({ chat, new_chat_member: z.object({ status: z.literal('kicked') }) }),
});

export const telegramUpdate = z.union([message, callback, kicked]);
type TelegramUpdate = z.infer<typeof telegramUpdate>;
type Callback = z.infer<typeof callback>['callback_query'];
type Message = z.infer<typeof message>['message'];

type TakeReply = (chatId: string, guidance: boolean) => boolean;

function commandOf(text: string | undefined): string | undefined {
  return /^\/([a-z0-9_]+)(?:@[a-z0-9_]+)?(?=\s|$)/i.exec(text?.trimStart() ?? '')?.[1]?.toLowerCase();
}

function parseSelection(data: string | undefined): Selection | null {
  if (!data) return null;
  if (data === 'a:0' || data === 'a:1') return { enabled: data === 'a:1' };
  const match = /^d:([1-9][0-9]{0,9}):([01])$/.exec(data);
  const tagId = Number(match?.[1]);
  return match?.[0] === data && tagId <= 2_147_483_647 ? { tagId, enabled: match[2] === '1' } : null;
}

async function processMessage(pool: Pool, bot: TelegramBot, message: Message, takeReply: TakeReply): Promise<void> {
  const chatId = String(message.chat.id);
  const command = commandOf(message.text);
  let text = HELP_REPLY;
  let markup: InlineKeyboardMarkup | undefined;
  if (command === 'start') {
    await subscribe(pool, chatId);
    text = START_REPLY;
  } else if (command === 'stop') {
    text = (await unsubscribe(pool, chatId)) ? STOP_REPLY : REGISTER_REPLY;
  } else if (command === 'linhvuc') {
    const preferences = await preferencesFor(pool, chatId);
    text = REGISTER_REPLY;
    if (preferences) {
      text = (preferences.allDomains || preferences.selected.size > 0) ? 'Chọn lĩnh vực nhận thông báo.' : EMPTY_REPLY;
      markup = selectionKeyboard(preferences);
    }
  }

  // /stop already deleted its registration; no later reply can delete a new one.
  const registeredAt = command === 'stop' ? undefined : await observedRegistration(pool, chatId);
  // Charge the window for the actual send, after every database wait.
  if (!takeReply(chatId, command === undefined)) return;
  if (await sendReply(bot, chatId, text, markup) && registeredAt) {
    await unsubscribeObserved(pool, chatId, registeredAt);
  }
}

async function processCallback(pool: Pool, bot: TelegramBot, callback: Callback): Promise<void> {
  const { id, message, data } = callback;
  const chatId = String(message.chat.id);
  const selection = parseSelection(data);
  let text = REFRESH_REPLY;
  let markup: InlineKeyboardMarkup | undefined;
  let registeredAt: string | undefined;
  try {
    registeredAt = await observedRegistration(pool, chatId);
    if (selection) {
      const result = await applySelection(pool, chatId, selection);
      if (result.status === 'updated') {
        const { preferences } = result;
        text = !preferences.allDomains && preferences.selected.size === 0 ? EMPTY_REPLY : 'Đã cập nhật lĩnh vực.';
        markup = selectionKeyboard(preferences);
      } else if (result.status === 'unregistered') {
        text = REGISTER_REPLY;
      }
    }
  } catch (error) {
    await answerReply(bot, id, DB_FAILURE_REPLY);
    throw error;
  }
  const editBlocked = markup && await editReply(bot, chatId, message.message_id, markup);
  const answerBlocked = await answerReply(bot, id, text);
  if ((editBlocked || answerBlocked) && registeredAt) await unsubscribeObserved(pool, chatId, registeredAt);
}

export async function processTelegramUpdate(pool: Pool, bot: TelegramBot, update: TelegramUpdate, takeReply: TakeReply): Promise<void> {
  if ('message' in update) await processMessage(pool, bot, update.message, takeReply);
  else if ('callback_query' in update) await processCallback(pool, bot, update.callback_query);
  else await unsubscribe(pool, String(update.my_chat_member.chat.id));
}
