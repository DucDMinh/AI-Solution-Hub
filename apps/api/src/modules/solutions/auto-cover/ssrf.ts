// Chặn SSRF cho fetch ảnh nguồn (CR-069, OWASP SSRF Prevention Cheat Sheet):
// chỉ http/https đã kiểm ở `parseFetchUrl`, chỉ IP công khai đã kiểm TẠI THỜI ĐIỂM KẾT NỐI,
// và IP đó được ghim vào socket qua custom lookup nên không có cửa sổ DNS rebinding giữa
// kiểm-tra và kết-nối; TLSservername/hostname verification vẫn giữ tên gốc.
import { promises as dnsPromises } from 'node:dns';
import type { LookupFunction } from 'node:net';
import { AutoCoverError } from './errors.ts';

export type LookupAll = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

const defaultLookupAll: LookupAll = async (hostname) =>
  dnsPromises.lookup(hostname, { all: true, verbatim: true });

/** Dải IPv4 bị từ chối: [giá trị theo mask, mask]. Đủ cho loopback/private/link-local/metadata/reserved. */
const IPV4_BLOCKED: ReadonlyArray<readonly [number, number]> = [
  [0x0000_0000, 0xff00_0000], // 0.0.0.0/8
  [0x0a00_0000, 0xff00_0000], // 10.0.0.0/8
  [0x6440_0000, 0xffc0_0000], // 100.64.0.0/10 (CGNAT)
  [0x7f00_0000, 0xff00_0000], // 127.0.0.0/8
  [0xa9fe_0000, 0xffff_0000], // 169.254.0.0/16 (link-local, gồm metadata 169.254.169.254)
  [0xac10_0000, 0xfff0_0000], // 172.16.0.0/12
  [0xc000_0000, 0xffff_ff00], // 192.0.0.0/24
  [0xc000_0200, 0xffff_ff00], // 192.0.2.0/24 (documentation)
  [0xc0a8_0000, 0xffff_0000], // 192.168.0.0/16
  [0xc612_0000, 0xfffe_0000], // 198.18.0.0/15 (benchmark)
  [0xc633_6400, 0xffff_ff00], // 198.51.100.0/24 (documentation)
  [0xcb00_7100, 0xffff_ff00], // 203.0.113.0/24 (documentation)
  [0xe000_0000, 0xf000_0000], // 224.0.0.0/4 (multicast)
  [0xf000_0000, 0xf000_0000], // 240.0.0.0/4 (reserved, gồm 255.255.255.255)
];

/** Số nguyên không dấu dạng dotted-quad; từ chối leading zero (tránh diễn giải octal). */
function parseIpv4(value: string): number | null {
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    result = result * 256 + octet;
  }
  return result >>> 0;
}

function parseIpv4Octets(value: string): number[] | null {
  const parsed = parseIpv4(value);
  if (parsed === null) return null;
  return [(parsed >>> 24) & 0xff, (parsed >>> 16) & 0xff, (parsed >>> 8) & 0xff, parsed & 0xff];
}

