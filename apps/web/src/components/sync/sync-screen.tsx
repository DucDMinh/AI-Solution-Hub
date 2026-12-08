'use client';

import * as React from 'react';
import { RefreshCw } from 'lucide-react';
import { DataTable } from '@/components/common/data-table';
import { ErrorCallout } from '@/components/common/error-callout';
import { PageHead } from '@/components/common/page-head';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, ApiError } from '@/lib/api-client';
import { redirectToLogin, useResource, type Resource } from '@/lib/use-resource';

type RunStatus = 'idle' | 'running' | 'success' | 'failed';

interface SyncCounts {
  status: RunStatus;
  totalRows: number;
  newAdded: number;
  updatedRows: number;
  restoredRows: number;
  errorMessage: string | null;
}

interface SyncLog extends SyncCounts {
  id: string | number;
  startedAt: string;
}

interface SyncStatusData {
  status: RunStatus;
  lastSyncAt: string | null;
  newAdded: number;
  logs: SyncLog[];
}

const STATUS_VIEW = {
  idle: { label: 'Chưa chạy', variant: 'outline' },
  running: { label: 'Đang đồng bộ', variant: 'warn' },
  success: { label: 'Thành công', variant: 'success' },
  failed: { label: 'Thất bại', variant: 'danger' },
} as const;

const NOT_CONFIGURED = 'Chưa cấu hình Google Sheet';
const COLUMNS = ['Thời điểm', 'Mới', 'Cập nhật', 'Khôi phục', 'Trạng thái', 'Lỗi'];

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

function failureMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === 'SYNC_NOT_CONFIGURED') return NOT_CONFIGURED;
  if (error instanceof ApiError && error.code === 'SYNC_RUNNING') return 'Đang có một lượt đồng bộ khác chạy.';
  return 'Không đồng bộ được. Thử lại sau.';
}

function useRunSync(onDone: () => void) {
  const [running, setRunning] = React.useState(false);
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string }>();

  async function run() {
    setRunning(true);
    setNotice(undefined);
    try {
      const result = await api.post<SyncCounts>('/api/sync');
      setNotice(
        result.status === 'success'
          ? {
              ok: true,
              // Thành công vẫn có thể kèm errorMessage: tóm tắt các dòng Sheet bị bỏ qua.
              text: `Đồng bộ xong: ${result.newAdded} mới, ${result.updatedRows} cập nhật, ${result.restoredRows} khôi phục.${result.errorMessage ? ` ${result.errorMessage}` : ''}`,
            }
          : { ok: false, text: `Đồng bộ thất bại: ${result.errorMessage ?? 'không rõ nguyên nhân'}` },
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) redirectToLogin();
      else setNotice({ ok: false, text: failureMessage(error) });
    } finally {
      setRunning(false);
      onDone();
    }
  }

  return { running, notice, run };
}

function LastRun({ data }: { data: SyncStatusData }) {
  const view = STATUS_VIEW[data.status];
  return (
    <section aria-label="Lần đồng bộ gần nhất" className="mb-6 flex flex-wrap items-center gap-3 rounded-[var(--radius-xl)] border border-line bg-surface p-4">
      <Badge variant={view.variant}>{view.label}</Badge>
      <p>{data.lastSyncAt ? `Lần gần nhất: ${formatVnDateTime(data.lastSyncAt)}` : 'Chưa đồng bộ lần nào'}</p>
      <p className="tabular-nums">Số mới: {data.newAdded}</p>
    </section>
  );
}

function LogTable({ status }: { status: Resource<SyncStatusData> }) {
  const logs = status.status === 'ready' ? status.data.logs.slice(0, 10) : [];
  const state = status.status !== 'ready' ? status.status : logs.length === 0 ? 'empty' : 'ready';
  return (
    <DataTable label="nhật ký đồng bộ" state={state} emptyMessage="Chưa có lượt đồng bộ nào.">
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
            <TableCell className="min-w-48 break-words">{log.errorMessage ?? '—'}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </DataTable>
  );
}

export function SyncScreen() {
  const status = useResource('sync-status', () => api.get<SyncStatusData>('/api/sync/status'));
  const sync = useRunSync(status.reload);
  const busy = sync.running || (status.status === 'ready' && status.data.status === 'running');
  const notConfigured = status.status === 'error' && status.error instanceof ApiError && status.error.code === 'SYNC_NOT_CONFIGURED';
  return (
    <>
      <PageHead
        title="Nhật ký đồng bộ"
        description="Đồng bộ một chiều từ Google Sheet vào thư viện."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={status.reload}>Làm mới</Button>
            <Button onClick={() => void sync.run()} disabled={busy}>
              <RefreshCw aria-hidden="true" className="size-4" />
              {busy ? 'Đang đồng bộ…' : 'Đồng bộ ngay'}
            </Button>
          </div>
        }
      />
      {sync.notice ? (
        <div className="mb-4">
          {sync.notice.ok ? <p role="status">{sync.notice.text}</p> : <ErrorCallout message={sync.notice.text} />}
        </div>
      ) : null}
      {status.status === 'error' ? (
        <ErrorCallout message={notConfigured ? NOT_CONFIGURED : 'Không tải được nhật ký đồng bộ.'} onRetry={status.reload} />
      ) : (
        <>
          {status.status === 'ready' ? <LastRun data={status.data} /> : null}
          <LogTable status={status} />
        </>
      )}
    </>
  );
}
