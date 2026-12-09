import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { SolutionDTO } from '@aih/contracts';
import { mockSolutions } from '@/lib/solutions-fixture';
import type { TagOption } from '@/lib/use-tags';
import { DEFAULT_PORTFOLIO_SETTINGS, PortfolioDocument, type PortfolioSettings } from './portfolio-document';

afterEach(cleanup);

const NOTE = 'BI-MAT-NOI-BO-7391';
const domains: TagOption[] = [{ slug: 'tourism', displayLabel: 'Du lịch' }];

const full: SolutionDTO = {
  ...mockSolutions[0],
  id: 'z-last-by-id',
  title: 'Zeta kiosk',
  domain: 'tourism',
  techType: 'hybrid',
  scaleTier: 'medium',
  deployYear: '2025',
  location: 'Huế',
  summary: 'Tóm tắt zeta',
  hardware: 'Kiosk cảm ứng',
  software: 'Nhận diện giọng nói',
  reason: 'Giảm xếp hàng',
  impact: 'Phục vụ nhanh hơn',
  metrics: '30% nhanh hơn|2 quầy tiết kiệm',
  operationDetails: '1) Khách chạm màn hình\n  - chọn ngôn ngữ\n\n3) Nhận vé',
  imageUrl: 'https://example.com/a.jpg|javascript:alert(1)|data:image/png;base64,AAAA|http://example.com/b.jpg',
  sources: 'Báo cáo A::https://example.com/report || Nguồn xấu::javascript:alert(2)',
  internalNote: NOTE,
};

const bare: SolutionDTO = {
  ...mockSolutions[1],
  id: 'a-first-by-id',
  title: 'Alpha chatbot',
  domain: 'fnb',
  techType: 'software',
  scaleTier: undefined,
  hardware: undefined,
  metrics: undefined,
  imageUrl: undefined,
  sources: undefined,
  internalNote: undefined,
};

function renderDocument(overrides: Partial<PortfolioSettings> = {}, solutions: SolutionDTO[] = [full, bare]) {
  return render(
    <PortfolioDocument
      solutions={solutions}
      domains={domains}
      settings={{ ...DEFAULT_PORTFOLIO_SETTINGS, ...overrides }}
      exportedAt={new Date('2026-12-08T17:30:00Z')}
    />,
  );
}

const article = (title: string) => screen.getByRole('heading', { level: 3, name: title }).closest('article')!;
const fieldLabels = (title: string) =>
  within(article(title)).getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent);

