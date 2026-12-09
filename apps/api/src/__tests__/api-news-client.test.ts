import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { NEWS_DEFAULT_TABS } from '@aih/core';
import { createNewsSheetsClient, newsSheetsClientFromEnv } from '../modules/sync/news-sheets-client.ts';
import { SheetsError } from '../modules/sync/sheets-client.ts';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const SECRET_KEY = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
const json = JSON.stringify({ client_email: 'sa@example.test', private_key: SECRET_KEY });
const SHEET_ID = 'news-sheet-ID-123';
const TABS = { image: 'Model Anh (API)', chat: 'Model Chat & Sub' };
const RENDER = 'valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER';

function recordingFetcher(respond: (url: string) => Response | Promise<Response>): { fetcher: typeof fetch; urls: string[]; auths: Array<string | null> } {
  const urls: string[] = [];
  const auths: Array<string | null> = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    urls.push(url);
    auths.push(new Headers(init?.headers).get('authorization'));
    return url.includes('oauth2') ? new Response(JSON.stringify({ access_token: 'tok-abc' })) : respond(url);
  }) as typeof fetch;
  return { fetcher, urls, auths };
}

describe('createNewsSheetsClient', () => {
  it('dùng một token, hai GET riêng tuần tự với range quote + encode và hai tham số render', async () => {
    const { fetcher, urls, auths } = recordingFetcher((url) =>
      new Response(JSON.stringify({ values: [[url.includes('API') ? 'image-header' : 'chat-header']] })));
    const tabs = await createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readTabs();
    expect(tabs).toEqual({ image: [['image-header']], chat: [['chat-header']] });
    expect(urls).toHaveLength(3);
    expect(urls[0]).toBe('https://oauth2.googleapis.com/token');
    const base = `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/`;
    expect(urls[1]).toBe(`${base}${encodeURIComponent("'Model Anh (API)'!A:I")}?${RENDER}`);
    expect(urls[2]).toBe(`${base}${encodeURIComponent("'Model Chat & Sub'!A:J")}?${RENDER}`);
    expect(urls[2]).toContain('%26');
    // Cả hai GET dùng chung một access token từ lần xác thực duy nhất.
    expect(auths.slice(1)).toEqual(['Bearer tok-abc', 'Bearer tok-abc']);
  });

  it('nhân đôi dấu nháy đơn trong tên tab theo A1 notation', async () => {
    const { fetcher, urls } = recordingFetcher(() => new Response(JSON.stringify({})));
    const result = await createNewsSheetsClient(json, SHEET_ID, { image: "It's", chat: 'c' }, fetcher).readTabs();
    expect(result).toEqual({ image: [], chat: [] });
    expect(decodeURIComponent(urls[1] ?? '')).toContain("/values/'It''s'!A:I?");
  });

  it.each([403, 400])('HTTP %i → SheetsError nêu đúng tab, không lộ secret/token/ID sheet', async (status) => {
    const { fetcher } = recordingFetcher((url) =>
      url.includes('Chat') ? new Response('{"error":"secret tok-abc"}', { status }) : new Response(JSON.stringify({ values: [] })));
    const error = await createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readTabs().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SheetsError);
    const message = (error as Error).message;
    expect(message).toBe(`Đọc tab "Model Chat & Sub" thất bại (HTTP ${status}).`);
    for (const leaked of ['secret', 'tok-abc', SHEET_ID, 'PRIVATE KEY', 'sa@example.test']) expect(message).not.toContain(leaked);
  });

  it('lỗi tab đầu dừng ngay, không gọi tab sau', async () => {
    const { fetcher, urls } = recordingFetcher(() => new Response('x', { status: 403 }));
    await expect(createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readTabs()).rejects.toThrow('"Model Anh (API)"');
    expect(urls).toHaveLength(2);
  });

  it('lỗi mạng → thông điệp chung, không chứa nội dung lỗi gốc', async () => {
    const { fetcher } = recordingFetcher(() => { throw new Error(`boom ${SHEET_ID} tok-abc`); });
    const error = await createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readTabs().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SheetsError);
    expect((error as Error).message).toBe('Đọc tab "Model Anh (API)" thất bại (không kết nối được Google).');
  });

  it('lỗi xác thực không lộ private_key', async () => {
    const fetcher = (async () => new Response('{"error":"invalid_grant secret"}', { status: 400 })) as typeof fetch;
    const error = await createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readTabs().catch((e: unknown) => e);
    expect((error as Error).message).toBe('Xác thực Google thất bại (HTTP 400).');
  });
});

describe('newsSheetsClientFromEnv', () => {
  const full = { GOOGLE_SERVICE_ACCOUNT_JSON: json, GOOGLE_NEWS_SHEET_ID: SHEET_ID };

  it('trả null khi thiếu ID hoặc JSON (kể cả chỉ có khoảng trắng)', () => {
    expect(newsSheetsClientFromEnv({ GOOGLE_SERVICE_ACCOUNT_JSON: json })).toBeNull();
    expect(newsSheetsClientFromEnv({ GOOGLE_NEWS_SHEET_ID: SHEET_ID })).toBeNull();
    expect(newsSheetsClientFromEnv({ ...full, GOOGLE_NEWS_SHEET_ID: '   ' })).toBeNull();
    expect(newsSheetsClientFromEnv({})).toBeNull();
  });

  it('không dùng GOOGLE_SHEET_ID của Solutions', () => {
    expect(newsSheetsClientFromEnv({ GOOGLE_SERVICE_ACCOUNT_JSON: json, GOOGLE_SHEET_ID: 'solutions' })).toBeNull();
  });

  async function tabsRequested(env: NodeJS.ProcessEnv): Promise<string[]> {
    const { fetcher, urls } = recordingFetcher(() => new Response(JSON.stringify({ values: [] })));
    const client = newsSheetsClientFromEnv(env, fetcher);
    await client?.readTabs();
    return urls.slice(1).map((url) => decodeURIComponent(url));
  }

  it('dùng tên tab mặc định; override có trim, rỗng → mặc định', async () => {
    const defaults = await tabsRequested({ ...full, GOOGLE_NEWS_IMAGE_TAB: '  ', GOOGLE_NEWS_CHAT_TAB: '' });
    expect(defaults[0]).toContain(`/values/'${NEWS_DEFAULT_TABS.image}'!A:I`);
    expect(defaults[1]).toContain(`/values/'${NEWS_DEFAULT_TABS.chat}'!A:J`);
    const custom = await tabsRequested({ ...full, GOOGLE_NEWS_IMAGE_TAB: ' Ảnh mới ', GOOGLE_NEWS_CHAT_TAB: 'Chat mới' });
    expect(custom[0]).toContain("/values/'Ảnh mới'!A:I");
    expect(custom[1]).toContain("/values/'Chat mới'!A:J");
  });
});
