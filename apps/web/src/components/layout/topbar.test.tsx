import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Topbar } from './topbar';
import { SearchBox } from '../library/search-box';

afterEach(cleanup);

/** jsdom không có layout: test khoá cấu trúc class (đo thật ở trình duyệt, xem task CR-077). */
function renderTopbar() {
  return render(
    <Topbar
      search={<SearchBox value="" live={false} onSearch={vi.fn()} />}
      menuOpen={false}
      onMenu={vi.fn()}
      menuRef={React.createRef<HTMLButtonElement>()}
      navOpen={false}
      onToggleNav={vi.fn()}
      navToggleRef={React.createRef<HTMLButtonElement>()}
    >
      <div data-testid="sync" />
    </Topbar>,
  );
}

const searchSlot = () => screen.getByRole('search').parentElement as HTMLElement;

describe('Topbar: một hàng dưới lg (CR-077)', () => {
  it('ô tìm không còn xuống hàng riêng: không order-last, không basis-full, giãn lấp phần còn lại', () => {
    renderTopbar();
    const slot = searchSlot();
    expect(slot.className).not.toMatch(/(^|\s)order-last(\s|$)/);
    expect(slot.className).not.toMatch(/(^|\s)basis-full(\s|$)/);
    expect(slot.classList.contains('flex-1')).toBe(true);
    expect(slot.classList.contains('min-w-0')).toBe(true);
  });

  it('header không bọc xuống hàng dưới lg (chỉ cho wrap từ lg)', () => {
    renderTopbar();
    const header = screen.getByRole('banner');
    expect(header.classList.contains('flex-wrap')).toBe(false);
    expect(header.classList.contains('lg:flex-wrap')).toBe(true);
    expect(header.classList.contains('min-h-[70px]')).toBe(true);
  });

  it('từ lg giữ nguyên: ô tìm tối đa 503px, basis tự động', () => {
    renderTopbar();
    const slot = searchSlot();
    expect(slot.classList.contains('lg:max-w-[503px]')).toBe(true);
    expect(slot.classList.contains('lg:basis-auto')).toBe(true);
  });

  it('input ô tìm cắt placeholder bằng dấu … khi hết chỗ, font 16px (text-base) để iOS không tự phóng to', () => {
    renderTopbar();
    const input = screen.getByRole('searchbox', { name: 'Tìm giải pháp' });
    expect(input.classList.contains('text-ellipsis')).toBe(true);
    expect(input.classList.contains('text-base')).toBe(true);
    expect(input.classList.contains('min-h-11')).toBe(true);
  });

  it('thứ tự DOM/Tab: nút "Mở điều hướng" → "Thanh điều hướng" → ô tìm → khu đồng bộ', () => {
    renderTopbar();
    const menu = screen.getByRole('button', { name: 'Mở điều hướng' });
    const toggle = screen.getByRole('button', { name: 'Thanh điều hướng' });
    const input = screen.getByRole('searchbox', { name: 'Tìm giải pháp' });
    const sync = screen.getByTestId('sync');
    const follows = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(menu, toggle)).toBe(true);
    expect(follows(toggle, input)).toBe(true);
    expect(follows(input, sync)).toBe(true);
    expect(menu.getAttribute('aria-controls')).toBe('sidebar');
  });

  it('phím tắt Ctrl+K và "/" vẫn đưa focus vào ô tìm', () => {
    renderTopbar();
    const input = screen.getByRole('searchbox', { name: 'Tìm giải pháp' });
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    expect(document.activeElement).toBe(input);
    (input as HTMLInputElement).blur();
    fireEvent.keyDown(document.body, { key: '/' });
    expect(document.activeElement).toBe(input);
  });
});
