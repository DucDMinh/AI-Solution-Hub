// Giới hạn độ dài một tin của Telegram sendMessage.
export const TELEGRAM_MESSAGE_LIMIT = 4096;

const HEADER = 'Giải pháp AI mới:';
const SEPARATOR = '\n\n';
const ELLIPSIS = '…';

export interface NoticeItem {
  deliveryId: number;
  solutionId: string;
  title: string;
  domainLabel: string;
}

export interface NoticeMessage {
  text: string;
  deliveryIds: number[];
  solutionIds: string[];
}

interface FittedEntry {
  deliveryId: number;
  solutionId: string;
  text: string;
}

export function truncateToLength(text: string, maxLength: number): string {
  let result = '';
  // Lặp theo code point để không cắt đôi cặp surrogate.
  for (const char of text) {
    if (result.length + char.length > maxLength) break;
    result += char;
  }
  return result;
}

export function buildNoticeMessages(
  items: NoticeItem[],
  webBaseUrl: string,
  limit: number = TELEGRAM_MESSAGE_LIMIT,
): NoticeMessage[] {
  const entryBudget = limit - HEADER.length - SEPARATOR.length;
  const messages: NoticeMessage[] = [];
  let chunk: FittedEntry[] = [];
  let chunkLength = HEADER.length;

  for (const item of items) {
    const entry = fitEntry(item, webBaseUrl, entryBudget);
    if (chunk.length > 0 && chunkLength + SEPARATOR.length + entry.text.length > limit) {
      messages.push(toMessage(chunk));
      chunk = [];
      chunkLength = HEADER.length;
    }
    chunk.push(entry);
    chunkLength += SEPARATOR.length + entry.text.length;
  }

  if (chunk.length > 0) messages.push(toMessage(chunk));
  return messages;
}

export function solutionLink(webBaseUrl: string, solutionId: string): string {
  return `${webBaseUrl}/solutions/${encodeURIComponent(solutionId)}`;
}

function entryText(title: string, domainLabel: string, link: string): string {
  return `${title}\nLĩnh vực: ${domainLabel}\n${link}`;
}

// Một giải pháp không bao giờ bị tách; tên bị cắt khi cả bài vượt ngân sách một tin.
function fitEntry(item: NoticeItem, webBaseUrl: string, budget: number): FittedEntry {
  const link = solutionLink(webBaseUrl, item.solutionId);
  const full = entryText(item.title, item.domainLabel, link);
  const text = full.length <= budget ? full : shortenedEntry(item, link, budget);
  return { deliveryId: item.deliveryId, solutionId: item.solutionId, text };
}

function shortenedEntry(item: NoticeItem, link: string, budget: number): string {
  const domainLabel = fitDomainLabel(item.domainLabel, link, budget);
  const tailLength = entryText('', domainLabel, link).length;
  const titleRoom = Math.max(0, budget - tailLength - ELLIPSIS.length);
  const title = truncateToLength(item.title, titleRoom) + ELLIPSIS;
  return entryText(title, domainLabel, link);
}

// Lĩnh vực chỉ bị cắt khi chính nó cộng link vượt ngân sách (để chừa chỗ cho "…" của tên).
function fitDomainLabel(domainLabel: string, link: string, budget: number): string {
  const fixedLength = entryText('', '', link).length;
  return truncateToLength(domainLabel, Math.max(0, budget - fixedLength - ELLIPSIS.length));
}

function toMessage(entries: FittedEntry[]): NoticeMessage {
  return {
    text: [HEADER, ...entries.map((entry) => entry.text)].join(SEPARATOR),
    deliveryIds: entries.map((entry) => entry.deliveryId),
    solutionIds: entries.map((entry) => entry.solutionId),
  };
}
