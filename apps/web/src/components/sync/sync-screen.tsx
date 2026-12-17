'use client';

import * as React from 'react';
import { ErrorCallout } from '@/components/common/error-callout';
import { PageHead } from '@/components/common/page-head';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import {
  formatVnDateTime,
  loadSyncStatus,
  NOT_CONFIGURED,
  STATUS_VIEW,
  type SyncStatusData,
} from './sync-status-data';
import { SyncSchedule } from './sync-schedule';

/** Lỗi của lượt gần nhất đọc từ `logs[0]`; nguyên văn Solutions/Tin tức, lượt cũ hơn không hiện. */
function latestErrorLines(data: SyncStatusData): string[] {
  const latest = data.logs?.[0];
  const solutions = latest?.errorMessage ?? null;
  const news = latest?.news?.errorMessage ?? null;
  if (solutions && news) return [`Giải pháp: ${solutions}`, `Tin tức: ${news}`];
  if (solutions) return [solutions];
  if (news) return [`Tin tức: ${news}`];
  return [];
}

function LatestError({ data }: { data: SyncStatusData }) {
  const lines = latestErrorLines(data);
  if (lines.length === 0) return null;
  return (
    <div className="mb-4 rounded-[var(--radius-md)] bg-[var(--danger-bg)] p-3 text-sm text-[var(--danger-ink)]">
      {lines.map((line) => (
        <p key={line} className="whitespace-pre-line break-words">{line}</p>
      ))}
    </div>
  );
}

function LastRun({ data }: { data: SyncStatusData }) {
  const view = STATUS_VIEW[data.status];
  return (
    <section aria-label="Lần đồng bộ gần nhất" className="mb-6 flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-[1.125rem] shadow-sm">
      <Badge variant={view.variant}>{view.label}</Badge>
      <p>{data.lastSyncAt ? `Lần gần nhất: ${formatVnDateTime(data.lastSyncAt)}` : 'Chưa đồng bộ lần nào'}</p>
      <p className="tabular-nums">Số mới: {data.newAdded}</p>
    </section>
  );
}

/** Nhật ký đồng bộ: trạng thái lượt gần nhất + lịch tự động (R-45); không còn kích hoạt tay. */
export function SyncScreen() {
  const status = useResource('sync-status', loadSyncStatus);
  const notConfigured = status.status === 'error' && status.error instanceof ApiError && status.error.code === 'SYNC_NOT_CONFIGURED';
  return (
    <>
      <PageHead
        title="Nhật ký đồng bộ"
        description="Đồng bộ một chiều từ Google Sheet vào thư viện."
        action={<Button variant="outline" onClick={status.reload}>Làm mới</Button>}
      />
      {status.status === 'error' ? (
        <ErrorCallout message={notConfigured ? NOT_CONFIGURED : 'Không tải được nhật ký đồng bộ.'} onRetry={status.reload} />
      ) : (
        <>
          {status.status === 'ready' ? <LastRun data={status.data} /> : null}
          {status.status === 'ready' ? <LatestError data={status.data} /> : null}
        </>
      )}
      <SyncSchedule />
    </>
  );
}
