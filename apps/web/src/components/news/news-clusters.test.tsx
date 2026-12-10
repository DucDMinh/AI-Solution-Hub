import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { NewsClusterDTO, NewsDealDTO } from '@aih/contracts';
import { refreshResources } from '@/lib/use-resource';
import { NewsClusters } from './news-clusters';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function deal(position: number, group: NewsDealDTO['group'], extra: Partial<NewsDealDTO> = {}): NewsDealDTO {
  return {
    position,
    updatedOn: '2026-12-10',
    group,
    provider: `NCC ${position}`,
    name: `Deal ${position}`,
    originalPrice: '$10.00',
    dealPrice: '$5.00',
    saving: '50.0%',
    howTo: 'Nhập mã',
    conditions: 'Đến 31/12',
    linkLabel: 'Xem deal',
    linkUrl: 'https://example.com/deal',
    ...extra,
  };
}

function cluster(code: string, updatedOn: string, deals: NewsDealDTO[], extra: Partial<NewsClusterDTO> = {}): NewsClusterDTO {
  return {
    code,
    updatedOn,
    title: `Tiêu đề ${code}`,
    imageSummary: 'Tóm tắt ảnh',
    chatSummary: 'Tóm tắt chat',
    digest: 'Dòng 1\nXem https://example.com/a.\nDòng 3',
    deals,
    ...extra,
  };
}

const page = (data: NewsClusterDTO[], total: number, extra: Record<string, unknown> = {}) => ({
  data,
  pagination: { page: 1, pageSize: 5, total, totalPages: Math.max(1, Math.ceil(total / 5)) },
  lastSyncedAt: '2026-12-07T18:05:00.000Z',
  ...extra,
});

const twoClusters = page(
  [
    cluster('Cum tin #2', '2026-12-12', [deal(1, 'image'), deal(2, 'chat'), deal(3, 'image')]),
    cluster('Cum tin #1', '2026-12-10', [deal(4, 'image')]),
  ],
  2,
);

function stubFetch(response: unknown) {
  const fetchMock = vi.fn(async () => json(response));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const requestedUrls = (fetchMock: { mock: { calls: unknown[][] } }) => fetchMock.mock.calls.map((call) => String(call[0]));

describe('NewsClusters: danh sách và trạng thái', () => {
  it('gọi đúng endpoint phân trang 5 cụm và giữ thứ tự mới nhất của API; cụm đầu mở, cụm khác thu gọn', async () => {
    const fetchMock = stubFetch(twoClusters);
    const { container } = render(<NewsClusters />);
    expect(await screen.findByText('Tiêu đề Cum tin #2')).toBeTruthy();
    expect(requestedUrls(fetchMock)[0]).toBe('/api/news/clusters?page=1&pageSize=5');
    const details = Array.from(container.querySelectorAll('details'));
    expect(details.map((item) => item.open)).toEqual([true, false]);
    expect(screen.getByText('12/12/2026')).toBeTruthy();
    expect(screen.getByText('10/12/2026')).toBeTruthy();
  });

  it('đang tải: vùng aria-busy có nhãn Cụm tin', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));
    render(<NewsClusters />);
    expect(screen.getByLabelText('Cụm tin').getAttribute('aria-busy')).toBe('true');
  });

  it('lỗi API: báo lỗi và Thử lại tải được', async () => {
    let fail = true;
    vi.stubGlobal('fetch', vi.fn(async () => (fail ? json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500) : json(twoClusters))));
    render(<NewsClusters />);
    expect(await screen.findByText('Không tải được Cụm tin.')).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Tiêu đề Cum tin #2')).toBeTruthy();
  });

  it('API trả 0 cụm (chưa từng đồng bộ): trạng thái rỗng, không có chú thích đồng bộ', async () => {
    stubFetch(page([], 0, { lastSyncedAt: null }));
    render(<NewsClusters />);
    expect(await screen.findByText('Chưa có dữ liệu Cụm tin. Dữ liệu sẽ tự cập nhật theo lịch đồng bộ.')).toBeTruthy();
    expect(screen.queryByText(/Đồng bộ lần cuối/)).toBeNull();
  });

  it('trang vượt quá (data rỗng, total > 0) không báo là chưa đồng bộ và có nút về trang đầu', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) =>
      json(String(input).includes('page=2') ? page([], 7) : page([cluster('Cum tin #2', '2026-12-12', [])], 7)),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #2');
    fireEvent.click(screen.getByRole('button', { name: 'Cũ hơn' }));
    expect(await screen.findByText('Không còn cụm tin ở trang này.')).toBeTruthy();
    expect(screen.queryByText(/Chưa có dữ liệu Cụm tin/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Về trang đầu' }));
    expect(await screen.findByText('Tiêu đề Cum tin #2')).toBeTruthy();
    expect(requestedUrls(fetchMock).at(-1)).toBe('/api/news/clusters?page=1&pageSize=5');
  });

  it('chú thích đồng bộ theo lastSyncedAt của cụm tin', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    expect(await screen.findByText('Đồng bộ lần cuối: 08/12/2026 01:05')).toBeTruthy();
  });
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

