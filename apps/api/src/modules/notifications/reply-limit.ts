const CHAT_WINDOW_MS = 60_000;
const CHAT_LIMIT = 10;
const BOT_WINDOW_MS = 1_000;
const BOT_LIMIT = 5;

interface ChatReplies {
  timestamps: number[];
  lastGuidance: number;
}

export function createReplyLimiter(clock: () => number = Date.now) {
  const chats = new Map<string, ChatReplies>();
  let botReplies: number[] = [];

  return function takeReply(chatId: string, guidance: boolean): boolean {
    const now = clock();
    botReplies = botReplies.filter((time) => time > now - BOT_WINDOW_MS);
    if (botReplies.length >= BOT_LIMIT) return false;

    const cutoff = now - CHAT_WINDOW_MS;
    // Chỉ chat có lời gửi được duyệt mới nằm trong map, và bị loại khi hết cửa sổ.
    for (const [id, state] of chats) {
      if ((state.timestamps.at(-1) ?? -Infinity) <= cutoff) chats.delete(id);
    }
    const state = chats.get(chatId) ?? { timestamps: [], lastGuidance: -Infinity };
    state.timestamps = state.timestamps.filter((time) => time > cutoff);
    if (state.timestamps.length >= CHAT_LIMIT || (guidance && state.lastGuidance > cutoff)) return false;

    state.timestamps.push(now);
    if (guidance) state.lastGuidance = now;
    chats.set(chatId, state);
    botReplies.push(now);
    return true;
  };
}
