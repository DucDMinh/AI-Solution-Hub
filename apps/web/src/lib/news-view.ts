import type { NewsGroupKey, NewsRowDTO } from '@aih/contracts';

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