describe('NewsClusters: lọc và phân trang', () => {
  it('bộ lọc chung: Ảnh (API) chỉ giữ deal nhóm ảnh, số deal ở đầu cụm không đổi', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #2');
    fireEvent.click(screen.getByRole('button', { name: 'Ảnh (API)' }));
    expect(screen.getByRole('button', { name: 'Ảnh (API)' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Deal 1')).toBeTruthy();
    expect(screen.queryByText('Deal 2')).toBeNull();
    expect(screen.getByText('3 deal')).toBeTruthy();
  });

  it('nhóm không có deal trong cụm hiện thông báo', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #1');
    fireEvent.click(screen.getByRole('button', { name: 'Chat & Sub' }));
    expect(screen.getAllByText('Cụm này không có deal thuộc nhóm Chat & Sub.').length).toBe(1);
  });

  it('Cũ hơn gọi trang 2; Mới hơn bị khoá ở trang 1 và quay lại được', async () => {
    const fetchMock = stubFetch(page([cluster('Cum tin #2', '2026-12-12', [])], 7));
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #2');
    const newer = screen.getByRole('button', { name: 'Mới hơn' });
    expect((newer as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cũ hơn' }));
    await screen.findByText('Tiêu đề Cum tin #2');
    expect(requestedUrls(fetchMock).at(-1)).toBe('/api/news/clusters?page=2&pageSize=5');
    fireEvent.click(screen.getByRole('button', { name: 'Mới hơn' }));
    await screen.findByText('Tiêu đề Cum tin #2');
    expect(requestedUrls(fetchMock).at(-1)).toBe('/api/news/clusters?page=1&pageSize=5');
  });

  it('ở trang cuối, Cũ hơn bị khoá', async () => {
    stubFetch(page([cluster('Cum tin #2', '2026-12-12', [])], 5));
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #2');
    expect((screen.getByRole('button', { name: 'Cũ hơn' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('NewsClusters: sửa theo review vòng 1', () => {
  const LONG = 'x'.repeat(70);

  /** Mọi chữ từ Sheet phải nằm trong một khối có `break-words` để không cuộn ngang ở 375px. */
  function expectBreakable(text: string) {
    expect(screen.getByText(text).closest('[class*="break-words"]')).not.toBeNull();
  }

  it('M-1: deal không có URL với nhãn dài liền không tràn: nhãn nằm trong khối break-words', async () => {
    const label = `nhan${LONG}`;
    stubFetch(page([cluster('Cum tin #1', '2026-12-10', [deal(1, 'image', { linkUrl: null, linkLabel: label })])], 1));
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #1');
    expectBreakable(label);
  });

  it('M-1: link không an toàn (chỉ còn chữ) cũng nằm trong khối break-words', async () => {
    const label = `nhan${LONG}`;
    stubFetch(page([cluster('Cum tin #1', '2026-12-10', [deal(1, 'image', { linkUrl: 'javascript:alert(1)', linkLabel: label })])], 1));
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #1');
    expectBreakable(label);
  });

  it('M-1: mọi chữ từ Sheet trong card và deal (mã, tiêu đề, tóm tắt, nhà cung cấp, tên, giá, cách nhận) có ngắt chữ', async () => {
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

  it('m-1: tiêu đề cụm xuống hàng riêng dưới sm (basis-full) và chia phần còn lại từ sm', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    const title = await screen.findByText('Tiêu đề Cum tin #2');
    expect(title.className).toContain('basis-full');
    expect(title.className).toContain('sm:basis-0');
  });

  it('m-5: summary có chevron trang trí (aria-hidden) xoay theo trạng thái mở', async () => {
    stubFetch(twoClusters);
    const { container } = render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #2');
    const details = container.querySelector('details')!;
    expect(details.classList.contains('group')).toBe(true);
    const icon = details.querySelector('summary svg')!;
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.getAttribute('class')).toContain('group-open:rotate-180');
  });

  it('m-6: lỗi ở trang 2 có nút Về trang đầu quay về trang 1', async () => {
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

  it('m-4: tải nền sau đồng bộ không thu lại thẻ đang mở', async () => {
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

  it('m-8: tiêu đề và tóm tắt chứa HTML hiện dạng chữ, không thành thẻ', async () => {
    const html = '<b>Đậm</b> <img src=x onerror="alert(1)">';
    stubFetch(page([cluster('Cum tin #1', '2026-12-10', [], { title: html, imageSummary: '<i>Nghiêng</i>', chatSummary: '<script>x</script>' })], 1));
    const { container } = render(<NewsClusters />);
    expect(await screen.findByText(html)).toBeTruthy();
    expect(screen.getByText('<i>Nghiêng</i>')).toBeTruthy();
    expect(screen.getByText('<script>x</script>')).toBeTruthy();
    expect(container.querySelector('details b, details img, details i, details script')).toBeNull();
  });
});
