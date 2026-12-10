import * as React from 'react';
import { ExternalLink } from './external-link';

/**
 * URL `http(s)` viết thẳng trong chữ; dừng ở khoảng trắng, `|`, `"`, `<`, `>`.
 * Nháy đơn được giữ giữa URL (`O'Brien`), chỉ bị bỏ khi nằm cuối (xem TRAILING_PUNCTUATION).
 */
const URL_IN_TEXT = /https?:\/\/[^\s|<>"]+/gi;

const TRAILING_PUNCTUATION = /[.,;:!?']+$/;
const CLOSER_TO_OPENER: Record<string, string> = { ')': '(', ']': '[' };

/**
 * Bỏ dấu câu dính cuối URL; `)` hoặc `]` thừa (không có cặp mở) cũng bỏ, lặp cho tới khi ổn định.
 * Giữ đồng bộ với trimTrailingPunctuation/hasUnmatchedCloser ở packages/core/src/sheet/grid.ts.
 * Khác biệt có chủ đích: web cắt thêm dấu `'` ở cuối URL; grid.ts thì không (bảng Sheet không linkify chữ).
 */
function trimTrailingPunctuation(url: string): string {
  let trimmed = url.replace(TRAILING_PUNCTUATION, '');
  while (hasUnmatchedCloser(trimmed)) {
    trimmed = trimmed.slice(0, -1).replace(TRAILING_PUNCTUATION, '');
  }
  return trimmed;
}

function hasUnmatchedCloser(url: string): boolean {
  const last = url.slice(-1);
  const opener = CLOSER_TO_OPENER[last];
  if (opener === undefined) return false;
  return url.split(last).length > url.split(opener).length;
}

/**
 * Tách chữ thành đoạn chữ và link (không dùng HTML): nội dung do bot ghi nên hiện nguyên văn,
 * `<script>` hay `<img onerror>` chỉ là chữ. Giữ xuống dòng nhờ `whitespace-pre-wrap`.
 */
export function LinkifiedText({ text, className }: { text: string; className?: string }) {
  return <span className={`whitespace-pre-wrap break-words ${className ?? ''}`.trim()}>{splitIntoParts(text)}</span>;
}

function splitIntoParts(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const match of text.matchAll(URL_IN_TEXT)) {
    const start = match.index;
    const url = trimTrailingPunctuation(match[0]);
    if (start > cursor) parts.push(text.slice(cursor, start));
    parts.push(<ExternalLink key={`${start}-${url}`} href={url}>{url}</ExternalLink>);
    cursor = start + url.length;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}
