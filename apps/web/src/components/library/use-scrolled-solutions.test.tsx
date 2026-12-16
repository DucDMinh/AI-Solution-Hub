import * as React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { afterScrolledWrites } from '@/lib/scrolled-solutions';
import { useScrolledSolutions } from './use-scrolled-solutions';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Grid({ show = true }: { show?: boolean }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const { hasError, retry } = useScrolledSolutions(ref, true, null, 'grid');
  return (
    <div ref={ref}>
      {show && <div data-scroll-solution="a" />}
      <div data-scroll-solution="b" />
      {hasError && <button onClick={retry}>Thử lại</button>}
    </div>
  );
}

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
