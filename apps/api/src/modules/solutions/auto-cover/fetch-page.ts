// Tải trang nguồn để đọc metadata ảnh, với các giới hạn của CR-069: tối đa 2 lần chuyển hướng
// (tự kiểm lại toàn bộ điều kiện ở mỗi đích), timeout cho MỌI hop của một nguồn, và chỉ đọc 256 KiB
// ĐẦU SAU giải nén (vượt thì cắt, không lỗi: og:image nằm trong <head>), kết nối chỉ tới IP công
// khai đã kiểm tra (xem ssrf.ts).
import http from 'node:http';
import https from 'node:https';
import type { Readable } from 'node:stream';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { AutoCoverError } from './errors.ts';
import { parseFetchUrl, pinnedLookup, resolvePublicAddress, type LookupAll } from './ssrf.ts';

export const MAX_HTML_BYTES = 256 * 1024;
export const MAX_REDIRECTS = 2;
/** Ngân sách mỗi nguồn tính cả DNS + mọi hop + đọc body. */
export const PER_SOURCE_TIMEOUT_MS = 3_000;

// Không gửi cookie/authorization/credentials dưới mọi dạng; `accept-encoding` chỉ gồm thứ tự
// giải nén mà readCapped tự làm (Node không tự nén lại).
const REQUEST_HEADERS: Record<string, string> = {
  accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
  'accept-encoding': 'gzip, deflate, br',
  'user-agent': 'AI-Solution-Hub/1.0',
};

export interface TransportRequest {
  url: URL;
  /** IP công khai đã kiểm tra — transport PHẢI kết nối tới đúng IP này. */
  pinned: { address: string; family: 4 | 6 };
  /** Ngân sách còn lại của nguồn (mọi hop dùng chung). */
  timeoutMs: number;
  headers: Record<string, string>;
}

export interface TransportResponse {
  statusCode: number;
  headers: Record<string, string | undefined>;
  body: Readable;
}

export type Transport = (request: TransportRequest) => Promise<TransportResponse>;

export interface FetchPageOptions {
  /** Mặc định `httpTransport`; test inject transport giả, không chạm mạng thật. */
  transport?: Transport;
  /** Mặc định DNS hệ thống; test inject để chặn IP nội bộ mà không cần mạng. */
  lookupAll?: LookupAll;
  maxBytes?: number;
  maxRedirects?: number;
  /** Tổng ngân sách cho nguồn này (DNS + redirect + đọc body). */
  timeoutMs: number;
}

export interface FetchedPage {
  finalUrl: string;
  html: string;
}

function networkError(error: unknown): AutoCoverError {
  if (error instanceof AutoCoverError) return error;
  const code = (error as { code?: string }).code;
  if (code === 'ETIMEDOUT' || code === 'ESOCKETTIMEDOUT') {
    return new AutoCoverError('timeout', 'Hết thời gian kết nối trang nguồn');
  }
  return new AutoCoverError('network', error instanceof Error ? error.message : 'lỗi mạng khi tải trang');
}

/** Transport mặc định: HTTP(S) stdlib với lookup ghim IP đã kiểm tra, không tự theo redirect. */
export const httpTransport: Transport = ({ url, pinned, timeoutMs, headers }) =>
  new Promise<TransportResponse>((resolve, reject) => {
    const lookup = pinnedLookup(pinned);
    const onResponse = (response: http.IncomingMessage): void => {
      resolve({
        statusCode: response.statusCode ?? 0,
        headers: response.headers as Record<string, string | undefined>,
        body: response,
      });
    };
    const fail = (error: unknown): void => reject(networkError(error));
    if (url.protocol === 'https:') {
      const agent = new https.Agent({ keepAlive: false, lookup });
      const request = https.request(url, { method: 'GET', headers, lookup, agent }, onResponse);
      request.setTimeout(timeoutMs, () => request.destroy(new AutoCoverError('timeout', 'Hết thời gian kết nối trang nguồn')));
      request.on('error', fail);
      request.end();
      return;
    }
    const agent = new http.Agent({ keepAlive: false, lookup });
    const request = http.request(url, { method: 'GET', headers, lookup, agent }, onResponse);
    request.setTimeout(timeoutMs, () => request.destroy(new AutoCoverError('timeout', 'Hết thời gian kết nối trang nguồn')));
    request.on('error', fail);
    request.end();
  });

