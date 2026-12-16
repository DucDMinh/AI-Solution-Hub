import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LibraryToolbar } from './library-toolbar';

afterEach(() => {
  cleanup();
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
