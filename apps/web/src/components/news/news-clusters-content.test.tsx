import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { refreshResources } from '@/lib/use-resource';
import { NewsClusters as NewsClustersPanel } from './news-clusters';
import { cluster, deal, json, page, requestedUrls, stubFetch, twoClusters } from './news-clusters-fixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function NewsClusters() {
  return <NewsClustersPanel onViewDeal={() => undefined} />;
}

/** Panel cụm đang chọn (`section` có aria-label theo mã cụm). */
const panel = (code: string) => screen.getByRole('region', { name: `Cụm tin ${code}` });

describe('NewsClusters: nội dung panel cụm', () => {
  it('bài tổng hợp giữ xuống dòng và URL http(s) trong chữ thành link an toàn', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    const link = within(panel('Cum tin #2')).getByRole('link', { name: /https:\/\/example\.com\/a/ });
    expect(link.getAttribute('href')).toBe('https://example.com/a');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    const digest = link.closest('.whitespace-pre-wrap');
    expect(digest).toBeTruthy();
    expect(digest?.textContent).toContain('Dòng 1\nXem');
    expect(within(panel('Cum tin #2')).getAllByRole('heading', { name: 'Bài tổng hợp chi tiết' })).toHaveLength(1);
  });

  it('bài tổng hợp nằm ngay dưới hai khối tóm tắt', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    const digestSection = within(panel('Cum tin #2')).getByRole('heading', { name: 'Bài tổng hợp chi tiết' }).closest('section')!;
    const summaries = digestSection.previousElementSibling!;
    expect(summaries.textContent).toContain('Tóm tắt Ảnh (API) · 2 deal');
    expect(summaries.textContent).toContain('Tóm tắt Chat & Sub · 1 deal');
  });

  it('link trong bài tổng hợp đạt vùng chạm 44px dưới lg', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    const digestLink = within(panel('Cum tin #2')).getByRole('link', { name: /https:\/\/example\.com\/a/ });
    expect(digestLink.closest('[class*="max-lg:[&_a]:min-h-11"]')).toBeTruthy();
  });

  it('header panel có mã, ngày, tiêu đề và tổng deal của cụm', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    const panelEl = await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    expect(within(panelEl).getByText('Cum tin #2')).toBeTruthy();
    expect(within(panelEl).getByText('12/12/2026')).toBeTruthy();
    expect(within(panelEl).getByRole('heading', { level: 2, name: 'Tiêu đề Cum tin #2' })).toBeTruthy();
    expect(within(panelEl).getByText('3 deal')).toBeTruthy();
  });

  it('panel có hai nhóm heading + số deal; mỗi deal một card đủ trường', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    const panelEl = await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    expect(within(panelEl).getByRole('heading', { name: 'Mô hình ảnh (API) (2 deal)' })).toBeTruthy();
    expect(within(panelEl).getByRole('heading', { name: 'Mô hình Chat & gói thuê bao (1 deal)' })).toBeTruthy();
    const cards = within(panelEl).getAllByRole('listitem');
    expect(cards).toHaveLength(3);
    const dealCard = (name: string) => cards.find((card) => within(card).queryByText(name))!;
    const imageDeal = dealCard('Deal 1');
    expect(within(imageDeal).getByText('NCC 1')).toBeTruthy();
    expect(within(imageDeal).getByText('$10.00')).toBeTruthy();
    expect(within(imageDeal).getByText('$5.00')).toBeTruthy();
    expect(within(imageDeal).getByText('Tiết kiệm 50.0%')).toBeTruthy();
    expect(within(imageDeal).getByText('Nhập mã')).toBeTruthy();
    expect(within(imageDeal).getByText('Đến 31/12')).toBeTruthy();
    expect(within(imageDeal).getByRole('link', { name: /Xem deal/ })).toBeTruthy();
    expect(within(imageDeal).getByRole('button', { name: 'Xem deal' })).toBeTruthy();
  });

  it('badge saving variant info hiển thị đúng saving của từng card', async () => {
    stubFetch(page([cluster('Cum tin #1', '2026-12-10', [
      deal(1, 'image', { saving: '25.5%' }),
      deal(2, 'chat', { saving: '40%' }),
    ])], 1));
    render(<NewsClusters />);
    const panelEl = await screen.findByRole('region', { name: 'Cụm tin Cum tin #1' });
    const cards = within(panelEl).getAllByRole('listitem');
    const dealCard = (name: string) => cards.find((card) => within(card).queryByText(name))!;
    const savingBadge = within(dealCard('Deal 1')).getByText('25.5%');
    expect(savingBadge.className).toContain('info-bg');
    expect(within(dealCard('Deal 2')).getByText('40%')).toBeTruthy();
    expect(within(dealCard('Deal 1')).queryByText('40%')).toBeNull();
    expect(within(dealCard('Deal 1')).getByText('Tiết kiệm 25.5%')).toBeTruthy();
    expect(within(dealCard('Deal 2')).getByText('Tiết kiệm 40%')).toBeTruthy();
  });

  it('(iv) heading hai nhóm luôn hiện cả khi nhóm có 0 deal', async () => {
    stubFetch(page([
      cluster('Cum tin #1', '2026-12-10', [deal(1, 'image')]),
      cluster('Cum tin #0', '2026-12-09', []),
    ], 2));
    render(<NewsClusters />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #1' });
    const panelOf1 = panel('Cum tin #1');
    expect(within(panelOf1).getByRole('heading', { name: 'Mô hình ảnh (API) (1 deal)' })).toBeTruthy();
    expect(within(panelOf1).getByRole('heading', { name: 'Mô hình Chat & gói thuê bao (0 deal)' })).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: /Tiêu đề Cum tin #0/ })[0]);
    const panelOf0 = panel('Cum tin #0');
    expect(within(panelOf0).getByRole('heading', { name: 'Mô hình ảnh (API) (0 deal)' })).toBeTruthy();
    expect(within(panelOf0).getByRole('heading', { name: 'Mô hình Chat & gói thuê bao (0 deal)' })).toBeTruthy();
    expect(within(panelOf0).queryByRole('listitem')).toBeNull();
  });
});

