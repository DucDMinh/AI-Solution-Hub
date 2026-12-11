import type { NewsClusterDTO, NewsGroupKey, NewsRowDTO } from '@aih/contracts';

/** Cách hiển thị Tin tức (R-43): nhãn cột theo nhóm, định dạng giá USD và ngày. */

export type NewsColumnKey = Exclude<keyof NewsRowDTO, 'position' | 'sourceUrl'>;

export interface NewsColumn {
  key: NewsColumnKey;
  label: string;
  /** Cột giá: định dạng USD, căn phải. */
  money?: boolean;
}

const IMAGE_COLUMNS: NewsColumn[] = [
  { key: 'updatedOn', label: 'Ngày cập nhật' },
  { key: 'provider', label: 'Nhà cung cấp / Nền tảng' },
  { key: 'model', label: 'Mô hình' },
  { key: 'kind', label: 'Loại' },
  { key: 'priceMain', label: 'Đơn giá (USD/ảnh)', money: true },
  { key: 'costEstimate', label: 'Chi phí dự tính 100 ảnh (USD)', money: true },
  { key: 'offer', label: 'Ưu đãi / Giảm giá' },
  { key: 'note', label: 'Điều kiện & Lưu ý' },
  { key: 'source', label: 'Nguồn' },
];

const CHAT_COLUMNS: NewsColumn[] = [
  { key: 'updatedOn', label: 'Ngày cập nhật' },
  { key: 'provider', label: 'Nhà cung cấp / Gói' },
  { key: 'model', label: 'Mô hình / Phạm vi' },
  { key: 'kind', label: 'Loại' },
  { key: 'priceMain', label: 'Giá đầu vào (/1M) hoặc theo tháng (USD)', money: true },
  { key: 'priceSecondary', label: 'Giá đầu ra (/1M, USD)', money: true },
  { key: 'costEstimate', label: 'Chi phí dự tính (1M vào + 1M ra hoặc /tháng)', money: true },
  { key: 'offer', label: 'Ưu đãi / Giảm giá' },
  { key: 'note', label: 'Lưu ý & Rủi ro' },
  { key: 'source', label: 'Nguồn' },
];

export const NEWS_COLUMNS: Record<NewsGroupKey, NewsColumn[]> = { image: IMAGE_COLUMNS, chat: CHAT_COLUMNS };

export const NEWS_GROUP_LABELS: Record<NewsGroupKey, string> = { image: 'Mô hình ảnh', chat: 'Chat & Gói thuê bao' };

export const NEWS_GROUP_ORDER: NewsGroupKey[] = ['image', 'chat'];

/** Cụm tin là tab mặc định của `/news`. */
export type NewsTabKey = 'clusters' | 'deals' | NewsGroupKey;

export const NEWS_TAB_ORDER: NewsTabKey[] = ['clusters', 'deals', ...NEWS_GROUP_ORDER];

export const NEWS_TAB_LABELS: Record<NewsTabKey, string> = { clusters: 'Cụm tin', deals: 'Deal Giảm Giá Chi Tiết', ...NEWS_GROUP_LABELS };

/** `all` không giới hạn theo nhóm. */
export type DealFilter = 'all' | NewsGroupKey;

export const DEAL_FILTER_ORDER: DealFilter[] = ['all', ...NEWS_GROUP_ORDER];

export const DEAL_FILTER_LABELS: Record<DealFilter, string> = { all: 'Tất cả', image: 'Ảnh (API)', chat: 'Chat & Sub' };

/** Số cụm mỗi trang ở tab Cụm tin (R-48). */
export const CLUSTER_PAGE_SIZE = 5;

/**
 * Nhãn hai nhóm trong panel cụm (CR-047, R-48): nêu rõ "Mô hình" như spec,
 * khác nhãn tab/bộ lọc (`Ảnh (API)`/`Chat & Sub`) vì ở đây phân loại deal của cụm.
 */
export const CLUSTER_GROUP_HEADINGS: Record<NewsGroupKey, string> = {
  image: 'Mô hình ảnh (API)',
  chat: 'Mô hình Chat & gói thuê bao',
};

/** Số deal của cụm theo nhóm — badge đếm ở card cụm và heading nhóm trong panel. */
export function countClusterDeals(cluster: NewsClusterDTO, group: NewsGroupKey): number {
  return cluster.deals.filter((deal) => deal.group === group).length;
}

const NUMERIC = /^-?\d+(\.\d+)?$/;

const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 6 });

/** Chuỗi số → `$1,000.00`; không phải số (`N/A`, chữ) giữ nguyên. */
export function formatUsd(raw: string): string {
  const text = raw.trim();
  return NUMERIC.test(text) ? USD.format(Number(text)) : raw;
}

/** `2026-12-09` → `09/12/2026`; sai dạng thì giữ nguyên. */
export function formatNewsDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : isoDate;
}

/** Giá trị chữ của một ô (không gồm `Loại` và `Nguồn` hiển thị riêng); ô trống/null → `—`. */
export function newsCellText(row: NewsRowDTO, column: NewsColumn): string {
  const value = row[column.key];
  if (typeof value !== 'string' || value.trim() === '') return '—';
  if (column.key === 'updatedOn') return formatNewsDate(value);
  return column.money ? formatUsd(value) : value;
}

/** Ô chữ của deal: rỗng hoặc toàn khoảng trắng hiện `—`, còn lại giữ nguyên chữ sheet. */
export function dealText(value: string | null | undefined): string {
  return value && value.trim() !== '' ? value : '—';
}

export type ClusterListState = 'ready' | 'empty' | 'beyond';

/**
 * Trạng thái danh sách cụm. `empty`: API không có cụm nào (chưa từng đồng bộ được dữ liệu cụm).
 * `beyond`: còn cụm ở các trang khác nhưng trang này trống (vd sau khi số cụm giảm) — không phải chưa đồng bộ.
 */
export function clusterListState(clusters: NewsClusterDTO[], total: number): ClusterListState {
  if (clusters.length > 0) return 'ready';
  return total > 0 ? 'beyond' : 'empty';
}
