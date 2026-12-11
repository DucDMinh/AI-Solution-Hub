import type { NewsDealsQuery, NewsDealsResponse } from '@aih/contracts';
import { clusterKeyOf } from '@aih/core';
import type { Pool } from 'pg';
import { toDealDto, type DealJson } from './deal-dto.ts';

interface DealDetailJson extends DealJson {
  cluster_code: string;
}

interface DealsPageRow {
  total: number;
  last_synced_at: Date | string | null;
  deals: DealDetailJson[];
}

// Tổng đã lọc và trang dùng cùng snapshot, kể cả khi đang đồng bộ hoặc trang vượt phạm vi.
// strpos so chữ theo nghĩa đen, kể cả khi từ khóa chứa % hoặc _.
const DEALS_QUERY = `WITH matching_deals AS (
  SELECT c.code AS cluster_code, d.position, d.updated_on, d.group_key, d.provider,
    d.name, d.original_price, d.deal_price, d.saving, d.how_to, d.conditions, d.link_label, d.link_url
  FROM news_deals d
  JOIN news_clusters c ON c.id = d.cluster_id
  WHERE ($1::text IS NULL OR c.cluster_key = $1)
    AND ($2::text IS NULL OR d.group_key = $2)
    AND ($5::int IS NULL OR d.position = $5)
    AND NOT EXISTS (
      SELECT 1
      FROM unnest($6::text[]) AS terms(term)
      WHERE strpos(
        lower(translate(regexp_replace(
          normalize(concat_ws(' ', d.name, d.provider, d.how_to, d.conditions), NFD),
          '[\u0300-\u036f]', '', 'g'
        ), 'đĐ', 'dD')),
        terms.term
      ) = 0
    )
), page_deals AS (
  SELECT cluster_code, position, to_char(updated_on, 'YYYY-MM-DD') AS updated_on,
    group_key, provider, name, original_price, deal_price, saving, how_to,
    conditions, link_label, link_url
  FROM matching_deals
  ORDER BY position ASC LIMIT $3 OFFSET $4
)
SELECT
  (SELECT count(*) FROM matching_deals)::int AS total,
  (SELECT max(synced_at) FROM news_clusters) AS last_synced_at,
  COALESCE((SELECT json_agg(page_deals ORDER BY position ASC) FROM page_deals), '[]'::json) AS deals`;

export async function readNewsDeals(pool: Pool, query: NewsDealsQuery): Promise<NewsDealsResponse> {
  const { clusterCode, group, page, pageSize, position, q } = query;
  const clusterKey = clusterCode === undefined ? null : clusterKeyOf(clusterCode);
  const normalizedSearch = q?.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim();
  const searchTerms = normalizedSearch ? normalizedSearch.split(/\s+/) : [];
  const offset = (page - 1) * pageSize;
  const { rows } = await pool.query<DealsPageRow>(DEALS_QUERY, [clusterKey, group ?? null, pageSize, offset, position ?? null, searchTerms]);
  const [row] = rows;
  const total = row?.total ?? 0;
  return {
    data: (row?.deals ?? []).map((deal) => ({ ...toDealDto(deal), clusterCode: deal.cluster_code })),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    lastSyncedAt: row?.last_synced_at ? new Date(row.last_synced_at).toISOString() : null,
  };
}
