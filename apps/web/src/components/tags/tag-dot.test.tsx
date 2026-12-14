import * as React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TagDot } from './tag-dot';

afterEach(() => {
  cleanup();
});

describe('TagDot', () => {
  it('không render gì khi thẻ chưa có màu', () => {
    const { container } = render(<TagDot color={null} />);
    expect(container.innerHTML).toBe('');
  });

  it('là chấm trang trí ẩn khỏi accessibility tree và tô đúng màu thẻ', () => {
    const { container } = render(<TagDot color="#3b82f6" />);
    const dot = container.firstElementChild as HTMLElement;
    expect(dot.getAttribute('aria-hidden')).toBe('true');
    expect(dot.style.backgroundColor).toBe('rgb(59, 130, 246)');
    expect(dot.className).toContain('rounded-full');
  });

  it('kiểu swatch vuông dùng cho bảng Quản lý thẻ', () => {
    const { container } = render(<TagDot color="#3b82f6" swatch />);
    const dot = container.firstElementChild as HTMLElement;
    expect(dot.className).toContain('size-3');
    expect(dot.className).toContain('rounded-sm');
    expect(dot.className).not.toContain('rounded-full');
  });
});