/** IPv6 → đúng 8 nhóm 16-bit; hỗ trợ `::` một lần và IPv4 nhúng ở 32 bit cuối. */
function parseIpv6(value: string): number[] | null {
  if (!value || value.includes('%')) return null;
  let text = value;
  const lastColon = text.lastIndexOf(':');
  if (text.slice(lastColon + 1).includes('.')) {
    const octets = parseIpv4Octets(text.slice(lastColon + 1));
    if (octets === null) return null;
    const [a, b, c, d] = octets as [number, number, number, number];
    const hex = (byte: number): string => byte.toString(16).padStart(4, '0');
    text = `${text.slice(0, lastColon + 1)}${hex((a << 8) | b)}:${hex((c << 8) | d)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const groupsOf = (segment: string): number[] | null => {
    if (segment === '') return [];
    const groups: number[] = [];
    for (const piece of segment.split(':')) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(piece)) return null;
      groups.push(Number.parseInt(piece, 16));
    }
    return groups;
  };
  const head = groupsOf(halves[0] as string);
  if (head === null) return null;
  let groups: number[];
  if (halves.length === 1) {
    groups = head;
  } else {
    const tail = groupsOf(halves[1] as string);
    if (tail === null) return null;
    const missing = 8 - head.length - tail.length;
    if (missing < 1) return null;
    groups = [...head, ...new Array<number>(missing).fill(0), ...tail];
  }
  return groups.length === 8 ? groups : null;
}

function isPublicIpv4(bits: number): boolean {
  // `&` trả về int32 có dấu nên phải `>>> 0` trước khi so với giá trị mạng không dấu.
  return !IPV4_BLOCKED.some(([network, mask]) => ((bits & mask) >>> 0) === network);
}

function isPublicIpv6(groups: number[]): boolean {
  const [g0, g1, g2] = groups as [number, number, number];
  // IPv4-mapped ::ffff:a.b.c.d → áp đúng quy tắc IPv4 (chặn mapped loopback/private/metadata).
  if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff) {
    return isPublicIpv4(((groups[6] as number) << 16) | (groups[7] as number));
  }
  // `::`, `::1` và IPv4-compatible (đã deprecated) không bao giờ là công khai.
  if (groups.slice(0, 6).every((group) => group === 0)) return false;
  // Chỉ global unicast 2000::/3; mọi thứ khác (ULA, link-local, multicast, site-local) bị loại.
  if ((g0 & 0xe000) !== 0x2000) return false;
  if (g0 === 0x2001 && g1 === 0x0000) return false; // Teredo (nhúng IPv4 cũ)
  if (g0 === 0x2001 && g1 === 0x0db8) return false; // documentation
  if (g0 === 0x2001 && g1 === 0x0002 && g2 === 0) return false; // benchmark
  if (g0 === 0x2001 && ((g1 & 0xfff0) === 0x0010 || (g1 & 0xfff0) === 0x0020)) return false; // ORCHID
  if (g0 === 0x2002) return false; // 6to4 (nhúng IPv4 cũ)
  if (g0 === 0x3fff && (g1 & 0xf000) === 0) return false; // documentation 3fff::/20
  return true;
}

export function isPublicAddress(value: string): boolean {
  const ipv4 = parseIpv4(value);
  if (ipv4 !== null) return isPublicIpv4(ipv4);
  const groups = parseIpv6(value);
  if (groups === null) return false;
  return isPublicIpv6(groups);
}

/** Chỉ lấy URL fetch được: http/https, không credentials; fragment bị bỏ (không ảnh hưởng request). */
export function parseFetchUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new AutoCoverError('invalid_url', 'URL nguồn không hợp lệ');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new AutoCoverError('invalid_url', `Chỉ chấp nhận http/https, nhận ${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new AutoCoverError('invalid_url', 'URL nguồn không được chứa credentials');
  }
  url.hash = '';
  return url;
}

/**
 * Resolve và chỉ chấp nhận IP công khai. IP literal bỏ qua DNS (và vẫn bị kiểm tra).
 * Ném `dns_failed` khi DNS lỗi, `blocked_address` khi mọi địa chỉ đều bị từ chối.
 */
export async function resolvePublicAddress(
  hostname: string,
  lookupAll: LookupAll = defaultLookupAll,
): Promise<{ address: string; family: 4 | 6 }> {
  const literal = hostname.replace(/^\[|\]$/g, '');
  if (literal !== hostname || parseIpv4(literal) !== null || parseIpv6(literal) !== null) {
    if (!isPublicAddress(literal)) {
      throw new AutoCoverError('blocked_address', `Địa chỉ bị chặn: ${literal}`);
    }
    return { address: literal, family: literal.includes(':') ? 6 : 4 };
  }
  let found: Array<{ address: string; family: number }>;
  try {
    found = await lookupAll(hostname);
  } catch {
    throw new AutoCoverError('dns_failed', `Không phân giải được ${hostname}`);
  }
  for (const entry of found) {
    if (isPublicAddress(entry.address)) {
      return { address: entry.address, family: entry.family === 6 ? 6 : 4 };
    }
  }
  throw new AutoCoverError('blocked_address', `Không có địa chỉ công khai cho ${hostname}`);
}

/** Lookup gom về IP đã kiểm tra: kết nối đi tới IP đó nhưng TLS vẫn xác minh theo `servername` gốc. */
export function pinnedLookup(resolved: { address: string; family: 4 | 6 }): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all) {
      callback(null, [{ address: resolved.address, family: resolved.family }]);
      return;
    }
    callback(null, resolved.address, resolved.family);
  };
}
