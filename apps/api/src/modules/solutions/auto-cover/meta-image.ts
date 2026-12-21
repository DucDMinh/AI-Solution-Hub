// Trích URL ảnh từ metadata trang nguồn: `og:image` trước, `twitter:image` sau, lấy giá trị
// hợp lệ http/https đầu tiên. Parser chạy trên chuỗi đã bị giới hạn dung lượng ở tầng fetch
// (≤256 KiB), nên bộ nhớ bị chặn theo thiết kế; regex chỉ đọc, không đệ quy.
import { isPublicAddress } from './ssrf.ts';

const META_TAG = /<meta\b[^>]*>/gi;
const ATTRIBUTE = /([^\s"'<>/=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0',
};

/** Giải mã entity thường gặp (kể cả mã thập phân/thập lục) để lấy đúng URL trong content. */
function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#')) {
      const code = entity[1] === 'x' || entity[1] === 'X'
        ? Number.parseInt(entity.slice(2), 16)
        : Number.parseInt(entity.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return match;
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

/** Attribute của một thẻ: tên thường hóa hoa/thường, giá trị nhận cả ba dạng bọc. */
function attributesOf(tag: string): Map<string, string> {
  const attributes = new Map<string, string>();
  for (const match of tag.matchAll(ATTRIBUTE)) {
    const name = match[1]?.toLowerCase();
    if (!name || attributes.has(name)) continue;
    attributes.set(name, match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attributes;
}

/** Giá trị tuyệt đối http/https, không credentials, đã bỏ fragment; null nếu không dùng được. */
function absoluteHttpUrl(raw: string, pageUrl: string): string | null {
  const trimmed = decodeEntities(raw).trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed, pageUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  // Không lưu URL ảnh trỏ tới IP nội bộ/loopback/link-local để trình duyệt người xem không thăm dò mạng nội bộ.
  if ((/^[0-9.]+$/.test(host) || host.includes(':')) && !isPublicAddress(host)) return null;
  url.hash = '';
  return url.toString();
}

/**
 * `pageUrl` phải là URL trang SAU mọi redirect để URL tương đối resolve đúng đích cuối.
 * Trả về URL gốc (hotlink) — server không tải ảnh này.
 */
export function extractCoverImageUrl(html: string, pageUrl: string): string | null {
  const openGraph: string[] = [];
  const twitter: string[] = [];
  for (const match of html.matchAll(META_TAG)) {
    const attributes = attributesOf(match[0]);
    const kind = attributes.get('property') ?? attributes.get('name');
    if (!kind) continue;
    const normalized = kind.trim().toLowerCase();
    if (normalized !== 'og:image' && normalized !== 'twitter:image') continue;
    const content = attributes.get('content');
    if (!content) continue;
    (normalized === 'og:image' ? openGraph : twitter).push(content);
  }
  for (const candidate of [...openGraph, ...twitter]) {
    const url = absoluteHttpUrl(candidate, pageUrl);
    if (url) return url;
  }
  return null;
}
