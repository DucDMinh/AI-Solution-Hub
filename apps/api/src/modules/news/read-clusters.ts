import type { Pool } from 'pg';
import type {
  NewsClusterDTO,
  NewsClusterOptionsResponse,
  NewsClustersQuery,
  NewsClustersResponse,
} from '@aih/contracts';
import { toDealDto, type DealJson } from './deal-dto.ts';

interface ClusterJson {
  code: string;
  updated_on: string;
  title: string;
  image_summary: string;
  chat_summary: string;
  digest: string;
  deals: DealJson[];
}

/** Đúng một hàng: tổng số cụm, mốc đồng bộ và các cụm của trang (đã gộp deal dạng JSON). */
interface ClustersPageRow {
  total: number;
  last_synced_at: Date | string | null;
  clusters: ClusterJson[];
}

// Một câu SQL (một snapshot) để cụm và deal khớp nhau dù lượt đồng bộ chen giữa.
// Subquery vô hướng luôn cho một hàng kể cả khi trang rỗng, nên `total` không mất khi vượt quá số trang.
// `updated_on` là date: đổi sang chuỗi trong SQL để không lệch ngày theo giờ máy.
// `ORDER BY` nằm trong `json_agg` để thứ tự cụm và deal được giữ sau khi gộp.
const CLUSTERS_QUERY = `SELECT
  (SELECT count(*) FROM news_clusters)::int AS total,
  (SELECT max(synced_at) FROM news_clusters) AS last_synced_at,
  COALESCE((
    SELECT json_agg(json_build_object(
      'code', c.code,
      'updated_on', to_char(c.updated_on, 'YYYY-MM-DD'),
      'title', c.title,
      'image_summary', c.image_summary,
      'chat_summary', c.chat_summary,
      'digest', c.digest,
      'deals', COALESCE((
        SELECT json_agg(json_build_object(
          'position', d.position,
          'updated_on', to_char(d.updated_on, 'YYYY-MM-DD'),
          'group_key', d.group_key,
          'provider', d.provider,
          'name', d.name,
          'original_price', d.original_price,
          'deal_price', d.deal_price,
          'saving', d.saving,
          'how_to', d.how_to,
          'conditions', d.conditions,
          'link_label', d.link_label,
          'link_url', d.link_url
        ) ORDER BY d.position ASC)
        FROM news_deals d WHERE d.cluster_id = c.id
      ), '[]'::json)
    ) ORDER BY c.updated_on DESC, c.position DESC)
    FROM (
      SELECT * FROM news_clusters ORDER BY updated_on DESC, position DESC LIMIT $1 OFFSET $2
    ) c
  ), '[]'::json) AS clusters`;

function toClusterDto(cluster: ClusterJson): NewsClusterDTO {
  return {
    code: cluster.code,
    updatedOn: cluster.updated_on,
    title: cluster.title,
    imageSummary: cluster.image_summary,
    chatSummary: cluster.chat_summary,
    digest: cluster.digest,
    deals: cluster.deals.map(toDealDto),
  };
}

/** Mốc đồng bộ (ISO, có `Z`) để khớp `z.string().datetime()` của contract; `null` khi chưa có cụm. */
function toIsoOrNull(value: Date | string | null): string | null {
  return value === null ? null : new Date(value).toISOString();
}

/** Chỉ đọc. Trang đã được giới hạn bằng LIMIT/OFFSET trong SQL, không tải toàn bộ cụm. */
export async function readNewsClusters(pool: Pool, query: NewsClustersQuery): Promise<NewsClustersResponse> {
  const offset = (query.page - 1) * query.pageSize;
  const { rows } = await pool.query<ClustersPageRow>(CLUSTERS_QUERY, [query.pageSize, offset]);
  const [row] = rows;
  const total = row?.total ?? 0;
  return {
    data: (row?.clusters ?? []).map(toClusterDto),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
    },
    lastSyncedAt: toIsoOrNull(row?.last_synced_at ?? null),
  };
}

interface ClusterOptionsPageRow {
  total: number;
  options: NewsClusterOptionsResponse['data'];
}

const CLUSTER_OPTIONS_QUERY = `SELECT
  (SELECT count(*) FROM news_clusters)::int AS total,
  COALESCE((
    SELECT json_agg(json_build_object(
      'code', c.code, 'title', c.title, 'updatedOn', to_char(c.updated_on, 'YYYY-MM-DD')
    ) ORDER BY c.updated_on DESC, c.position DESC)
    FROM (
      SELECT code, title, updated_on, position
      FROM news_clusters ORDER BY updated_on DESC, position DESC LIMIT $1 OFFSET $2
    ) c
  ), '[]'::json) AS options`;

/** Một snapshot cho metadata và tổng, không đọc bảng deal. */
export async function readNewsClusterOptions(pool: Pool, { page, pageSize }: NewsClustersQuery): Promise<NewsClusterOptionsResponse> {
  const { rows: [row] } = await pool.query<ClusterOptionsPageRow>(CLUSTER_OPTIONS_QUERY, [pageSize, (page - 1) * pageSize]);
  const total = row?.total ?? 0;
  return { data: row?.options ?? [], pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
}
