'use client';

import { api } from '@/lib/api-client';

/** Trạng thái + định dạng giờ dùng chung cho Header, màn Đồng bộ và Tin tức. */

type RunStatus = 'idle' | 'running' | 'success' | 'failed';

/** Kết quả nguồn Tin tức (R-43); vắng khi Tin tức chưa chạy ở lượt đó. */
export interface NewsCounts {
  status: 'success' | 'failed' | 'skipped';
  totalRows: number;
  importedRows: number;
  errorMessage: string | null;
}

interface SyncCounts {
  status: RunStatus;
  totalRows: number;
  newAdded: number;
  updatedRows: number;
  restoredRows: number;
  errorMessage: string | null;
  news?: NewsCounts | null;
}

interface SyncLog extends SyncCounts {
  id: string | number;
  startedAt: string;
  finishedAt: string | null;
}

export interface SyncStatusData {
  status: RunStatus;
  lastSyncAt: string | null;
  newAdded: number;
  logs: SyncLog[];
}

export const STATUS_VIEW = {
  idle: { label: 'Chưa chạy', variant: 'outline' },
  running: { label: 'Đang đồng bộ', variant: 'warn' },
  success: { label: 'Thành công', variant: 'success' },
  failed: { label: 'Thất bại', variant: 'danger' },
} as const;

export const NOT_CONFIGURED = 'Chưa cấu hình Google Sheet';

export const loadSyncStatus = () => api.get<SyncStatusData>('/api/sync/status');

const DATE_PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** DD/MM/YYYY HH:mm theo giờ Việt Nam. */
export function formatVnDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const parts = Object.fromEntries(DATE_PARTS.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}
