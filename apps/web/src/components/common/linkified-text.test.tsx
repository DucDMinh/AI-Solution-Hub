import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { LinkifiedText } from './linkified-text';

afterEach(cleanup);

function renderText(text: string) {
  const { container } = render(<LinkifiedText text={text} />);
  return container;
}

function linkHrefs(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href') ?? '');
}

/** Chữ hiển thị: bỏ phần chữ ẩn `sr-only` (báo "mở tab mới" cho trình đọc màn hình). */
function visibleText(node: HTMLElement): string {
  const copy = node.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('.sr-only').forEach((hidden) => hidden.remove());
  return copy.textContent ?? '';
}

describe('LinkifiedText', () => {
  it('chữ có <script> và <img onerror> hiện nguyên văn, không tạo phần tử HTML', () => {
    const text = 'Xem <script>alert(1)</script> và <img src=x onerror="alert(2)">';
    const container = renderText(text);
    expect(visibleText(container)).toBe(text);
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelectorAll('a')).toHaveLength(0);
  });

  it('URL viết thẳng thành link có target và rel đúng', () => {
    const container = renderText('Nguồn https://example.com/pricing');
    const link = container.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://example.com/pricing');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('nhận HTTPS:// viết hoa', () => {
    const container = renderText('Xem HTTPS://EXAMPLE.com/a');
    expect(linkHrefs(container)).toEqual(['HTTPS://EXAMPLE.com/a']);
  });

  it('không nuốt dấu câu cuối . , ; : ! ? nhưng giữ lại trong chữ', () => {
    const container = renderText('Xem https://example.com/a.');
    expect(linkHrefs(container)).toEqual(['https://example.com/a']);
    expect(visibleText(container)).toBe('Xem https://example.com/a.');
  });

  it.each([',', ';', ':', '!', '?'])('cắt dấu %s cuối URL', (mark) => {
    const container = renderText(`https://example.com/x${mark}`);
    expect(linkHrefs(container)).toEqual(['https://example.com/x']);
    expect(visibleText(container)).toBe(`https://example.com/x${mark}`);
  });

  it('bỏ ) hoặc ] thừa cuối URL khi không có cặp', () => {
    const container = renderText('(xem https://example.com/a)');
    expect(linkHrefs(container)).toEqual(['https://example.com/a']);
    expect(visibleText(container)).toBe('(xem https://example.com/a)');
  });

  it('giữ ) cuối khi URL có cặp ( ) bên trong', () => {
    const container = renderText('https://en.wikipedia.org/wiki/Foo_(bar)');
    expect(linkHrefs(container)).toEqual(['https://en.wikipedia.org/wiki/Foo_(bar)']);
  });

  it('bỏ ] thừa cuối URL khi không có cặp [', () => {
    const container = renderText('[https://example.com/a]');
    expect(linkHrefs(container)).toEqual(['https://example.com/a']);
  });

  it('hai URL cách bằng " | " thành hai link, dấu " | " giữ nguyên', () => {
    const container = renderText('https://a.example.com/x | https://b.example.com/y');
    expect(linkHrefs(container)).toEqual(['https://a.example.com/x', 'https://b.example.com/y']);
    expect(visibleText(container)).toBe('https://a.example.com/x | https://b.example.com/y');
  });

  it('URL dính liền dấu | vẫn tách thành hai link', () => {
    const container = renderText('https://a.example.com/x|https://b.example.com/y');
    expect(linkHrefs(container)).toEqual(['https://a.example.com/x', 'https://b.example.com/y']);
  });

  it('nháy đơn nằm giữa URL (O\'Brien) không cắt URL', () => {
    const container = renderText("Trang https://en.wikipedia.org/wiki/O'Brien");
    expect(linkHrefs(container)).toEqual(["https://en.wikipedia.org/wiki/O'Brien"]);
    expect(visibleText(container)).toBe("Trang https://en.wikipedia.org/wiki/O'Brien");
  });

  it('nháy đơn ở cuối URL bị bỏ khỏi link nhưng vẫn là chữ', () => {
    const container = renderText("Xem 'https://example.com/a'");
    expect(linkHrefs(container)).toEqual(['https://example.com/a']);
    expect(visibleText(container)).toBe("Xem 'https://example.com/a'");
  });

  it('tên truy cập của link báo mở tab mới', () => {
    render(<LinkifiedText text="https://example.com/a" />);
    expect(screen.getByRole('link', { name: /https:\/\/example\.com\/a.*\(mở tab mới\)/ })).toBeTruthy();
  });

  it('giữ xuống dòng và có class whitespace-pre-wrap', () => {
    const text = 'Dòng một\nhttps://example.com/a\nDòng ba';
    const container = renderText(text);
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain('whitespace-pre-wrap');
    expect(visibleText(wrapper)).toBe(text);
    expect(linkHrefs(container)).toEqual(['https://example.com/a']);
  });

  it('giao thức không phải http(s) không thành link', () => {
    const container = renderText('javascript:alert(1) data:text/html,x //host.example.com');
    expect(container.querySelectorAll('a')).toHaveLength(0);
  });

  it('https:noi-bo không thành link', () => {
    const container = renderText('https:noi-bo');
    expect(container.querySelectorAll('a')).toHaveLength(0);
  });
});
