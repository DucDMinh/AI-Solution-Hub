import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SearchBox } from './search-box';

afterEach(cleanup);

function renderBox() {
  render(<SearchBox value="" onSearch={() => {}} />);
  return { input: screen.getByRole('searchbox', { name: 'Tìm giải pháp' }), kbd: document.querySelector('kbd') as HTMLElement };
}

describe('SearchBox · nhãn phím tắt và đệm phải', () => {
  it('nhãn Ctrl + K ẩn dưới lg, chỉ hiện từ lg; vẫn aria-hidden', () => {
    const { kbd } = renderBox();
    expect(kbd.classList.contains('hidden')).toBe(true);
    expect(kbd.classList.contains('lg:grid')).toBe(true);
    expect(kbd.classList.contains('grid')).toBe(false);
    expect(kbd.getAttribute('aria-hidden')).toBe('true');
  });

  it('đệm phải của ô nhập chỉ chừa chỗ cho nhãn từ lg; dưới lg để placeholder đủ chỗ', () => {
    const { input } = renderBox();
    expect(input.classList.contains('pr-20')).toBe(false);
    expect(input.classList.contains('lg:pr-20')).toBe(true);
  });
});

describe('SearchBox · phím tắt focus ô tìm', () => {
  it('Ctrl+K và / đưa focus vào ô tìm khi không gõ ở đâu', () => {
    const { input } = renderBox();
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    expect(document.activeElement).toBe(input);
    input.blur();
    fireEvent.keyDown(document.body, { key: '/' });
    expect(document.activeElement).toBe(input);
  });

  it('/ đang gõ ở ô khác không cướp focus', () => {
    const { input } = renderBox();
    const other = document.body.appendChild(document.createElement('input'));
    other.focus();
    fireEvent.keyDown(other, { key: '/' });
    expect(document.activeElement).toBe(other);
    expect(document.activeElement).not.toBe(input);
    other.remove();
  });
});