function contentEncoding(headers: Record<string, string | undefined>): string {
  const raw = headers['content-encoding'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (value ?? '').split(',')[0]?.trim().toLowerCase() ?? '';
}

function isRedirect(statusCode: number): boolean {
  return statusCode === 301 || statusCode === 302 || statusCode === 303 || statusCode === 307 || statusCode === 308;
}

/** Ép deadline cho lời hứa transport: transport treo cũng không được giữ tác vụ vượt ngân sách nguồn. */
function withDeadline<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new AutoCoverError('timeout', 'Hết thời gian kết nối trang nguồn')),
      Math.max(timeoutMs, 1),
    );
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error: unknown) => { clearTimeout(timer); reject(error); },
    );
  });
}

function decodeStream(source: Readable, encoding: string): Readable {
  if (!encoding || encoding === 'identity') return source;
  if (encoding === 'gzip') return source.pipe(createGunzip());
  if (encoding === 'deflate') return source.pipe(createInflate());
  if (encoding === 'br') return source.pipe(createBrotliDecompress());
  source.destroy();
  throw new AutoCoverError('unsupported_encoding', `Không hỗ trợ content-encoding ${encoding}`);
}

/**
 * Đọc stream sau giải nén tới đúng `maxBytes` byte đầu rồi resolve phần đã đọc; chạm `maxBytes` thì
 * cắt chunk cho vừa, hủy cả stream giải nén lẫn nguồn ngay (gzip bomb chỉ tạo ra tối đa `maxBytes`).
 * Quá hạn hoặc lỗi mạng vẫn reject; trang lớn không phải lỗi vì og:image thường nằm ở đầu <head>.
 */
function collect(stream: Readable, source: Readable, maxBytes: number, timeoutMs: number): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    const finish = (error?: Error): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      stream.destroy();
      source.destroy();
      if (error) reject(error);
      else resolve(Buffer.concat(chunks));
    };
    const timer = setTimeout(
      () => finish(new AutoCoverError('timeout', 'Hết thời gian đọc trang nguồn')),
      Math.max(timeoutMs, 1),
    );
    stream.on('data', (chunk: Buffer) => {
      if (settled) return;
      const kept = chunk.length > maxBytes - size ? chunk.subarray(0, maxBytes - size) : chunk;
      chunks.push(kept);
      size += kept.length;
      if (size >= maxBytes) finish();
    });
    stream.on('end', () => finish());
    stream.on('error', (error: unknown) => finish(networkError(error)));
    source.on('error', (error: unknown) => finish(networkError(error)));
    stream.on('close', () => finish(new AutoCoverError('network', 'Kết nối đóng trước khi đọc xong')));
  });
}

/**
 * Tải HTML của `rawUrl`. Mỗi hop: kiểm scheme/credentials → resolve IP công khai → kết nối ghim IP
 * đó → kiểm lại từ đầu ở đích redirect. Trả HTML đã giải nén và URL trang SAU redirect cuối.
 */
export async function fetchPageHtml(rawUrl: string, options: FetchPageOptions): Promise<FetchedPage> {
  const transport = options.transport ?? httpTransport;
  const maxBytes = options.maxBytes ?? MAX_HTML_BYTES;
  const maxRedirects = options.maxRedirects ?? MAX_REDIRECTS;
  const deadline = Date.now() + options.timeoutMs;
  let current = parseFetchUrl(rawUrl);
  let redirects = 0;
  for (;;) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new AutoCoverError('timeout', 'Hết thời gian tải trang nguồn');
    // DNS cũng nằm trong ngân sách 3s/nguồn: lookup treo không được giữ tác vụ quá deadline.
    const pinned = await withDeadline(resolvePublicAddress(current.hostname, options.lookupAll), remaining);
    let response: TransportResponse;
    try {
      response = await withDeadline(
        transport({ url: current, pinned, timeoutMs: remaining, headers: { ...REQUEST_HEADERS } }),
        remaining,
      );
    } catch (error) {
      if (error instanceof AutoCoverError) throw error;
      if (Date.now() >= deadline) throw new AutoCoverError('timeout', 'Hết thời gian tải trang nguồn');
      throw networkError(error);
    }
    if (isRedirect(response.statusCode)) {
      const location = response.headers.location;
      response.body.destroy();
      if (!location) throw new AutoCoverError('http_status', `HTTP ${response.statusCode} thiếu Location`);
      if (redirects >= maxRedirects) throw new AutoCoverError('too_many_redirects', `Quá ${maxRedirects} lần chuyển hướng`);
      redirects += 1;
      current = parseFetchUrl(new URL(location, current).toString());
      continue;
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      response.body.destroy();
      throw new AutoCoverError('http_status', `HTTP ${response.statusCode}`);
    }
    const stream = decodeStream(response.body, contentEncoding(response.headers));
    const html = (await collect(stream, response.body, maxBytes, deadline - Date.now())).toString('utf8');
    return { finalUrl: current.toString(), html };
  }
}
