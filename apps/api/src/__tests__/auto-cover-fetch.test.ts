// @vitest-environment node
// Fetch trang nguồn có giới hạn: không tự theo redirect quá 2 lần, chặn đích redirect riêng tư,
// cắt stream vượt256 KiB SAU giải nén, timeout mỗi nguồn và không gửi credentials.
import { createServer, validateHeaderValue } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { brotliCompressSync, constants, deflateSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { AutoCoverError } from '../modules/solutions/auto-cover/errors.ts';
import {
  fetchPageHtml, httpTransport, MAX_HTML_BYTES, type FetchPageOptions, type Transport, type TransportRequest, type TransportResponse,
} from '../modules/solutions/auto-cover/fetch-page.ts';
import { extractCoverImageUrl } from '../modules/solutions/auto-cover/meta-image.ts';

const PAGE = 'https://source.test/articles/one';
const SOURCE_IP = { address: '93.184.216.34', family: 4 } as const;

/** DNS giả cho `source.test`: test không bao giờ chạm DNS hệ thống. */
const lookupAll = async (hostname: string): Promise<Array<{ address: string; family: number }>> =>
  (hostname === 'source.test' ? [SOURCE_IP] : []);

function options(transport: Transport, timeoutMs = 1000): FetchPageOptions {
  return { transport, lookupAll, timeoutMs };
}

function response(init: { status?: number; headers?: Record<string, string>; body?: Buffer | string } = {}): TransportResponse {
  return {
    statusCode: init.status ?? 200,
    headers: init.headers ?? {},
    body: Readable.from([Buffer.from(init.body ?? '')]),
  };
}

function transportOf(
  handler: (request: TransportRequest, index: number) => TransportResponse | Promise<TransportResponse>,
): { transport: Transport; requests: TransportRequest[] } {
  const requests: TransportRequest[] = [];
  const transport: Transport = async (request) => {
    requests.push(request);
    return handler(request, requests.length - 1);
  };
  return { transport, requests };
}

async function reasonOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (error instanceof AutoCoverError) return error.reason;
    return `không phải AutoCoverError: ${String(error)}`;
  }
  return 'không ném lỗi';
}

describe('fetchPageHtml — trang hợp lệ', () => {
  it('trả HTML và URL trang cuối, ghim IP đã kiểm tra, không gửi cookie/authorization', async () => {
    const { transport, requests } = transportOf(() => response({ body: '<html>ok</html>' }));
    const page = await fetchPageHtml(PAGE, options(transport));
    expect(page).toEqual({ finalUrl: PAGE, html: '<html>ok</html>' });
    expect(requests).toHaveLength(1);
    expect(requests[0]?.pinned).toEqual({ address: SOURCE_IP.address, family: 4 });
    const headers = Object.fromEntries(Object.entries(requests[0]?.headers ?? {}).map(([key, value]) => [key.toLowerCase(), value]));
    expect(headers.cookie).toBeUndefined();
    expect(headers.authorization).toBeUndefined();
  });

  it('giải nén gzip/deflate/brotli rồi mới đo dung lượng', async () => {
    const html = `<html>${'x'.repeat(1024)}</html>`;
    const cases: Array<[string, Buffer]> = [
      ['gzip', gzipSync(Buffer.from(html))],
      ['deflate', deflateSync(Buffer.from(html))],
      ['br', brotliCompressSync(Buffer.from(html))],
    ];
    for (const [encoding, body] of cases) {
      const { transport } = transportOf(() => response({ body, headers: { 'content-encoding': encoding } }));
      const page = await fetchPageHtml(PAGE, options(transport));
      expect(page.html, encoding).toBe(html);
    }
  });

  it('gửi User-Agent mặc định hợp lệ với Node HTTP', async () => {
    const { transport } = transportOf(({ headers }) => {
      validateHeaderValue('user-agent', headers['user-agent']);
      return response({ body: '<html>ok</html>' });
    });
    const page = await fetchPageHtml(PAGE, options(transport));
    expect(page.html).toBe('<html>ok</html>');
  });

  it('đích chuyển hướng tương đối được resolve theo URL hiện tại', async () => {
    const { transport, requests } = transportOf((_request, index) => (index === 0
      ? response({ status: 302, headers: { location: '/next/page' } })
      : response({ body: 'đến nơi' })));
    const page = await fetchPageHtml(PAGE, options(transport));
    expect(page.finalUrl).toBe('https://source.test/next/page');
    expect(page.html).toBe('đến nơi');
    expect(requests).toHaveLength(2);
  });
});

