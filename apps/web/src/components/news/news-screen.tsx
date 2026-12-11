'use client';

import * as React from 'react';
import type { NewsGroupKey, NewsResponse } from '@aih/contracts';
import { DataTable } from '@/components/common/data-table';
import { PageHead } from '@/components/common/page-head';
import { formatVnDateTime } from '@/components/sync/sync-status-data';
import { api } from '@/lib/api-client';
import { NEWS_GROUP_LABELS, NEWS_TAB_LABELS, NEWS_TAB_ORDER, type NewsTabKey } from '@/lib/news-view';
import { useResource } from '@/lib/use-resource';
import { cn } from '@/lib/utils';
import { NewsClusters } from './news-clusters';
import { NewsDeals } from './news-deals';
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

interface NewsTabsProps {
  active: NewsTabKey;
  onChange: (tab: NewsTabKey) => void;
  idPrefix: string;
  tabRefs: React.RefObject<Partial<Record<NewsTabKey, HTMLButtonElement | null>>>;
}

function panelId(idPrefix: string, tab: NewsTabKey) {
  const panel = tab === 'image' || tab === 'chat' ? 'pricing' : tab;
  return `${idPrefix}-panel-${panel}`;
}

function NewsTabs({ active, onChange, idPrefix, tabRefs }: NewsTabsProps) {
  function onKeyDown(event: React.KeyboardEvent, index: number) {
    const target = nextTabIndex(event.key, index, NEWS_TAB_ORDER.length);
    if (target === undefined) return;
    event.preventDefault();
    const tab = NEWS_TAB_ORDER[target]!;
    onChange(tab);
    tabRefs.current[tab]?.focus();
  }

  return (
    <div role="tablist" aria-label="Mục Tin tức" className="mb-4 flex flex-wrap gap-2">
      {NEWS_TAB_ORDER.map((tab, index) => {
        const selected = tab === active;
        return (
          <button
            key={tab}
            ref={(node) => { tabRefs.current[tab] = node; }}
            id={`${idPrefix}-tab-${tab}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId(idPrefix, tab)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'min-h-11 rounded-[var(--radius-pill)] border px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
              selected ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface hover:bg-surface-sage',
            )}
          >
            {NEWS_TAB_LABELS[tab]}
          </button>
        );
      })}
    </div>
  );
}

/** Bảng giá một nhóm; tự tải `/api/news` khi được mở, chuyển giữa hai nhóm giá không tải lại. */
function NewsPricingPanel({ group }: { group: NewsGroupKey }) {
  const news = useResource('news', loadNews);
  const rows = news.status === 'ready' ? news.data.groups[group] : [];
  const state = news.status === 'ready' ? (rows.length === 0 ? 'empty' : 'ready') : news.status;
  const lastSyncedAt = news.status === 'ready' ? news.data.lastSyncedAt : null;
  return (
    <>
      <DataTable label={`Tin tức ${NEWS_GROUP_LABELS[group]}`} state={state} emptyMessage={EMPTY_MESSAGE} onRetry={news.reload}>
        <NewsTableRows group={group} rows={rows} />
      </DataTable>
      {lastSyncedAt ? <p className="mt-4 text-sm text-ink-muted">Đồng bộ lần cuối: {formatVnDateTime(lastSyncedAt)}</p> : null}
    </>
  );
}

export function NewsScreen() {
  const [active, setActive] = React.useState<NewsTabKey>('clusters');
  const [dealSelection, setDealSelection] = React.useState<{ code: string; position: number | null; revision: number }>();
  const idPrefix = React.useId();
  const tabRefs = React.useRef<Partial<Record<NewsTabKey, HTMLButtonElement | null>>>({});
  const pricingGroup = active === 'image' || active === 'chat' ? active : null;

  function selectTab(tab: NewsTabKey) {
    if (tab === 'deals') {
      setDealSelection((current) => {
        if (!current) return { code: '', position: null, revision: 0 };
        // Bấm tay vào tab Deal khi đang xem đơn lẻ (F2): bỏ position, giữ mã cụm,
        // bump revision để NewsDeals remount về danh sách deal của cụm đó.
        if (current.position === null) return current;
        return { ...current, position: null, revision: current.revision + 1 };
      });
    }
    setActive(tab);
  }

  function openDeal(code: string, position: number) {
    setDealSelection((current) => ({ code, position, revision: (current?.revision ?? 0) + 1 }));
    setActive('deals');
    tabRefs.current.deals?.focus();
  }

  return (
    <>
      <PageHead title="Tin tức" description="Deal và bảng giá API, đồng bộ từ Google Sheet." />
      <NewsTabs active={active} onChange={selectTab} idPrefix={idPrefix} tabRefs={tabRefs} />
      <div role="tabpanel" id={panelId(idPrefix, 'clusters')} aria-labelledby={`${idPrefix}-tab-clusters`} hidden={active !== 'clusters'}>
        <NewsClusters onViewDeal={openDeal} />
      </div>
      <div role="tabpanel" id={panelId(idPrefix, 'deals')} aria-labelledby={`${idPrefix}-tab-deals`} hidden={active !== 'deals'}>
        {dealSelection ? (
          <NewsDeals key={dealSelection.revision} initialCode={dealSelection.code} initialPosition={dealSelection.position} />
        ) : null}
      </div>
      <div role="tabpanel" id={panelId(idPrefix, 'image')} aria-labelledby={`${idPrefix}-tab-${pricingGroup ?? 'image'}`} hidden={!pricingGroup}>
        {pricingGroup ? <NewsPricingPanel group={pricingGroup} /> : null}
      </div>
    </>
  );
}
