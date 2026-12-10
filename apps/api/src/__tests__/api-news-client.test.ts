import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { NEWS_DEFAULT_TABS, NEWS_DIGEST_DEFAULT_TABS, type SheetRowData } from '@aih/core';
import { CLUSTER_GRID, DEAL_GRID } from '../../../../packages/core/src/__tests__/news-digest-fixture.ts';
import { createNewsSheetsClient, newsSheetsClientFromEnv, type NewsTabNames } from '../modules/sync/news-sheets-client.ts';
import { SheetsError } from '../modules/sync/sheets-client.ts';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const SECRET_KEY = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
const json = JSON.stringify({ client_email: 'sa@example.test', private_key: SECRET_KEY });
const SHEET_ID = 'news-sheet-ID-123';
const TABS: NewsTabNames = { image: 'Model Anh (API)', chat: 'Model Chat & Sub', cluster: 'Cum Tin Tong Hop', deal: 'Deal Giam Gia Chi Tiet' };
const SHEETS_BASE = `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}`;
const REQUIRED_FIELD_TOKENS = [
  'sheets.properties.title', 'formattedValue', 'effectiveValue', 'userEnteredValue.formulaValue',
  'hyperlink', 'textFormatRuns.format.link', 'chipRuns',
];

const textRow = (...cells: string[]): SheetRowData => ({
  values: cells.map((cell) => ({ formattedValue: cell, effectiveValue: { stringValue: cell } })),
});

/** Tên tab trong các range của URL (đã decode), đúng như Google trả về `sheets[].properties.title`. */
function rangeTitles(url: string): string[] {
  return [...decodeURIComponent(url).matchAll(/ranges='((?:[^']|'')*)'!/g)].map((match) => (match[1] ?? '').replaceAll("''", "'"));
}

/** Trả đúng các tab được hỏi, với dòng lấy từ `rowsByTitle` (tab không có trong map là rỗng). */
function echoSheets(rowsByTitle: Record<string, SheetRowData[]> = {}): (url: string) => Response {
  return (url) => new Response(JSON.stringify({
    sheets: rangeTitles(url).map((title) => ({ properties: { title }, data: [{ rowData: rowsByTitle[title] ?? [] }] })),
  }));
}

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