describe('PortfolioDocument', () => {
  it('mặc định: tên chuẩn, bật ảnh và bảng, tắt ghi chú', () => {
    expect(DEFAULT_PORTFOLIO_SETTINGS).toEqual({
      title: 'Portfolio giải pháp AI',
      creator: '',
      introduction: '',
      includeImages: true,
      includeSummaryTable: true,
      includeNotes: false,
    });
  });

  it('bìa: thông tin, ngày giờ Việt Nam, tổng số, phân bổ lĩnh vực, ngắt trang', () => {
    renderDocument({ title: 'Hồ sơ 2026', creator: 'Phòng Công nghệ', introduction: 'Lời mở đầu' }, [
      full,
      bare,
      { ...full, id: 'third', title: 'Thứ ba' },
    ]);
    const cover = screen.getByRole('heading', { level: 2, name: 'Hồ sơ 2026' }).closest('header')!;
    expect(cover.className).toContain('break-after-page');
    expect(cover.textContent).toContain('Phòng Công nghệ');
    expect(cover.textContent).toContain('Lời mở đầu');
    expect(cover.textContent).toContain('Ngày xuất: 09/12/2026');
    expect(cover.textContent).toContain('Tổng số giải pháp: 3');
    expect(within(cover).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Du lịch: 2', 'fnb: 1']);
  });

  it('mục lục và phần chi tiết theo đúng thứ tự mảng đầu vào', () => {
    renderDocument({ includeSummaryTable: false });
    const toc = screen.getByRole('region', { name: 'Mục lục' });
    expect(within(toc).getByRole('list').tagName).toBe('OL');
    expect(within(toc).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Zeta kiosk', 'Alpha chatbot']);
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent).filter((text) =>
      text === full.title || text === bare.title,
    )).toEqual(['Zeta kiosk', 'Alpha chatbot']);
  });

  it('bảng tổng hợp: đủ cột khi bật, không có khi tắt', () => {
    renderDocument();
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    const cells = rows.map((row) => Array.from(row.children, (cell) => cell.textContent));
    expect(cells).toEqual([
      ['STT', 'Tên giải pháp', 'Lĩnh vực', 'Địa điểm', 'Công nghệ', 'Quy mô', 'Hiệu quả'],
      ['1', 'Zeta kiosk', 'Du lịch', 'Huế', 'Hybrid', 'Vừa', 'Phục vụ nhanh hơn'],
      ['2', 'Alpha chatbot', 'fnb', bare.location, 'Software', '—', bare.impact],
    ]);
    cleanup();
    renderDocument({ includeSummaryTable: false });
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('region', { name: 'Mục lục' })).toBeTruthy();
  });

  it('chi tiết: đủ trường R-33 theo thứ tự, trường trống thì bỏ', () => {
    renderDocument({ includeNotes: true });
    expect(fieldLabels(full.title)).toEqual([
      'Tóm tắt', 'Phần cứng', 'Phần mềm', 'Lý do', 'Quy trình vận hành', 'Hiệu quả', 'Chỉ số', 'Ghi chú nội bộ', 'Nguồn',
    ]);
    const text = article(full.title).textContent;
    for (const value of ['Du lịch', 'Hybrid', 'Vừa', 'Huế', '2025', 'Tóm tắt zeta', 'Kiosk cảm ứng', 'Nhận diện giọng nói', 'Giảm xếp hàng', 'Phục vụ nhanh hơn', '30% nhanh hơn', '2 quầy tiết kiệm']) {
      expect(text).toContain(value);
    }
    expect(fieldLabels(bare.title)).toEqual(['Tóm tắt', 'Phần cứng', 'Phần mềm', 'Lý do', 'Quy trình vận hành', 'Hiệu quả']);
    expect(article(bare.title).textContent).toContain('Không yêu cầu');
  });

  it('operationDetails giữ nguyên xuống dòng, thụt đầu dòng và số thứ tự gốc', () => {
    renderDocument();
    const heading = within(article(full.title)).getByRole('heading', { level: 4, name: 'Quy trình vận hành' });
    const body = heading.nextElementSibling as HTMLElement;
    expect(body.textContent).toBe(full.operationDetails);
    expect(body.className).toContain('whitespace-pre-wrap');
  });

  it('ảnh: chỉ http/https, không lazy, ảnh lỗi thì ẩn, tắt thì không có ảnh', () => {
    const { container } = renderDocument();
    const images = Array.from(container.querySelectorAll('img'));
    expect(images.map((image) => image.getAttribute('src'))).toEqual(['https://example.com/a.jpg', 'http://example.com/b.jpg']);
    expect(images.every((image) => image.getAttribute('loading') === null)).toBe(true);
    fireEvent.error(images[0]);
    expect(Array.from(container.querySelectorAll('img'), (image) => image.getAttribute('src'))).toEqual(['http://example.com/b.jpg']);
    cleanup();
    expect(renderDocument({ includeImages: false }).container.querySelector('img')).toBeNull();
  });

  it('nguồn: in cả tên và URL, URL không an toàn không thành link', () => {
    const { container } = renderDocument({}, [
      { ...full, sources: `${full.sources} || https://example.com/bare || javascript:alert(3)` },
    ]);
    const links = Array.from(container.querySelectorAll('a'));
    expect(links.map((link) => [link.getAttribute('href'), link.textContent])).toEqual([
      ['https://example.com/report', 'https://example.com/report'],
      ['https://example.com/bare', 'https://example.com/bare'],
    ]);
    const heading = screen.getByRole('heading', { level: 4, name: 'Nguồn' });
    const entries = within(heading.parentElement!).getAllByRole('listitem').map((item) => item.textContent);
    // Mục không có `::` và không an toàn: parseSources coi cả chuỗi là tên, hiện dạng chữ như màn Chi tiết.
    expect(entries).toEqual(['Báo cáo A: https://example.com/report', 'Nguồn xấu', 'https://example.com/bare', 'javascript:alert(3)']);
    expect(container.innerHTML).not.toContain('alert(2)');
  });

  it('tắt ghi chú thì internalNote không có ở bất kỳ đâu trong HTML', () => {
    const { container } = renderDocument();
    expect(container.innerHTML).not.toContain(NOTE);
    expect(container.innerHTML).not.toContain('Ghi chú nội bộ');
  });

  it('bật ghi chú thì in ghi chú, bài không có ghi chú thì không có mục trống', () => {
    const { container } = renderDocument({ includeNotes: true }, [full, bare, { ...bare, id: 'blank', title: 'Trắng', internalNote: '  ' }]);
    expect(article(full.title).textContent).toContain(NOTE);
    expect(container.innerHTML.split(NOTE)).toHaveLength(2);
    expect(fieldLabels(bare.title)).not.toContain('Ghi chú nội bộ');
    expect(fieldLabels('Trắng')).not.toContain('Ghi chú nội bộ');
  });
});
