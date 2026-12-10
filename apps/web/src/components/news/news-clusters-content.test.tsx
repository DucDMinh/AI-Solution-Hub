import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { refreshResources } from '@/lib/use-resource';
import { NewsClusters } from './news-clusters';
import { cluster, deal, json, page, requestedUrls, stubFetch, twoClusters } from './news-clusters-fixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('NewsClusters: nội dung cụm', () => {
  it('bài tổng hợp giữ xuống dòng và URL http(s) trong chữ thành link an toàn', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #2');
    const link = screen.getAllByRole('link', { name: /https:\/\/example\.com\/a/ })[0]!;
    expect(link.getAttribute('href')).toBe('https://example.com/a');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    const digest = link.closest('.whitespace-pre-wrap');
    expect(digest).toBeTruthy();
    expect(digest?.textContent).toContain('Dòng 1\nXem');
  });

  it('link trong bài tổng hợp và link deal đạt vùng chạm 44px dưới lg', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #2');
    const digestLink = screen.getAllByRole('link', { name: /https:\/\/example\.com\/a/ })[0]!;
    expect(digestLink.closest('[class*="max-lg:[&_a]:min-h-11"]')).toBeTruthy();
    const dealLink = screen.getAllByRole('link', { name: /Xem deal/ })[0]!;
    expect(dealLink.className).toContain('max-lg:min-h-11');
    expect(dealLink.className).toContain('max-lg:min-w-11');
  });

  it('mỗi cụm hiện số deal thực nhập và tóm tắt Ảnh / Chat & Sub', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #2');
    expect(screen.getByText('3 deal')).toBeTruthy();
    expect(screen.getByText('1 deal')).toBeTruthy();
    expect(screen.getAllByText('Tóm tắt ảnh').length).toBe(2);
    expect(screen.getAllByText('Tóm tắt chat').length).toBe(2);
  });

  it('deal: ô trống hiện —, giá giữ chữ sheet, link không an toàn chỉ là chữ', async () => {
    const data = page([cluster('Cum tin #1', '2026-12-10', [deal(1, 'chat', { howTo: '', originalPrice: 'N/A', linkUrl: 'javascript:alert(1)' })])], 1);
    stubFetch(data);
    const { container } = render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #1');
    const item = container.querySelector('details li')!;
    expect(within(item as HTMLElement).getByText('N/A')).toBeTruthy();
    expect(within(item as HTMLElement).getByText('Xem deal')).toBeTruthy();
    expect(within(item as HTMLElement).queryByRole('link')).toBeNull();
    expect(within(item as HTMLElement).getAllByText('—').length).toBeGreaterThan(0);
  });
});

describe('NewsClusters: độ bền hiển thị và tải lại', () => {
  const LONG = 'x'.repeat(70);

  /** Mọi chữ từ Sheet phải nằm trong một khối có `break-words` để không cuộn ngang ở 375px. */
  function expectBreakable(text: string) {
    expect(screen.getByText(text).closest('[class*="break-words"]')).not.toBeNull();
  }

  it('deal không có URL với nhãn dài liền không tràn: nhãn nằm trong khối break-words', async () => {
    const label = `nhan${LONG}`;
    stubFetch(page([cluster('Cum tin #1', '2026-12-10', [deal(1, 'image', { linkUrl: null, linkLabel: label })])], 1));
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #1');
    expectBreakable(label);
  });

  it('link không an toàn (chỉ còn chữ) cũng nằm trong khối break-words', async () => {
    const label = `nhan${LONG}`;
    stubFetch(page([cluster('Cum tin #1', '2026-12-10', [deal(1, 'image', { linkUrl: 'javascript:alert(1)', linkLabel: label })])], 1));
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #1');
    expectBreakable(label);
  });

  it('mọi chữ từ Sheet trong card và deal (mã, tiêu đề, tóm tắt, nhà cung cấp, tên, giá, cách nhận) có ngắt chữ', async () => {
    const texts = {
      code: `Cum${LONG}`,
      title: `tieu${LONG}`,
      imageSummary: `anh${LONG}`,
      chatSummary: `chat${LONG}`,
      provider: `ncc${LONG}`,
      name: `ten${LONG}`,
      price: `$${LONG}`,
      howTo: `cach${LONG}`,
    };
    const item = deal(1, 'chat', { provider: texts.provider, name: texts.name, originalPrice: texts.price, howTo: texts.howTo });
    stubFetch(page([cluster(texts.code, '2026-12-10', [item], { title: texts.title, imageSummary: texts.imageSummary, chatSummary: texts.chatSummary })], 1));
    render(<NewsClusters />);
    await screen.findByText(texts.title);
    Object.values(texts).forEach((text) => expectBreakable(text));
  });

  it('tiêu đề cụm xuống hàng riêng dưới sm (order-last, basis-full) và chia phần còn lại từ sm', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    const title = await screen.findByText('Tiêu đề Cum tin #2');
    expect(title.className).toContain('order-last');
    expect(title.className).toContain('sm:order-none');
    expect(title.className).toContain('basis-full');
    expect(title.className).toContain('sm:basis-0');
  });

  it('summary có chevron trang trí (aria-hidden) xoay theo trạng thái mở', async () => {
    stubFetch(twoClusters);
    const { container } = render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #2');
    const details = container.querySelector('details')!;
    expect(details.classList.contains('group')).toBe(true);
    const icon = details.querySelector('summary svg')!;
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.getAttribute('class')).toContain('group-open:rotate-180');
  });

  it('lỗi ở trang 2 có nút Về trang đầu quay về trang 1', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) =>
      String(input).includes('page=2') ? json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500) : json(page([cluster('Cum tin #2', '2026-12-12', [])], 7)),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #2');
    fireEvent.click(screen.getByRole('button', { name: 'Cũ hơn' }));
    expect(await screen.findByText('Không tải được Cụm tin.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Về trang đầu' }));
    expect(await screen.findByText('Tiêu đề Cum tin #2')).toBeTruthy();
    expect(requestedUrls(fetchMock).at(-1)).toBe('/api/news/clusters?page=1&pageSize=5');
  });

  it('tải nền sau đồng bộ không thu lại thẻ đang mở', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', vi.fn(async () => {
      calls += 1;
      const first = page([cluster('Cum tin #1', '2026-12-10', [])], 1);
      const refreshed = page([cluster('Cum tin #2', '2026-12-12', []), cluster('Cum tin #1', '2026-12-10', [])], 2);
      return json(calls === 1 ? first : refreshed);
    }));
    const { container } = render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #1');
    act(() => refreshResources());
    expect(await screen.findByText('Tiêu đề Cum tin #2')).toBeTruthy();
    const openStates = Array.from(container.querySelectorAll('details')).map((item) => item.open);
    expect(openStates).toEqual([true, true]);
  });

  it('tiêu đề và tóm tắt chứa HTML hiện dạng chữ, không thành thẻ', async () => {
    const html = '<b>Đậm</b> <img src=x onerror="alert(1)">';
    stubFetch(page([cluster('Cum tin #1', '2026-12-10', [], { title: html, imageSummary: '<i>Nghiêng</i>', chatSummary: '<script>x</script>' })], 1));
    const { container } = render(<NewsClusters />);
    expect(await screen.findByText(html)).toBeTruthy();
    expect(screen.getByText('<i>Nghiêng</i>')).toBeTruthy();
    expect(screen.getByText('<script>x</script>')).toBeTruthy();
    expect(container.querySelector('details b, details img, details i, details script')).toBeNull();
  });
});