describe('createNewsSheetsClient — bảng giá', () => {
  it('mỗi tab một GET spreadsheets.get với range quote + encode, fields đủ cho link và chữ hiển thị', async () => {
    const { fetcher, urls, auths } = recordingFetcher(echoSheets({
      'Model Anh (API)': [textRow('header-image')],
      'Model Chat & Sub': [textRow('header-chat')],
    }));
    const pricing = await createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readPricingTabs();
    expect(pricing.image.values).toEqual([['header-image']]);
    expect(pricing.chat.values).toEqual([['header-chat']]);
    expect(urls).toHaveLength(3);
    expect(urls[0]).toBe('https://oauth2.googleapis.com/token');
    expect(urls[1]).toBe(`${SHEETS_BASE}?ranges=${encodeURIComponent("'Model Anh (API)'!A:I")}&includeGridData=true&fields=${encodeURIComponent(urlFieldsOf(urls[1] ?? ''))}`);
    expect(urls[2]).toContain(`ranges=${encodeURIComponent("'Model Chat & Sub'!A:J")}`);
    expect(urls[2]).toContain('%26');
    for (const token of REQUIRED_FIELD_TOKENS) expect(decodeURIComponent(urls[1] ?? '')).toContain(token);
    expect(urls.some((url) => url.includes('/values/'))).toBe(false);
    expect(auths.slice(1)).toEqual(['Bearer tok-abc', 'Bearer tok-abc']);
  });

  it('link của ô (công thức HYPERLINK) đi vào links cùng chỉ số với values', async () => {
    const linkCell: SheetRowData = { values: [{ formattedValue: 'Nguồn', userEnteredValue: { formulaValue: '=HYPERLINK("https://a.example/x", "Nguồn")' } }] };
    const { fetcher } = recordingFetcher(echoSheets({ 'Model Anh (API)': [linkCell] }));
    const pricing = await createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readPricingTabs();
    expect(pricing.image.links).toEqual([['https://a.example/x']]);
    expect(pricing.image.text).toEqual([['Nguồn']]);
  });

  it('nhân đôi dấu nháy đơn trong tên tab theo A1 notation', async () => {
    const { fetcher, urls } = recordingFetcher(echoSheets());
    await createNewsSheetsClient(json, SHEET_ID, { ...TABS, image: "It's" }, fetcher).readPricingTabs().catch(() => undefined);
    expect(decodeURIComponent(urls[1] ?? '')).toContain("ranges='It''s'!A:I");
  });

  it.each([403, 400])('HTTP %i → SheetsError nêu đúng tab và mã HTTP, không lộ secret/token/ID sheet', async (status) => {
    const { fetcher } = recordingFetcher((url) =>
      url.includes('Chat') ? new Response(`{"error":"secret tok-abc ${SHEET_ID}"}`, { status }) : echoSheets()(url));
    const error = await createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readPricingTabs().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SheetsError);
    const message = (error as Error).message;
    expect(message).toBe(`Đọc tab "Model Chat & Sub" thất bại (HTTP ${status}).`);
    for (const leaked of ['secret', 'tok-abc', SHEET_ID, 'PRIVATE KEY', 'sa@example.test']) expect(message).not.toContain(leaked);
  });

  it('lỗi tab đầu dừng ngay, không gọi tab sau', async () => {
    const { fetcher, urls } = recordingFetcher(() => new Response('x', { status: 403 }));
    await expect(createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readPricingTabs()).rejects.toThrow('"Model Anh (API)"');
    expect(urls).toHaveLength(2);
  });

  it('tab không có trong phản hồi → SheetsError nêu tên tab', async () => {
    const { fetcher } = recordingFetcher(() => new Response(JSON.stringify({
      sheets: [{ properties: { title: 'Tên khác' } }],
    })));
    const error = await createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readPricingTabs().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SheetsError);
    expect((error as Error).message).toBe('Không thấy tab "Model Anh (API)" trong Sheet Tin tức.');
  });

  it('lỗi mạng → thông điệp chung, không chứa nội dung lỗi gốc', async () => {
    const { fetcher } = recordingFetcher(() => { throw new Error(`boom ${SHEET_ID} tok-abc`); });
    const error = await createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readPricingTabs().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SheetsError);
    expect((error as Error).message).toBe('Đọc tab "Model Anh (API)" thất bại (không kết nối được Google).');
  });

  it('lỗi xác thực không lộ private_key', async () => {
    const fetcher = (async () => new Response('{"error":"invalid_grant secret"}', { status: 400 })) as typeof fetch;
    const error = await createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readPricingTabs().catch((e: unknown) => e);
    expect((error as Error).message).toBe('Xác thực Google thất bại (HTTP 400).');
  });
});

describe('createNewsSheetsClient — cụm tin và deal', () => {
  it('một request chung cho hai tab, ghép theo tên tab; lưới có link của deal', async () => {
    const { fetcher, urls } = recordingFetcher(echoSheets({
      [TABS.cluster]: CLUSTER_GRID,
      [TABS.deal]: DEAL_GRID,
    }));
    const digest = await createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readDigestTabs();
    const digestUrls = urls.filter((url) => url.startsWith(SHEETS_BASE));
    expect(digestUrls).toHaveLength(1);
    expect(digestUrls[0]).toContain(`ranges=${encodeURIComponent("'Cum Tin Tong Hop'!A:G")}`);
    expect(digestUrls[0]).toContain(`ranges=${encodeURIComponent("'Deal Giam Gia Chi Tiet'!A:K")}`);
    expect(digest.cluster.values[1]?.[0]).toBe('Cum tin #1');
    expect(digest.deal.values[1]?.[2]).toBe('Anh (API)');
    // Link công thức HYPERLINK của deal dòng 2 (cột K) đi qua gridToTable.
    expect(digest.deal.links[1]?.[10]).toBe('https://runware.ai/flux');
  });

  it('HTTP lỗi → thông điệp nêu cả hai tab và mã HTTP', async () => {
    const { fetcher } = recordingFetcher(() => new Response('{"error":"secret"}', { status: 400 }));
    const error = await createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readDigestTabs().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SheetsError);
    expect((error as Error).message).toBe('Đọc tab "Cum Tin Tong Hop" và "Deal Giam Gia Chi Tiet" thất bại (HTTP 400).');
  });

  it('thiếu một trong hai tab trong phản hồi → SheetsError nêu tab thiếu', async () => {
    const { fetcher } = recordingFetcher(() => new Response(JSON.stringify({
      sheets: [{ properties: { title: TABS.cluster }, data: [{ rowData: CLUSTER_GRID }] }],
    })));
    const error = await createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readDigestTabs().catch((e: unknown) => e);
    expect((error as Error).message).toBe('Không thấy tab "Deal Giam Gia Chi Tiet" trong Sheet Tin tức.');
  });
});

