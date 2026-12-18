'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { labelFor, tagOptions, useTagGroups } from '@/lib/use-tags';
import { FeaturesBody, InfoRows, OverviewBody, SourcesBody } from './content-sections';
import { EvaluationPanel } from './evaluation-panel';

type TabId = 'overview' | 'features' | 'sources' | 'evaluation';

const TABS: ReadonlyArray<{ id: TabId; label: string }> = [
  { id: 'overview', label: 'Tổng quan' },
  { id: 'features', label: 'Tính năng' },
  { id: 'sources', label: 'Nguồn & video' },
  { id: 'evaluation', label: 'Đánh giá' },
];

interface DetailTabsProps {
  solution: SolutionDTO;
  /** Đánh giá chưa lưu: đọc khi đóng bảng; được đồng bộ từ form. */
  dirtyRef?: { current: boolean };
}

/**
 * Bốn tab trong bảng (R-55). Panel không unmount khi đổi tab (hidden), nên nội dung đang nhập ở Đánh giá không mất.
 * Tab dùng tablist/tab/tabpanel và phím trái/phải.
 */
export function DetailTabs({ solution, dirtyRef }: DetailTabsProps) {
  const [active, setActive] = React.useState<TabId>('overview');
  const baseId = React.useId();
  const tabRefs = React.useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});
  const groups = useTagGroups();
  const domainLabel = labelFor(tagOptions(groups, 'domain'), solution.domain);

  function focusTab(index: number) {
    const next = TABS[(index + TABS.length) % TABS.length];
    setActive(next.id);
    tabRefs.current[next.id]?.focus();
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === 'ArrowRight') focusTab(index + 1);
    else if (event.key === 'ArrowLeft') focusTab(index - 1);
    else return;
    event.preventDefault();
  }

  const bodies: Record<TabId, React.ReactNode> = {
    overview: <OverviewBody solution={solution} />,
    features: <FeaturesBody solution={solution} />,
    sources: <SourcesBody solution={solution} />,
    evaluation: <EvaluationPanel key={solution.id} solution={solution} dirtyRef={dirtyRef} />,
  };

  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" aria-label="Nội dung giải pháp" className="flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((tab, index) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(node) => { tabRefs.current[tab.id] = node; }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={`min-h-11 shrink-0 border-b-2 px-4 text-sm font-semibold ${selected ? 'border-brand text-brand' : 'border-transparent text-ink-muted'}`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {TABS.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${baseId}-panel-${tab.id}`}
          aria-labelledby={`${baseId}-tab-${tab.id}`}
          hidden={tab.id !== active}
          tabIndex={0}
        >
          {bodies[tab.id]}
        </div>
      ))}
      <InfoRows solution={solution} domainLabel={domainLabel} />
    </div>
  );
}
