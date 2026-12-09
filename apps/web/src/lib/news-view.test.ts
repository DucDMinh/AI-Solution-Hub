import { describe, expect, it } from 'vitest';
import type { NewsRowDTO } from '@aih/contracts';
import { formatNewsDate, formatUsd, NEWS_COLUMNS, newsCellText } from './news-view';

const row: NewsRowDTO = {
  position: 1,
  updatedOn: '2026-12-09',
  provider: 'Acme',
  model: 'M1',
  kind: 'API',
  priceMain: '0.0011',
  priceSecondary: null,
  costEstimate: 'N/A',
  offer: '',
  note: 'Ghi chú',
  source: 'acme.com/pricing',
};

describe('news-view', () => {
  it.each([
    ['0.0011', '$0.0011'],
    ['0.11', '$0.11'],
    ['0', '$0.00'],
    ['1000', '$1,000.00'],
    ['0.123456', '$0.123456'],
    ['N/A', 'N/A'],
    ['Miễn phí', 'Miễn phí'],
  ])('formatUsd(%s) = %s', (raw, expected) => {
    expect(formatUsd(raw)).toBe(expected);
  });

  it('ngày DD/MM/YYYY, sai dạng giữ nguyên', () => {
    expect(formatNewsDate('2026-12-09')).toBe('09/12/2026');
    expect(formatNewsDate('hôm nay')).toBe('hôm nay');
  });

  it('nhóm ảnh 9 cột, chat 10 cột, nhãn có dấu', () => {
    expect(NEWS_COLUMNS.image.map((c) => c.label)).toEqual([
      'Ngày cập nhật', 'Nhà cung cấp / Nền tảng', 'Mô hình', 'Loại', 'Đơn giá (USD/ảnh)',
      'Chi phí dự tính 100 ảnh (USD)', 'Ưu đãi / Giảm giá', 'Điều kiện & Lưu ý', 'Nguồn',
    ]);
    expect(NEWS_COLUMNS.chat).toHaveLength(10);
    expect(NEWS_COLUMNS.chat[5]?.label).toBe('Giá đầu ra (/1M, USD)');
  });

  it('ô trống hoặc null hiện —, giá và ngày được định dạng', () => {
    const [date, , , , price, cost, offer] = NEWS_COLUMNS.image;
    expect(newsCellText(row, date!)).toBe('09/12/2026');
    expect(newsCellText(row, price!)).toBe('$0.0011');
    expect(newsCellText(row, cost!)).toBe('N/A');
    expect(newsCellText(row, offer!)).toBe('—');
    expect(newsCellText(row, NEWS_COLUMNS.chat[5]!)).toBe('—');
  });
});
