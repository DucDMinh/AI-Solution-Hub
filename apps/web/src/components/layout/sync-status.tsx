'use client';

import * as React from 'react';
import { RefreshCw, X } from 'lucide-react';
import { LogTable, loadSyncStatus, useRunSync, type SyncStatusData } from '@/components/sync/sync-run';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { refreshResources, useResource, type Resource } from '@/lib/use-resource';
import { SyncSummary, type SyncSummaryProps, type SyncState } from './topbar';

const POLL_MS = 5_000;
const SYNC_STATES: Record<string, SyncState> = { idle: 'idle', running: 'running', success: 'ok', failed: 'fail' };

/**
 * Trạng thái đồng bộ ở topbar (R-16): đọc lại khi đổi màn, hỏi định kỳ khi đang chạy,
 * và khi lượt đó kết thúc (tab hoặc client khác) thì cho mọi dữ liệu đang hiển thị tải lại.
 */
function useSyncStatus(pathname: string) {
  const status = useResource('topbar-sync-status', loadSyncStatus);
  const { refresh } = status;
  const running = status.status === 'ready' && status.data.status === 'running';

  const lastPath = React.useRef(pathname);
  React.useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    refresh();
  }, [pathname, refresh]);

  React.useEffect(() => {
    if (!running) return;
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [running, refresh]);

  const wasRunning = React.useRef(false);
  React.useEffect(() => {
    const finished = wasRunning.current && !running;
    wasRunning.current = running;
    if (finished) refreshResources();
  }, [running]);

  return status;
}

function summaryOf(status: Resource<SyncStatusData>, runningHere: boolean): SyncSummaryProps {
  if (runningHere) return { state: 'running' };
  if (status.status !== 'ready') return { state: status.status === 'loading' ? 'loading' : 'unknown' };
  const { data } = status;
  const state = SYNC_STATES[data.status] ?? 'idle';
  // Đang chạy thì chưa có giờ/số của lượt này; không mượn của lượt trước.
  if (state === 'running' || state === 'idle') return { state };
  // Giờ và số mới phải cùng một lượt (lượt treo không có finishedAt thì lấy giờ bắt đầu).
  const latest = data.logs?.[0];
  if (!latest) return { state, at: data.lastSyncAt, newAdded: data.newAdded };
  const summary = { state, at: latest.finishedAt ?? latest.startedAt, newAdded: latest.newAdded };
  return latest.news?.status === 'failed' ? { ...summary, newsFailed: true } : summary;
}

type StatusResource = ReturnType<typeof useSyncStatus>;

function SyncHistory({ status, summary }: { status: StatusResource; summary: SyncSummaryProps }) {
  const [open, setOpen] = React.useState(false);
  const change = (next: boolean) => {
    setOpen(next);
    if (next) status.refresh();
  };
  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger aria-haspopup="dialog" className="min-w-0 rounded-[var(--radius-md)] px-2 py-1 text-left hover:bg-muted">
        <SyncSummary {...summary} />
        <span className="sr-only">, xem lịch sử đồng bộ</span>
      </DialogTrigger>
      <DialogContent className="bg-black/50 [&>div]:flex [&>div]:max-h-full [&>div]:min-w-0 [&>div]:max-w-3xl [&>div]:flex-col [&>div]:gap-3 [&>div]:p-4">
        <DialogTitle>Lịch sử đồng bộ</DialogTitle>
        {open ? (
          <div className="min-h-0 overflow-auto text-sm">
            <LogTable status={status} onRetry={status.reload} />
          </div>
        ) : null}
        <DialogFooter>
          <DialogClose className="rounded-[var(--radius-md)] border border-line px-4 text-sm font-semibold">Đóng</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RunNotice({ ok, text, onDismiss }: { ok: boolean; text: string; onDismiss: () => void }) {
  return (
    <div className="flex w-full min-w-0 items-start gap-2">
      <p
        role={ok ? 'status' : 'alert'}
        className={cn(
          'max-h-24 min-w-0 flex-1 overflow-y-auto rounded-[var(--radius-md)] p-3 text-sm break-words',
          ok ? 'bg-[var(--success-bg)] text-[var(--success-ink)]' : 'bg-[var(--danger-bg)] text-[var(--danger-ink)]',
        )}
      >
        {text}
      </p>
      <Button size="icon" variant="ghost" aria-label="Đóng thông báo" onClick={onDismiss}>
        <X aria-hidden="true" className="size-4" />
      </Button>
    </div>
  );
}

/** Khu đồng bộ trên Header: tóm tắt (bấm xem lịch sử), nút "Cập nhật ngay" và kết quả. */
export function SyncStatus({ pathname }: { pathname: string }) {
  const status = useSyncStatus(pathname);
  const sync = useRunSync();
  const busy = sync.running || (status.status === 'ready' && status.data.status === 'running');
  return (
    <>
      {/* Dưới `md` chiếm một hàng riêng để không đẩy Header tràn ngang hay bóp tiêu đề màn. */}
      <div className="flex w-full min-w-0 items-center justify-between gap-2 md:w-auto md:justify-end">
        <SyncHistory status={status} summary={summaryOf(status, sync.running)} />
        <Button size="sm" variant="outline" className="shrink-0" disabled={busy} onClick={() => void sync.run()}>
          <RefreshCw aria-hidden="true" className="size-4" />
          {busy ? 'Đang đồng bộ…' : 'Cập nhật ngay'}
        </Button>
      </div>
      {sync.notice ? <RunNotice {...sync.notice} onDismiss={sync.dismiss} /> : null}
    </>
  );
}
