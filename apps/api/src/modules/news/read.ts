import type { Pool } from 'pg';
import type { NewsGroupKey, NewsResponse, NewsRowDTO } from '@aih/contracts';

type NewsData = NewsResponse['data'];

interface NewsTableRow {
  group_key: NewsGroupKey;
  position: number;
  updated_on: string;
  provider: string;
  model: string;
  kind: string;
  price_main: string;
  price_secondary: string | null;
  cost_estimate: string | null;
  offer: string;
  note: string;
  source: string;
  source_url: string | null;
  synced_at: Date | string;
}

// `updated_on` là cột date: `pg` trả Date theo giờ máy nên đổi sang chuỗi ngay trong SQL để không lệch ngày.
const NEWS_QUERY = `SELECT group_key, position, to_char(updated_on, 'YYYY-MM-DD') AS updated_on,
  provider, model, kind, price_main, price_secondary, cost_estimate, offer, note, source, source_url, synced_at
  FROM news_pricing_rows ORDER BY group_key, position`;

function toDto(row: NewsTableRow): NewsRowDTO {
  return {
    position: row.position,
    updatedOn: row.updated_on,
    provider: row.provider,
    model: row.model,
    kind: row.kind,
    priceMain: row.price_main,
    priceSecondary: row.price_secondary,
    costEstimate: row.cost_estimate,
    offer: row.offer,
    note: row.note,
    source: row.source,
    sourceUrl: row.source_url ?? null,
  };
}

/** Mốc đồng bộ mới nhất (ISO) trong các hàng, `null` khi bảng rỗng. */
function latestSyncedAt(rows: NewsTableRow[]): string | null {
  let latest: number | null = null;
  for (const row of rows) {
    const time = new Date(row.synced_at).getTime();
    if (latest === null || time > latest) latest = time;
  }
  return latest === null ? null : new Date(latest).toISOString();
}

/** Chỉ đọc. Bảng chưa tồn tại thì lỗi `pg` được để nổi lên thành 500 chuẩn của API. */
export async function readNews(pool: Pool): Promise<NewsData> {
  const { rows } = await pool.query<NewsTableRow>(NEWS_QUERY);
  const groups: NewsData['groups'] = { image: [], chat: [] };
  for (const row of rows) groups[row.group_key].push(toDto(row));
  return { groups, lastSyncedAt: latestSyncedAt(rows) };
}
