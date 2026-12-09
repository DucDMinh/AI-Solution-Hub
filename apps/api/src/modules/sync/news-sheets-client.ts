import { NEWS_DEFAULT_TABS, NEWS_GROUPS, NEWS_RANGES, type NewsGroupKey } from '@aih/core';
import { getAccessToken, requestJson } from './sheets-client.ts';

/** UNFORMATTED_VALUE + SERIAL_NUMBER: parser nhận số thật và ngày dạng serial, không phụ thuộc locale của Sheet. */
const RENDER_OPTIONS = 'valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER';

export interface NewsSheetsClient {
  /** Giá trị từng tab, gồm cả dòng header ở dòng đầu. */
  readTabs(): Promise<Record<NewsGroupKey, unknown[][]>>;
}

/** Tên tab có `'` phải nhân đôi theo A1 notation, rồi encode cả range vào path. */
function tabRangePath(tab: string, range: string): string {
  return encodeURIComponent(`'${tab.replaceAll("'", "''")}'!${range}`);
}

/**
 * Một access token, hai GET riêng tuần tự (không dùng batchGet để lỗi chỉ ra đúng tab).
 * Lỗi là `SheetsError` với message cố định gồm tên tab + mã HTTP: không body, token, key hay ID sheet.
 */
export function createNewsSheetsClient(
  json: string,
  sheetId: string,
  tabs: Record<NewsGroupKey, string>,
  fetcher: typeof fetch = fetch,
): NewsSheetsClient {
  return {
    async readTabs() {
      const accessToken = await getAccessToken(fetcher, json);
      const result: Record<NewsGroupKey, unknown[][]> = { image: [], chat: [] };
      for (const group of NEWS_GROUPS) {
        const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${tabRangePath(tabs[group], NEWS_RANGES[group])}?${RENDER_OPTIONS}`;
        const body = await requestJson(fetcher, url, { headers: { authorization: `Bearer ${accessToken}` } }, `Đọc tab "${tabs[group]}"`);
        result[group] = Array.isArray(body.values) ? (body.values as unknown[][]) : [];
      }
      return result;
    },
  };
}

/** Đọc env tại thời điểm request; thiếu JSON hoặc ID spreadsheet Tin tức trả null, không ném. */
export function newsSheetsClientFromEnv(env: NodeJS.ProcessEnv = process.env, fetcher: typeof fetch = fetch): NewsSheetsClient | null {
  const json = env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  const sheetId = env.GOOGLE_NEWS_SHEET_ID?.trim();
  if (!json || !sheetId) return null;
  const tabs: Record<NewsGroupKey, string> = {
    image: env.GOOGLE_NEWS_IMAGE_TAB?.trim() || NEWS_DEFAULT_TABS.image,
    chat: env.GOOGLE_NEWS_CHAT_TAB?.trim() || NEWS_DEFAULT_TABS.chat,
  };
  return createNewsSheetsClient(json, sheetId, tabs, fetcher);
}
