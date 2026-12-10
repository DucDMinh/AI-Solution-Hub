import type { PoolClient } from 'pg';
import type { NewsClusterInput, NewsDealInput } from '@aih/core';

// Ghi cụm tin và deal (CR-035, R-47). Hàm không mở transaction: caller khóa `sync_logs` và bọc cả hai trong
// một transaction, để lỗi ở đâu cũng rollback cả phần cụm tin (không để cụm mới đi kèm deal cũ).

const INSERT_CLUSTER_SQL = `INSERT INTO news_clusters
  (cluster_key, code, position, updated_on, title, image_summary, chat_summary, digest)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`;

const INSERT_DEAL_SQL = `INSERT INTO news_deals
  (cluster_id, position, updated_on, group_key, provider, name, original_price, deal_price, saving, how_to, conditions, link_label, link_url)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`;

/** Ghi cụm trước để lấy `id`, rồi ghi deal theo `cluster_id`. `DELETE` cụm kéo theo deal (ON DELETE CASCADE). */
export async function replaceDigest(tx: PoolClient, clusters: NewsClusterInput[], deals: NewsDealInput[]): Promise<void> {
  await tx.query('DELETE FROM news_clusters');
  const clusterIds = await insertClusters(tx, clusters);
  for (const deal of deals) {
    await tx.query(INSERT_DEAL_SQL, [
      clusterIdOf(clusterIds, deal),
      deal.position, deal.updatedOn, deal.group, deal.provider, deal.name, deal.originalPrice, deal.dealPrice,
      deal.saving, deal.howTo, deal.conditions, deal.linkLabel, deal.linkUrl,
    ]);
  }
}

async function insertClusters(tx: PoolClient, clusters: NewsClusterInput[]): Promise<Map<string, number>> {
  const clusterIds = new Map<string, number>();
  for (const cluster of clusters) {
    const result = await tx.query<{ id: number }>(INSERT_CLUSTER_SQL, [
      cluster.clusterKey, cluster.code, cluster.position, cluster.updatedOn, cluster.title,
      cluster.imageSummary, cluster.chatSummary, cluster.digest,
    ]);
    const id = result.rows[0]?.id;
    // Không bao giờ ghi deal với cluster_id rỗng: thiếu id là lỗi, transaction rollback.
    if (id === undefined) throw new Error('INSERT news_clusters không trả id');
    clusterIds.set(cluster.clusterKey, id);
  }
  return clusterIds;
}

/** Deal đã được `joinDigest` lọc nên luôn có cụm; thiếu là lỗi logic, không ghi. */
function clusterIdOf(clusterIds: Map<string, number>, deal: NewsDealInput): number {
  const id = clusterIds.get(deal.clusterKey);
  if (id === undefined) throw new Error(`deal dòng ${deal.position} không có cụm khớp`);
  return id;
}