describe('fetchPageHtml — chặn', () => {
  it('scheme khác http/https bị từ chối trước khi chạm DNS/transport', async () => {
    const { transport, requests } = transportOf(() => response());
    expect(await reasonOf(() => fetchPageHtml('ftp://source.test/x', options(transport)))).toBe('invalid_url');
    expect(requests).toHaveLength(0);
  });

  it('URL credentials bị từ chối trước khi chạm DNS/transport', async () => {
    const { transport, requests } = transportOf(() => response());
    expect(await reasonOf(() => fetchPageHtml('https://user:pass@source.test/x', options(transport)))).toBe('invalid_url');
    expect(requests).toHaveLength(0);
  });

  it('hostname resolve ra IP riêng tư → blocked_address, không gọi transport', async () => {
    const { transport, requests } = transportOf(() => response());
    const privateLookup = async (): Promise<Array<{ address: string; family: number }>> =>
      [{ address: '10.0.0.7', family: 4 }];
    expect(await reasonOf(() => fetchPageHtml('http://internal.test/x', { transport, lookupAll: privateLookup, timeoutMs: 1000 })))
      .toBe('blocked_address');
    expect(requests).toHaveLength(0);
  });

  it('redirect đến IP riêng tư bị chặn ở đúng hop đó', async () => {
    const { transport, requests } = transportOf(() => response({ status: 302, headers: { location: 'http://127.0.0.1/secret' } }));
    expect(await reasonOf(() => fetchPageHtml(PAGE, options(transport)))).toBe('blocked_address');
    expect(requests).toHaveLength(1);
  });

  it('redirect tới hostname phân giải ra IP nội bộ cũng bị chặn', async () => {
    const { transport, requests } = transportOf(() => response({ status: 302, headers: { location: 'http://intranet.test/x' } }));
    const intranetLookup = async (hostname: string): Promise<Array<{ address: string; family: number }>> =>
      (hostname === 'intranet.test' ? [{ address: '192.168.0.10', family: 4 }] : lookupAll(hostname));
    expect(await reasonOf(() => fetchPageHtml(PAGE, { transport, lookupAll: intranetLookup, timeoutMs: 1000 })))
      .toBe('blocked_address');
    expect(requests).toHaveLength(1);
  });

  it('redirect sang scheme không phải http/https bị từ chối', async () => {
    const { transport } = transportOf(() => response({ status: 301, headers: { location: 'file:///etc/passwd' } }));
    expect(await reasonOf(() => fetchPageHtml(PAGE, options(transport)))).toBe('invalid_url');
  });

  it('quá2 lần chuyển hướng → too_many_redirects (đúng2 lần vẫn hợp lệ)', async () => {
    const hop = (target: string): TransportResponse => response({ status: 302, headers: { location: target } });
    const twoRedirects = transportOf((_request, index) => (index < 2
      ? hop(`https://source.test/hop${index + 1}`)
      : response({ body: 'xong' })));
    await expect(fetchPageHtml(PAGE, options(twoRedirects.transport)))
      .resolves.toMatchObject({ finalUrl: 'https://source.test/hop2', html: 'xong' });

    const threeRedirects = transportOf((_request, index) => hop(`https://source.test/hop${index + 1}`));
    expect(await reasonOf(() => fetchPageHtml(PAGE, options(threeRedirects.transport)))).toBe('too_many_redirects');
  });

  it('không 2xx → http_status', async () => {
    const { transport } = transportOf(() => response({ status: 403, body: 'chặn bot' }));
    expect(await reasonOf(() => fetchPageHtml(PAGE, options(transport)))).toBe('http_status');
  });

  it('HTML vượt 256 KiB SAU giải nén (gzip nén nhỏ) → trả đúng 256 KiB đầu, không lỗi', async () => {
    const big = `<html>${'y'.repeat(300 * 1024)}</html>`;
    const { transport } = transportOf(() => response({ body: gzipSync(Buffer.from(big)), headers: { 'content-encoding': 'gzip' } }));
    const page = await fetchPageHtml(PAGE, options(transport));
    expect(page.html).toBe(big.slice(0, MAX_HTML_BYTES));
  });

  it('content-encoding lạ → unsupported_encoding', async () => {
    const { transport } = transportOf(() => response({ body: 'dữ liệu', headers: { 'content-encoding': 'zstd' } }));
    expect(await reasonOf(() => fetchPageHtml(PAGE, options(transport)))).toBe('unsupported_encoding');
  });

  it('body không bao giờ kết thúc → timeout theo ngân sách nguồn', async () => {
    const hanging = new Readable({ read() { /* không bao giờ đẩy dữ liệu */ } });
    const { transport } = transportOf(() => ({ statusCode: 200, headers: {}, body: hanging }));
    expect(await reasonOf(() => fetchPageHtml(PAGE, options(transport, 40)))).toBe('timeout');
    hanging.destroy();
  });

  it('transport ném lỗi mạng → network; ném AutoCoverError thì giữ nguyên lý do', async () => {
    const networkFail = transportOf(() => { throw new Error('ECONNRESET'); });
    expect(await reasonOf(() => fetchPageHtml(PAGE, options(networkFail.transport)))).toBe('network');
    const blocked = transportOf(() => { throw new AutoCoverError('blocked_address'); });
    expect(await reasonOf(() => fetchPageHtml(PAGE, options(blocked.transport)))).toBe('blocked_address');
  });

  it('DNS lookup treo → timeout theo ngân sách nguồn, không gọi transport', async () => {
    const { transport, requests } = transportOf(() => response());
    const hangingLookup = (): Promise<Array<{ address: string; family: number }>> => new Promise(() => { /* treo */ });
    const started = Date.now();
    expect(await reasonOf(() => fetchPageHtml(PAGE, { transport, lookupAll: hangingLookup, timeoutMs: 40 })))
      .toBe('timeout');
    expect(requests).toHaveLength(0);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('hết ngân sách thời gian trước hop kế tiếp → timeout, không gọi thêm transport', async () => {
    const { transport, requests } = transportOf(() => response({ status: 302, headers: { location: 'https://source.test/next' } }));
    expect(await reasonOf(() => fetchPageHtml(PAGE, options(transport, -1)))).toBe('timeout');
    expect(requests).toHaveLength(0);
  });
});

const COVER = 'https://img.test/cover.jpg';
const HEAD = `<html><head><meta property="og:image" content="${COVER}"></head><body>`;

describe('fetchPageHtml — trang vượt 256 KiB vẫn lấy được ảnh từ phần đầu', () => {
  it('thô, gzip, br: trả đúng MAX_HTML_BYTES byte đầu và extract ra og:image', async () => {
    const bigHtml = `${HEAD}${'z'.repeat(300 * 1024)}</body></html>`;
    const cases: Array<[string, Buffer, Record<string, string>]> = [
      ['thô', Buffer.from(bigHtml), {}],
      ['gzip', gzipSync(Buffer.from(bigHtml)), { 'content-encoding': 'gzip' }],
      ['br', brotliCompressSync(Buffer.from(bigHtml)), { 'content-encoding': 'br' }],
    ];
    for (const [label, body, headers] of cases) {
      const { transport } = transportOf(() => response({ body, headers }));
      const page = await fetchPageHtml(PAGE, options(transport));
      expect(page.finalUrl, label).toBe(PAGE);
      expect(Buffer.byteLength(page.html), label).toBe(MAX_HTML_BYTES);
      expect(page.html.startsWith(HEAD), label).toBe(true);
      expect(extractCoverImageUrl(page.html, page.finalUrl), label).toBe(COVER);
    }
  });

  it('HTML khổng lồ không có meta: trả đúng MAX_HTML_BYTES, extract null, không lỗi', async () => {
    const body = Buffer.from(`<html>${'q'.repeat(2 * 1024 * 1024)}</html>`);
    const { transport } = transportOf(() => response({ body }));
    const page = await fetchPageHtml(PAGE, options(transport));
    expect(Buffer.byteLength(page.html)).toBe(MAX_HTML_BYTES);
    expect(extractCoverImageUrl(page.html, page.finalUrl)).toBeNull();
  });

  it('nguồn vô hạn (thô): kết thúc nhanh, hủy nguồn, không đẩy quá ngưỡng', async () => {
    const CHUNK = 64 * 1024;
    let pushed = 0;
    const endless = new Readable({
      read() {
        pushed += CHUNK;
        this.push(Buffer.alloc(CHUNK, 'a'));
      },
    });
    const { transport } = transportOf(() => ({ statusCode: 200, headers: {}, body: endless }));
    const started = Date.now();
    const page = await fetchPageHtml(PAGE, options(transport));
    expect(Date.now() - started).toBeLessThan(1000);
    expect(Buffer.byteLength(page.html)).toBe(MAX_HTML_BYTES);
    expect(endless.destroyed).toBe(true);
    expect(pushed).toBeLessThan(MAX_HTML_BYTES + 1024 * 1024);
  });

  it('gzip vô hạn (nối nhiều member): hủy cả stream giải nén lẫn nguồn', async () => {
    const member = gzipSync(Buffer.alloc(1024 * 1024, 'a'));
    let pulledCompressed = 0;
    const source = new Readable({
      read() {
        pulledCompressed += member.length;
        this.push(member);
      },
    });
    const { transport } = transportOf(() => ({ statusCode: 200, headers: { 'content-encoding': 'gzip' }, body: source }));
    const page = await fetchPageHtml(PAGE, options(transport));
    expect(Buffer.byteLength(page.html)).toBe(MAX_HTML_BYTES);
    expect(source.destroyed).toBe(true);
    // Stream đọc trước vài chục KiB nén (hwm); phải dừng ngay, không kéo hết nguồn vô hạn.
    expect(pulledCompressed).toBeLessThan(MAX_HTML_BYTES);
  });

  it('bom nén gzip và br (40 MiB sau giải nén): html ≤ maxBytes, nguồn bị hủy', async () => {
    const plain = Buffer.alloc(40 * 1024 * 1024, 'a');
    const bombs: Array<[string, Buffer]> = [
      ['gzip', gzipSync(plain)],
      ['br', brotliCompressSync(plain, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } })],
    ];
    for (const [encoding, compressed] of bombs) {
      const source = Readable.from([compressed]);
      const { transport } = transportOf(() => ({ statusCode: 200, headers: { 'content-encoding': encoding }, body: source }));
      const page = await fetchPageHtml(PAGE, options(transport));
      expect(Buffer.byteLength(page.html), encoding).toBeLessThanOrEqual(MAX_HTML_BYTES);
      expect(source.destroyed, encoding).toBe(true);
    }
  });

  it('thẻ og:image cụt ở biên maxBytes: không nhận URL cụt', async () => {
    const cutTag = '<html><head><meta property="og:image" content="https://img.test/a.jpg';
    const html = `${cutTag}bcd.jpg"></head></html>`;
    const maxBytes = Buffer.byteLength(cutTag);
    const { transport } = transportOf(() => response({ body: html }));
    const page = await fetchPageHtml(PAGE, { ...options(transport), maxBytes });
    expect(page.html).toBe(cutTag);
    expect(extractCoverImageUrl(page.html, page.finalUrl)).toBeNull();
  });

  it('cắt giữa ký tự UTF-8 nhiều byte: không ném lỗi, phần đầu giữ nguyên', async () => {
    const body = Buffer.from(`<html>${'ệ'.repeat(200 * 1024)}</html>`);
    const { transport } = transportOf(() => response({ body }));
    // 6 byte `<html>` + 331 ký tự 3 byte = 999 byte; byte thứ 1000-1001 là nửa ký tự cuối bị cắt.
    const page = await fetchPageHtml(PAGE, { ...options(transport), maxBytes: 1001 });
    expect(page.html).toBe(`<html>${'ệ'.repeat(331)}\uFFFD`);
  });
});

