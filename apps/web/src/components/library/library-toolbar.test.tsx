import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LibraryToolbar } from './library-toolbar';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('LibraryToolbar tìm kiếm (CR-068)', () => {
  function toolbar(search: string, onSearch: (value: string) => void) {
    return <LibraryToolbar search={search} sort="newest" view="grid" onSearch={onSearch} onSort={vi.fn()} onView={vi.fn()} />;
  }

  it('không có topbar thì tìm tại chỗ, debounce 300 ms và xoá từ khóa', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const { rerender } = render(toolbar('', onSearch));
    const input = screen.getByRole('searchbox');
    expect(screen.getAllByRole('searchbox')).toEqual([input]);
    fireEvent.change(input, { target: { value: 'camera' } });
    act(() => vi.advanceTimersByTime(299));
    expect(onSearch).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onSearch).toHaveBeenLastCalledWith('camera');
    rerender(toolbar('camera', onSearch));
    fireEvent.change(input, { target: { value: '' } });
    act(() => vi.advanceTimersByTime(300));
    expect(onSearch).toHaveBeenLastCalledWith('');
  });

  it('Enter áp dụng ngay và đổi từ khóa URL cập nhật lại ô tìm', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const { rerender } = render(toolbar('Huế', onSearch));
    const input = screen.getByRole('searchbox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'camera' } });
    fireEvent.submit(input.closest('form')!);
    expect(onSearch).toHaveBeenCalledWith('camera');
    rerender(toolbar('đèn', onSearch));
    expect(input.value).toBe('đèn');
  });
});

function renderToolbar(readScope: 'true' | 'false' | undefined, onSort = vi.fn()) {
  render(
    <LibraryToolbar
      search=""
      sort="newest"
      view="grid"
      readScope={readScope}
      onSearch={vi.fn()}
      onSort={onSort}
      onView={vi.fn()}
    />,
  );
  return onSort;
}

describe('LibraryToolbar nhãn sắp xếp (CR-061)', () => {
  it('ở Đã đọc hiện Đọc gần nhất / Đọc cũ nhất và vẫn gửi giá trị sort cũ', () => {
    const onSort = renderToolbar('true');
    expect(screen.getByRole('combobox', { name: 'Sắp xếp' }).textContent).toBe('Đọc gần nhất');

    fireEvent.click(screen.getByRole('combobox', { name: 'Sắp xếp' }));
    fireEvent.click(screen.getByRole('option', { name: 'Đọc cũ nhất' }));
    expect(onSort).toHaveBeenCalledWith('oldest');
  });

  it.each(['false', undefined] as const)('ngoài Đã đọc (readScope %s) giữ Mới nhất / Cũ nhất', (readScope) => {
    renderToolbar(readScope);
    expect(screen.getByRole('combobox', { name: 'Sắp xếp' }).textContent).toBe('Mới nhất');

    fireEvent.click(screen.getByRole('combobox', { name: 'Sắp xếp' }));
    expect(screen.getByRole('option', { name: 'Cũ nhất' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /^Đọc / })).toBeNull();
  });
});
