import * as React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LibraryPagination } from './library-pagination';

afterEach(() => {
  cleanup();
});

function renderPagination(overrides: Partial<React.ComponentProps<typeof LibraryPagination>> = {}) {
  const onChange = vi.fn();
  const onPageSizeChange = vi.fn();
  render(
    <LibraryPagination
      page={2}
      total={50}
      totalPages={5}
      pageSize={10}
      onChange={onChange}
      onPageSizeChange={onPageSizeChange}
      {...overrides}
    />,
  );
  return {
    nav: screen.getByRole('navigation', { name: 'Phân trang' }),
    prev: screen.getByRole<HTMLButtonElement>('button', { name: 'Trang trước' }),
    next: screen.getByRole<HTMLButtonElement>('button', { name: 'Trang sau' }),
    onChange,
    onPageSizeChange,
  };
}

describe('LibraryPagination', () => {
  it('Trước đứng đầu và Sau đứng cuối trong nav, trang và số bài/trang ở giữa theo thứ tự DOM', () => {
    const { nav, prev, next } = renderPagination();
    expect(nav.firstElementChild).toBe(prev);
    expect(nav.lastElementChild).toBe(next);
    expect(nav.contains(screen.getByText('Trang 2/5'))).toBe(true);
    expect(nav.contains(screen.getByText('Số bài/trang'))).toBe(true);
  });

  it('dưới sm: lưới 3 cột, Sau ở cột 3 hàng 1; từ sm trở lên giữ flex như bố cục cũ', () => {
    const { nav, next } = renderPagination();
    expect(nav.className).toContain('grid-cols-[auto_1fr_auto]');
    const tokens = (el: Element) => el.className.split(/\s+/);
    expect(tokens(nav)).toContain('grid');
    expect(tokens(nav)).toContain('sm:flex');
    expect(tokens(nav)).toContain('sm:justify-between');
    // Nhóm giữa: dưới sm là `contents` (con thành ô lưới), từ sm trả lại flex.
    const group = screen.getByText('Trang 2/5').parentElement as HTMLElement;
    expect(tokens(group)).toContain('contents');
    expect(tokens(group)).toContain('sm:flex');
    expect(next.className).toContain('col-start-3');
    expect(next.className).toContain('row-start-1');
  });

  it('ô Số bài/trang chiếm cả hàng dưới sm và căn giữa', () => {
    renderPagination();
    const sizeBlock = screen.getByText('Số bài/trang').parentElement;
    expect(sizeBlock?.className).toContain('col-span-3');
    expect(sizeBlock?.className).toContain('justify-center');
    expect(sizeBlock?.className).toContain('sm:justify-start');
  });

  it('"Trang n/N" có aria-live polite', () => {
    renderPagination();
    expect(screen.getByText('Trang 2/5').getAttribute('aria-live')).toBe('polite');
  });

  it('nút Trước và Sau có kích thước chạm tối thiểu 44px', () => {
    const { prev, next } = renderPagination();
    expect(prev.className).toContain('min-h-11');
    expect(next.className).toContain('min-h-11');
  });

  it('trang đầu: Trước bị disable; trang cuối: Sau bị disable', () => {
    const first = renderPagination({ page: 1 });
    expect(first.prev.disabled).toBe(true);
    expect(first.next.disabled).toBe(false);
    cleanup();
    const last = renderPagination({ page: 5 });
    expect(last.prev.disabled).toBe(false);
    expect(last.next.disabled).toBe(true);
  });

  it('loading: cả hai nút disable', () => {
    const { prev, next } = renderPagination({ loading: true });
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(true);
  });

  it('bấm Trước/Sau gọi onChange với trang kế cận', () => {
    const { prev, next, onChange } = renderPagination();
    fireEvent.click(prev);
    expect(onChange).toHaveBeenLastCalledWith(1);
    fireEvent.click(next);
    expect(onChange).toHaveBeenLastCalledWith(3);
  });

  it('chọn số bài/trang gọi onPageSizeChange với số đã chọn', () => {
    const { onPageSizeChange } = renderPagination();
    fireEvent.click(screen.getByRole('combobox', { name: 'Số bài/trang' }));
    fireEvent.click(screen.getByRole('option', { name: '20' }));
    expect(onPageSizeChange).toHaveBeenCalledWith(20);
  });

  it('không có kết quả thì không render gì', () => {
    render(
      <LibraryPagination page={1} total={0} totalPages={0} pageSize={10} onChange={vi.fn()} onPageSizeChange={vi.fn()} />,
    );
    expect(screen.queryByRole('navigation', { name: 'Phân trang' })).toBeNull();
  });
});
