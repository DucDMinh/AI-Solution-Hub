import * as React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { afterScrolledWrites } from '@/lib/scrolled-solutions';
import { useScrolledSolutions } from './use-scrolled-solutions';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Grid({ show = true, extra = false, view = 'grid' }: { show?: boolean; extra?: boolean; view?: 'grid' | 'list' }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const { hasError, retry } = useScrolledSolutions(ref, true, null, view);
  return (
    <div ref={ref}>
      {show && <div data-scroll-solution="a" />}
      <div data-scroll-solution="b" />
      {extra && <div data-scroll-solution="c" />}
      {extra && <div data-scroll-solution="d" />}
      {hasError && <button onClick={retry}>Thử lại</button>}
    </div>
  );
}

it.each(['grid', 'list'] as const)('lưu cả hai thẻ hiện trọn khi cuộn tới đáy (%s)', async (view) => {
  const scrollRoot = document.documentElement;
  Object.defineProperty(document, 'scrollingElement', { configurable: true, value: scrollRoot });
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(500);
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(1000);
  vi.stubGlobal('scrollY', 500);
  const positions: Record<string, number> = { a: 120, b: view === 'grid' ? 120 : 235, c: 50, d: 450 };
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.tagName === 'HEADER'
      ? new DOMRect(0, 0, 100, 70)
      : new DOMRect(0, positions[this.dataset.scrollSolution ?? ''], 100, 100);
  });
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { updated: 2 } })));
  vi.stubGlobal('fetch', fetchMock);
  try {
    render(<><header className="sticky" /><Grid extra view={view} /></>);
    fireEvent.scroll(window);
    vi.stubGlobal('scrollY', 400);
    fireEvent.scroll(window);
    vi.stubGlobal('scrollY', 495);
    fireEvent.scroll(window);
    expect(fetchMock).not.toHaveBeenCalled();
    vi.stubGlobal('scrollY', 499.5);
    fireEvent.scroll(window);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/solutions/scrolled', expect.objectContaining({
      body: JSON.stringify({ ids: ['a', 'b'] }),
    }));
    vi.stubGlobal('scrollY', 500);
    fireEvent.scroll(window);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await afterScrolledWrites();
  } finally {
    Reflect.deleteProperty(document, 'scrollingElement');
  }
});

it('lưu thẻ đã từng hiện và cuộn qua hết, bỏ qua thẻ chưa thấy, thử lại khi lỗi', async () => {
  vi.stubGlobal('scrollY', 0);
  const positions = new Map([['a', 20], ['b', window.innerHeight + 10]]);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return new DOMRect(0, positions.get(this.dataset.scrollSolution ?? '') ?? 0, 100, 100);
  });
  const fetchMock = vi.fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(new Response(JSON.stringify({ data: { updated: 1 } })));
  vi.stubGlobal('fetch', fetchMock);
  render(<Grid />);
  vi.stubGlobal('scrollY', 50);
  positions.set('a', -20);
  fireEvent.scroll(window);
  expect(fetchMock).not.toHaveBeenCalled();
  vi.stubGlobal('scrollY', 1000);
  positions.set('a', -200);
  positions.set('b', -200);
  fireEvent.scroll(window);
  const retry = await screen.findByRole('button', { name: 'Thử lại' });
  expect(fetchMock).toHaveBeenCalledWith('/api/solutions/scrolled', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ ids: ['a'] }),
  }));
  fireEvent.click(retry);
  await afterScrolledWrites();
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
});

it('ghi nhận được thẻ thay thế sau khi thẻ cũ bị gỡ khỏi danh sách', async () => {
  vi.stubGlobal('scrollY', 0);
  let top = 20;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return new DOMRect(0, this.dataset.scrollSolution === 'a' ? top : window.innerHeight + 10, 100, 100);
  });
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { updated: 1 } })));
  vi.stubGlobal('fetch', fetchMock);
  const { rerender } = render(<Grid />);
  rerender(<Grid show={false} />);
  rerender(<Grid />);
  vi.stubGlobal('scrollY', 10);
  fireEvent.scroll(window);
  expect(fetchMock).not.toHaveBeenCalled();
  top = -101;
  vi.stubGlobal('scrollY', 200);
  fireEvent.scroll(window);
  expect(fetchMock).toHaveBeenCalledWith('/api/solutions/scrolled', expect.objectContaining({
    body: JSON.stringify({ ids: ['a'] }),
  }));
  await afterScrolledWrites();
});
