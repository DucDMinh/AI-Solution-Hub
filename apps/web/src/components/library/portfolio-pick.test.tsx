import * as React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach,beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { SolutionDTO } from '@aih/contracts';
import { ToastProvider } from '@/components/common/toast-provider';
import { PicksProvider, usePicks } from '@/components/layout/picks-provider';
import { isPortfolioEligible } from '@/lib/portfolio-eligibility';
import { mockSolutions } from '@/lib/solutions-fixture';
import { SolutionCard } from './solution-card';
import { SolutionGrid } from './solution-grid';

const KEY = 'aih.portfolioPicks';
const eligible: SolutionDTO = { ...mockSolutions[2], feasibility: 'feasible', isArchived: false, status: 'new' };
const second: SolutionDTO = { ...mockSolutions[5], feasibility: 'feasible', isArchived: false, status: 'archive' };

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [] }), { status: 200 })));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

/** Đọc phần Portfolio của context, đúng chữ ký mà task 3.01 dùng. */
function Probe() {
  const { portfolio, portfolioReady, setPortfolio } = usePicks();
  return (
    <>
      <output data-testid="portfolio">{portfolioReady ? JSON.stringify(portfolio) : 'loading'}</output>
      <button type="button" onClick={() => setPortfolio([second.id, eligible.id, second.id])}>
        Đặt lại
      </button>
    </>
  );
}

function renderCards(solutions: SolutionDTO[], view: 'grid' | 'list' = 'grid') {
  return render(
    <ToastProvider>
      <PicksProvider>
        <Probe />
        {solutions.map((solution) => (
          <SolutionCard key={solution.id} solution={solution} onSaved={() => undefined} view={view} query={{ search: '', sort: 'newest' }} domains={[]} tagLabels={[]} onToggleTag={() => undefined} />
        ))}
      </PicksProvider>
    </ToastProvider>,
  );
}

const portfolioButton = (solution: SolutionDTO) => screen.getByRole('button', { name: `Portfolio: ${solution.title}` });
const pressed = (button: HTMLElement) => button.getAttribute('aria-pressed');
const picked = () => screen.getByTestId('portfolio').textContent;

describe('isPortfolioEligible', () => {
  it.each([
    ['feasible', false, true],
    ['feasible', true, false],
    ['pending', false, false],
    ['pending', true, false],
    ['not_feasible', false, false],
    ['not_feasible', true, false],
  ] as const)('feasibility=%s, isArchived=%s → %s', (feasibility, isArchived, expected) => {
    expect(isPortfolioEligible({ ...eligible, feasibility, isArchived })).toBe(expected);
  });

  it('không xét status: status=archive vẫn đủ điều kiện', () => {
    expect(second.status).toBe('archive');
    expect(isPortfolioEligible(second)).toBe(true);
  });
});

