'use client';

import * as React from 'react';
import type { NewsGroupKey, NewsResponse } from '@aih/contracts';
import { DataTable } from '@/components/common/data-table';
import { PageHead } from '@/components/common/page-head';
import { formatVnDateTime } from '@/components/sync/sync-status-data';
import { api } from '@/lib/api-client';
import { NEWS_GROUP_LABELS, NEWS_GROUP_ORDER } from '@/lib/news-view';
import { useResource } from '@/lib/use-resource';
import { cn } from '@/lib/utils';
import { NewsTableRows } from './news-table';

type NewsData = NewsResponse['data'];

const EMPTY_MESSAGE = 'Chưa có dữ liệu Tin tức. Dữ liệu sẽ tự cập nhật theo lịch đồng bộ.';

const loadNews = () => api.get<NewsData>('/api/news');

/** Vị trí tab sau khi bấm phím mũi tên / Home / End; phím khác trả `undefined`. */
function nextTabIndex(key: string, current: number, count: number): number | undefined {
  if (key === 'ArrowRight') return (current + 1) % count;
  if (key === 'ArrowLeft') return (current - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return undefined;
}

interface GroupTabsProps {
  active: NewsGroupKey;
  onChange: (group: NewsGroupKey) => void;
  idPrefix: string;
}

function GroupTabs({ active, onChange, idPrefix }: GroupTabsProps) {
  const tabRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    const target = nextTabIndex(event.key, index, NEWS_GROUP_ORDER.length);
    if (target === undefined) return;
    event.preventDefault();
    const group = NEWS_GROUP_ORDER[target]!;
    onChange(group);
    tabRefs.current[group]?.focus();
  }

  return (
    <div role="tablist" aria-label="Nhóm Tin tức" className="mb-4 flex flex-wrap gap-2">
      {NEWS_GROUP_ORDER.map((group, index) => {
        const selected = group === active;
        return (
          <button
            key={group}
            ref={(node) => { tabRefs.current[group] = node; }}
            id={`${idPrefix}-tab-${group}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(group)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'min-h-11 rounded-[var(--radius-pill)] border px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
              selected ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface hover:bg-surface-sage',
            )}
          >
            {NEWS_GROUP_LABELS[group]}
          </button>
        );
      })}
    </div>
  );
}

export function NewsScreen() {
  const news = useResource('news', loadNews);
  const [active, setActive] = React.useState<NewsGroupKey>('image');
  const idPrefix = React.useId();
  const rows = news.status === 'ready' ? news.data.groups[active] : [];
  const state = news.status === 'ready' ? (rows.length === 0 ? 'empty' : 'ready') : news.status;
  const lastSyncedAt = news.status === 'ready' ? news.data.lastSyncedAt : null;
  return (
    <>
      <PageHead title="Tin tức" description="Deal và bảng giá API, đồng bộ từ Google Sheet." />
      <GroupTabs active={active} onChange={setActive} idPrefix={idPrefix} />
      <div role="tabpanel" id={`${idPrefix}-panel`} aria-labelledby={`${idPrefix}-tab-${active}`}>
        <DataTable label={`Tin tức ${NEWS_GROUP_LABELS[active]}`} state={state} emptyMessage={EMPTY_MESSAGE} onRetry={news.reload}>
          <NewsTableRows group={active} rows={rows} />
        </DataTable>
      </div>
      {lastSyncedAt ? <p className="mt-4 text-sm text-ink-muted">Đồng bộ lần cuối: {formatVnDateTime(lastSyncedAt)}</p> : null}
    </>
  );
}