describe('tên tab không phân biệt hoa thường', () => {
  it('Sheet trả tên tab viết thường vẫn khớp tên tab cấu hình viết hoa', async () => {
    const { fetcher } = recordingFetcher((url) => new Response(JSON.stringify({
      sheets: rangeTitles(url).map((title) => ({
        properties: { title: title.toLowerCase() },
        data: [{ rowData: title === TABS.cluster ? CLUSTER_GRID : DEAL_GRID }],
      })),
    })));
    const digest = await createNewsSheetsClient(json, SHEET_ID, TABS, fetcher).readDigestTabs();
    expect(digest.cluster.values[1]?.[0]).toBe('Cum tin #1');
    expect(digest.deal.values[1]?.[2]).toBe('Anh (API)');
  });
});

describe('một access token cho cả lượt', () => {
  it('đọc bảng giá rồi cụm/deal trên cùng client: đúng 1 lần OAuth và 3 GET Sheets', async () => {
    const { fetcher, urls, auths } = recordingFetcher(echoSheets({ [TABS.cluster]: CLUSTER_GRID, [TABS.deal]: DEAL_GRID }));
    const client = createNewsSheetsClient(json, SHEET_ID, TABS, fetcher);
    await client.readPricingTabs();
    await client.readDigestTabs();
    expect(urls.filter((url) => url.includes('oauth2'))).toHaveLength(1);
    expect(urls.filter((url) => url.startsWith(SHEETS_BASE))).toHaveLength(3);
    expect(new Set(auths.slice(1))).toEqual(new Set(['Bearer tok-abc']));
  });

  it('xác thực lỗi → cả hai lần đọc đều lỗi, chỉ gọi OAuth một lần', async () => {
    const urls: string[] = [];
    const fetcher = (async (url: string) => {
      urls.push(url);
      return new Response('{"error":"invalid_grant secret"}', { status: 400 });
    }) as typeof fetch;
    const client = createNewsSheetsClient(json, SHEET_ID, TABS, fetcher);
    await expect(client.readPricingTabs()).rejects.toThrow('Xác thực Google thất bại (HTTP 400).');
    await expect(client.readDigestTabs()).rejects.toThrow('Xác thực Google thất bại (HTTP 400).');
    expect(urls).toHaveLength(1);
  });
});

/** Tham số `fields` của URL, đã decode, để assert đúng chuỗi mà client gửi đi. */
function urlFieldsOf(url: string): string {
  return new URL(url).searchParams.get('fields') ?? '';
}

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

  /** Các range đã gửi (decode) khi đọc cả bốn tab. */
  async function rangesRequested(env: NodeJS.ProcessEnv): Promise<string[]> {
    const { fetcher, urls } = recordingFetcher(echoSheets());
    const client = newsSheetsClientFromEnv(env, fetcher);
    await client?.readPricingTabs().catch(() => undefined);
    await client?.readDigestTabs().catch(() => undefined);
    return urls.filter((url) => url.startsWith(SHEETS_BASE)).flatMap(rangeTitles);
  }

  it('tên tab mặc định khi thiếu, rỗng hoặc chỉ khoảng trắng; override có trim', async () => {
    const defaults = await rangesRequested({ ...full, GOOGLE_NEWS_IMAGE_TAB: '  ', GOOGLE_NEWS_CHAT_TAB: '', GOOGLE_NEWS_CLUSTER_TAB: ' ', GOOGLE_NEWS_DEAL_TAB: '' });
    expect(defaults).toEqual([NEWS_DEFAULT_TABS.image, NEWS_DEFAULT_TABS.chat, NEWS_DIGEST_DEFAULT_TABS.cluster, NEWS_DIGEST_DEFAULT_TABS.deal]);
    const custom = await rangesRequested({
      ...full, GOOGLE_NEWS_IMAGE_TAB: ' Ảnh mới ', GOOGLE_NEWS_CHAT_TAB: 'Chat mới', GOOGLE_NEWS_CLUSTER_TAB: ' Cụm mới ', GOOGLE_NEWS_DEAL_TAB: 'Deal mới',
    });
    expect(custom).toEqual(['Ảnh mới', 'Chat mới', 'Cụm mới', 'Deal mới']);
  });
});