describe('chọn vào Portfolio trên thẻ', () => {
  it.each(['grid', 'list'] as const)('view %s: chỉ bài đủ điều kiện có nút', (view) => {
    const pending: SolutionDTO = { ...mockSolutions[0], feasibility: 'pending' };
    const rejected: SolutionDTO = { ...mockSolutions[1], feasibility: 'not_feasible' };
    const missing: SolutionDTO = { ...mockSolutions[6], feasibility: 'feasible', isArchived: true };
    renderCards([eligible, second, pending, rejected, missing], view);

    expect(screen.getAllByRole('button', { name: /^Portfolio:/ })).toHaveLength(2);
    expect(pressed(portfolioButton(eligible))).toBe('false');
    expect(pressed(portfolioButton(second))).toBe('false');
  });

  it('bật/tắt giữ thứ tự chọn và lưu vào localStorage', () => {
    renderCards([eligible, second]);

    fireEvent.click(portfolioButton(second));
    fireEvent.click(portfolioButton(eligible));
    expect(pressed(portfolioButton(eligible))).toBe('true');
    expect(portfolioButton(eligible).getAttribute('title')).toBe('Bỏ khỏi Portfolio');
    expect(picked()).toBe(JSON.stringify([second.id, eligible.id]));
    expect(window.localStorage.getItem(KEY)).toBe(JSON.stringify([second.id, eligible.id]));

    fireEvent.click(portfolioButton(second));
    expect(pressed(portfolioButton(second))).toBe('false');
    expect(window.localStorage.getItem(KEY)).toBe(JSON.stringify([eligible.id]));
  });

  it('tải lại trang vẫn còn lựa chọn', () => {
    const first = renderCards([eligible]);
    fireEvent.click(portfolioButton(eligible));
    first.unmount();

    renderCards([eligible]);
    expect(pressed(portfolioButton(eligible))).toBe('true');
  });

  it('không ghi đè storage trước khi đọc xong', () => {
    window.localStorage.setItem(KEY, JSON.stringify([eligible.id]));
    const write = vi.spyOn(Storage.prototype, 'setItem');
    renderCards([eligible]);

    expect(write).not.toHaveBeenCalledWith(KEY, '[]');
    expect(window.localStorage.getItem(KEY)).toBe(JSON.stringify([eligible.id]));
    expect(pressed(portfolioButton(eligible))).toBe('true');
  });

  it('render phía server không đọc storage (tránh lệch hydrate)', () => {
    const read = vi.spyOn(Storage.prototype, 'getItem');
    const html = renderToString(
      <ToastProvider>
        <PicksProvider>
          <Probe />
        </PicksProvider>
      </ToastProvider>,
    );

    expect(read).not.toHaveBeenCalled();
    expect(html).toContain('loading');
  });

  it('setPortfolio thay toàn bộ danh sách, bỏ id trùng, và được lưu', () => {
    renderCards([eligible, second]);
    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại' }));

    expect(picked()).toBe(JSON.stringify([second.id, eligible.id]));
    expect(window.localStorage.getItem(KEY)).toBe(JSON.stringify([second.id, eligible.id]));
  });

  it.each(['{bad', '"x"', 'null', '{"a":1}'])('storage hỏng (%s) → danh sách rỗng, vẫn chọn được', (raw) => {
    window.localStorage.setItem(KEY, raw);
    renderCards([eligible]);

    expect(picked()).toBe('[]');
    fireEvent.click(portfolioButton(eligible));
    expect(window.localStorage.getItem(KEY)).toBe(JSON.stringify([eligible.id]));
  });

  it('bỏ phần tử không phải chuỗi và id trùng trong storage', () => {
    window.localStorage.setItem(KEY, JSON.stringify([eligible.id, 1, null, eligible.id, second.id]));
    renderCards([eligible]);

    expect(picked()).toBe(JSON.stringify([eligible.id, second.id]));
  });

  it('storage bị chặn → vẫn chọn được trong bộ nhớ phiên', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    renderCards([eligible]);

    expect(picked()).toBe('[]');
    fireEvent.click(portfolioButton(eligible));
    expect(pressed(portfolioButton(eligible))).toBe('true');
    fireEvent.click(portfolioButton(eligible));
    expect(pressed(portfolioButton(eligible))).toBe('false');
  });

  it('Shortlist và So sánh không đổi, không đụng lựa chọn Portfolio', async () => {
    renderCards([eligible]);
    const compare = screen.getByRole('button', { name: `So sánh: ${eligible.title}` });
    const shortlist = await screen.findByRole('button', { name: `Shortlist: ${eligible.title}` });
    await vi.waitFor(() => expect((shortlist as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(compare);
    fireEvent.click(shortlist);

    expect(pressed(compare)).toBe('true');
    expect(pressed(shortlist)).toBe('true');
    expect(pressed(portfolioButton(eligible))).toBe('false');
    expect(picked()).toBe('[]');
  });
});

/**
 * CR-015 — chống lệch chiều cao thẻ cùng hàng.
 * `li` grid kéo cao bằng hàng; root Card phải có `flex-1` để kéo giãn theo,
 * nếu không `mt-auto` của khối địa điểm không có khoảng trống đẩy footer bám đáy
 * → đáy 2 thẻ trong cùng hàng lệch nhau (thấy được ở measured repro 16px).
 */
describe('CR-015 · thẻ trong hàng giữ chiều cao bằng nhau', () => {
  function renderGrid(solutions: SolutionDTO[], view: 'grid' | 'list' = 'grid') {
    return render(
      <ToastProvider>
        <PicksProvider>
          <SolutionGrid solutions={solutions} view={view} query={{ search: '', sort: 'newest' }} domains={[]} tagLabels={[]} onToggleTag={() => undefined} />
        </PicksProvider>
      </ToastProvider>,
    );
  }

  const rootCards = (container: HTMLElement) =>
    [...container.querySelectorAll(':scope > ul > li')].map((item) => {
      const card = item.firstElementChild;
      if (!card) throw new Error('li không có Card con');
      return card;
    });

  it.each(['grid', 'list'] as const)(
    'view %s: root Card có flex-1 (kéo giãn hết chiều cao li) và giữ flex-col',
    (view) => {
      const { container } = renderGrid([eligible, second], view);
      const cards = rootCards(container);

      expect(cards).toHaveLength(2);
      for (const card of cards) {
        expect(card.className.split(' ')).toEqual(expect.arrayContaining(['flex', 'flex-1', 'flex-col', 'overflow-hidden']));
        expect(card.querySelector('[class~="mt-auto"]')).not.toBeNull();
      }
    },
  );

  it('khối địa điểm giữ mt-auto để footer bám đáy Card', () => {
    const { container } = renderGrid([eligible]);
    const [card] = rootCards(container);
    expect(card.querySelector('div.mt-auto')).not.toBeNull();
    expect(card.className).toContain('flex-1');
  });
});
