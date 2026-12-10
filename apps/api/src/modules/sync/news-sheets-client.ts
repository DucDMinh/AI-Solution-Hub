import {
  gridToTable, NEWS_DEFAULT_TABS, NEWS_DIGEST_DEFAULT_TABS, NEWS_DIGEST_RANGES, NEWS_RANGES,
  type GridTable, type SheetRowData,
} from '@aih/core';
import { getAccessToken, requestJson, SheetsError } from './sheets-client.ts';

/**
 * Trường cần cho lưới (CR-035): chữ hiển thị, giá trị, URL của công thức, `hyperlink`, link rich-text và chip.
 * Thiếu `formattedValue` thì mọi ô trông như trống; thiếu link thì `Link Deal`/`Nguồn` mất URL.
 */
const GRID_FIELDS = [
  'sheets.properties.title',
  'sheets.data.rowData.values(formattedValue,effectiveValue,userEnteredValue.formulaValue,hyperlink,textFormatRuns.format.link,chipRuns)',
].join(',');

/** Tên tab của cả bốn nguồn; đổi bằng env ở `newsSheetsClientFromEnv`. */
export interface NewsTabNames {
  image: string;
  chat: string;
  cluster: string;
  deal: string;
}

export interface DigestTables {
  cluster: GridTable;
  deal: GridTable;
}

export interface NewsSheetsClient {
  /** Hai tab bảng giá, mỗi tab một request. Chỉ số 0 của lưới là dòng 1 (header). */
  readPricingTabs(): Promise<{ image: GridTable; chat: GridTable }>;
  /** Hai tab cụm và deal trong MỘT request, ghép theo tên tab để join nhất quán. */
  readDigestTabs(): Promise<DigestTables>;
}

interface SpreadsheetSheet {
  properties?: { title?: string };
  data?: { rowData?: SheetRowData[] }[];
}

/** Tên tab có `'` phải nhân đôi theo A1 notation; range được encode để đưa vào query. */
function rangeParam(tab: string, range: string): string {
  return `ranges=${encodeURIComponent(`'${tab.replaceAll("'", "''")}'!${range}`)}`;
}

function gridOf(body: Record<string, unknown>, tab: string): GridTable {
  const sheets = Array.isArray(body.sheets) ? (body.sheets as SpreadsheetSheet[]) : [];
  // Tên tab so không phân biệt hoa thường (values.get trước đây cũng vậy); lệch hẳn thì báo "không thấy tab".
  const wanted = tab.toLowerCase();
  const sheet = sheets.find((candidate) => candidate.properties?.title?.toLowerCase() === wanted);
  if (!sheet) throw new SheetsError(`Không thấy tab "${tab}" trong Sheet Tin tức.`);
  return gridToTable(sheet.data?.[0]?.rowData ?? []);
}

/**
 * Một access token cho cả lượt: promise tạo lười và dùng chung cho mọi lần đọc của client này.
 * Lỗi xác thực được nhớ luôn, nên lần đọc thứ hai không gọi OAuth lại.
 * Lỗi là `SheetsError` với message cố định gồm tên tab + mã HTTP: không body, token, key hay ID sheet.
 */
export function createNewsSheetsClient(
  json: string,
  sheetId: string,
  tabs: NewsTabNames,
  fetcher: typeof fetch = fetch,
): NewsSheetsClient {
  let accessToken: Promise<string> | undefined;
  const token = (): Promise<string> => {
    accessToken ??= getAccessToken(fetcher, json);
    return accessToken;
  };

  /** Một GET spreadsheets.get với các range đã quote (`ranges=` lặp lại), dùng chung token của client. */
  const getSpreadsheet = async (ranges: string[], label: string): Promise<Record<string, unknown>> => {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}`
      + `?${ranges.join('&')}&includeGridData=true&fields=${encodeURIComponent(GRID_FIELDS)}`;
    return requestJson(fetcher, url, { headers: { authorization: `Bearer ${await token()}` } }, label);
  };

  const readPricingTab = async (tab: string, range: string): Promise<GridTable> => {
    const body = await getSpreadsheet([rangeParam(tab, range)], `Đọc tab "${tab}"`);
    return gridOf(body, tab);
  };

  return {
    async readPricingTabs() {
      const image = await readPricingTab(tabs.image, NEWS_RANGES.image);
      const chat = await readPricingTab(tabs.chat, NEWS_RANGES.chat);
      return { image, chat };
    },

    async readDigestTabs() {
      const { cluster, deal } = tabs;
      const ranges = [rangeParam(cluster, NEWS_DIGEST_RANGES.cluster), rangeParam(deal, NEWS_DIGEST_RANGES.deal)];
      const body = await getSpreadsheet(ranges, `Đọc tab "${cluster}" và "${deal}"`);
      return { cluster: gridOf(body, cluster), deal: gridOf(body, deal) };
    },
  };
}

/** Đọc env tại thời điểm request; thiếu JSON hoặc ID spreadsheet Tin tức trả null, không ném. */
export function newsSheetsClientFromEnv(env: NodeJS.ProcessEnv = process.env, fetcher: typeof fetch = fetch): NewsSheetsClient | null {
  const json = env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  const sheetId = env.GOOGLE_NEWS_SHEET_ID?.trim();
  if (!json || !sheetId) return null;
  const tabs: NewsTabNames = {
    image: env.GOOGLE_NEWS_IMAGE_TAB?.trim() || NEWS_DEFAULT_TABS.image,
    chat: env.GOOGLE_NEWS_CHAT_TAB?.trim() || NEWS_DEFAULT_TABS.chat,
    cluster: env.GOOGLE_NEWS_CLUSTER_TAB?.trim() || NEWS_DIGEST_DEFAULT_TABS.cluster,
    deal: env.GOOGLE_NEWS_DEAL_TAB?.trim() || NEWS_DIGEST_DEFAULT_TABS.deal,
  };
  return createNewsSheetsClient(json, sheetId, tabs, fetcher);
}
