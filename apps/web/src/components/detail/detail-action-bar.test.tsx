import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { DetailActionBar } from './detail-action-bar';

type Observed = { root: Element | null; callback: (entries: Array<{ isIntersecting: boolean }>) => void };
let observed: Observed[] = [];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  observed = [];
});

const solution = { ...mockSolutions[0], title: 'Giải pháp A', isShortlisted: false, isLiked: false, isRead: false };

function stubObserver() {
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: Observed['callback'], options?: { root?: Element | null }) {
      observed.push({ root: options?.root ?? null, callback });
    }
    observe() {}
    disconnect() {}
  });
}

/** Bảng đầy đủ: tiêu đề nằm trong vùng cuộn `[data-full-scroll]`, như bố cục của DetailScreen. */
function renderBar(): void {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [], pagination: { total: 0 } }))));
  function Harness() {
    const titleRef = React.useRef<HTMLHeadingElement>(null);
    return (
      <div data-full-scroll>
        <DetailActionBar solution={solution} watchRef={titleRef} />
        <h2 ref={titleRef}>{solution.title}</h2>
      </div>
    );
  }
  render(<PicksProvider><Harness /></PicksProvider>);
}

/** Tiêu đề cuộn khỏi vùng nhìn thấy: IntersectionObserver báo không giao. */
function scrollTitleOut() {
  act(() => observed.forEach(({ callback }) => callback([{ isIntersecting: false }])));
}

describe('DetailActionBar (thanh gọn dính, Q5)', () => {
  it('ẩn khi tiêu đề còn trong bảng; không có IntersectionObserver thì vẫn ẩn', () => {
    renderBar();
    expect(screen.queryByRole('group', { name: 'Hành động nhanh' })).toBeNull();
  });

  it('khi tiêu đề cuộn khỏi bảng: đủ ba nút Thích, Danh sách rút gọn, Đã đọc có tên đầy đủ và ≥ 44 px', () => {
    stubObserver();
    renderBar();
    scrollTitleOut();
    const bar = screen.getByRole('group', { name: 'Hành động nhanh' });
    const buttons = within(bar).getAllByRole('button');
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      `Thích: ${solution.title}`,
      `Danh sách rút gọn: ${solution.title}`,
      `Đã đọc: ${solution.title}`,
    ]);
    for (const button of buttons) {
      expect(button.className).toContain('size-11');
    }
  });

  it('dính ở đỉnh vùng cuộn của bảng, không fixed hay absolute', () => {
    stubObserver();
    renderBar();
    scrollTitleOut();
    const bar = screen.getByRole('group', { name: 'Hành động nhanh' });
    expect(bar.className).toContain('sticky');
    expect(bar.className).toContain('top-0');
    expect(bar.className).not.toMatch(/\bfixed\b|\babsolute\b/);
  });

  it('observer theo dõi tiêu đề với vùng cuộn [data-full-scroll] làm root', () => {
    stubObserver();
    renderBar();
    expect(observed).toHaveLength(1);
    expect(observed[0].root?.hasAttribute('data-full-scroll')).toBe(true);
  });

  it('tiêu đề quay lại vùng nhìn thấy thì thanh gọn ẩn lại', () => {
    stubObserver();
    renderBar();
    scrollTitleOut();
    act(() => observed.forEach(({ callback }) => callback([{ isIntersecting: true }])));
    expect(screen.queryByRole('group', { name: 'Hành động nhanh' })).toBeNull();
  });
});
