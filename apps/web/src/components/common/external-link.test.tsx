import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ExternalLink } from './external-link';

afterEach(cleanup);

describe('ExternalLink', () => {
  it('URL an toàn: là <a> mở tab mới, rel an toàn, tên truy cập báo mở tab mới', () => {
    render(<ExternalLink href="https://example.com/a">Nguồn A</ExternalLink>);
    const link = screen.getByRole('link', { name: /Nguồn A.*\(mở tab mới\)/ });
    expect(link.getAttribute('href')).toBe('https://example.com/a');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('className truyền vào được gộp với class mặc định, không thay thế', () => {
    render(<ExternalLink href="https://example.com/a" className="max-lg:min-h-11">Nguồn A</ExternalLink>);
    const link = screen.getByRole('link', { name: /Nguồn A.*\(mở tab mới\)/ });
    expect(link.className).toContain('max-lg:min-h-11');
    expect(link.className).toContain('underline');
    expect(link.className).toContain('underline-offset-2');
  });

  it('class mặc định ngắt chữ bằng overflow-wrap:anywhere, không dùng break-all', () => {
    render(<ExternalLink href="https://example.com/a">Nguồn A</ExternalLink>);
    const link = screen.getByRole('link', { name: /Nguồn A.*\(mở tab mới\)/ });
    expect(link.className).toContain('[overflow-wrap:anywhere]');
    expect(link.className).not.toContain('break-all');
  });

  it('link là khối định vị (relative) để chữ sr-only không tràn ra ngoài trang', () => {
    render(<ExternalLink href="https://example.com/a">Nguồn A</ExternalLink>);
    const link = screen.getByRole('link', { name: /Nguồn A.*\(mở tab mới\)/ });
    expect(link.className).toContain('relative');
  });

  it('chữ ẩn báo mở tab mới dùng sr-only và select-none', () => {
    render(<ExternalLink href="https://example.com/a">Nguồn A</ExternalLink>);
    const link = screen.getByRole('link', { name: /Nguồn A.*\(mở tab mới\)/ });
    const hidden = link.querySelector('.sr-only');
    expect(hidden?.className).toContain('sr-only');
    expect(hidden?.className).toContain('select-none');
  });

  it('URL không an toàn: không có link, chỉ hiện chữ', () => {
    const { container } = render(<ExternalLink href="javascript:alert(1)">Nguồn A</ExternalLink>);
    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).toBe('Nguồn A');
  });
});