describe('NewsClusters: độ bền hiển thị và tải lại', () => {
  const LONG = 'x'.repeat(70);

  /** Mọi chữ từ Sheet phải nằm trong một khối có `break-words` để không cuộn ngang ở 375px. */
  function expectBreakable(text: string) {
    const nodes = screen.getAllByText(text);
    expect(nodes.length).toBeGreaterThan(0);
    nodes.forEach((node) => expect(node.closest('[class*="break-words"]')).not.toBeNull());
  }

  it('mã cụm, tiêu đề và tóm tắt dài đều có ngắt chữ', async () => {
    const texts = {
      code: `Cum${LONG}`,
      title: `tieu${LONG}`,
      imageSummary: `anh${LONG}`,
      chatSummary: `chat${LONG}`,
    };
    stubFetch(page([cluster(texts.code, '2026-12-10', [], texts)], 1));
    render(<NewsClusters />);
    await screen.findByRole('region', { name: `Cụm tin ${texts.code}` });
    Object.values(texts).forEach((text) => expectBreakable(text));
  });

  it('badge tiết kiệm cho phép ngắt chuỗi dài trong giới hạn chiều rộng card', async () => {
    stubFetch(page([cluster('Cum tin #1', '2026-12-10', [deal(1, 'image', { saving: LONG })])], 1));
    render(<NewsClusters />);
    const panelEl = await screen.findByRole('region', { name: 'Cụm tin Cum tin #1' });
    const badge = within(panelEl).getByText(LONG);
    expect(badge.className).toContain('max-w-full');
    expect(badge.className).toContain('[overflow-wrap:anywhere]');
  });

  it('lỗi ở trang 2 có nút Về trang đầu quay về trang 1', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) =>
      String(input).includes('page=2') ? json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500) : json(page([cluster('Cum tin #2', '2026-12-12', [])], 7)),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsClusters />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    fireEvent.click(screen.getByRole('button', { name: 'Cũ hơn' }));
    expect(await screen.findByText('Không tải được Cụm tin.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Về trang đầu' }));
    expect(await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' })).toBeTruthy();
    expect(requestedUrls(fetchMock).at(-1)).toBe('/api/news/clusters?page=1&pageSize=5');
  });

  it('(i) tải nền cùng trang giữ cụm đang chọn nếu còn trong trang', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', vi.fn(async () => {
      calls += 1;
      const first = page([cluster('Cum tin #1', '2026-12-10', [])], 1);
      const refreshed = page([cluster('Cum tin #2', '2026-12-12', []), cluster('Cum tin #1', '2026-12-10', [])], 2);
      return json(calls === 1 ? first : refreshed);
    }));
    render(<NewsClusters />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #1' });
    act(() => refreshResources());
    // Cụm mới #2 nhảy lên đầu dữ liệu nhưng selection không bị đá sang cụm mới.
    await screen.findByText('Tiêu đề Cum tin #2');
    expect(screen.getByRole('region', { name: 'Cụm tin Cum tin #1' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Cụm tin Cum tin #2' })).toBeNull();
    const cardOf1 = screen.getAllByRole('button', { name: /Tiêu đề Cum tin #1/ })[0];
    expect(cardOf1.getAttribute('aria-pressed')).toBe('true');
  });

  it('tiêu đề và tóm tắt chứa HTML hiện dạng chữ, không thành thẻ', async () => {
    const html = '<b>Đậm</b> <img src=x onerror="alert(1)">';
    stubFetch(page([cluster('Cum tin #1', '2026-12-10', [], { title: html, imageSummary: '<i>Nghiêng</i>', chatSummary: '<script>x</script>' })], 1));
    const { container } = render(<NewsClusters />);
    expect((await screen.findAllByText(html)).length).toBeGreaterThan(0);
    expect(screen.getByText('<i>Nghiêng</i>')).toBeTruthy();
    expect(screen.getByText('<script>x</script>')).toBeTruthy();
    expect(container.querySelector('b, img, i, script')).toBeNull();
  });
});
