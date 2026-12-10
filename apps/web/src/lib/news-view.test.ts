import { describe, expect, it } from 'vitest';
import type { NewsClusterDTO, NewsDealDTO, NewsRowDTO } from '@aih/contracts';
import {
  clusterListState,
  DEAL_FILTER_LABELS,
  DEAL_FILTER_ORDER,
  dealText,
  filterDeals,
  formatNewsDate,
  formatUsd,
  NEWS_COLUMNS,
  NEWS_TAB_LABELS,
  NEWS_TAB_ORDER,
  newsCellText,
} from './news-view';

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

  it('tab: Cụm tin đầu tiên, giữ nhãn hai tab giá', () => {
    expect(NEWS_TAB_ORDER).toEqual(['clusters', 'image', 'chat']);
    expect(NEWS_TAB_LABELS.clusters).toBe('Cụm tin');
    expect(NEWS_TAB_LABELS.image).toBe('Mô hình ảnh');
    expect(NEWS_TAB_LABELS.chat).toBe('Chat & Gói thuê bao');
  });

  it('bộ lọc deal: Tất cả / Ảnh (API) / Chat & Sub theo thứ tự', () => {
    expect(DEAL_FILTER_ORDER).toEqual(['all', 'image', 'chat']);
    expect(DEAL_FILTER_LABELS).toEqual({ all: 'Tất cả', image: 'Ảnh (API)', chat: 'Chat & Sub' });
  });

  it('filterDeals giữ nguyên thứ tự và chỉ lọc theo nhóm', () => {
    const deals = [deal(1, 'image'), deal(2, 'chat'), deal(3, 'image')];
    expect(filterDeals(deals, 'all').map((d) => d.position)).toEqual([1, 2, 3]);
    expect(filterDeals(deals, 'image').map((d) => d.position)).toEqual([1, 3]);
    expect(filterDeals(deals, 'chat').map((d) => d.position)).toEqual([2]);
  });

  it('dealText: ô trống, toàn khoảng trắng hoặc null hiện —', () => {
    expect(dealText('')).toBe('—');
    expect(dealText('   ')).toBe('—');
    expect(dealText(null)).toBe('—');
    expect(dealText('$1,000.00')).toBe('$1,000.00');
  });

  it('clusterListState: trang có dữ liệu là ready; 0 cụm là empty; trang vượt quá là beyond', () => {
    expect(clusterListState([cluster('Cum tin #1')], 1)).toBe('ready');
    expect(clusterListState([], 0)).toBe('empty');
    expect(clusterListState([], 7)).toBe('beyond');
  });
});

function deal(position: number, group: NewsDealDTO['group']): NewsDealDTO {
  return {
    position,
    updatedOn: '2026-12-09',
    group,
    provider: 'NCC',
    name: `Deal ${position}`,
    originalPrice: '$1.00',
    dealPrice: '$0.50',
    saving: '50.0%',
    howTo: '',
    conditions: '',
    linkLabel: '',
    linkUrl: null,
  };
}

function cluster(code: string): NewsClusterDTO {
  return {
    code,
    updatedOn: '2026-12-10',
    title: 'Tiêu đề',
    imageSummary: '',
    chatSummary: '',
    digest: '',
    deals: [],
  };
}
