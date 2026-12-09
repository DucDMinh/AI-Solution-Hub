import { createSign } from 'node:crypto';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const RANGE = 'Solutions!A:U';
const TIMEOUT_MS = 20_000;

export interface SheetsClient {
  /** Toàn bộ giá trị của range, gồm cả dòng header. */
  readRows(): Promise<unknown[][]>;
}

/** Message của lỗi này được lưu vào sync_logs nên không được chứa key, token hay body phản hồi. */
export class SheetsError extends Error {}

export function serviceAccount(json: string): { email: string; privateKey: string } {
  let parsed: { client_email?: unknown; private_key?: unknown };
  try {
    parsed = JSON.parse(json) as typeof parsed;
  } catch {
    // Không kèm lỗi gốc: message của JSON.parse trích một đoạn nội dung.
    throw new SheetsError('GOOGLE_SERVICE_ACCOUNT_JSON không phải JSON hợp lệ.');
  }
  if (typeof parsed?.client_email !== 'string' || typeof parsed.private_key !== 'string') {
    throw new SheetsError('GOOGLE_SERVICE_ACCOUNT_JSON thiếu client_email hoặc private_key.');
  }
  return { email: parsed.client_email, privateKey: parsed.private_key.replace(/\\n/g, '\n') };
}

export function signedJwt(email: string, privateKey: string): string {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object): string => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 })}`;
  try {
    return `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(privateKey, 'base64url')}`;
  } catch {
    throw new SheetsError('private_key của service account không dùng được.');
  }
}

export async function requestJson(fetcher: typeof fetch, url: string, init: RequestInit, label: string): Promise<Record<string, unknown>> {
  try {
    const response = await fetcher(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new SheetsError(`${label} thất bại (HTTP ${response.status}).`);
    return (await response.json()) as Record<string, unknown>;
  } catch (error) {
    if (error instanceof SheetsError) throw error;
    throw new SheetsError(`${label} thất bại (không kết nối được Google).`);
  }
}

/** Đổi service account JSON lấy access token (scope chỉ đọc). Dùng chung cho Solutions và Tin tức. */
export async function getAccessToken(fetcher: typeof fetch, json: string): Promise<string> {
  const account = serviceAccount(json);
  const token = await requestJson(fetcher, TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: signedJwt(account.email, account.privateKey),
    }).toString(),
  }, 'Xác thực Google');
  if (typeof token.access_token !== 'string') throw new SheetsError('Xác thực Google không trả access token.');
  return token.access_token;
}

export function createSheetsClient(json: string, sheetId: string, fetcher: typeof fetch = fetch): SheetsClient {
  return {
    async readRows() {
      const accessToken = await getAccessToken(fetcher, json);
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${encodeURIComponent(RANGE)}`;
      const body = await requestJson(fetcher, url, { headers: { authorization: `Bearer ${accessToken}` } }, 'Đọc Google Sheet');
      return Array.isArray(body.values) ? (body.values as unknown[][]) : [];
    },
  };
}

/** Đọc env tại thời điểm request; thiếu cấu hình trả null, không chặn server khởi động. */
export function sheetsClientFromEnv(env: NodeJS.ProcessEnv = process.env): SheetsClient | null {
  const json = env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  const sheetId = env.GOOGLE_SHEET_ID?.trim();
  return json && sheetId ? createSheetsClient(json, sheetId) : null;
}
