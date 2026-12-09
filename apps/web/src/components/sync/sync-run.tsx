'use client';

import * as React from 'react';
import { DataTable } from '@/components/common/data-table';
import { Badge } from '@/components/ui/badge';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, ApiError } from '@/lib/api-client';
import { refreshResources, type Resource } from '@/lib/use-resource';

/** Phần dùng chung giữa Header và màn Đồng bộ: chạy một lượt, bảng nhật ký, định dạng giờ. */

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
const COLUMNS = ['Thời điểm', 'Mới', 'Cập nhật', 'Khôi phục', 'Trạng thái', 'Tin tức', 'Lỗi'];
const NEWS_VIEW = {
  success: { label: 'Thành công', variant: 'success' },
  failed: { label: 'Thất bại', variant: 'danger' },
  skipped: { label: 'Bỏ qua', variant: 'outline' },
} as const;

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

type Notice = { ok: boolean; text: string };

function solutionsNotice(result: SyncCounts): Notice {
  if (result.status !== 'success') {
    return { ok: false, text: `Đồng bộ thất bại: ${result.errorMessage ?? 'không rõ nguyên nhân'}` };
  }
  // Thành công vẫn có thể kèm errorMessage: tóm tắt các dòng Sheet bị bỏ qua.
  const skipped = result.errorMessage ? ` ${result.errorMessage}` : '';
  return {
    ok: true,
    text: `Đồng bộ xong: ${result.newAdded} mới, ${result.updatedRows} cập nhật, ${result.restoredRows} khôi phục.${skipped}`,
  };
}

/** Nối hai câu; thêm dấu chấm khi câu trước (vd lỗi Solutions lấy nguyên văn) chưa có dấu kết câu. */
function joinSentences(first: string, second: string): string {
  return `${first}${/[.!?…]$/.test(first) ? '' : '.'} ${second}`;
}

/** Nối kết quả Tin tức vào thông báo Solutions; Tin tức lỗi làm cả thông báo thành lỗi. */
function resultNotice(result: SyncCounts): Notice {
  const base = solutionsNotice(result);
  const { news } = result;
  if (!news || news.status === 'skipped') return base;
  if (news.status === 'failed') {
    return { ok: false, text: joinSentences(base.text, `Tin tức thất bại: ${news.errorMessage ?? 'không rõ nguyên nhân'}`) };
  }
  const skipped = news.errorMessage ? ` ${news.errorMessage}` : '';
  return { ok: base.ok, text: joinSentences(base.text, `Tin tức: ${news.importedRows} dòng.${skipped}`) };
}

function failureMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === 'SYNC_NOT_CONFIGURED') return NOT_CONFIGURED;
  if (error instanceof ApiError && error.code === 'SYNC_RUNNING') return 'Đang có một lượt đồng bộ khác chạy.';
  return 'Không đồng bộ được. Thử lại sau.';
}

// Cờ "đang chạy" dùng chung cả tab: nút ở Header và nút ở màn Đồng bộ khoá cùng nhau.
let inFlight = false;
const runListeners = new Set<() => void>();

function setInFlight(value: boolean): void {
  inFlight = value;
  for (const listener of runListeners) listener();
}

function subscribeRun(listener: () => void): () => void {
  runListeners.add(listener);
  return () => {
    runListeners.delete(listener);
  };
}

/** Chạy `POST /api/sync`; xong (kể cả lỗi) thì mọi dữ liệu đang hiển thị được tải lại nền. */
export function useRunSync() {
  const running = React.useSyncExternalStore(subscribeRun, () => inFlight, () => false);
  const [notice, setNotice] = React.useState<Notice>();

  async function run() {
    if (inFlight) return;
    setInFlight(true);
    setNotice(undefined);
    try {
      setNotice(resultNotice(await api.post<SyncCounts>('/api/sync')));
    } catch (error) {
      setNotice({ ok: false, text: failureMessage(error) });
    } finally {
      setInFlight(false);
      refreshResources();
    }
  }

  const dismiss = () => setNotice(undefined);
  return { running, notice, run, dismiss };
}

/** Lỗi hai nguồn; chỉ gắn nhãn nguồn khi Tin tức có lỗi, còn lỗi Solutions đứng một mình giữ nguyên văn. */
function logErrorText(log: SyncLog): string {
  const newsError = log.news?.errorMessage ?? null;
  if (!newsError) return log.errorMessage ?? '—';
  return log.errorMessage ? `Solutions: ${log.errorMessage}\nTin tức: ${newsError}` : `Tin tức: ${newsError}`;
}

function NewsCell({ news }: { news: NewsCounts | null | undefined }) {
  if (!news) return <>—</>;
  const view = NEWS_VIEW[news.status];
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <Badge variant={view.variant}>{view.label}</Badge>
      <span className="tabular-nums">{news.importedRows} dòng</span>
    </span>
  );
}

export function LogTable({ status, onRetry }: { status: Resource<SyncStatusData>; onRetry?: () => void }) {
  const logs = status.status === 'ready' ? (status.data.logs ?? []).slice(0, 10) : [];
  const state = status.status !== 'ready' ? status.status : logs.length === 0 ? 'empty' : 'ready';
  return (
    <DataTable label="nhật ký đồng bộ" state={state} emptyMessage="Chưa có lượt đồng bộ nào." onRetry={onRetry}>
      <TableHeader>
        <TableRow>
          {COLUMNS.map((column) => <TableHead key={column}>{column}</TableHead>)}
        </TableRow>
      </TableHeader>
      <TableBody>
        {logs.map((log) => (
          <TableRow key={log.id}>
            <TableCell className="whitespace-nowrap">{formatVnDateTime(log.startedAt)}</TableCell>
            <TableCell className="tabular-nums">{log.newAdded}</TableCell>
            <TableCell className="tabular-nums">{log.updatedRows}</TableCell>
            <TableCell className="tabular-nums">{log.restoredRows}</TableCell>
            <TableCell>
              <Badge variant={STATUS_VIEW[log.status].variant}>{STATUS_VIEW[log.status].label}</Badge>
            </TableCell>
            <TableCell className="whitespace-nowrap">
              <NewsCell news={log.news} />
            </TableCell>
            <TableCell className="min-w-48 break-words whitespace-pre-line">{logErrorText(log)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </DataTable>
  );
}
