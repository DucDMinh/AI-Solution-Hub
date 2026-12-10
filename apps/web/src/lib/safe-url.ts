/**
 * Chỉ nhận `http://` hoặc `https://` kèm host (không `https:x`, `https:/x`, `https:\\x`), không khoảng trắng
 * hay ký tự điều khiển, và `new URL()` phải parse được. Trả chuỗi gốc đã trim, hoặc `null` nếu không an toàn.
 * Giữ đồng bộ luật với `safeHttpUrl` ở packages/core/src/sheet/grid.ts (web không import được hàm nội bộ đó).
 */
const HTTP_PREFIX_WITH_HOST = /^https?:\/\/[^/\\]/i;

export function safeHttpUrl(raw: string): string | null {
  const url = raw.trim();
  if (!HTTP_PREFIX_WITH_HOST.test(url) || /[\s\p{Cc}]/u.test(url)) return null;
  return isParsableUrl(url) ? url : null;
}

function isParsableUrl(url: string): boolean {
  try {
    return Boolean(new URL(url));
  } catch {
    return false;
  }
}
