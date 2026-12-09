'use client';

import * as React from 'react';
import { loadSyncStatus, type SyncStatusData } from '@/components/sync/sync-status-data';
import { refreshResources, useResource, type Resource } from '@/lib/use-resource';
import { SyncSummary, type SyncSummaryProps, type SyncState } from './topbar';

const POLL_MS = 5_000;
/** Poll thưa khi tab đang thấy: tab mở tự nhận dữ liệu mới sau lượt cron mà không cần F5. */
const IDLE_POLL_MS = 60_000;
const SYNC_STATES: Record<string, SyncState> = { idle: 'idle', running: 'running', success: 'ok', failed: 'fail' };

/**
 * Trạng thái đồng bộ ở topbar (R-16): đọc lại khi đổi màn, hỏi 5 giây khi đang chạy,
 * hỏi 60 giây khi tab thấy được, đọc lại ngay khi tab/focus, và khi có lượt mới kết thúc
 * (kể cả lượt chạy ở tab/client khác) thì cho mọi dữ liệu đang hiển thị tải lại.
 */
function useSyncStatus(pathname: string) {
  const status = useResource('topbar-sync-status', loadSyncStatus);
  const { refresh } = status;
  const data = status.status === 'ready' ? status.data : null;
  const running = data?.status === 'running';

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

  // Không poll trùng vòng 5s khi đang chạy; tab ẩn thì không hỏi lại (vẫn giữ 1 vòng thưa).
  React.useEffect(() => {
    if (running) return;
    const readIfVisible = () => {
      if (!document.hidden) refresh();
    };
    const timer = setInterval(readIfVisible, IDLE_POLL_MS);
    document.addEventListener('visibilitychange', readIfVisible);
    window.addEventListener('focus', readIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', readIfVisible);
      window.removeEventListener('focus', readIfVisible);
    };
  }, [running, refresh]);

  // Chữ ký của lượt gần nhất: đổi là có lượt mới; lượt kết thúc thì nạp lại dữ liệu đang hiển thị.
  const seen = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!data) return;
    const latest = data.logs?.[0];
    const signature = `${data.status}|${data.lastSyncAt ?? ''}|${latest?.id ?? ''}|${latest?.finishedAt ?? ''}`;
    const previous = seen.current;
    seen.current = signature;
    // Lượt đầu tiên, lượt giữ nguyên, hoặc lượt đang chạy (chưa có kết quả để nạp).
    if (previous === null || previous === signature || data.status === 'running') return;
    refreshResources();
  }, [data]);

  return status;
}

function summaryOf(status: Resource<SyncStatusData>): SyncSummaryProps {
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

/** Khu đồng bộ trên Header: tóm tắt trạng thái tĩnh (không bấm mở popup, không kích hoạt tay). */
export function SyncStatus({ pathname }: { pathname: string }) {
  const status = useSyncStatus(pathname);
  return (
    /* Dưới `md` chiếm một hàng riêng để không đẩy Header tràn ngang hay bóp tiêu đề màn. */
    <div className="flex w-full min-w-0 items-center justify-between gap-2 md:w-auto md:justify-end">
      <SyncSummary {...summaryOf(status)} />
    </div>
  );
}
