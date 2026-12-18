// @vitest-environment node
// SSRF guard cho fetch ảnh nguồn (CR-069): chỉ IP công khai, chỉ http/https, không credentials.
import { describe, expect, it } from 'vitest';
import { AutoCoverError } from '../modules/solutions/auto-cover/errors.ts';
import {
  isPublicAddress, parseFetchUrl, pinnedLookup, resolvePublicAddress, type LookupAll,
} from '../modules/solutions/auto-cover/ssrf.ts';

function reasonOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (error instanceof AutoCoverError) return error.reason;
    return `không phải AutoCoverError: ${String(error)}`;
  }
  return 'không ném lỗi';
}

async function asyncReasonOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (error instanceof AutoCoverError) return error.reason;
    return `không phải AutoCoverError: ${String(error)}`;
  }
  return 'không ném lỗi';
}

function lookupFrom(entries: Record<string, Array<{ address: string; family: number }>>): {
  lookup: LookupAll; calls: string[];
} {
  const calls: string[] = [];
  const lookup: LookupAll = async (hostname) => {
    calls.push(hostname);
    const found = entries[hostname];
    if (!found) throw new Error(`ENOTFOUND ${hostname}`);
    return found;
  };
  return { lookup, calls };
}

describe('isPublicAddress', () => {
  it('chấp nhận IPv4/IPv6 công khai, kể cả IPv4-mapped công khai', () => {
    const publicAddresses = [
      '8.8.8.8', '1.1.1.1', '93.184.216.34', '172.64.155.209',
      '2606:4700:4700::1111', '2a00:1450:4001:80f::200e', '::ffff:8.8.8.8',
    ];
    for (const address of publicAddresses) expect(isPublicAddress(address), address).toBe(true);
  });

  it('từ chối IPv4 nội bộ, loopback, link-local, metadata và dải đặt biệt', () => {
    const blocked = [
      '127.0.0.1', '127.255.255.254', '10.1.2.3', '172.16.0.1', '172.31.255.255',
      '192.168.1.1', '169.254.169.254', '169.254.0.1', '100.64.0.1', '100.127.255.255',
      '0.0.0.0', '0.1.2.3', '224.0.0.1', '239.255.255.250', '240.0.0.1', '255.255.255.255',
      '198.18.0.1', '198.19.255.255', '192.0.2.1', '198.51.100.7', '203.0.113.5',
    ];
    for (const address of blocked) expect(isPublicAddress(address), address).toBe(false);
  });

  it('từ chối IPv6 nội bộ, loopback, link-local, unique-local, multicast và mapped riêng tư', () => {
    const blocked = [
      '::1', '::', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'fe80::1%eth0', 'ff02::1',
      '::ffff:127.0.0.1', '::ffff:10.0.0.1', '::ffff:169.254.169.254', '::ffff:192.168.0.1',
      '64:ff9b::7f00:1', '2001:db8::1', '2002::1', '2001::1', '3fff::1', '2001:2::1',
    ];
    for (const address of blocked) expect(isPublicAddress(address), address).toBe(false);
  });

  it('từ chối chuỗi không phải địa chỉ IP hợp lệ', () => {
    for (const value of ['', 'example.com', '1.2.3', '1.2.3.4.5', 'gggg::1', '::ffff:999.1.1.1']) {
      expect(isPublicAddress(value), value).toBe(false);
    }
  });
});

describe('parseFetchUrl', () => {
  it('chấp nhận http/https và bỏ fragment', () => {
    expect(parseFetchUrl('https://example.test/og').toString()).toBe('https://example.test/og');
    expect(parseFetchUrl('http://example.test/a?b=1#x').toString()).toBe('http://example.test/a?b=1');
  });

  it('từ chối scheme không phải http/https', () => {
    for (const value of ['ftp://example.test/x', 'file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,x', 'gopher://x.test/']) {
      expect(reasonOf(() => parseFetchUrl(value)), value).toBe('invalid_url');
    }
  });

  it('từ chối URL có credentials và chuỗi rỗng', () => {
    expect(reasonOf(() => parseFetchUrl('https://user:pass@example.test/x'))).toBe('invalid_url');
    expect(reasonOf(() => parseFetchUrl('http://user@example.test/x'))).toBe('invalid_url');
    expect(reasonOf(() => parseFetchUrl(''))).toBe('invalid_url');
    expect(reasonOf(() => parseFetchUrl('   '))).toBe('invalid_url');
    expect(reasonOf(() => parseFetchUrl('not a url'))).toBe('invalid_url');
  });
});

describe('resolvePublicAddress', () => {
  it('hostname phân giải ra IP công khai → lấy địa chỉ đầu tiên công khai', async () => {
    const { lookup, calls } = lookupFrom({
      'example.test': [
        { address: '10.0.0.5', family: 4 },
        { address: '93.184.216.34', family: 4 },
      ],
    });
    await expect(resolvePublicAddress('example.test', lookup)).resolves.toEqual({ address: '93.184.216.34', family: 4 });
    expect(calls).toEqual(['example.test']);
  });

  it('chỉ ra IP riêng tư → blocked_address, không thử lại', async () => {
    const { lookup } = lookupFrom({ 'internal.test': [{ address: '192.168.1.9', family: 4 }] });
    expect(await asyncReasonOf(() => resolvePublicAddress('internal.test', lookup))).toBe('blocked_address');
  });

  it('DNS lỗi → dns_failed', async () => {
    const lookup: LookupAll = async () => { throw new Error('ENOTFOUND'); };
    expect(await asyncReasonOf(() => resolvePublicAddress('x.test', lookup))).toBe('dns_failed');
  });

  it('IP literal bỏ qua DNS; IP riêng tư literal bị chặn ngay', async () => {
    const { lookup, calls } = lookupFrom({});
    await expect(resolvePublicAddress('127.0.0.1', lookup)).rejects.toThrow(AutoCoverError);
    expect(calls).toEqual([]);
    await expect(resolvePublicAddress('[2606:4700:4700::1111]', lookup)).resolves.toEqual({ address: '2606:4700:4700::1111', family: 6 });
    expect(calls).toEqual([]);
  });
});

describe('pinnedLookup', () => {
  it('trả về IP đã ghim cho mọi hostname (TLSservername giữ nguyên)', () => {
    const lookup = pinnedLookup({ address: '93.184.216.34', family: 4 });
    lookup('khac.test', { hints: 0 }, (err, address, family) => {
      expect(err).toBeNull();
      expect(address).toBe('93.184.216.34');
      expect(family).toBe(4);
    });
  });

  it('hỗ trợ chế độ all: true mà net.connect có thể gọi', () => {
    const lookup = pinnedLookup({ address: '2606:4700:4700::1111', family: 6 });
    lookup('khac.test', { all: true }, (err, address) => {
      expect(err).toBeNull();
      expect(address).toEqual([{ address: '2606:4700:4700::1111', family: 6 }]);
    });
  });
});