describe('fetchPageHtml — biên dung lượng', () => {
  it('trang đúng maxBytes hoặc ngắn hơn 1 byte: trả nguyên văn, không lỗi (thô, gzip, br)', async () => {
    for (const size of [MAX_HTML_BYTES, MAX_HTML_BYTES - 1]) {
      const raw = Buffer.from('a'.repeat(size));
      const variants: Array<[string, Buffer, Record<string, string>]> = [
        ['thô', raw, {}],
        ['gzip', gzipSync(raw), { 'content-encoding': 'gzip' }],
        ['br', brotliCompressSync(raw), { 'content-encoding': 'br' }],
      ];
      for (const [label, body, headers] of variants) {
        const { transport } = transportOf(() => response({ body, headers }));
        const page = await fetchPageHtml(PAGE, options(transport));
        expect(page.html.length, `${label} ${size}`).toBe(size);
      }
    }
  });
});
describe('httpTransport (server local, không mạng ngoài)', () => {
  it('kết nối đúng IP đã ghim dù hostname không phân giải được bằng DNS hệ thống', async () => {
    const server = createServer((_request, res) => {
      res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' });
      res.end(gzipSync(Buffer.from('<meta property="og:image" content="/a.jpg">')));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    try {
      const fetched = await httpTransport({
        url: new URL(`http://khong-ton-tai.test:${port}/`),
        pinned: { address: '127.0.0.1', family: 4 },
        timeoutMs: 2000,
        headers: { accept: 'text/html' },
      });
      const chunks: Buffer[] = [];
      for await (const chunk of fetched.body) chunks.push(chunk as Buffer);
      expect(fetched.statusCode).toBe(200);
      expect(Buffer.concat(chunks).length).toBeGreaterThan(0);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
