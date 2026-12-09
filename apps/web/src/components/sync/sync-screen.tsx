'use client';

import * as React from 'react';
import { RefreshCw } from 'lucide-react';
import { ErrorCallout } from '@/components/common/error-callout';
import { PageHead } from '@/components/common/page-head';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import {
  formatVnDateTime,
  loadSyncStatus,
  LogTable,
  NOT_CONFIGURED,
  STATUS_VIEW,
  useRunSync,
  type SyncStatusData,
} from './sync-run';
import { SyncSchedule } from './sync-schedule';

export { formatVnDateTime };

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

export function SyncScreen() {
  const status = useResource('sync-status', loadSyncStatus);
  const sync = useRunSync();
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
      <SyncSchedule />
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
