import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { DetailActionBar } from './detail-action-bar';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const solution = { ...mockSolutions[0], title: 'Giải pháp A', isShortlisted: false, isLiked: false, isRead: false };

/** Thanh nằm trong `main` cùng cha với topbar, giống bố cục AppShell. */
function renderBar(): HTMLElement {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [], pagination: { total: 0 } }))));
  render(
    <PicksProvider>
      <div>
        <header>Topbar</header>
        <main><DetailActionBar solution={solution} /></main>
      </div>
    </PicksProvider>,
  );
  return screen.getByRole('group', { name: 'Hành động' });
}

describe('DetailActionBar', () => {
  it('có đúng ba nút Thích, Danh sách rút gọn, Đã đọc; mỗi nút ≥ 44 px và có tên đầy đủ', () => {
    const bar = renderBar();
    const buttons = within(bar).getAllByRole('button');
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      `Thích: ${solution.title}`,
      `Danh sách rút gọn: ${solution.title}`,
      `Đã đọc: ${solution.title}`,
    ]);
    for (const button of buttons) {
      expect(button.className).toContain('min-h-11');
      expect(button.className).toContain('min-w-11');
    }
  });

  it('nhãn chỉ hiện từ md (dưới md chỉ biểu tượng; tên truy cập vẫn từ aria-label)', () => {
    const bar = renderBar();
    expect(within(bar).getByText('Danh sách rút gọn').className).toContain('hidden md:inline');
  });

  it('dính dưới topbar bằng biến đo được, không fixed/absolute, đứng ô riêng cạnh nội dung từ md', () => {
    const bar = renderBar();
    expect(bar.className).toContain('sticky');
    expect(bar.className).toContain('top-[var(--topbar-h,68px)]');
    expect(bar.className).toContain('md:top-[calc(var(--topbar-h,68px)_+_1rem)]');
    expect(bar.className).toContain('self-start');
    expect(bar.className).toContain('md:col-start-2');
    expect(bar.className).toContain('z-[var(--z-dock)]');
    expect(bar.className).not.toMatch(/\bfixed\b|\babsolute\b/);
  });

  it('đo chiều cao topbar vào --topbar-h của thanh', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(92);
    const bar = renderBar();
    expect(bar.style.getPropertyValue('--topbar-h')).toBe('92px');
  });
});
